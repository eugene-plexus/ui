"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ConfirmButton } from "@/components/ConfirmButton";
import { ExperimentalModels } from "@/components/ExperimentalModels";
import { ApiError, api, describeError } from "@/lib/api";
import { offeredOnThisNode } from "@/lib/engineCompat";
import { engineBuildLine, rolloutActive } from "@/lib/engineRollout";
import type { Row } from "@/lib/inferenceRows";
import { expertHint } from "@/lib/vocabulary";
import type {
  ConfigUpdateResult,
  ContainerRuntime,
  EngineContainer,
  EngineDescriptor,
  EngineInstall,
  EngineList,
  EngineRollout,
  EngineRolloutChoice,
} from "@/lib/types";

import {
  containerRuntimeLine,
  containerUninstallPrompt,
  dangerButton,
  engineWord,
  inFlight,
  INSTALL_POLL_MS,
  installProgress,
  POLL_MS,
  pythonEnvironmentLine,
  smallButton,
  VLLM_COMPILER_MISSING,
  vllmWays,
} from "./shared";

/** Row 73: the engine whose install asks for a C compiler. */
const NEEDS_COMPILER = "vllm";

/**
 * Row 13: a managed engine's update. While one runs, where it stands and
 * how to stop it; while it asks, the three answers; after it, how it ended,
 * the models held on their old build and why, and the way back to the
 * build used before ("Use b11719 again").
 */
