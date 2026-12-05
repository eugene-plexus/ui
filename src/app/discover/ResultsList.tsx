"use client";

import Link from "next/link";
import { useMemo } from "react";

import { EligibilityDot } from "@/components/EligibilityDot";
import { formatBytes, formatMemory } from "@/components/FitBadge";
import { More } from "@/components/Help";
import { LibraryFailure } from "@/components/LibraryFailure";
import { SearchModelsShelf } from "@/components/SearchModelsShelf";
import { StarterSetPanel } from "@/components/StarterSetPanel";
import type { DisplayFailure } from "@/lib/api";
import {
  bestAnswer,
  LEVEL_RANK,
  type EligibilityLevel,
  type ModelEligibility,
} from "@/lib/eligibility";
import { engineName } from "@/lib/issues";
import type { NodeBudget } from "@/lib/nodeBudget";
import { labelOf } from "@/lib/nodeLabels";
import { PLANNED_CONTEXT_HREF } from "@/lib/plannedContext";
import { relativeAge } from "@/lib/relativeTime";
import { contextLabel } from "@/lib/starter";
import type {
  CatalogueSearchResult,
  CatalogueSourceStatus,
  EngineDescriptor,
  HostHardware,
  StarterModel,
} from "@/lib/types";

import {
  compactCount,
  CONTEXT_CHOICES,
  FILTER_LABEL,
  ROW_GUESS,
  rowKey,
  sameSelection,
  selectClass,
  selectionOf,
  type LevelFilter,
  type Selection,
} from "./shared";

export function HardwareSummary({
  budget,
  hardware,
}: {
  budget: NodeBudget | null;
  hardware: HostHardware | null;
}) {
  // The node's own reading wins, and the picker beside this already says
  // it, in `describeBudget`'s words: a second line here once read the
  // same card as "30 GiB free" and "29.6 GiB free of 31.8 GiB". Only
  // when the node reported no devices is there something left to say.
  if (budget) return null;

  // No device list from this node's agent: fall back to what the library
  // measured, and say whose machine that is.
  if (!hardware) return null;
  const gpu = (hardware.gpus ?? [])[0];
  const free = gpu?.vramFreeBytes ?? gpu?.vramTotalBytes;
  return (
    <span
      className="font-ui text-sm text-[color:var(--muted)]"
      title={
        (hardware.warnings ?? []).join(" ") ||
        "Detected on the host the library runs on. Fit verdicts are measured against free memory, not total."
      }
    >
      {hardware.hostname} ·{" "}
      {gpu ? (
        <>
          {gpu.name} · {formatMemory(free)} free of {formatMemory(gpu.vramTotalBytes)}
        </>
      ) : (
        <>no GPU detected · {formatMemory(hardware.ramAvailableBytes)} host memory free</>
      )}
      {(hardware.gpus ?? []).length > 1 && <> · {(hardware.gpus ?? []).length} GPUs</>}
    </span>
  );
}

/**
 * The context every verdict on this screen is scored at, beside the
 * verdicts rather than in the window's title bar.
 *
 * §0's measurement: the badge read a bare `fits` and the number that
 * decided it was in a tooltip on a control at the other end of the page,
 * so the verdict looked like a fact about the model. Watching the
 * recommendation walk down the list as this changes *is* the guidance.
 */
export function ContextControl({
  value,
  planned,
  onChange,
}: {
  value: number;
  /** The one setting (CX4); null until the Library answers. */
  planned: number | null;
  onChange: (value: number) => void;
}) {
  const choices = [...new Set([...CONTEXT_CHOICES, value, ...(planned ? [planned] : [])])].sort(
    (a, b) => a - b,
  );
  return (
    <div className="mb-3">
      <label className="font-ui flex items-center gap-1.5 text-sm text-[color:var(--muted)]">
        <span>Scored for</span>
        <select
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className={selectClass}
          aria-label="Context length to score against"
        >
          {choices.map((choice) => (
            <option key={choice} value={choice}>
              {contextLabel(choice)}
            </option>
          ))}
        </select>
        <span title="How much conversation the model can hold at once. It costs memory, so it decides which version fits.">
          of conversation
        </span>
      </label>
      {planned !== null && (
        <p
          className="mt-0.5 text-[0.6875rem] text-[color:var(--muted)]"
          data-testid="planned-context"
        >
          {value === planned ? (
            <>The context you plan for. </>
          ) : (
            <>
              Trying {contextLabel(value)} here only: Home, the Library and Run plan for{" "}
              {contextLabel(planned)}.{" "}
            </>
          )}
          <Link href={PLANNED_CONTEXT_HREF} className="underline">
            Change it in Settings
          </Link>
        </p>
      )}
    </div>
  );
}

