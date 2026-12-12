"use client";

import { useEffect, useMemo, useState } from "react";

import { EligibilityDot } from "@/components/EligibilityDot";
import { FitBadge, formatBytes } from "@/components/FitBadge";
import { LibraryFailure } from "@/components/LibraryFailure";
import { ApiError, api, displayFailure, libraryOutage, type DisplayFailure } from "@/lib/api";
import type { EligibilityCandidate } from "@/lib/eligibility";
import { fitQuery, fitQuestion, type NodeBudget } from "@/lib/nodeBudget";
import {
  downloadSize,
  hubOffline,
  licenceNote,
  orderedModels,
  rankedOn,
  recommendedModel,
  shortName,
  sourceLine,
  starterArchitectures,
} from "@/lib/starter";
import type { EngineDescriptor, StarterModel, StarterSet } from "@/lib/types";
import { useCandidateEligibility } from "@/lib/useEligibility";

/**
 * A handful of models, and the one this machine should take.
 *
 * Hobbyist UX §6.3. Discovery answers "which version of this model" once
 * you have a model; with nothing typed, the screen used to answer
 * "whatever the hub sorted to the top today", which for a person with no
 * candidate is four hundred thousand rows deep. This is the empty-query
 * view instead.
 *
 * **The picks are the hub's own** (row 80): its most downloaded chat
 * model of each size class that this machine's llama.cpp build loads, so
 * the request carries that build's architectures. The Library keeps the
 * ranking for a day; when the hub cannot be reached it serves the last
 * one, and the panel says so with its date.
 *
 * **The date is on the card**: "Most downloaded on Hugging Face, as of
 * 12 Dec 2026".
 */