function EngineUpdate({
  engine,
  busy,
  onRollout,
  onAnswer,
  onCancel,
}: {
  engine: EngineDescriptor;
  busy: boolean;
  onRollout: (version?: string) => void;
  onAnswer: (choice: EngineRolloutChoice) => void;
  onCancel: () => void;
}) {
  const managed = engine.managed;
  if (!managed) return null;
  const rollout = engine.rollout ?? null;
  const active = rolloutActive(rollout);
  const held = managed.heldRuntimes ?? [];
  const ended = rollout && !active && rollout.message ? rollout : null;
  return (
    <div className="space-y-2 text-xs" data-testid="engine-update">
      {rollout?.state === "asking" ? (
        <div role="status" className="space-y-2">
          <p>{rollout.question ?? `${rollout.version} is ready. Switch now, or when idle?`}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={smallButton}
              disabled={busy}
              onClick={() => onAnswer("switch_now")}
            >
              Switch now
            </button>
            <button
              type="button"
              className={smallButton}
              disabled={busy}
              onClick={() => onAnswer("switch_idle")}
            >
              When idle
            </button>
            <button
              type="button"
              className={smallButton}
              disabled={busy}
              onClick={() => onAnswer("keep")}
            >
              Keep {rollout.from ?? managed.version}
            </button>
          </div>
        </div>
      ) : active && rollout ? (
        <div className="flex flex-wrap items-center gap-2" role="status">
          {rollout.message && <span>{rollout.message}</span>}
          <button type="button" className={smallButton} disabled={busy} onClick={onCancel}>
            Stop the update
          </button>
        </div>
      ) : null}
      {ended && (
        <p
          data-testid="engine-update-ended"
          className={
            rollout?.state === "failed" || rollout?.state === "kept"
              ? "text-status-warn"
              : "text-[color:var(--muted)]"
          }
        >
          {ended.message}
        </p>
      )}
      {held.length > 0 && (
        <ul className="text-status-warn space-y-1" data-testid="engine-held">
          {held.map((h) => (
            <li key={h.runtime}>
              {h.runtime} stays on {h.version}: {h.reason}
            </li>
          ))}
        </ul>
      )}
      {!active && (
        <div className="flex flex-wrap gap-2">
          {managed.stagedVersion && (
            <button
              type="button"
              className={smallButton}
              disabled={busy}
              onClick={() => onRollout(managed.stagedVersion)}
            >
              Use {managed.stagedVersion}
            </button>
          )}
          {managed.previousVersion && (
            <button
              type="button"
              className={smallButton}
              disabled={busy}
              title="Moves this machine's models back to the build used before, one at a time, with no download."
              onClick={() => onRollout(managed.previousVersion)}
            >
              Use {managed.previousVersion} again
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Row 42: an engine's official container image -- Docker or Podman here, the
 * image in use, and the pull. The fix comes with any reason it cannot run.
 */
function EngineContainerLine({
  engine,
  container,
  runtime,
  busy,
  onPull,
}: {
  engine: EngineDescriptor;
  container: EngineContainer;
  runtime: ContainerRuntime | null;
  busy: boolean;
  onPull: () => void;
}) {
  const pulled = container.pulled;
  const current = pulled != null && pulled.image === container.image;
  const name = engineWord(engine.engine);
  return (
    <div className="space-y-1 text-xs" data-testid="engine-container">
      <p
        data-testid="container-runtime"
        className={runtime?.usable ? "text-[color:var(--muted)]" : "text-status-warn"}
      >
        {containerRuntimeLine(runtime, container)}
      </p>
      {runtime?.usable && !runtime.gpus && runtime.gpuNote && (
        <p data-testid="container-gpu-note" className="text-status-warn">
          {runtime.gpuNote}
        </p>
      )}
      {pulled && (
        <p data-testid="container-image" className="text-[color:var(--muted)]">
          Container image: {name} {pulled.version}
          {pulled.previousVersion ? ` · before it: ${pulled.previousVersion}` : ""}
        </p>
      )}
      {container.untested && (
        <p data-testid="container-untested" className="text-status-warn">
          Untested on this kind of GPU.
        </p>
      )}
      {container.installable && !current && (
        <button
          type="button"
          onClick={onPull}
          disabled={busy}
          aria-label={`${pulled ? "Update" : "Install"} ${name} container`}
          className={smallButton}
        >
          {pulled ? "Update container" : "Install container"}
          {container.version ? ` (${name} ${container.version})` : ""}
        </button>
      )}
    </div>
  );
}

/**
 * Which engines a node has, and the offer to fetch one.
 *
 * Kept from the Runtimes page, per node now. Every "why won't my model
 * start" question begins with whether a binary was found at all. An
 * install is offered, never applied; and a host with no installable
 * build says so and why (Linux with NVIDIA is a permanent answer, not a
 * transient failure).
 */
export function EngineManagement({
  target,
  reachable,
  onEngines,
  readAgain,
  label,
  nodeName,
  rows,
}: {
  target: string;
  reachable: boolean;
  label: string;
  nodeName: string | null;
  rows: Row[];
  /** The node's engines as last read, for the rows above this line. */
  onEngines?: (engines: EngineDescriptor[]) => void;
  /** Read the engines again whenever this changes: a row installed one. */
  readAgain?: number;
}) {
  const [engines, setEngines] = useState<EngineDescriptor[] | null>(null);
  // Row 42: Docker or Podman on this machine, read with the engines.
  const [containerRuntime, setContainerRuntime] = useState<ContainerRuntime | null>(null);
  const [installs, setInstalls] = useState<Record<string, EngineInstall | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [installErrors, setInstallErrors] = useState<Record<string, string>>({});
  const [posting, setPosting] = useState<string | null>(null);
  const [builds, setBuilds] = useState<Record<string, string>>({});
  // Row 73: the C compiler field, as edited; unedited, the agent's value.
  const [compilers, setCompilers] = useState<Record<string, string>>({});
  const seeded = useRef(false);
  const [expanded, setExpanded] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await api.get<EngineList>(target, "/v1/engines");
      setEngines(list.engines ?? []);
      setContainerRuntime(list.containerRuntime ?? null);
      onEngines?.(list.engines ?? []);
      setError(null);
      if (!seeded.current) {
        seeded.current = true;
        const offered = (list.engines ?? []).filter(
          (e) => offeredOnThisNode(e) && (e.acquisition?.installable || e.container?.installable),
        );
        const found = await Promise.all(
          offered.map((e) =>
            api
              .get<EngineInstall>(target, `/v1/engines/${encodeURIComponent(e.engine)}/install`)
              .then((record) => [e.engine, record] as const)
              .catch(() => [e.engine, null] as const),
          ),
        );
        setInstalls((prev) => ({ ...Object.fromEntries(found), ...prev }));
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(describeError(err));
    }
  }, [target, onEngines]);

  useEffect(() => {
    if (!reachable) return;
    void load();
  }, [load, reachable, readAgain]);

  const installing = Object.values(installs).some((i) => i != null && inFlight(i.state));
  const updating = (engines ?? []).some((e) => rolloutActive(e.rollout));
  const asking = (engines ?? []).some((e) => e.rollout?.state === "asking");
  const needsAttention =
    installing ||
    asking ||
    Object.values(installs).some((i) => i?.state === "failed") ||
    Object.values(installErrors).some(Boolean);
  useEffect(() => {
    if (needsAttention) setExpanded(true);
  }, [needsAttention]);

  useEffect(() => {
    if (!updating) return;
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [updating, load]);

  useEffect(() => {
    if (!installing) return;
    const id = setInterval(() => {
      for (const engine of Object.keys(installs)) {
        void api
          .get<EngineInstall>(target, `/v1/engines/${encodeURIComponent(engine)}/install`)
          .then((state) => setInstalls((prev) => ({ ...prev, [engine]: state })))
          .catch(() => undefined);
      }
      void load();
    }, INSTALL_POLL_MS);
    return () => clearInterval(id);
    // Engine NAMES, not the installs object, which every poll rewrites.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installing, Object.keys(installs).sort().join(","), load, target]);

  function compilerFor(e: EngineDescriptor): string {
    return (compilers[e.engine] ?? e.acquisition?.cCompiler ?? "").trim();
  }

  async function install(engine: string, chosen?: string) {
    const variant = chosen ?? (builds[engine] || undefined);
    const descriptor = engines?.find((e) => e.engine === engine);
    // Row 73: the compiler goes with the install; the agent records it.
    const compiler =
      engine === NEEDS_COMPILER && variant !== "container" && descriptor
        ? compilerFor(descriptor)
        : "";
    setPosting(engine);
    setInstallErrors((prev) => ({ ...prev, [engine]: "" }));
    try {
      const started = await api.post<EngineInstall>(
        target,
        `/v1/engines/${encodeURIComponent(engine)}/install`,
        { ...(variant ? { variant } : {}), ...(compiler ? { cCompiler: compiler } : {}) },
      );
      setInstalls((prev) => ({ ...prev, [engine]: started }));
    } catch (err) {
      // A plain Install that the agent answers 422 is a manual engine, whose
      // card already says why. One that named a compiler is about that path.
      if (err instanceof ApiError && err.status === 422 && !variant && !compiler) return;
      setInstallErrors((prev) => ({ ...prev, [engine]: describeError(err) }));
    } finally {
      setPosting(null);
    }
  }

  async function rollout(engine: string, version?: string) {
    setPosting(engine);
    setInstallErrors((prev) => ({ ...prev, [engine]: "" }));
    try {
      const descriptor = engines?.find((e) => e.engine === engine);
      if (engine === NEEDS_COMPILER && descriptor) {
        // An update builds the new version with the compiler set here: save
        // an edited one first, so the setting is the one the update uses.
        const compiler = compilerFor(descriptor);
        if (compiler && compiler !== (descriptor.acquisition?.cCompiler ?? "")) {
          const saved = await api.patch<ConfigUpdateResult>(target, "/v1/config", {
            vllmCCompiler: compiler,
          });
          const refused = (saved?.rejected ?? []).find((r) => r.key === "vllmCCompiler");
          if (refused) {
            // Not saved, so the update would not use it: say why, start nothing.
            setInstallErrors((prev) => ({ ...prev, [engine]: refused.message }));
            return;
          }
        }
      }
      await api.post<EngineRollout>(
        target,
        `/v1/engines/${encodeURIComponent(engine)}/rollout`,
        version ? { version } : {},
      );
      await load();
    } catch (err) {
      setInstallErrors((prev) => ({ ...prev, [engine]: describeError(err) }));
    } finally {
      setPosting(null);
    }
  }

  async function answerRollout(engine: string, choice: EngineRolloutChoice) {
    setPosting(engine);
    try {
      await api.post<EngineRollout>(
        target,
        `/v1/engines/${encodeURIComponent(engine)}/rollout/answer`,
        { choice },
      );
      await load();
    } catch (err) {
      setInstallErrors((prev) => ({ ...prev, [engine]: describeError(err) }));
    } finally {
      setPosting(null);
    }
  }

  async function cancelRollout(engine: string) {
    setPosting(engine);
    try {
      await api.delete<EngineRollout>(target, `/v1/engines/${encodeURIComponent(engine)}/rollout`);
      await load();
    } catch (err) {
      setInstallErrors((prev) => ({ ...prev, [engine]: describeError(err) }));
    } finally {
      setPosting(null);
    }
  }

  async function uninstall(engine: string) {
    setPosting(engine);
    setInstallErrors((prev) => ({ ...prev, [engine]: "" }));
    try {
      await api.post(target, `/v1/engines/${encodeURIComponent(engine)}/uninstall`, {});
      setInstalls((prev) => ({ ...prev, [engine]: null }));
      await load();
    } catch (err) {
      setInstallErrors((prev) => ({ ...prev, [engine]: describeError(err) }));
    } finally {
      setPosting(null);
    }
  }

  if (!reachable) return null;
  if (error) {
    return (
      <p role="alert" className="text-status-error mt-4 text-sm">
        Could not read engines: {error}
      </p>
    );
  }
  if (engines === null) return null;
  const offered = engines.filter((e) => offeredOnThisNode(e, containerRuntime));
  const installed = offered.filter((e) => e.available).length;

  return (
    <details
      className="mt-5 border-t border-[color:var(--border)] pt-4"
      data-testid="engine-management"
      open={expanded}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-sm" aria-label={`Engines on ${label}`}>
        <span className="font-ui font-semibold">Engines</span>
        <span className="ml-3 text-xs text-[color:var(--muted)]">
          {installed} installed · {offered.length - installed} not installed
        </span>
        <span className="ml-3 text-xs text-[color:var(--muted)]">Install, update and setup</span>
        {needsAttention && (
          <span className="text-status-warn ml-3 text-xs">
            {installing
              ? "Installation in progress"
              : asking
                ? "Update waiting for you"
                : "Needs attention"}
          </span>
        )}
      </summary>
      <div className="mt-4 grid min-w-0 gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {offered.map((e) => {
          const state = installs[e.engine];
          const busyInstall = state != null && inFlight(state.state);
          const failed = state?.state === "failed";
          const refused = installErrors[e.engine];
          // Row 67a: an offer can carry a note (the Vulkan build where no CUDA
          // build is published); it is said beside Install, not behind it.
          const note = e.acquisition?.installable ? e.acquisition.reason : null;
          const reason = note ? null : e.acquisition?.reason;
          const manual = e.acquisition?.manualInstall;
          const asksCompiler = e.engine === NEEDS_COMPILER && e.acquisition?.policy === "managed";
          const noCompiler = asksCompiler && compilerFor(e) === "";
          return (
            <section
              key={e.engine}
              aria-label={`${engineWord(e.engine)} engine`}
              className="min-w-0 space-y-3 rounded-[var(--radius)] border border-[color:var(--border)] p-4 text-sm [overflow-wrap:anywhere]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-ui font-semibold">{engineWord(e.engine)}</h3>
                {e.experimental && (
                  <span
                    className="rounded border border-[color:var(--border)] px-1.5 py-0.5 text-[0.625rem] text-[color:var(--muted)]"
                    title="Limited integration and support. Features may change quickly upstream."
                  >
                    Experimental
                  </span>
                )}
                <span
                  className={`ml-auto text-xs ${e.available ? "text-status-success" : "text-[color:var(--muted)]"}`}
                >
                  {e.available ? "Installed" : "Not installed"}
                </span>
              </div>
              {e.engine === "vllm" && (
                <p data-testid="vllm-ways" className="text-xs text-[color:var(--muted)]">
                  Runs here as: {vllmWays(e).join(", ")}
                </p>
              )}
              {e.available && (
                <div className="space-y-1 text-xs text-[color:var(--muted)]">
                  {e.managed ? (
                    <p data-testid="engine-build-line">{engineBuildLine(e.managed, e.rollout)}</p>
                  ) : (
                    <p>
                      Version <span className="font-mono">{e.version ?? "unknown"}</span>
                    </p>
                  )}
                  {e.managed?.variant && (
                    <p data-testid="engine-variant" className="font-mono">
                      {e.managed.variant}
                    </p>
                  )}
                  {e.managed && pythonEnvironmentLine(e.managed) && (
                    <p data-testid="engine-python">{pythonEnvironmentLine(e.managed)}</p>
                  )}
                </div>
              )}
              {e.managed && (
                <EngineUpdate
                  engine={e}
                  busy={posting !== null}
                  onRollout={(version) => void rollout(e.engine, version)}
                  onAnswer={(choice) => void answerRollout(e.engine, choice)}
                  onCancel={() => void cancelRollout(e.engine)}
                />
              )}
              {busyInstall ? (
                <p
                  role="status"
                  data-testid="engine-install-progress"
                  className="text-xs tabular-nums"
                >
                  {installProgress(state)}
                </p>
              ) : (
                <>
                  {failed && (
                    <p
                      data-testid="engine-install-failed"
                      role="alert"
                      className="text-status-error text-xs"
                    >
                      install failed{state.error ? `: ${state.error}` : ""}
                    </p>
                  )}
                  {e.acquisition?.installable ? (
                    <>
                      {note && (
                        <p
                          data-testid="engine-acquisition-note"
                          className="text-xs text-[color:var(--muted)]"
                        >
                          {note}
                        </p>
                      )}
                      {(e.acquisition.alternatives?.length ?? 0) > 1 && (
                        <label className="block space-y-1 text-xs text-[color:var(--muted)]">
                          <span>Build to install</span>
                          <select
                            aria-label={`Build of ${e.engine} to install`}
                            data-testid="engine-build-choice"
                            title={expertHint(
                              "The build chosen for this machine is first. Choose another build to use a different accelerator.",
                            )}
                            value={builds[e.engine] ?? ""}
                            onChange={(event) =>
                              setBuilds((prev) => ({ ...prev, [e.engine]: event.target.value }))
                            }
                            disabled={posting !== null}
                            className="block w-full min-w-0 rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel)] p-2 text-xs"
                          >
                            <option value="">
                              {e.acquisition.variant ?? "default"} (recommended)
                            </option>
                            {(e.acquisition.alternatives ?? [])
                              .filter((v) => v !== e.acquisition?.variant)
                              .map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                          </select>
                        </label>
                      )}
                      {asksCompiler && (
                        <label className="block space-y-1 text-xs text-[color:var(--muted)]">
                          <span>C compiler</span>
                          <input
                            type="text"
                            aria-label={`C compiler for ${engineWord(e.engine)}`}
                            data-testid="engine-compiler"
                            title={expertHint(
                              "vLLM compiles a small extension the first time it runs. Eugene passes this path to it as CC.",
                            )}
                            placeholder="/usr/bin/gcc"
                            value={compilers[e.engine] ?? e.acquisition?.cCompiler ?? ""}
                            onChange={(event) =>
                              setCompilers((prev) => ({ ...prev, [e.engine]: event.target.value }))
                            }
                            disabled={posting !== null}
                            className="block w-full min-w-0 rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel)] p-2 font-mono text-xs"
                          />
                        </label>
                      )}
                      {noCompiler && (
                        <p
                          data-testid="engine-compiler-missing"
                          className="text-status-warn text-xs"
                        >
                          {VLLM_COMPILER_MISSING}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void (e.managed && !builds[e.engine] && !failed
                              ? rollout(e.engine)
                              : install(e.engine))
                          }
                          disabled={posting !== null || rolloutActive(e.rollout) || noCompiler}
                          aria-label={`${posting === e.engine ? "Starting" : failed ? "Try again" : e.managed && !builds[e.engine] ? "Update" : "Install"} ${engineWord(e.engine)}`}
                          className={smallButton}
                        >
                          {posting === e.engine
                            ? "Starting…"
                            : failed
                              ? "Try again"
                              : e.managed && !builds[e.engine]
                                ? "Update"
                                : "Install"}
                        </button>
                        {e.managed && (
                          <ConfirmButton
                            label="Uninstall"
                            ariaLabel={`Uninstall ${engineWord(e.engine)}`}
                            confirmLabel="Uninstall engine"
                            cancelLabel="Keep engine"
                            prompt={`Remove Eugene-managed ${engineWord(e.engine)} builds? Models and saved settings stay. Stop its models first.`}
                            disabled={posting !== null}
                            className={dangerButton}
                            onConfirm={() => uninstall(e.engine)}
                          />
                        )}
                      </div>
                    </>
                  ) : (
                    !e.available &&
                    !e.container?.installable && (
                      <p className="text-xs text-[color:var(--muted)]">
                        {manual
                          ? "Requires manual setup."
                          : "Automatic installation is unavailable."}
                      </p>
                    )
                  )}
                  {e.container && (
                    <EngineContainerLine
                      engine={e}
                      container={e.container}
                      runtime={containerRuntime}
                      busy={posting !== null}
                      onPull={() => void install(e.engine, "container")}
                    />
                  )}
                  {!e.managed && e.container?.pulled && (
                    <ConfirmButton
                      label="Uninstall"
                      ariaLabel={`Uninstall ${engineWord(e.engine)} container`}
                      confirmLabel="Uninstall engine"
                      cancelLabel="Keep engine"
                      prompt={containerUninstallPrompt(e.engine, e.container.pulled)}
                      disabled={posting !== null}
                      className={dangerButton}
                      onConfirm={() => uninstall(e.engine)}
                    />
                  )}
                  {e.managed && !e.acquisition?.installable && (
                    <ConfirmButton
                      label="Uninstall"
                      ariaLabel={`Uninstall ${engineWord(e.engine)}`}
                      confirmLabel="Uninstall engine"
                      cancelLabel="Keep engine"
                      prompt={`Remove Eugene-managed ${engineWord(e.engine)} builds? Models and saved settings stay. Stop its models first.`}
                      disabled={posting !== null}
                      className={dangerButton}
                      onConfirm={() => uninstall(e.engine)}
                    />
                  )}
                </>
              )}
              {refused && (
                <p role="alert" className="text-status-error text-xs">
                  {refused}
                </p>
              )}
              {(reason || manual) && (
                <details className="text-xs text-[color:var(--muted)]">
                  <summary
                    className="cursor-pointer"
                    aria-label={`Setup details for ${engineWord(e.engine)}`}
                  >
                    Setup details
                  </summary>
                  <div className="mt-3 space-y-3 leading-relaxed">
                    {reason && <p>{reason}</p>}
                    {manual?.command && (
                      <pre className="rounded bg-[color:var(--background)] p-3 [overflow-wrap:anywhere] whitespace-pre-wrap">
                        {manual.command}
                      </pre>
                    )}
                    {manual?.notes && manual.notes !== reason && <p>{manual.notes}</p>}
                    {manual?.docsUrl && /^https?:\/\//.test(manual.docsUrl) && (
                      <a
                        href={manual.docsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                      >
                        Installation guide
                      </a>
                    )}
                  </div>
                </details>
              )}
            </section>
          );
        })}
      </div>
      {offered.length === 0 && (
        <p className="mt-3 text-sm text-[color:var(--muted)]">
          No engines reported for this machine.
        </p>
      )}
      {engines.some((e) => e.engine === "strata" && e.available) && (
        <ExperimentalModels node={nodeName} rows={rows} />
      )}
    </details>
  );
}
