"use client";

import { useEffect, useRef, useState } from "react";

import { formatBytes } from "@/components/FitBadge";
import { ApiError, api, describeError } from "@/lib/api";
import { rememberDownloadTarget } from "@/lib/downloadHandoff";
import { engineName } from "@/lib/issues";
import type { NodeBudget, TargetNode } from "@/lib/nodeBudget";
import type {
  CatalogueCandidate,
  CatalogueCompanionOffer,
  CatalogueCompanionPlan,
  CatalogueCompanionSlot,
  Download,
  EngineModelList,
} from "@/lib/types";

import { selectClass } from "./shared";

/** The engine's words for a part, when its recipe gives none. */
const SLOT_WORDS: Record<string, string> = {
  vae: "VAE",
  tae: "tiny VAE (fast previews)",
  taesd: "tiny VAE (fast previews)",
  clip_l: "CLIP-L text encoder",
  clip_g: "CLIP-G text encoder",
  t5xxl: "T5 text encoder",
  llm: "language-model text encoder",
  text_encoder: "text encoder",
  clip_vision: "CLIP vision encoder",
};

const ORIGIN_WORDS: Record<CatalogueCompanionOffer["origin"], string> = {
  library: "in your Library",
  same_repo: "this repo",
  publisher_repo: "publisher's repo",
  hub_search: "found by search",
};

export function slotName(slot: CatalogueCompanionSlot): string {
  return slot.label ?? SLOT_WORDS[slot.id] ?? slot.id;
}

function offerText(offer: CatalogueCompanionOffer): string {
  const name = (offer.file?.path ?? offer.path ?? "").split(/[\\/]/).pop() ?? "";
  const where =
    offer.origin === "library" || offer.origin === "same_repo"
      ? ORIGIN_WORDS[offer.origin]
      : `${offer.repo ?? ""} (${ORIGIN_WORDS[offer.origin]})`;
  const size = offer.sizeBytes != null ? ` · ${formatBytes(offer.sizeBytes)}` : "";
  return `${name} · ${where}${size}`;
}

/**
 * The parts an image model needs, planned before the download (row 67a-2):
 * each part's offers in the Library's order (your Library, this repo, the
 * publisher's repo, a hub search), the licence of every repo the set comes
 * from, and one button that starts every download.
 */
