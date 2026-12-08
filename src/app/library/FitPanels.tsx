"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { FitBreakdown, formatMemory } from "@/components/FitBadge";
import { LibraryFailure } from "@/components/LibraryFailure";
import { PlannedContextNote } from "@/components/PlannedContextNote";
import { RunButton } from "@/components/RunButton";
import { ApiError, api, displayFailure, type DisplayFailure } from "@/lib/api";
import {
  type EngineFit,
  type EngineFitModel,
  ENGINE_FIT_CLASS,
  ENGINE_FIT_WORD,
} from "@/lib/eligibility";
import { expertsContextSentence, placementSentence } from "@/lib/fitWords";
import { engineName as engineLabel } from "@/lib/issues";
import { type NodeBudget, type TargetNode, fitQuery, shareFitQuery } from "@/lib/nodeBudget";
import { labelOf } from "@/lib/nodeLabels";
import { describeRunning, type RunningModel } from "@/lib/runningModel";
import { contextLabel } from "@/lib/starter";
import type { LibraryModel, ModelFit } from "@/lib/types";

import { buttonClass, primaryAction } from "./shared";

/** A model read from Ollama's store: its source, its other names, and the
 * one thing that may stop it loading (CX9). */
export function OllamaNote({
  ollama,
  name,
}: {
  ollama: NonNullable<LibraryModel["ollama"]>;
  name: string;
}) {
  const others = ollama.tags.filter((tag) => tag !== name);
  return (
    <div data-testid="ollama-note" className="space-y-1 text-sm">
      <p>
        <span className="badge rounded border border-[color:var(--border)] px-1 text-[0.5625rem] tracking-wider uppercase">
          Ollama
        </span>
        {others.length > 0 && (
          <span className="ml-2 text-[0.6875rem] text-[color:var(--muted)]">
            also: {others.join(", ")}
          </span>
        )}
      </p>
      {ollama.needsMigration && (
        <p className="status-warn rounded-[var(--radius)] border px-3 py-2">
          May not load in llama.cpp until Ollama has updated it.
        </p>
      )}
    </div>
  );
}

/**
 * It is already running — so say that, and offer what a person actually
 * wants next.
 *
 * Reported 2026-09-17: a model serving on `Amish_Station` showed a
 * full-size **Run** button and no sign it was up. The primary actions
 * here are *use it* and *stop it*; starting a second copy on the same
 * card is still reachable and is deliberately not the button the page
 * leads with, because Troy's own read is that two models on one GPU is
 * the exception rather than the norm.
 *
 * **Stop is a confirm-free button on purpose.** It stops an engine
 * process and touches no file — the model is on disk either way, and the
 * runtime's settings survive it — so it is an undo away from itself, and
 * the sentence under it says exactly that.
 */