export function StarterSetPanel({
  budget,
  engines = null,
  where = "this machine",
  contextLength,
  busy,
  inFlight = new Set<string>(),
  error: downloadError = null,
  onDownload,
  onDownloadAndRun,
  onOpenRepo,
}: {
  budget: NodeBudget | null;
  /** The picked node's engines, so each entry carries Troy's dot (LS2). */
  engines?: EngineDescriptor[] | null;
  where?: string;
  contextLength: number;
  /** The repo currently downloading, if any, so its button says so. */
  busy: string | null;
  /** Files a transfer is writing now. A suggestion whose file is among
   * them is not offered again: the card used to forget, the moment the
   * request returned, that it had started one. */
  inFlight?: Set<string>;
  /** Why the last Download from this panel was refused. */
  error?: DisplayFailure | null;
  onDownload: (model: StarterModel) => void;
  /** Download the pick and run it, as Home's same card does (CX1). Without
   * it, the pick's button only downloads. */
  onDownloadAndRun?: (model: StarterModel) => void;
  onOpenRepo: (repo: string) => void;
}) {
  const [set, setSet] = useState<StarterSet | null>(null);
  // A string, so a new engines array with the same list asks nothing again.
  const architectures = useMemo(() => starterArchitectures(engines)?.join(",") ?? null, [engines]);
  const [error, setError] = useState<DisplayFailure | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Asked once with no budget and again when the node's arrives; the
    // first answer, scored against the library's own host, must not land
    // over the second.
    let cancelled = false;
    void (async () => {
      try {
        const params = new URLSearchParams({
          contextLength: String(contextLength),
          ...fitQuery(budget),
          ...(architectures ? { architectures } : {}),
        });
        const answer = await api.get<StarterSet>("library", `/v1/catalogue/starter?${params}`);
        if (cancelled) return;
        setSet(answer);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) return;
        // Not a page-level error: the search box beside this still
        // works, and it is the thing to fall back to.
        setError(displayFailure(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [budget, contextLength, attempt, architectures]);

  // What the review recorded of each entry, judged like any version.
  const facts = useMemo(
    () =>
      (set?.models ?? []).map((m) => m.facts).filter((f): f is EligibilityCandidate => f != null),
    [set],
  );
  const { byId: verdicts } = useCandidateEligibility(
    engines,
    facts,
    fitQuestion(budget, contextLength),
  );
  const answerFor = (model: StarterModel) =>
    model.facts ? verdicts?.get(model.facts.id) : undefined;

  if (error) {
    return (
      <p role="alert" className="text-sm text-[color:var(--muted)]">
        {libraryOutage(error) ? (
          <LibraryFailure error={error} />
        ) : (
          <>
            The suggested models could not be loaded (<LibraryFailure error={error} />
            ). Search above for one by name.
          </>
        )}
        <button
          type="button"
          onClick={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
          className="action-button action-button--compact font-ui ml-2 rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-0.5 text-[0.6875rem] hover:bg-[color:var(--panel-hover)]"
        >
          Try again
        </button>
      </p>
    );
  }
  if (!set) return <p className="text-sm text-[color:var(--muted)]">Loading suggestions…</p>;

  const models = orderedModels(set);
  const offline = hubOffline(set);
  const ranked = rankedOn(set);
  if (models.length === 0) {
    return (
      <div className="space-y-1 text-sm text-[color:var(--muted)]">
        <p data-testid="starter-empty">
          {offline
            ? `No suggested models: ${set.hub ?? "the hub"} cannot be reached now. Search above by name when it is back.`
            : "No suggested models on this install. Search above by name; a family name or publisher works better than a description."}
        </p>
        {(set.notes ?? []).map((note) => (
          <p key={note} className="text-[0.6875rem]">
            {note}
          </p>
        ))}
      </div>
    );
  }

  const pick = recommendedModel(set);
  const source = sourceLine(set);

  return (
    <div data-testid="starter-set" className="max-w-4xl space-y-4">
      {pick ? (
        <section
          data-testid="starter-recommended"
          className="status-success rounded-[var(--radius)] border px-4 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-ui text-sm font-semibold">
              Suggested for this machine: {shortName(pick.baseModel)}
            </p>
            {answerFor(pick) && <EligibilityDot answer={answerFor(pick)!} where={where} />}
          </div>
          <p className="mt-1 text-sm">{set.recommended?.reason}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => (onDownloadAndRun ?? onDownload)(pick)}
              disabled={busy !== null || !!pick.alreadyOwned || inFlight.has(pick.file)}
              className={primary}
              data-testid="starter-download"
            >
              {pick.alreadyOwned
                ? "Already on disk"
                : busy === pick.repo
                  ? "Starting…"
                  : inFlight.has(pick.file)
                    ? "Downloading…"
                    : onDownloadAndRun
                      ? `Download and run · ${downloadSize(pick.sizeBytes)}`
                      : `Download ${downloadSize(pick.sizeBytes)}`}
            </button>
            {onDownloadAndRun && !pick.alreadyOwned && !inFlight.has(pick.file) && (
              <button
                type="button"
                onClick={() => onDownload(pick)}
                disabled={busy !== null}
                className={secondary}
                data-testid="starter-download-only"
              >
                Download only
              </button>
            )}
            <button type="button" onClick={() => onOpenRepo(pick.repo)} className={secondary}>
              Choose another version
            </button>
          </div>
          {downloadError && (
            <p
              role="alert"
              data-testid="starter-error"
              className="status-error mt-2 rounded-[var(--radius)] border px-3 py-2 text-sm"
            >
              <LibraryFailure error={downloadError} />
            </p>
          )}
        </section>
      ) : (
        <section className="status-warn rounded-[var(--radius)] border px-4 py-3 text-sm">
          <p className="font-ui font-semibold">Nothing here fits this machine</p>
          <p className="mt-1">{set.recommended?.reason}</p>
        </section>
      )}

      <div>
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-ui text-sm font-semibold">All suggestions</h3>
          <p data-testid="starter-source" className="text-[0.6875rem] text-[color:var(--muted)]">
            {source && <>{source} </>}
            {set.source !== "configured" && (
              <>
                Ranked by how many people downloaded them in the last 30 days — the
                community&rsquo;s judgement, not ours.
              </>
            )}
          </p>
        </div>
        <ul className="space-y-2">
          {models.map((model) => (
            <li
              key={model.sizeClass}
              data-testid="starter-row"
              data-size-class={model.sizeClass}
              className="rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-ui truncate text-sm font-semibold">
                    {shortName(model.baseModel)}
                    <span className="ml-2 font-normal text-[color:var(--muted)]">
                      {model.label} · {formatBytes(model.sizeBytes)}
                    </span>
                  </p>
                  <p className="truncate text-[0.6875rem] text-[color:var(--muted)]">
                    {model.repo}
                    {model.license && <> · {model.license}</>}
                    {licenceNote(model) && (
                      <span
                        data-testid="starter-licence-note"
                        className="text-[color:var(--status-warn-fg)]"
                      >
                        {" "}
                        · {licenceNote(model)}
                      </span>
                    )}
                    {model.maxContextLength != null && (
                      <> · fits up to {model.maxContextLength.toLocaleString()} tokens here</>
                    )}
                    {/* A3c: the other number a MoE entry has. Its own
                        `maxContextLength` is the whole file on the card,
                        which on a small card is nothing at all. */}
                    {model.fit?.offload === "experts" && model.maxContextExpertsInRam != null && (
                      <>
                        {" "}
                        · up to {model.maxContextExpertsInRam.toLocaleString()} tokens with experts
                        in RAM
                      </>
                    )}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {answerFor(model) && (
                    <EligibilityDot answer={answerFor(model)!} where={where} short />
                  )}
                  {model.fit && <FitBadge fit={model.fit} compact withContext />}
                  <button
                    type="button"
                    onClick={() => onOpenRepo(model.repo)}
                    className={smallButton}
                  >
                    versions
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownload(model)}
                    disabled={busy !== null || !!model.alreadyOwned || inFlight.has(model.file)}
                    className={smallButton}
                  >
                    {model.alreadyOwned
                      ? "on disk"
                      : inFlight.has(model.file)
                        ? "downloading"
                        : "download"}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {offline && (
        <p
          data-testid="starter-offline"
          className="status-warn rounded-[var(--radius)] border px-3 py-2 text-sm"
        >
          {set.hub ?? "The hub"} cannot be reached now. These are its most downloaded models as of{" "}
          {ranked ?? "the last ranking"}.
        </p>
      )}
      {(set.notes ?? []).map((note) => (
        <p key={note} className="text-[0.6875rem] text-[color:var(--muted)]">
          {note}
        </p>
      ))}
    </div>
  );
}

const primary =
  "action-button action-button--primary font-ui rounded-[var(--radius)] bg-[color:var(--accent-left)] px-3 py-1.5 text-sm font-medium text-[color:var(--on-accent-left)] transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40";
const secondary =
  "action-button font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-1.5 text-sm transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)]";
const smallButton =
  "action-button action-button--compact font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-0.5 text-[0.6875rem] transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:cursor-not-allowed disabled:opacity-30";
