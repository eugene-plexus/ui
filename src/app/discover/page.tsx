"use client";

import { Suspense } from "react";

import { AppShell } from "@/components/AppShell";
import { DownloadsPanel } from "@/components/DownloadsPanel";
import { ModelDownloadAction } from "@/components/ModelDownloadAction";
import { NodePicker } from "@/components/NodePicker";
import type { CatalogueSort } from "@/lib/types";

import { RepoDetail } from "./RepoDetail";
import { ContextControl, EmptyDetail, HardwareSummary, ResultsList } from "./ResultsList";
import {
  FILTER_LABEL,
  KIND_LABEL,
  selectClass,
  selectionKey,
  selectionOf,
  SORT_LABEL,
  type KindFilter,
  type LevelFilter,
} from "./shared";
import { useDiscoverState } from "./useDiscoverState";

/**
 * Discovery — find a model, be told which version of it this machine can
 * run, and fetch it.
 *
 * **Guidance and discovery are one screen, deliberately.** The moment
 * someone is choosing between `Q3_K_S` and `Q2_K_M` is the moment they
 * need to be told which one their box can hold, so the candidate list
 * carries fit verdicts rather than linking to them. The context control
 * in the header is the other half of that: watching the recommendation
 * walk down the list as you drag context from 8k to 128k *is* the
 * guidance.
 *
 * **With nothing typed, this is not a search result.** It is the
 * starter set (§6.3): a handful of models, one per size class, with the
 * one this machine should take named and a Download button on it. The
 * screen used to open on "whatever the hub sorted to the top today",
 * which for a person with no candidate in mind is four hundred thousand
 * rows deep — and the starter panel answers with the hub down, because
 * nothing behind it is an upstream call.
 *
 * **A pasted link is a lookup, not a query.** The commonest way someone
 * arrives with a model in mind is that a friend sent them a URL, and
 * putting that URL through a full-text index returns nothing. The
 * library parses it and hands back one repo, which this screen selects
 * outright rather than making them click the only row.
 *
 * Two calls, and the split is forced by upstream rather than chosen.
 * Search returns repos with filenames and no sizes, so a fit verdict per
 * search row would cost one extra call per row — fifty requests for one
 * keystroke against a budget of 500 per five minutes. Sizes, candidates
 * and guidance therefore live on the detail call, which is also why the
 * search box is debounced.
 */

export default function DiscoverPage() {
  // `useSearchParams` suspends during prerender, so the boundary is
  // required rather than decorative — the library page's own pattern.
  return (
    <Suspense fallback={null}>
      <DiscoverPageInner />
    </Suspense>
  );
}