export function ResultsList({
  results,
  statuses,
  searching,
  error,
  interpreted,
  selected,
  onSelect,
  level,
  onEverything,
  verdicts,
  where,
  note,
}: {
  results: CatalogueSearchResult[] | null;
  /** What each source answered (LS4); null when the search failed. */
  statuses: CatalogueSourceStatus[] | null;
  searching: boolean;
  error: DisplayFailure | null;
  interpreted: "search" | "repo";
  selected: Selection | null;
  onSelect: (result: CatalogueSearchResult) => void;
  /** The engine filter in effect; "" is everything. */
  level: LevelFilter;
  onEverything: () => void;
  /** The Library's verdicts on the rows' facts, by fact id; null until known. */
  verdicts: Map<string, ModelEligibility> | null;
  where: string;
  /** Why rows carry no dot, when they do not. */
  note: string | null;
}) {
  const rows = useMemo(() => {
    const judged = (results ?? []).map((result, index) => ({
      result,
      index,
      answer: verdicts
        ? bestAnswer((result.facts ?? []).map((f) => verdicts.get(f.id)))
        : undefined,
    }));
    if (verdicts === null) return judged;
    // Green, amber, red; the hub's own order within each. A row the
    // Library said nothing about goes last rather than being guessed at.
    const rank = (a: ModelEligibility | undefined) => (a ? LEVEL_RANK[a.level] : 3);
    return judged
      .filter((r) => level === "" || r.answer?.level === (level as EligibilityLevel))
      .sort((a, b) => rank(a.answer) - rank(b.answer) || a.index - b.index);
  }, [results, verdicts, level]);
  const hidden = (results?.length ?? 0) - rows.length;
  // Every result says which source it came from (§4.4), in the words the
  // person gave it; a source that failed says why, while the rest stand.
  const labels = new Map((statuses ?? []).map((s) => [s.id, s.label ?? s.id]));
  const problems = (statuses ?? []).filter((s) => s.searched && s.problem);
  return (
    <div className="max-h-[35dvh] shrink-0 overflow-y-auto border-b border-[color:var(--border)] sm:max-h-none sm:min-h-0 sm:border-r sm:border-b-0">
      {interpreted === "repo" && (
        <p
          data-testid="resolved-link"
          className="border-b border-[color:var(--border)] px-4 py-2 text-[0.6875rem] text-[color:var(--muted)]"
        >
          That link points at one model, and this is it.
        </p>
      )}
      {error && (
        <p
          className="status-error m-3 rounded-[var(--radius)] border px-3 py-2 text-sm"
          role="alert"
        >
          {error && <LibraryFailure error={error} />}
        </p>
      )}
      {results === null && !error && (
        <p role="status" className="px-4 py-3 text-sm text-[color:var(--muted)]">
          Searching…
        </p>
      )}
      {results !== null && rows.length > 0 && (
        <p
          data-testid="result-count"
          aria-live="polite"
          className="font-ui border-b border-[color:var(--border)] px-4 py-1.5 text-[0.6875rem] text-[color:var(--muted)]"
        >
          {rows.length} {rows.length === 1 ? "result" : "results"}
        </p>
      )}
      {note && (
        <p
          data-testid="filter-note"
          className="border-b border-[color:var(--border)] px-4 py-2 text-[0.6875rem] text-[color:var(--muted)]"
        >
          {note}
        </p>
      )}
      {problems.map((s) => (
        <p
          key={s.id}
          data-testid="source-problem"
          className="text-status-warn border-b border-[color:var(--border)] px-4 py-2 text-[0.6875rem]"
        >
          {s.label ?? s.id}: {s.problem}
        </p>
      ))}
      {results !== null && rows.length === 0 && !error && (
        <div className="px-4 py-3 text-sm text-[color:var(--muted)]" data-testid="no-results">
          {/* A filter is often the reason: say which, and undo it in one click. */}
          {level ? (
            <p>
              {results.length === 0 ? "Nothing matched" : `None of ${results.length} matches`}{" "}
              {level === "works_here"
                ? `works on ${where} now.`
                : `works on ${where} with another engine.`}{" "}
              <button type="button" onClick={onEverything} className="underline">
                Show everything
              </button>
            </p>
          ) : (
            <p>Nothing matched.</p>
          )}
          <p className="mt-1">A publisher name often works better than a description.</p>
        </div>
      )}
      <ul className={searching ? "opacity-60 transition-opacity" : undefined}>
        {rows.map(({ result, answer }) => (
          <li key={rowKey(result)} className="relative" data-testid="result-row">
            {answer && (
              <span className="absolute top-2 right-3 z-10">
                <EligibilityDot answer={answer} where={where} short guessNote={ROW_GUESS} />
              </span>
            )}
            <button
              type="button"
              onClick={() => onSelect(result)}
              aria-current={sameSelection(selectionOf(result), selected) ? "true" : undefined}
              className={`w-full border-b border-[color:var(--border)] px-4 py-2.5 text-left transition-colors hover:bg-[color:var(--panel-hover)] ${
                sameSelection(selectionOf(result), selected) ? "bg-[color:var(--panel-soft)]" : ""
              }`}
            >
              <p
                className={`font-ui truncate text-sm font-semibold ${answer ? "pr-24" : ""}`}
                title={result.repo}
              >
                {result.name ?? result.repo}
              </p>
              <p className="truncate text-[0.6875rem] text-[color:var(--muted)]">
                {result.supported ? (
                  <span data-testid="result-source">
                    {engineName(result.engine)}&rsquo;s list · {result.owner}
                  </span>
                ) : (
                  <>
                    {result.owner}
                    {result.source && labels.has(result.source) && (
                      <span data-testid="result-source"> · {labels.get(result.source)}</span>
                    )}
                  </>
                )}
                {result.gated && result.gated !== "open" && (
                  <span className="text-status-warn"> · gated</span>
                )}
              </p>
              {result.supported && (
                <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.6875rem] text-[color:var(--muted)] tabular-nums">
                  {result.supported.sizeBytes != null && (
                    <span>{formatBytes(result.supported.sizeBytes)} to download</span>
                  )}
                  {result.supported.recommended && (
                    <span className="text-status-success">recommended</span>
                  )}
                  {result.supported.experimental && (
                    <span className="text-status-warn">experimental</span>
                  )}
                </p>
              )}
              <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.6875rem] text-[color:var(--muted)] tabular-nums">
                {result.downloads != null && (
                  <span>{compactCount(result.downloads)} downloads</span>
                )}
                {result.likes != null && <span>{compactCount(result.likes)} likes</span>}
                {/* "recently updated" was an order with no dates on it. */}
                {relativeAge(result.lastModified) && (
                  <span data-testid="result-age">updated {relativeAge(result.lastModified)}</span>
                )}
                {(result.formats ?? []).map((f) => (
                  <span key={f} className="font-mono-ui uppercase">
                    {f === "safetensors" ? "ST" : f}
                  </span>
                ))}
              </p>
            </button>
          </li>
        ))}
      </ul>
      {hidden > 0 && rows.length > 0 && (
        <p
          data-testid="filter-hidden"
          className="px-4 py-2 text-[0.6875rem] text-[color:var(--muted)]"
        >
          {hidden} more {hidden === 1 ? "match" : "matches"} hidden by &ldquo;
          {FILTER_LABEL[level]}&rdquo;.{" "}
          <button type="button" onClick={onEverything} className="underline">
            Show everything
          </button>
        </p>
      )}
    </div>
  );
}

