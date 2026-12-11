"use client";

import { Suspense } from "react";

import { AddPreparedModel } from "@/components/AddPreparedModel";
import { AppShell } from "@/components/AppShell";
import { DownloadsPanel } from "@/components/DownloadsPanel";
import { LibraryFailure } from "@/components/LibraryFailure";
import { NodePicker } from "@/components/NodePicker";
import { OtherOllama } from "@/components/OllamaKeep";
import { adaptersOf } from "@/components/LanguageAdapters";

import { ModelDetail } from "./ModelDetail";
import { EmptyDetail, ModelList, ScanBanner } from "./ModelList";
import { buttonClass, relativeAge } from "./shared";
import { useLibraryState } from "./useLibraryState";

/**
 * The model library — what the operator owns, as found on disk.
 *
 * Two components, joined here:
 *   library  GET /v1/models  → what each model *is*
 *   agent GET /v1/engines → what each engine can *load*
 *
 * That join is the reason a safetensors model shows a disabled Launch
 * button naming the missing engine rather than one that fails: llama.cpp
 * reads GGUF only, so until the vLLM adapter lands there is nothing on
 * this host that can serve one.
 *
 * The page is deliberately honest about absence. A model whose file has
 * gone still appears, because the profiles saved against it are the one
 * thing here that cannot be recovered by looking at the disk again. And
 * what the scan passed over is a first-class panel, not a debug log —
 * "why isn't my model showing up" is the question this page exists to
 * answer, and the answer lives in `skipped[]`.
 */

export default function LibraryPage() {
  // `useSearchParams` suspends during prerender, so the boundary is
  // required rather than decorative. The fallback is the page frame
  // without a selection, which is what an operator arriving without a
  // `?model=` sees anyway.
  return (
    <Suspense fallback={null}>
      <LibraryPageInner />
    </Suspense>
  );
}

function LibraryPageInner() {
  const {
    models,
    loadingMoreModels,
    lastScanAt,
    scan,
    scanning,
    engines,
    enginesError,
    eligibility,
    eligibilityError,
    runtimes,
    picker,
    target,
    selected,
    setSelected,
    moved,
    setMoved,
    adding,
    setAdding,
    error,
    busy,
    downloads,
    reloadDownloads,
    activeDownloads,
    loadModels,
    loadRuntimes,
    startScan,
    cancelScan,
    current,
  } = useLibraryState();

  return (
    <AppShell
      controls={
        <>
          <NodePicker nodes={picker.nodes} selected={picker.selected} onSelect={picker.select} />
          {lastScanAt && (
            <span className="text-sm text-[color:var(--muted)]">
              scanned {relativeAge(lastScanAt)}
            </span>
          )}
          <button
            type="button"
            onClick={() => setAdding(true)}
            className={buttonClass}
            title="A model an engine prepared for itself, such as one made by Strata's setup."
          >
            add prepared model
          </button>
          {scanning ? (
            <button type="button" onClick={() => void cancelScan()} className={buttonClass}>
              cancel scan
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void startScan(false)}
                disabled={busy}
                className={buttonClass}
                title="Files whose size and timestamp are unchanged keep their metadata and are not reopened."
              >
                scan
              </button>
              <button
                type="button"
                onClick={() => void startScan(true)}
                disabled={busy}
                className={buttonClass}
                title="Re-read every model's metadata, ignoring the cache. Slower; for when the reader has changed rather than the files."
              >
                full rescan
              </button>
            </>
          )}
        </>
      }
    >
      <main className="flex min-h-0 flex-1 flex-col">
        {error && (
          <p
            className="status-error mx-4 mt-3 rounded-[var(--radius)] border px-3 py-2 text-sm"
            role="alert"
          >
            {error && <LibraryFailure error={error} />}
          </p>
        )}

        <ScanBanner scan={scan} />

        {loadingMoreModels && (
          <p role="status" className="px-4 py-2 text-sm text-[color:var(--muted)]">
            Loading more models…
          </p>
        )}

        {downloads.length > 0 && (
          <div className="max-h-[30vh] overflow-y-auto border-b border-[color:var(--border)] bg-[color:var(--panel-soft)] px-4 py-2">
            <p className="font-ui mb-1.5 text-[0.6875rem] font-semibold text-[color:var(--muted)]">
              {activeDownloads > 0
                ? `${activeDownloads} download${activeDownloads === 1 ? "" : "s"} in flight`
                : "recent downloads"}
            </p>
            <DownloadsPanel
              downloads={downloads}
              onChanged={reloadDownloads}
              node={picker.selected}
              nodes={picker.nodes}
            />
          </div>
        )}

        <OtherOllama onChanged={() => void loadModels()} />
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:grid sm:grid-cols-[minmax(220px,320px)_minmax(0,1fr)] sm:overflow-hidden">
          <ModelList
            models={models}
            selected={selected}
            onSelect={(id) => {
              setAdding(false);
              setMoved(null);
              setSelected(id);
            }}
            eligibility={eligibility}
            runtimes={runtimes}
          />
          <div className="min-w-0 shrink-0 px-4 py-4 sm:min-h-0 sm:overflow-y-auto sm:px-5">
            {adding ? (
              <AddPreparedModel
                engines={engines}
                target={target}
                models={models ?? []}
                eligibility={eligibility}
                where={picker.selected?.label ?? "this machine"}
                onClose={() => setAdding(false)}
                onAdded={(model) => {
                  setAdding(false);
                  setSelected(model.id);
                  void loadModels();
                }}
              />
            ) : current ? (
              <ModelDetail
                key={current.id}
                moved={moved?.model.id === current.id ? moved : null}
                model={current}
                adapters={adaptersOf(current, models ?? [])}
                engines={engines}
                enginesError={enginesError}
                eligibilityError={eligibilityError}
                verdicts={eligibility?.get(current.id)?.engines ?? null}
                level={eligibility?.get(current.id)?.level ?? null}
                node={picker.selected}
                nodes={picker.nodes}
                runtimes={runtimes}
                onChanged={() => void loadModels()}
                onRelocated={(done) => {
                  setMoved(done);
                  setSelected(done.model.id);
                  void loadModels();
                }}
                onRuntimesChanged={() => void loadRuntimes()}
                onDeleted={() => {
                  setSelected(null);
                  void loadModels();
                  void loadRuntimes();
                }}
              />
            ) : (
              <EmptyDetail models={models} scan={scan} />
            )}
          </div>
        </div>
      </main>
    </AppShell>
  );
}