function DiscoverPageInner() {
  const {
    searchParams,
    query,
    setQuery,
    level,
    setChosenLevel,
    sort,
    setSort,
    kind,
    setKind,
    results,
    statuses,
    searching,
    searchError,
    selection,
    chooseSelection,
    planned,
    contextLength,
    setContextLength,
    interpreted,
    starterBusy,
    starterError,
    hardware,
    nodes,
    selected,
    select,
    budget,
    engines,
    enginesError,
    where,
    lists,
    downloads,
    reloadDownloads,
    active,
    inFlightFiles,
    showDownloads,
    setShowDownloads,
    rowVerdicts,
    eligibilityError,
    downloadStarter,
    downloadAndRunStarter,
  } = useDiscoverState();

  return (
    <AppShell
      controls={
        <>
          <NodePicker nodes={nodes} selected={selected} onSelect={select} />
          <HardwareSummary budget={budget} hardware={hardware} />
        </>
      }
    >
      <main className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--border)] bg-[color:var(--panel-soft)] px-4 py-2">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search models, or paste a link to one"
            className="font-ui min-w-[220px] flex-1 rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel)] px-3 py-1.5 text-sm outline-none focus:border-[color:var(--border-hover)]"
            aria-label="Search the model catalogue"
          />
          <select
            value={level}
            onChange={(event) => setChosenLevel(event.target.value as LevelFilter)}
            className={selectClass}
            aria-label={`Which models, for ${where}`}
            title={`By which engines can run them on ${where}`}
          >
            {(["works_here", "other_engine", ""] as LevelFilter[]).map((value) => (
              <option key={value} value={value}>
                {FILTER_LABEL[value]}
              </option>
            ))}
          </select>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as KindFilter)}
            className={selectClass}
            aria-label="Which kind of model"
          >
            {(Object.keys(KIND_LABEL) as KindFilter[]).map((value) => (
              <option key={value} value={value}>
                {KIND_LABEL[value]}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as CatalogueSort)}
            className={selectClass}
            aria-label="Sort order"
          >
            {(Object.keys(SORT_LABEL) as CatalogueSort[]).map((value) => (
              <option key={value} value={value}>
                {SORT_LABEL[value]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:grid sm:grid-cols-[minmax(260px,340px)_1fr] sm:overflow-hidden">
          <ResultsList
            results={results}
            statuses={statuses}
            searching={searching}
            error={searchError}
            interpreted={interpreted}
            selected={selection}
            onSelect={(result) => chooseSelection(selectionOf(result))}
            level={level}
            onEverything={() => setChosenLevel("")}
            verdicts={rowVerdicts}
            where={where}
            note={
              enginesError
                ? `Could not ask ${where} which engines it has (${enginesError}), so nothing is filtered.`
                : eligibilityError
                  ? `Could not ask the Library which of these run on ${where} (${eligibilityError}), so no dots are shown.`
                  : null
            }
          />

          <div className="px-5 py-4 sm:min-h-0 sm:overflow-y-auto">
            <ContextControl value={contextLength} planned={planned} onChange={setContextLength} />
            {downloads
              .filter((d) => d.id === searchParams.get("download") && d.repo === selection?.repo)
              .map((d) => (
                <section
                  key={d.id}
                  aria-label="Selected download"
                  className="mb-4 rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel)] p-4"
                >
                  <h2 className="mb-2 font-semibold">Continue with {d.files[0]?.path ?? d.repo}</h2>
                  <ModelDownloadAction
                    spec={{
                      repo: d.repo,
                      file: d.files[0]?.path ?? "",
                      files: d.files.map((f) => f.path),
                      source: d.source,
                      revision: d.revision,
                      label: d.repo,
                    }}
                    downloads={[d]}
                    node={selected}
                    nodes={nodes}
                    busy={false}
                    downloadLabel="Download only"
                    onDownload={() => undefined}
                    onChanged={reloadDownloads}
                  />
                </section>
              ))}
            {selection ? (
              <RepoDetail
                key={selectionKey(selection)}
                repo={selection.repo}
                source={selection.source}
                listed={selection.listed}
                lists={lists ?? []}
                contextLength={contextLength}
                budget={budget}
                engines={engines}
                node={selected}
                nodes={nodes}
                where={where}
                downloads={downloads}
                onDownloadStarted={() => {
                  reloadDownloads();
                }}
              />
            ) : (
              <EmptyDetail
                budget={budget}
                hardware={hardware}
                engines={engines}
                where={where}
                contextLength={contextLength}
                busy={starterBusy}
                inFlight={inFlightFiles}
                error={starterError}
                onDownload={downloadStarter}
                onDownloadAndRun={selected ? downloadAndRunStarter : undefined}
                onOpenRepo={(repo) => chooseSelection({ repo, source: null, listed: null })}
              />
            )}
          </div>
        </div>

        <section
          id="downloads"
          className="border-t border-[color:var(--border)] bg-[color:var(--panel)]"
        >
          <button
            type="button"
            onClick={() => setShowDownloads((v) => !v)}
            className="font-ui flex w-full items-center justify-between px-4 py-2 text-sm"
            aria-expanded={showDownloads}
          >
            <span className="font-semibold">
              Downloads
              {downloads.length > 0 && (
                <span className="ml-2 font-normal text-[color:var(--muted)]">
                  {active > 0 ? `${active} in flight` : `${downloads.length} recorded`}
                </span>
              )}
            </span>
            <span className="text-[color:var(--muted)]">{showDownloads ? "▾" : "▸"}</span>
          </button>
          {showDownloads && (
            <div className="max-h-[38vh] overflow-y-auto px-4 pb-3">
              <DownloadsPanel
                downloads={downloads}
                onChanged={reloadDownloads}
                node={selected}
                nodes={nodes}
                emptyHint={
                  <>
                    Nothing downloading. Files land in the first of your configured model
                    directories, under their own upstream names — nothing is renamed or hidden in a
                    cache.
                  </>
                }
              />
            </div>
          )}
        </section>
      </main>
    </AppShell>
  );
}
