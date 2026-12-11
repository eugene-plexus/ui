"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { isTextAdapter } from "@/components/ImageParts";
import { SearchModelsShelf } from "@/components/SearchModelsShelf";
import { type ModelEligibility, LEVEL_CLASS, LEVEL_SHORT, LEVEL_WORDS } from "@/lib/eligibility";
import { engineName as engineLabel } from "@/lib/issues";
import { runningModel } from "@/lib/runningModel";
import { isSearchFile, kindOfFile, kindWords } from "@/lib/searchModels";
import { formatBytesShort } from "@/lib/tasks";
import type { LibraryModel, Runtime, Scan, SkippedPath, SkipReason } from "@/lib/types";

import { SKIP_REASON_LABEL } from "./shared";

export function ScanBanner({ scan }: { scan: Scan | null }) {
  if (!scan || scan.state === "idle") return null;

  if (scan.state === "scanning") {
    return (
      <div className="border-b border-[color:var(--border)] bg-[color:var(--panel-soft)] px-4 py-2 text-sm">
        <div className="flex items-center justify-between gap-4">
          <span>
            scanning — {scan.modelsFound ?? 0} models from {scan.filesScanned ?? 0} files
          </span>
          {/* The path being read right now. The difference between a
              scan that is working and one wedged on a network share. */}
          {scan.currentPath && (
            <span className="truncate font-mono text-[color:var(--muted)]" title={scan.currentPath}>
              {scan.currentPath}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (scan.state === "failed") {
    return (
      <p
        className="status-error mx-4 mt-3 rounded-[var(--radius)] border px-3 py-2 text-sm"
        role="alert"
      >
        {scan.error ?? "the scan failed"}
      </p>
    );
  }

  const badRoots = (scan.roots ?? []).filter(
    (r) => r.status === "missing" || r.status === "unreadable",
  );
  if (badRoots.length === 0) return null;

  // A configured directory that cannot be read is the operator asking
  // for something that is not working — an unplugged drive, a dead
  // share, a typo. `missing` and `unreadable` stay distinct because they
  // need different advice.
  return (
    <div className="status-warn mx-4 mt-3 rounded-[var(--radius)] border px-3 py-2 text-sm">
      {badRoots.map((r) => (
        <p key={r.path} className="truncate">
          <span className="font-mono">{r.path}</span> — {r.status}
          {r.error ? `: ${r.error}` : ""}
        </p>
      ))}
    </div>
  );
}

/**
 * How many models a list holds before it offers a filter. A handful can be
 * read at a glance, and a box above three rows is furniture; past that the
 * list is scanned for a name, which is what the box is for.
 */
const FILTER_THRESHOLD = 5;

/** Whether a model matches a lowercased filter: on the words the row
 * shows (name, format, quantization) and on its path, because the folder
 * is often how someone remembers where a model came from. */
function matchesFilter(model: LibraryModel, needle: string): boolean {
  return [model.name, model.displayName, model.path, model.format, model.gguf?.quantization].some(
    (field) => typeof field === "string" && field.toLowerCase().includes(needle),
  );
}

export function ModelList({
  models,
  selected,
  onSelect,
  eligibility,
  runtimes,
}: {
  models: LibraryModel[] | null;
  selected: string | null;
  onSelect: (id: string) => void;
  /** The Library's level per model (LS1); null while unknown. */
  eligibility: Map<string, ModelEligibility> | null;
  /** The picked node's runtimes, so a running model is visible without
   * clicking it -- the list is where someone scanning for "which of
   * these is up" looks first. */
  runtimes: Runtime[];
}) {
  const [query, setQuery] = useState("");
  const filterRef = useRef<HTMLInputElement | null>(null);
  const all = models ?? [];
  const needle = query.trim().toLowerCase();
  const shown = needle ? all.filter((m) => matchesFilter(m, needle)) : all;
  // Row 61: how many of the Library's adapters fit each model.
  const adapterCounts = new Map<string, number>();
  for (const item of all) {
    if (!isTextAdapter(item)) continue;
    for (const base of item.lora?.baseModelIds ?? []) {
      adapterCounts.set(base, (adapterCounts.get(base) ?? 0) + 1);
    }
  }
  // Kept while a filter is typed even if the list shrinks under the
  // threshold (a model forgotten mid-filter), so the box never vanishes
  // with text still in it and the list still narrowed.
  const offerFilter = all.length > FILTER_THRESHOLD || query !== "";

  // Clearing returns focus to the box, so the next thing typed filters
  // again rather than landing on whatever the button left behind.
  function clearFilter() {
    setQuery("");
    filterRef.current?.focus();
  }

  return (
    <aside
      data-testid="model-list"
      className="max-h-[35dvh] shrink-0 overflow-y-auto border-b border-[color:var(--border)] sm:max-h-none sm:min-h-0 sm:border-r"
    >
      {offerFilter && (
        <div className="sticky top-0 z-10 border-b border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2">
          <input
            ref={filterRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query !== "") {
                e.preventDefault();
                setQuery("");
              }
            }}
            placeholder="Filter by name or folder"
            aria-label="Filter models"
            spellCheck={false}
            className="font-ui w-full rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel)] px-3 py-1.5 text-sm outline-none focus:border-[color:var(--border-hover)]"
          />
        </div>
      )}
      {all.length > 0 && (
        <p
          data-testid="model-filter-count"
          aria-live="polite"
          className="font-ui px-4 py-1 text-[0.6875rem] text-[color:var(--muted)]"
        >
          {needle
            ? `${shown.length} of ${all.length} ${all.length === 1 ? "model" : "models"}`
            : `${all.length} ${all.length === 1 ? "model" : "models"}`}
        </p>
      )}
      {models == null && (
        <p role="status" className="px-4 py-3 text-sm text-[color:var(--muted)]">
          Loading…
        </p>
      )}
      {models?.length === 0 && (
        <p className="px-4 py-3 text-sm leading-relaxed text-[color:var(--muted)]">
          Nothing found yet. Add the folder your models are in on the{" "}
          {/* The page that holds the folders. It said "the Config page",
              and the bare `/config` that pointed to selects nothing. */}
          <Link href="/library/folders?sel=library" className="underline">
            Library folders
          </Link>{" "}
          page, or find one to download in{" "}
          <Link href="/discover" className="underline">
            Discover
          </Link>
          .
        </p>
      )}
      {needle && all.length > 0 && shown.length === 0 && (
        <div className="px-4 py-3 text-sm text-[color:var(--muted)]">
          <p className="[overflow-wrap:anywhere]">No models match &ldquo;{query.trim()}&rdquo;.</p>
          <button
            type="button"
            onClick={clearFilter}
            className="font-ui mt-1 text-sm underline hover:text-[color:var(--foreground)]"
          >
            Clear filter
          </button>
        </div>
      )}
      {shown.map((m) => {
        const level = eligibility?.get(m.id)?.level;
        const live = runningModel(m, runtimes);
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onSelect(m.id)}
            // The tint alone says which is open only to someone who can
            // see it; `aria-current` says it to a screen reader too.
            aria-current={selected === m.id ? "true" : undefined}
            className={`block w-full border-b border-[color:var(--border)] px-4 py-2 text-left transition-colors hover:bg-[color:var(--panel-hover)] ${
              selected === m.id ? "bg-[color:var(--panel-soft)]" : ""
            }`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-sm" title={m.name}>
                {m.name}
              </span>
              {live && !live.stopped && (
                <span
                  data-testid="model-list-running"
                  title={`Running on the machine in the picker as ${live.runtime}.`}
                  className="status-success badge shrink-0 rounded px-1 text-[0.5625rem] tracking-wider uppercase"
                >
                  {live.live ? "running" : "starting"}
                </span>
              )}
              {m.status !== "present" && (
                <span className="status-warn badge shrink-0 rounded px-1 text-[0.5625rem] tracking-wider uppercase">
                  {m.status}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.625rem] text-[color:var(--muted)]">
              <span className="font-mono">{m.format}</span>
              {m.ollama && (
                <span data-testid="model-list-ollama" title="Read from Ollama's model store.">
                  Ollama
                </span>
              )}
              {m.prepared && <span>for {engineLabel(m.prepared.engine)}</span>}
              {m.gguf?.quantization && <span className="font-mono">{m.gguf.quantization}</span>}
              {m.sizeLabel && <span>{m.sizeLabel}</span>}
              {m.sizeBytes != null && (
                <span title={`${m.sizeBytes.toLocaleString()} bytes`}>
                  {formatBytesShort(m.sizeBytes)}
                </span>
              )}
              {isSearchFile(m.capabilities) && (
                <span
                  data-testid="model-list-kind"
                  title={
                    m.capabilities?.rerank
                      ? "A reranker: apps use it to put the best matches first."
                      : "An embedding model: apps use it to find text by meaning."
                  }
                >
                  {kindWords(kindOfFile(m.capabilities))}
                </span>
              )}
              {m.capabilities?.vision && <span>vision</span>}
              {(m.profileCount ?? 0) > 0 && (
                <span title="saved launch profiles">
                  {m.profileCount} profile{m.profileCount === 1 ? "" : "s"}
                </span>
              )}
              {(adapterCounts.get(m.id) ?? 0) > 0 && (
                <span
                  data-testid="model-list-adapters"
                  title="LoRA adapters in the Library that fit this model"
                >
                  {adapterCounts.get(m.id)} adapter{adapterCounts.get(m.id) === 1 ? "" : "s"}
                </span>
              )}
              {level && (
                <span
                  data-testid="model-list-level"
                  title={LEVEL_WORDS[level]}
                  className={`${LEVEL_CLASS[level]} inline-flex items-center gap-1 px-1`}
                >
                  <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-current" />
                  {LEVEL_SHORT[level]}
                </span>
              )}
            </div>
          </button>
        );
      })}
    </aside>
  );
}

export function EmptyDetail({
  models,
  scan,
}: {
  models: LibraryModel[] | null;
  scan: Scan | null;
}) {
  const skipped = scan?.skipped ?? [];
  return (
    <div className="space-y-4 text-sm text-[color:var(--muted)]">
      {models && models.length > 0 && <p>Select a model.</p>}
      <SearchModelsShelf models={models} />
      {skipped.length > 0 && <SkippedPanel scan={scan!} />}
    </div>
  );
}

/**
 * What the scan saw and deliberately did not treat as a model.
 *
 * A first-class panel rather than a debug log. Every entry here is a
 * file somebody can see in Explorer and cannot see in this list, and a
 * scanner that silently drops what it did not understand is
 * indistinguishable from a broken one.
 */
function SkippedPanel({ scan }: { scan: Scan }) {
  const [open, setOpen] = useState(false);
  const skipped = scan.skipped;
  const grouped = useMemo(() => {
    const out = new Map<SkipReason, SkippedPath[]>();
    for (const item of skipped ?? []) {
      const list = out.get(item.reason) ?? [];
      list.push(item);
      out.set(item.reason, list);
    }
    return [...out.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [skipped]);

  return (
    <section className="mt-4">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="font-ui text-sm text-[color:var(--muted)] underline hover:text-[color:var(--foreground)]"
      >
        {open ? "hide" : "show"} {skipped?.length ?? 0} skipped{" "}
        {(skipped?.length ?? 0) === 1 ? "path" : "paths"}
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-3">
          <p className="leading-relaxed">
            Files the scan skipped, with the reason. If a model you expected is missing, look here.
          </p>
          {grouped.map(([reason, items]) => (
            <div key={reason}>
              <p className="text-[color:var(--foreground)]">
                {SKIP_REASON_LABEL[reason]} ({items.length})
              </p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {items.slice(0, 12).map((s) => (
                  <li
                    key={s.path}
                    className="truncate font-mono text-[0.625rem]"
                    title={s.detail ?? ""}
                  >
                    {s.path}
                  </li>
                ))}
                {items.length > 12 && (
                  <li className="text-[0.625rem]">… and {items.length - 12} more</li>
                )}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
