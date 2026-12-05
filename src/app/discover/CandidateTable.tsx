"use client";

import { useMemo, useState, type ReactNode } from "react";

import { EligibilityDot } from "@/components/EligibilityDot";
import { EngineFitBadge, FitBadge, formatBytes } from "@/components/FitBadge";
import { levelEngine, type ModelEligibility } from "@/lib/eligibility";
import { engineName } from "@/lib/issues";
import { contextLabel } from "@/lib/starter";
import type { CatalogueCandidate, CatalogueFile, CataloguePreflight } from "@/lib/types";

import { CANDIDATE_GUESS, DRAFT_LABELS, smallButton, type DraftKind } from "./shared";

export function CandidateTable({
  candidates,
  contextLength,
  recommended,
  preflights,
  busy,
  downloadTitle,
  onPreflight,
  renderDownload,
  answerFor,
  listedBy,
  highlight,
  where,
}: {
  /** The Library's verdict on one version, once it has answered. */
  answerFor: (candidate: CatalogueCandidate) => ModelEligibility | undefined;
  /** The engines whose own list names this version (LS4). */
  listedBy: (candidate: CatalogueCandidate) => string[];
  /** The first file of the version an engine's entry opened, if any. */
  highlight: string | null;
  where: string;
  candidates: CatalogueCandidate[];
  contextLength: number;
  recommended: string | null;
  preflights: Record<string, CataloguePreflight>;
  busy: string | null;
  /** Set when the vision part rides along, so every download button in
   * the table says so on hover. */
  downloadTitle?: string;
  onPreflight: (candidate: CatalogueCandidate) => void;
  renderDownload: (candidate: CatalogueCandidate) => ReactNode;
}) {
  // Largest first: the operator is usually looking for the best thing
  // that fits, and the recommendation is near the top of that order.
  const ordered = useMemo(
    () => [...candidates].sort((a, b) => b.sizeBytes - a.sizeBytes),
    [candidates],
  );

  return (
    <div className="overflow-hidden rounded-[var(--radius)] border border-[color:var(--border)]">
      <table className="w-full text-sm">
        <thead className="font-ui bg-[color:var(--panel-soft)] text-[0.6875rem] text-[color:var(--muted)]">
          <tr>
            <th scope="col" className="px-3 py-1.5 text-left font-medium">
              Version
            </th>
            <th scope="col" className="px-3 py-1.5 text-right font-medium">
              Size
            </th>
            <th
              scope="col"
              className="px-3 py-1.5 text-right font-medium"
              title="Measured: file size × 8 ÷ parameter count. The one number that makes different naming schemes comparable."
            >
              Bits per weight
            </th>
            <th scope="col" className="px-3 py-1.5 text-left font-medium">
              Fits at {contextLabel(contextLength)}?
            </th>
            <th scope="col" className="px-3 py-1.5 text-right font-medium">
              <span className="sr-only">Download</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((candidate) => {
            const preflighted = preflights[candidate.label];
            const fit = preflighted?.fit ?? candidate.fit;
            const answer = answerFor(candidate);
            // Whose fit the column shows (LS6): the engine the dot is about.
            // The catalogue's own arithmetic is llama.cpp's, so it stands only
            // for a GGUF whose engine scores by it; any other engine's is its
            // own answer, named.
            const engineFor = answer ? levelEngine(answer.engines) : undefined;
            const ownFit = engineFor?.fit;
            const spills = candidate.format === "gguf" && (!ownFit || ownFit.model === "spill");
            return (
              <tr
                key={candidate.label}
                className={`border-t border-[color:var(--border)] align-top ${
                  highlight !== null && candidate.files[0]?.path === highlight
                    ? "bg-[color:var(--panel-soft)]"
                    : ""
                }`}
              >
                <td className="px-3 py-2">
                  <span className="font-ui font-semibold">{candidate.label}</span>
                  {answer && (
                    <span className="ml-2" data-testid="candidate-level">
                      <EligibilityDot
                        answer={answer}
                        where={where}
                        short
                        guessNote={CANDIDATE_GUESS}
                      />
                    </span>
                  )}
                  {recommended === candidate.label && (
                    <span className="text-status-success ml-2 text-[0.625rem] uppercase">
                      recommended
                    </span>
                  )}
                  {listedBy(candidate).map((engine) => (
                    <span
                      key={engine}
                      data-testid="candidate-listed"
                      className="ml-2 text-[0.625rem] text-[color:var(--muted)]"
                      title={`${engineName(engine)} names this version in its own list of the models it supports.`}
                    >
                      on {engineName(engine)}&rsquo;s list
                    </span>
                  ))}
                  {candidate.files.length > 1 && (
                    <span
                      className="ml-2 text-[0.625rem] text-[color:var(--muted)]"
                      title="A split model. Every shard is fetched; the size shown is the whole set."
                    >
                      {candidate.files.length} files
                    </span>
                  )}
                  {candidate.alreadyOwned && (
                    <p
                      className="text-status-success mt-0.5 text-[0.6875rem]"
                      title={candidate.alreadyOwned.path}
                    >
                      already on disk
                      {candidate.alreadyOwned.matchedOn === "name_and_size" && (
                        <span className="text-[color:var(--muted)]"> (by name and size)</span>
                      )}
                    </p>
                  )}
                  {preflighted?.agreesWithFilename === false && (
                    <p className="text-status-warn mt-0.5 text-[0.6875rem]">
                      the file&rsquo;s own metadata says {preflighted.quantization}, which is not
                      what its name says
                    </p>
                  )}
                </td>
                <td className="font-mono-ui px-3 py-2 text-right tabular-nums">
                  {formatBytes(candidate.sizeBytes)}
                </td>
                <td className="font-mono-ui px-3 py-2 text-right text-[color:var(--muted)] tabular-nums">
                  {candidate.bitsPerWeight?.toFixed(2) ?? "—"}
                </td>
                <td className="px-3 py-2">
                  {answer?.level === "not_here" ? (
                    <span
                      data-testid="candidate-fit-none"
                      className="text-[color:var(--muted)]"
                      title={`No engine that can run on ${where} loads this version, so there is no fit to give.`}
                    >
                      —
                    </span>
                  ) : spills && fit ? (
                    <FitBadge fit={fit} />
                  ) : engineFor && ownFit ? (
                    <EngineFitBadge engine={engineName(engineFor.engine)} fit={ownFit} />
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onPreflight(candidate)}
                    disabled={busy !== null || !!preflighted}
                    className={smallButton}
                    title="Reads this file's metadata over the network (about 11 MB) so the fit uses the model's real shape, not an estimate from its size."
                  >
                    {preflighted ? "checked" : busy === candidate.label ? "checking…" : "check"}
                  </button>
                  <div className="mt-2 whitespace-normal" title={downloadTitle}>
                    {renderDownload(candidate)}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The vision half of a multimodal download, as a control.
 */
export function VisionPairing({
  projectors,
  chosen,
  onChoose,
  enabled,
  onEnabled,
}: {
  projectors: CatalogueFile[];
  chosen: string | null;
  onChoose: (path: string) => void;
  enabled: boolean;
  onEnabled: (value: boolean) => void;
}) {
  return (
    <div
      data-testid="vision-pairing"
      className="rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-2 text-sm"
    >
      <label className="font-ui flex items-center gap-2 font-semibold">
        <input
          type="checkbox"
          data-testid="vision-checkbox"
          checked={enabled}
          onChange={(event) => onEnabled(event.target.checked)}
        />
        Also get the part that lets it see images
      </label>
      <p className="mt-0.5 text-[color:var(--muted)]">
        The vision part is a separate file. It downloads beside the version you pick and is used
        automatically. Without it the model runs as text-only.
      </p>
      {projectors.length > 1 && enabled && (
        <div className="mt-2 space-y-1">
          <p className="text-[color:var(--muted)]">
            More than one precision is published. Bigger is sharper image understanding; either
            works.
          </p>
          {projectors.map((file) => (
            <label key={file.path} className="flex items-center gap-2">
              <input
                type="radio"
                name="projector"
                checked={chosen === file.path}
                onChange={() => onChoose(file.path)}
              />
              <span className="font-mono-ui">{file.path}</span>
              <span className="text-[color:var(--muted)] tabular-nums">
                {formatBytes(file.sizeBytes)}
              </span>
            </label>
          ))}
        </div>
      )}
      {projectors.length === 1 && enabled && (
        <p className="font-mono-ui mt-1 text-[color:var(--muted)]">
          {projectors[0]?.path} · {formatBytes(projectors[0]?.sizeBytes)}
        </p>
      )}
    </div>
  );
}

/** One kind of drafting companion, downloaded beside a new or owned version. */
export function DraftPairing({
  kind,
  files,
  chosen,
  onChoose,
  enabled,
  onEnabled,
  owned,
  busy,
  onFetchBeside,
}: {
  kind: DraftKind;
  files: CatalogueFile[];
  chosen: string | null;
  onChoose: (path: string) => void;
  enabled: boolean;
  onEnabled: (value: boolean) => void;
  owned: CatalogueCandidate[];
  busy: boolean;
  onFetchBeside: (candidate: CatalogueCandidate) => void;
}) {
  const chosenFile = files.find((f) => f.path === chosen) ?? null;
  return (
    <div
      data-testid="draft-pairing"
      className="rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-2 text-sm"
    >
      <label className="font-ui flex items-center gap-2 font-semibold">
        <input
          type="checkbox"
          data-testid="draft-checkbox"
          checked={enabled}
          onChange={(event) => onEnabled(event.target.checked)}
        />
        Also get the {DRAFT_LABELS[kind]}
      </label>
      <p className="mt-0.5 text-[color:var(--muted)]">
        A small file that proposes a few tokens ahead for the model to check. It downloads beside
        the version you pick and needs memory of its own. The model&rsquo;s profile uses it when
        Draft with is set to Companion file, and the settings builder tries it.
      </p>
      {kind === "dflash" && (
        <p className="mt-0.5 text-[color:var(--muted)]">
          DFlash proposes up to 15 tokens at once. It needs llama.cpp b11719 or newer.
        </p>
      )}
      {files.length > 1 && enabled && (
        <div className="mt-2 space-y-1">
          <p className="text-[color:var(--muted)]">
            More than one precision is published. Smaller takes less memory; bigger guesses better.
          </p>
          {files.map((file) => (
            <label key={file.path} className="flex items-center gap-2">
              <input
                type="radio"
                name={`draft-file-${kind}`}
                checked={chosen === file.path}
                onChange={() => onChoose(file.path)}
              />
              <span className="font-mono-ui">{file.path}</span>
              <span className="text-[color:var(--muted)] tabular-nums">
                {formatBytes(file.sizeBytes)}
              </span>
            </label>
          ))}
        </div>
      )}
      {files.length === 1 && enabled && (
        <p className="font-mono-ui mt-1 text-[color:var(--muted)]">
          {files[0]?.path} · {formatBytes(files[0]?.sizeBytes)}
        </p>
      )}
      {enabled && chosenFile && owned.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {owned.map((candidate) => (
            <button
              key={candidate.label}
              type="button"
              data-testid={`draft-beside-${candidate.label}`}
              disabled={busy}
              onClick={() => onFetchBeside(candidate)}
              className="font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-1 disabled:opacity-50"
            >
              Get it beside your {candidate.label} ({formatBytes(chosenFile.sizeBytes)})
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function OtherFiles({ files }: { files: CatalogueFile[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-[var(--radius)] border border-[color:var(--border)] text-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="font-ui flex w-full items-center justify-between px-3 py-2"
        aria-expanded={open}
      >
        <span>
          <span className="font-semibold">
            {files.length} other {files.length === 1 ? "file" : "files"}
          </span>
          <span className="ml-2 text-[color:var(--muted)]">
            in this repository that are not launchable models
          </span>
        </span>
        <span className="text-[color:var(--muted)]">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <div className="border-t border-[color:var(--border)] px-3 py-2">
          {/* Listed rather than hidden, for the same reason the scan
              reports what it skipped: a screen that silently drops files
              it did not understand is indistinguishable from a broken
              one. */}
          <p className="mb-1.5 text-[color:var(--muted)]">
            Calibration matrices, draft models for speculative decoding, and documentation. Nothing
            here is launched on its own.
          </p>
          <ul className="space-y-0.5">
            {files.map((file) => (
              <li key={file.path} className="flex justify-between gap-4">
                <span className="font-mono-ui truncate" title={file.path}>
                  {file.path}
                </span>
                <span className="shrink-0 text-[color:var(--muted)] tabular-nums">
                  {formatBytes(file.sizeBytes)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