export function EmptyDetail({
  budget,
  hardware,
  engines,
  where: machine,
  contextLength,
  busy,
  inFlight,
  error,
  onDownload,
  onDownloadAndRun,
  onOpenRepo,
}: {
  budget: NodeBudget | null;
  hardware: HostHardware | null;
  engines: EngineDescriptor[] | null;
  where: string;
  contextLength: number;
  busy: string | null;
  inFlight: Set<string>;
  error: DisplayFailure | null;
  onDownload: (model: StarterModel) => void;
  onDownloadAndRun?: (model: StarterModel) => void;
  onOpenRepo: (repo: string) => void;
}) {
  const where = labelOf(budget?.node) ?? "this host";
  return (
    <div className="max-w-4xl space-y-4 text-sm text-[color:var(--muted)]">
      <StarterSetPanel
        budget={budget}
        engines={engines}
        where={machine}
        contextLength={contextLength}
        busy={busy}
        inFlight={inFlight}
        error={error}
        onDownload={onDownload}
        onDownloadAndRun={onDownloadAndRun}
        onOpenRepo={onOpenRepo}
      />
      {/* Not a chat model, so not in the starter set: the files an app that searches a
          person's own documents needs (MR3). Opens the repo in place. */}
      <SearchModelsShelf onOpenRepo={onOpenRepo} />
      <p>Or pick a model on the left to see what it ships and which version fits here.</p>
      {budget && !budget.gpu && (
        <div className="status-warn rounded-[var(--radius)] border px-3 py-2">
          <p className="mb-1 font-semibold">No GPU on {where}</p>
          <p>
            Verdicts use host memory alone, because models launched here run on this machine. If the
            GPU is on another machine, choose it in the machine picker above.
          </p>
        </div>
      )}
      {budget?.unifiedMemory && (
        <div className="status-warn rounded-[var(--radius)] border px-3 py-2">
          <p className="mb-1 font-semibold">Apple silicon: one memory pool</p>
          <p>
            Scored as {formatMemory(budget.vramBytes)} of GPU memory. There is nothing to offload
            to, so no version is split between the two.
          </p>
        </div>
      )}
      <More label="how Discover works" testId="discover-how">
        <div className="space-y-2">
          <p>
            One repository usually holds many versions of a model at different precisions. Here they
            are grouped into models you can launch and checked for fit.
          </p>
          <p>
            Downloads go to the first of your model directories under their upstream filenames.
            Nothing is renamed or cached: delete Eugene and every model is still there.
          </p>
        </div>
      </More>
      {/* The library's warnings are about the host the LIBRARY runs on.
          Shown only when its reading is the one in use -- otherwise a
          worker would read "nvidia-smi is not on PATH" about a NAS. */}
      {!budget && hardware && (hardware.warnings ?? []).length > 0 && (
        <div className="status-warn rounded-[var(--radius)] border px-3 py-2">
          <p className="mb-1 font-semibold">
            About the hardware readings, from {hardware.hostname}
          </p>
          <ul className="list-disc space-y-0.5 pl-4">
            {(hardware.warnings ?? []).map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