export function RunningPanel({
  model,
  node,
  running,
  where,
  onChanged,
}: {
  model: LibraryModel;
  node: TargetNode | null;
  running: RunningModel;
  where: string;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<DisplayFailure | null>(null);

  async function stop() {
    if (!node) return;
    setBusy(true);
    setError(null);
    try {
      await api.post<void>(
        node.target,
        `/v1/runtimes/${encodeURIComponent(running.runtime)}/stop`,
        {},
      );
      onChanged();
    } catch (err) {
      setError(displayFailure(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      data-testid="model-running"
      data-status={running.status}
      className={`${running.live ? "status-success" : "status-warn"} rounded-[var(--radius)] border px-3 py-2 text-sm`}
    >
      <p className="font-ui text-sm font-semibold">{describeRunning(running, where)}</p>
      <p className="mt-0.5 opacity-80">
        as <span className="font-mono">{running.runtime}</span>
        {running.driver && (
          <>
            {" "}
            · fronted by <span className="font-mono">{running.driver}</span>
          </>
        )}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {/* Use it, before manage it: someone who has just found their
            model running wants to talk to it. */}
        <Link href="/" className={primaryAction}>
          Use it
        </Link>
        <Link href="/inference" className={buttonClass}>
          Backends
        </Link>
        <button type="button" onClick={() => void stop()} disabled={busy} className={buttonClass}>
          {busy ? "stopping…" : "Stop"}
        </button>
      </div>
      <p className="mt-1 text-[0.6875rem] opacity-80">
        Stopping frees the memory and keeps the file and its saved settings; Run brings it back.
      </p>

      {/* The expert path, kept and demoted. */}
      <details className="mt-2">
        <summary className="cursor-pointer text-[0.6875rem] underline">Run another copy</summary>
        <div className="mt-1.5">
          <RunButton model={model} node={node} size="small" label="Run another copy" />
          <p className="mt-1 text-[0.6875rem] opacity-80">
            Another engine loads the same file, using extra memory. This can serve two requests at
            once if your card has room for both copies.
          </p>
        </div>
      </details>

      {error && (
        <p className="status-error mt-2 rounded-[var(--radius)] border px-2 py-1" role="alert">
          {error && <LibraryFailure error={error} />}
        </p>
      )}
    </div>
  );
}

/**
 * Will this model run here, and at what context?
 *
 * The same arithmetic the discovery screen applies to a download
 * candidate, pointed at something already on the disk — where the scan
 * has already read the real metadata, so this is a calculation rather
 * than an estimate.
 *
 * `maxContextLength` is the more useful half of the answer. It is the
 * number that goes in a profile's context flag, and it is frequently far
 * below what the model declares: a current 27B says it was trained for
 * 262,144 tokens and almost no machine can hold that.
 */
export function FitPanel({
  model,
  running,
  where,
  budget,
  ready,
  engine,
  fitModel,
}: {
  model: LibraryModel;
  /** What the picked node is doing with it. Null means nothing. */
  running: RunningModel | null;
  where: string;
  /** The memory of the node picked in the header. */
  budget: NodeBudget | null;
  /** False until the header's picker has resolved a node. */
  ready: boolean;
  /** The engine this fit is for (LS6): the one Run would pick. */
  engine: string | null;
  /** Its fit model: `spill` (llama.cpp) or `reserved_share` (vLLM). */
  fitModel: EngineFitModel;
}) {
  const [fit, setFit] = useState<ModelFit | null>(null);
  const [error, setError] = useState<DisplayFailure | null>(null);
  const [open, setOpen] = useState(false);

  // Whose memory this is about: the node picked in the header, which is
  // also where Launch goes -- see `nodeBudget.ts`. Handed down rather
  // than read from a second `useTargetNode()`: that copy read the
  // remembered node once, so switching the header picker left this panel
  // scoring the previous machine until another model was selected. It
  // waits for the picker too -- a request with no budget is scored
  // against the library's own host, and could land after the right one.
  useEffect(() => {
    setFit(null);
    setError(null);
    if (!ready) return;
    let cancelled = false;
    void (async () => {
      try {
        const share = fitModel.kind === "reserved_share" ? fitModel.gpuMemoryUtilization : null;
        const params = new URLSearchParams(
          share != null
            ? shareFitQuery(budget, share)
            : fitModel.kind === "image"
              ? // Row 67a: an image engine's fit is about one image, not a context.
                { ...fitQuery(budget), fitModel: "image" }
              : fitQuery(budget),
        ).toString();
        const answer = await api.get<ModelFit>(
          "library",
          `/v1/models/${encodeURIComponent(model.id)}/fit${params ? `?${params}` : ""}`,
        );
        if (!cancelled) setFit(answer);
      } catch (err) {
        if (cancelled || (err instanceof ApiError && err.status === 401)) return;
        setError(displayFailure(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [model.id, budget, ready, fitModel.kind, fitModel.gpuMemoryUtilization]);

  if (error) {
    return (
      <p className="text-sm text-[color:var(--muted)]">
        could not measure fit: {error && <LibraryFailure error={error} />}
      </p>
    );
  }
  if (!fit) return null;

  const verdict = fit.fit.verdict;
  const shares = fitModel.kind === "reserved_share";
  const name = engineLabel(engine);
  // **A resident model has already answered this question, and the
  // arithmetic below cannot see that it has.** A fit is scored against
  // FREE VRAM, and a loaded model's own weights are in the part that is
  // not free -- so the one model this machine has proved it can run is
  // the one the panel called "too large". With a copy up, the prediction
  // is about a SECOND copy, and it is labelled as that rather than
  // dressed up as a verdict on the model.
  const resident = running !== null && !running.stopped;
  // Row 67a: an image model's fit is about one image, not a context.
  const image = fit.fit.model === "image";
  const tone = resident
    ? "status-success"
    : verdict === "fits"
      ? "status-success"
      : verdict === "no"
        ? "status-error"
        : "status-warn";

  return (
    <div
      className={`${tone} rounded-[var(--radius)] border px-3 py-2 text-sm`}
      data-testid="model-fit"
      data-resident={resident ? "true" : "false"}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-ui font-semibold">
          {resident ? (
            running.live ? (
              running.servedContext ? (
                `Running on ${where} now, serving ${contextLabel(running.servedContext)} of conversation`
              ) : (
                `Running on ${where} now — it fits`
              )
            ) : (
              `Starting on ${where}`
            )
          ) : shares ? (
            <>
              {verdict === "fits" && `Fits in ${name}'s share of GPU memory`}
              {verdict === "tight" && `Fits ${name}'s share, but less than it is free now`}
              {verdict === "no" && `Too large for ${name}'s share of GPU memory`}
              {verdict === "unknown" && "Can't tell: no GPU memory to take a share of"}
            </>
          ) : (
            <>
              {verdict === "fits" && "Fits in GPU memory"}
              {verdict === "tight" && "Would fit on an idle GPU"}
              {verdict === "split" &&
                (fit.fit.offload === "experts"
                  ? "Runs with its experts in system memory"
                  : fit.fit.offload === "layers"
                    ? "Needs partial CPU offload"
                    : "Needs system memory as well")}
              {verdict === "no" && "Too large for this machine"}
              {verdict === "unknown" && "Can't tell: a GPU here did not say its memory"}
            </>
          )}
        </p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="font-ui text-[0.6875rem] underline"
          aria-expanded={open}
        >
          {open ? "hide the numbers" : "show the numbers"}
        </button>
      </div>
      {!resident && !image && <PlannedContextNote className="mt-0.5" />}
      {resident && (
        <p className="mt-0.5">
          This machine already holds it, so the memory reading below is what is left{" "}
          <em>with it loaded</em>: the verdict is about a <em>second</em> copy, not this model.
        </p>
      )}
      <p className="mt-0.5">
        {resident && <>A second copy would need </>}
        {formatMemory(fit.fit.requiredBytes)}
        {resident ? " " : " needed "}
        {image || fit.fit.contextLength == null ? (
          <>to make one 1024×1024 image.</>
        ) : (
          <>at {fit.fit.contextLength.toLocaleString()} tokens of context.</>
        )}
        {fit.maxContextLength != null && (
          <>
            {" "}
            {shares
              ? `The largest context ${name}'s share holds is `
              : "The largest context that still fits entirely in GPU memory is "}
            <strong>{fit.maxContextLength.toLocaleString()}</strong> tokens
            {fit.modelContextLength != null && fit.modelContextLength > fit.maxContextLength && (
              <> — this model declares {fit.modelContextLength.toLocaleString()}</>
            )}
            .
          </>
        )}
      </p>
      {/* A3c: what sits where, and the context the experts-in-RAM way
          allows. On a card smaller than the file the sentence above has
          no number at all, and this is the one a profile can take. */}
      {/* What sits where is llama.cpp's way of running a model too large for
          its cards; a share-taking engine moves nothing (LS6). */}
      {!resident && !shares && placementSentence(fit.fit) && (
        <p className="mt-0.5" data-testid="model-fit-placement">
          {placementSentence(fit.fit)}
          {fit.fit.offload === "experts" && expertsContextSentence(fit.maxContextExpertsInRam) && (
            <> {expertsContextSentence(fit.maxContextExpertsInRam)}</>
          )}
        </p>
      )}
      <p className="mt-0.5 opacity-80">
        {name}&rsquo;s estimate
        {budget && (
          <>
            , scored against {labelOf(budget.node) ?? "this host"}
            {budget.gpu ? ` · ${budget.gpu.name}` : " · no GPU"}, where a launch from here runs
            {resident && <> — free memory, which this model is already inside</>}
          </>
        )}
        .
      </p>
      {open && (
        <div className="mt-2">
          <FitBreakdown fit={fit.fit} withPlacement={resident} />
        </div>
      )}
    </div>
  );
}

/**
 * An engine's fit that is not the Library's arithmetic (LS6): its own table
 * (Strata's setup, applied to this node by its agent), or *Fit not
 * estimated* for an engine with no fit model. Never another engine's
 * number in its place (library-sources-and-engines.md §6.1).
 */
export function EngineFitNote({
  engine,
  fit,
  where,
}: {
  engine: string | null;
  /** The judge's answer for that engine; null when it gave none. */
  fit: EngineFit | null;
  where: string;
}) {
  const name = engineLabel(engine);
  if (!fit || !fit.estimated || !fit.verdict) {
    return (
      <p
        data-testid="model-fit"
        data-estimated="false"
        className="rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--muted)]"
      >
        <span className="font-ui font-semibold text-[color:var(--foreground)]">
          Fit not estimated.
        </span>{" "}
        {fit?.reason
          ? `${name}: ${fit.reason}.`
          : `${name} has no memory estimate in Eugene yet. Check that ${where} has the memory it needs before starting it.`}
      </p>
    );
  }
  return (
    <div
      data-testid="model-fit"
      data-estimated="true"
      className={`${ENGINE_FIT_CLASS[fit.verdict]} rounded-[var(--radius)] border px-3 py-2 text-sm`}
    >
      <p className="font-ui font-semibold">
        {name}: {ENGINE_FIT_WORD[fit.verdict]}
      </p>
      <p className="mt-0.5">{fit.reason}.</p>
      <p className="mt-0.5 opacity-80">
        {name}&rsquo;s own table, applied to {where} by its agent.
      </p>
    </div>
  );
}