export function ImageParts({
  repo,
  source,
  revision,
  candidates,
  initial,
  lists,
  budget,
  node,
  onDownloadStarted,
}: {
  repo: string;
  source: string | null;
  revision: string;
  /** The repo's image-model candidates (not its LoRAs). */
  candidates: CatalogueCandidate[];
  /** The candidate to plan first: the suggested one. */
  initial: CatalogueCandidate;
  /** The node's engines' lists, with their recipes. */
  lists: EngineModelList[];
  budget: NodeBudget | null;
  node: TargetNode | null;
  onDownloadStarted: () => void;
}) {
  const [label, setLabel] = useState(initial.label);
  const candidate = candidates.find((c) => c.label === label) ?? initial;
  const [choose, setChoose] = useState<Record<string, string>>({});
  const [plan, setPlan] = useState<CatalogueCompanionPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const requestId = useRef(0);
  const files = candidate.files.map((f) => f.path);
  const filesKey = files.join("\n");

  useEffect(() => {
    const id = ++requestId.current;
    setError(null);
    void (async () => {
      try {
        const body = await api.post<CatalogueCompanionPlan>("library", "/v1/catalogue/companions", {
          repo,
          ...(source ? { source } : {}),
          revision,
          files: filesKey.split("\n"),
          ...(lists.length > 0 ? { engines: lists } : {}),
          ...(Object.keys(choose).length > 0 ? { choose } : {}),
          ...(budget ? { vramBytes: budget.vramBytes } : {}),
          ...(budget?.ramBytes != null ? { ramBytes: budget.ramBytes } : {}),
        });
        if (id !== requestId.current) return;
        setPlan(body);
      } catch (err) {
        if (id !== requestId.current) return;
        if (err instanceof ApiError && err.status === 401) return;
        setPlan(null);
        setError(describeError(err));
      }
    })();
  }, [repo, source, revision, filesKey, lists, choose, budget]);

  async function downloadAll() {
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      // One after another, so a refusal names the first that failed and
      // nothing after it starts.
      for (const spec of plan.downloads) {
        const created = await api.post<Download>("library", "/v1/downloads", spec);
        rememberDownloadTarget(created.id, node);
      }
      setStarted(true);
      onDownloadStarted();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  const slots = plan?.slots ?? [];
  const missing = slots.filter((s) => s.need);
  const chosenOffers = slots
    .map((s) => (s.offers ?? []).find((o) => o.id === s.chosen))
    .filter((o): o is CatalogueCompanionOffer => o !== undefined);
  const toFetch =
    candidate.sizeBytes +
    chosenOffers
      .filter((o) => o.origin !== "library")
      .reduce((sum, o) => sum + (o.sizeBytes ?? 0), 0);
  const fileCount = (plan?.downloads ?? []).reduce((n, d) => n + d.files.length, 0);

  return (
    <section
      data-testid="image-parts"
      className="rounded-[var(--radius)] border border-[color:var(--border)] px-4 py-3 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-ui text-sm font-semibold">Parts this image model needs</h3>
        {candidates.length > 1 && (
          <select
            value={candidate.label}
            onChange={(event) => {
              setLabel(event.target.value);
              setChoose({});
              setStarted(false);
            }}
            className={selectClass}
            aria-label="Which version to download with its parts"
          >
            {candidates.map((c) => (
              <option key={c.label} value={c.label}>
                {c.label} · {formatBytes(c.sizeBytes)}
              </option>
            ))}
          </select>
        )}
      </div>
      {plan === null && error === null && (
        <p className="mt-1 text-[color:var(--muted)]">Finding the parts…</p>
      )}
      {plan && (
        <>
          <p className="mt-1 text-[color:var(--muted)]" data-testid="image-parts-source">
            {plan.layout === "checkpoint"
              ? "One file holds the whole model: its VAE and text encoders are inside it."
              : plan.layout === "diffusers"
                ? "A diffusers folder holds every part; it downloads with its folders."
                : plan.recipe
                  ? `The parts ${engineName(plan.recipe.engine)}'s recipe "${plan.recipe.name}" names.`
                  : "No engine recipe names this model: the parts are read from the publisher's files."}
          </p>
          {slots.length > 0 && (
            <ul className="mt-2 space-y-2">
              {slots.map((slot) => (
                <li key={slot.id} data-testid={`image-part-${slot.id}`}>
                  <p className="font-ui font-semibold">
                    {slotName(slot)}
                    <span className="font-normal text-[color:var(--muted)]">
                      {slot.required
                        ? (slot.anyOf ?? []).length > 0
                          ? ` · needed (or ${(slot.anyOf ?? []).join(", ")})`
                          : " · needed"
                        : " · optional"}
                    </span>
                  </p>
                  {(slot.offers ?? []).length > 0 ? (
                    <select
                      value={slot.chosen ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setStarted(false);
                        setChoose((current) => {
                          const next = { ...current };
                          if (value) next[slot.id] = value;
                          else delete next[slot.id];
                          return next;
                        });
                      }}
                      className={`${selectClass} mt-1 w-full`}
                      aria-label={`File for the ${slotName(slot)}`}
                    >
                      {!slot.required && <option value="">none</option>}
                      {slot.required && !slot.chosen && <option value="">choose a file</option>}
                      {(slot.offers ?? []).map((offer) => (
                        <option key={offer.id} value={offer.id} title={offer.note}>
                          {offerText(offer)}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  {slot.need && <p className="text-status-warn mt-0.5">{slot.need}.</p>}
                  {(() => {
                    const picked = (slot.offers ?? []).find((o) => o.id === slot.chosen);
                    return picked?.origin === "hub_search" && picked.note ? (
                      <p className="mt-0.5 text-[0.6875rem] text-[color:var(--muted)]">
                        {picked.note}
                      </p>
                    ) : null;
                  })()}
                </li>
              ))}
            </ul>
          )}
          {(plan.licenses ?? []).length > 0 && (
            <div className="mt-3" data-testid="image-parts-licences">
              <p className="font-ui font-semibold">Licences</p>
              <ul className="mt-0.5 space-y-0.5">
                {(plan.licenses ?? []).map((lic) => (
                  <li key={lic.repo}>
                    {lic.repo}:{" "}
                    {lic.licenseLink ? (
                      <a
                        href={lic.licenseLink}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                      >
                        {lic.licenseName ?? lic.license ?? "its licence"}
                      </a>
                    ) : (
                      (lic.licenseName ?? lic.license ?? "no licence stated")
                    )}
                    {lic.gated && lic.gated !== "open" && (
                      <span className="text-status-warn"> · gated: accept it on the hub first</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(plan.warnings ?? []).map((warning) => (
            <p key={warning} className="status-warn mt-2 rounded-[var(--radius)] border px-3 py-2">
              {warning}
            </p>
          ))}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void downloadAll()}
              disabled={busy || started}
              className="action-button font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-30"
              data-testid="image-parts-download"
            >
              {started
                ? "Downloading"
                : `Download ${fileCount} ${fileCount === 1 ? "file" : "files"}, ${formatBytes(toFetch)}`}
            </button>
            {missing.length > 0 && (
              <span className="text-status-warn text-[0.6875rem]">
                It will not start until {missing.map(slotName).join(" and ")}{" "}
                {missing.length === 1 ? "is" : "are"} found.
              </span>
            )}
          </div>
        </>
      )}
      {error && (
        <p className="status-error mt-2 rounded-[var(--radius)] border px-3 py-2" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
