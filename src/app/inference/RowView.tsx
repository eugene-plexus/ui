"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { ConfirmButton } from "@/components/ConfirmButton";
import { ModelName } from "@/components/ModelName";
import { ServingMeasurements } from "@/components/ServingMeasurements";
import { drainLine } from "@/lib/engineRollout";
import { approvalQuestion } from "@/lib/execTrust";
import { type NodeDetail, type Row, runtimeFailure, statusSentence } from "@/lib/inferenceRows";
import {
  describeCompute,
  describeCopying,
  describeLoading,
  describeModelSource,
} from "@/lib/issues";
import { loadKey, recallLoadSeconds } from "@/lib/loadMemory";
import { engineLogsHref } from "@/lib/logs";
import type { ContextLookup } from "@/lib/modelContext";
import { diskPromptCacheLine, promptCacheLine } from "@/lib/promptCache";
import { formatSelection } from "@/lib/resourceTree";
import { stopReasonWords } from "@/lib/runningModel";
import { sameAnswerLine } from "@/lib/sameAnswer";
import { repeatsModel } from "@/lib/servedLine";
import { speculationLine } from "@/lib/speculation";
import { formatDuration } from "@/lib/tasks";
import type { EngineDescriptor, ExecTrust, Runtime, RuntimeStatus } from "@/lib/types";

import {
  BACKEND_LABEL,
  dangerButton,
  driverIsImplied,
  engineWord,
  smallButton,
  STATUS_HELP,
  STATUS_TONE,
  stoppedForWantOfEngine,
  type AutoStartHandler,
  type InstallStart,
} from "./shared";

export function RowView({
  row,
  engines,
  detail,
  now,
  busy,
  onAct,
  onAutoStart,
  onRemove,
  onInstallAndStart,
  onUseOwnBuild,
  onApproveProgram,
  installStart,
  contexts,
  marked,
}: {
  row: Row;
  /** The node's engines, or null while unknown. */
  engines: EngineDescriptor[] | null;
  /** That node's own view of its runtimes and devices, or null while it
   * has not answered. Null is "we do not know", which both states below
   * treat as a reason to say nothing rather than to guess. */
  detail: NodeDetail | null;
  /** This screen's clock, so elapsed counts up between the slower
   * per-node reads. */
  now: number;
  busy: string | null;
  onAct: (node: string | null, runtime: string, action: "start" | "stop" | "restart") => void;
  onAutoStart: AutoStartHandler;
  onRemove: (row: Row) => void;
  /** Install the engine a stopped runtime lacks, then start it. */
  onInstallAndStart: (row: Row, engine: string) => void;
  /** Run Eugene's own build in place of a program it will not run (row 8). */
  onUseOwnBuild: (row: Row, engine: string, declared: Runtime) => void;
  /** Approve a program one other account can change, then start (row 8c). */
  onApproveProgram: (row: Row, trust: ExecTrust) => void;
  /** That install, while it runs or after it failed, for this row. */
  installStart: InstallStart | null;
  /** Each served model's context window, said beside its name. */
  contexts: ContextLookup;
  /** This is the row the tree selected. */
  marked?: boolean;
}) {
  const status = row.runtimeStatus as RuntimeStatus | null;
  const selectedMeasurement = useSearchParams().get("measurement");
  const known = status !== null && status in STATUS_TONE;
  // While remove asks, start, stop and restart step aside: the question and
  // its two answers take the action cell rather than widening it (ui#14).
  const [asking, setAsking] = useState(false);
  // "Not now" on the question before running someone's program (row 8c).
  const [notNow, setNotNow] = useState<string | null>(null);
  const own = row.runtime ? (detail?.runtimes.get(row.runtime) ?? null) : null;
  // Row 8c: a program only one other account can change, shown until the
  // owner answers it (a changed file asks again: "Not now" is per hash).
  const trust = own?.execTrust ?? null;
  const approvalAsked =
    trust !== null &&
    trust.kind === "needs_approval" &&
    Boolean(trust.sha256) &&
    notNow !== (trust.sha256 ?? trust.path)
      ? trust
      : null;
  const compute = describeCompute(
    { engine: own?.engine ?? row.engine, flags: own?.flags ?? null },
    detail?.devices ?? null,
  );
  const copying = describeCopying({
    status: row.runtimeStatus,
    copyProgress: own?.copyProgress ?? null,
  });
  const source = describeModelSource({
    localPathSource: own?.localPathSource ?? null,
    localPath: own?.localPath ?? null,
    localPathNote: own?.localPathNote ?? null,
  });
  const loading = describeLoading(
    {
      status: row.runtimeStatus,
      lastRestart: own?.lastRestart ?? null,
      localPath: own?.localPath ?? null,
      loadProgress: own?.loadProgress ?? null,
    },
    now,
    recallLoadSeconds(loadKey(row.node, row.model)),
  );
  const drafting = speculationLine(own?.speculation);
  const promptCache = promptCacheLine(own?.promptCache);
  const diskCache = diskPromptCacheLine(own?.diskPromptCache);
  const sameAnswer = sameAnswerLine(own);
  const prefix = `${row.node ?? ""}/${row.runtime ?? ""}:`;
  const actionName = row.model ?? row.driver ?? row.runtime ?? "this backend";
  const missingEngine = stoppedForWantOfEngine(row, engines);
  const installable =
    missingEngine !== null &&
    engines?.find((e) => e.engine === missingEngine)?.acquisition?.installable === true;
  const failure = runtimeFailure(row.runtimeStatus, own?.lastError);
  const sentence = row.runtime ? statusSentence(row.runtimeStatus) : null;
  const paused = status === "stopped" && (row.stopReason ?? own?.stopReason) === "paused";
  const stopReason =
    status === "stopped" && !paused
      ? stopReasonWords(row.stopReason ?? own?.stopReason ?? null)
      : null;
  const autoStartNow = own ? own.autoStart !== false : null;
  const [savedAutoStart, setSavedAutoStart] = useState<{
    value: boolean;
    over: boolean | null;
  } | null>(null);
  const autoStart =
    savedAutoStart && savedAutoStart.over === autoStartNow ? savedAutoStart.value : autoStartNow;
  return (
    <tr
      className={`block border-t border-[color:var(--border)] py-3 [overflow-wrap:anywhere] xl:table-row ${marked ? "bg-[color:var(--panel-hover)]" : ""}`}
      data-driver={row.driver ?? undefined}
      data-marked={marked ? "true" : undefined}
    >
      <td className="block min-w-0 px-3 py-2 align-top xl:table-cell xl:py-5">
        <div className="font-ui text-base font-semibold" data-testid="backend-model">
          {row.account ? (
            <span className="font-ui" data-testid="account-models">
              every model it lists{" "}
              <span className="text-[color:var(--muted)]">
                ({row.account.count}, named <span className="font-mono">{row.driver}/…</span>)
              </span>
            </span>
          ) : row.model ? (
            <ModelName name={row.model} context={contexts(row.model)} />
          ) : (
            <span className="text-[color:var(--muted)]">no model reported</span>
          )}
        </div>
        <div className="mt-2 space-y-1 text-xs text-[color:var(--muted)]">
          {row.runtime ? (
            <>
              <span className="font-medium text-[color:var(--foreground)]">
                {engineWord(row.engine ?? "engine")}
              </span>{" "}
              {engines?.find((e) => e.engine === row.engine)?.experimental && (
                <span className="text-status-warn">· Experimental </span>
              )}
              <span> · Managed by Eugene</span>
              {!repeatsModel(row.runtime, row.model ?? "") && (
                <div className="font-mono" title="Saved runtime name">
                  {row.runtime}
                </div>
              )}
              {own?.profile?.name && (
                <div className="text-[0.6875rem]" data-testid="runtime-profile">
                  profile <span className="font-medium">{own.profile.name}</span>
                </div>
              )}
            </>
          ) : (
            <>
              {row.backend ? (BACKEND_LABEL[row.backend] ?? row.backend) : "external backend"}
              {row.url && (
                <span className="ml-1 font-mono text-[color:var(--muted)]">{row.url}</span>
              )}
              <span className="text-[color:var(--muted)]"> · runs on its own</span>
            </>
          )}
          {row.driver && !driverIsImplied(row) && (
            <div className="text-[0.6875rem] text-[color:var(--muted)]">
              driver <span className="font-mono">{row.driver}</span>
            </div>
          )}
        </div>
      </td>
      <td className="block min-w-0 space-y-1.5 px-3 py-2 align-top xl:table-cell xl:py-5">
        {row.runtime && (
          <ServingMeasurements
            runtime={row.runtime}
            node={row.node}
            slots={own?.capabilities?.parallelSlots ?? 1}
            openId={selectedMeasurement}
          />
        )}
        {row.runtime && status ? (
          <span
            className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-current/20 px-2.5 py-0.5 text-xs font-medium"
            style={{ color: known ? STATUS_TONE[status as RuntimeStatus] : undefined }}
            title={
              paused
                ? "The models on this machine are paused. Resume them on Machines or from its tray icon."
                : known
                  ? STATUS_HELP[status as RuntimeStatus]
                  : undefined
            }
            data-testid={paused ? "runtime-paused" : undefined}
          >
            {paused ? "Paused" : status}
            {stopReason && (
              <span className="ml-1 text-[color:var(--muted)]" data-testid="stop-reason">
                — {stopReason}
              </span>
            )}
          </span>
        ) : row.reachable === null ? (
          <span
            className="text-[color:var(--muted)]"
            title="The gateway did not report on this driver."
          >
            unknown to gateway
          </span>
        ) : row.reachable ? (
          <span style={{ color: "var(--status-success-fg)" }}>reachable</span>
        ) : (
          <span style={{ color: "var(--status-error-fg)" }} title={row.error ?? undefined}>
            unreachable
          </span>
        )}
        {row.runtime && own?.drain && (
          <div className="text-status-warn text-[0.6875rem]" data-testid="drain-line">
            {drainLine(own.drain, now)}
          </div>
        )}
        {sentence && !missingEngine && (
          <div className="text-[0.6875rem]" data-testid="status-sentence">
            {sentence.text}
            {sentence.retry && row.runtime && (
              <>
                {" "}
                <button
                  type="button"
                  className="underline disabled:opacity-40"
                  disabled={busy !== null}
                  onClick={() => onAct(row.node, row.runtime as string, "start")}
                  data-testid="status-retry"
                >
                  Try again
                </button>
              </>
            )}
          </div>
        )}
        {missingEngine && (
          <div className="space-y-1 text-[0.6875rem]" data-testid="stopped-reason">
            <div>
              {engineWord(missingEngine)} is not installed on this machine, so this cannot start.
              {!installable && " Open Engines below to see why it cannot be installed here."}
            </div>
            {installable && (
              <button
                type="button"
                className={smallButton}
                disabled={busy !== null || (installStart !== null && installStart.error === null)}
                onClick={() => onInstallAndStart(row, missingEngine)}
                data-testid="install-and-start"
              >
                {installStart && installStart.error === null
                  ? installStart.text
                  : `Install ${engineWord(missingEngine)} and start`}
              </button>
            )}
            {installStart?.error && (
              <div role="alert" style={{ color: "var(--status-error-fg)" }}>
                {installStart.error}
              </div>
            )}
          </div>
        )}
        {copying && (
          <div className="text-[0.6875rem] text-[color:var(--muted)]" data-testid="copying-detail">
            {copying.percent !== null && (
              <div
                className="mb-1 h-1 w-40 overflow-hidden rounded-full bg-[color:var(--border)]"
                role="progressbar"
                aria-valuenow={Math.round(copying.percent * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Copying the model to this machine"
                data-testid="copying-bar"
              >
                <div
                  className="h-full bg-[color:var(--accent-left)] transition-[width] duration-500"
                  style={{ width: `${Math.round(copying.percent * 100)}%` }}
                />
              </div>
            )}
            {copying.text}
          </div>
        )}
        {loading && (
          <div className="text-[0.6875rem] text-[color:var(--muted)]" data-testid="loading-detail">
            {loading.percent !== null && (
              <div
                className="mb-1 h-1 w-40 overflow-hidden rounded-full bg-[color:var(--border)]"
                role="progressbar"
                aria-valuenow={Math.round(loading.percent * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Reading the model"
                data-testid="loading-bar"
              >
                <div
                  className="h-full bg-[color:var(--accent-left)] transition-[width] duration-500"
                  style={{ width: `${Math.round(loading.percent * 100)}%` }}
                />
              </div>
            )}
            {loading.text}
          </div>
        )}
        {source && (
          <div className="text-[0.6875rem] text-[color:var(--muted)]" data-testid="model-source">
            {source.text}
            {source.note && (
              <div className="text-status-warn" data-testid="model-source-note">
                {source.note}
              </div>
            )}
          </div>
        )}
        {drafting && (
          <div className="text-[0.6875rem] text-[color:var(--muted)]" data-testid="speculation">
            {drafting.text}
            {drafting.note && <div className="text-status-warn">{drafting.note}</div>}
          </div>
        )}
        {sameAnswer && (
          <div className="text-[0.6875rem] text-[color:var(--muted)]" data-testid="same-answer">
            {sameAnswer}
          </div>
        )}
        {promptCache && (
          <div className="text-[0.6875rem] text-[color:var(--muted)]" data-testid="prompt-cache">
            {promptCache.text}
            {promptCache.note && <div className="text-status-warn">{promptCache.note}</div>}
          </div>
        )}
        {diskCache && (
          <div
            className="text-[0.6875rem] text-[color:var(--muted)]"
            data-testid="disk-prompt-cache"
          >
            {diskCache.text}
            {diskCache.note && <div>{diskCache.note}</div>}
          </div>
        )}
        {compute && (
          <div
            className={`text-[0.6875rem] ${compute.tone === "warn" ? "text-status-warn" : "text-[color:var(--muted)]"}`}
            data-testid="compute-detail"
            title={compute.detail}
          >
            {compute.text}
          </div>
        )}
        {failure && (
          <div
            className="text-[0.6875rem]"
            style={{ color: "var(--status-error-fg)" }}
            data-testid="runtime-failure"
          >
            {failure}
          </div>
        )}
        {own && approvalAsked && (
          <div className="space-y-1 text-[0.6875rem]" data-testid="exec-approval">
            <div>{approvalQuestion(approvalAsked)}</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={smallButton}
                disabled={busy !== null || (installStart !== null && installStart.error === null)}
                onClick={() => onApproveProgram(row, approvalAsked)}
                data-testid="exec-approve"
              >
                Run it
              </button>
              <button
                type="button"
                className={smallButton}
                onClick={() => setNotNow(approvalAsked.sha256 ?? approvalAsked.path)}
                data-testid="exec-not-now"
              >
                Not now
              </button>
              {own.refusedBinary && (
                <button
                  type="button"
                  className={smallButton}
                  disabled={busy !== null || (installStart !== null && installStart.error === null)}
                  onClick={() => onUseOwnBuild(row, own.engine, own)}
                  data-testid="use-own-build"
                >
                  {`Use Eugene's own ${engineWord(own.engine)}`}
                </button>
              )}
            </div>
            {installStart && installStart.error === null && (
              <div className="text-[color:var(--muted)]">{installStart.text}</div>
            )}
            {installStart?.error && (
              <div role="alert" style={{ color: "var(--status-error-fg)" }}>
                {installStart.error}
              </div>
            )}
          </div>
        )}
        {own?.refusedBinary && !approvalAsked && (
          <div className="space-y-1 text-[0.6875rem]" data-testid="refused-binary">
            <div>
              Eugene won&apos;t run <span className="font-mono">{own.refusedBinary}</span>: someone
              else can change it.
            </div>
            <button
              type="button"
              className={smallButton}
              disabled={busy !== null || (installStart !== null && installStart.error === null)}
              onClick={() => onUseOwnBuild(row, own.engine, own)}
              data-testid="use-own-build"
            >
              {installStart && installStart.error === null
                ? installStart.text
                : `Use Eugene's own ${engineWord(own.engine)}`}
            </button>
            {installStart?.error && (
              <div role="alert" style={{ color: "var(--status-error-fg)" }}>
                {installStart.error}
              </div>
            )}
          </div>
        )}
        {row.eligible === false && row.ineligibleReason && (
          <div className="text-[0.6875rem] text-[color:var(--muted)]">
            Apps cannot reach it: {row.ineligibleReason}
          </div>
        )}
        {row.reachable === false && (
          <div
            className="text-[0.6875rem]"
            style={{ color: "var(--status-error-fg)" }}
            data-testid="driver-unreachable"
          >
            {row.runtime
              ? "The gateway cannot reach its driver: "
              : "The gateway cannot reach it: "}
            {row.error ?? "it did not say why"}
          </div>
        )}
        {row.error && row.reachable !== false && (
          <div
            className="text-[0.6875rem]"
            style={{ color: "var(--status-error-fg)" }}
            data-testid="driver-error"
          >
            {row.runtime || row.error.startsWith("is ") ? `Its driver ${row.error}` : row.error}
          </div>
        )}
        {row.inFlight !== null && (
          <div className="text-xs text-[color:var(--muted)]">
            {row.inFlight === 0 ? "No active requests" : `${row.inFlight} in flight`}
            {row.idleSeconds !== null && row.inFlight === 0 && (
              <span> · idle {formatDuration(row.idleSeconds)}</span>
            )}
          </div>
        )}
      </td>
      <td className="block min-w-0 space-y-3 px-3 py-2 align-top xl:table-cell xl:py-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {row.runtime ? (
            <>
              {!asking && (
                <>
                  <button
                    type="button"
                    onClick={() => onAct(row.node, row.runtime as string, "start")}
                    aria-label={`${busy === `${prefix}start` ? "Starting" : "Start"} ${actionName}`}
                    disabled={busy !== null || status === "ready" || status === "loading"}
                    className={smallButton}
                  >
                    {busy === `${prefix}start` ? "Starting…" : "Start"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAct(row.node, row.runtime as string, "stop")}
                    aria-label={`${busy === `${prefix}stop` ? "Stopping" : "Stop"} ${actionName}`}
                    disabled={busy !== null || status === "stopped"}
                    className={smallButton}
                  >
                    {busy === `${prefix}stop` ? "Stopping…" : "Stop"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAct(row.node, row.runtime as string, "restart")}
                    aria-label={`${busy === `${prefix}restart` ? "Restarting" : "Restart"} ${actionName}`}
                    disabled={busy !== null}
                    className={smallButton}
                  >
                    {busy === `${prefix}restart` ? "Restarting…" : "Restart"}
                  </button>
                </>
              )}
              <span className="inline-block">
                <ConfirmButton
                  label={busy === `${prefix}remove` ? "Removing…" : "Remove"}
                  prompt="The engine stops; the model files stay."
                  ariaLabel={`Remove ${actionName}`}
                  onConfirm={() => onRemove(row)}
                  disabled={busy !== null}
                  className={dangerButton}
                  title="Stops the engine and forgets the runtime and its driver. The model files stay."
                  testId="remove-row"
                  onAsking={setAsking}
                />
              </span>
            </>
          ) : (
            row.driver && (
              <>
                <Link
                  href={`/config?sel=${encodeURIComponent(
                    formatSelection({ type: "driver", node: row.node, name: row.driver }),
                  )}`}
                  className={smallButton}
                  aria-label={`Settings for ${actionName}`}
                  title="Eugene does not start or stop an external backend. Its URL, model id and API key are in its driver's settings."
                >
                  Settings
                </Link>
                <span className="inline-block">
                  <ConfirmButton
                    label={
                      busy === `${row.node ?? ""}/${row.driver}:remove` ? "Removing…" : "Remove"
                    }
                    prompt="The app it fronts is untouched."
                    ariaLabel={`Remove ${actionName}`}
                    onConfirm={() => onRemove(row)}
                    disabled={busy !== null}
                    className={dangerButton}
                    title="Forgets this driver and stops its process. The backend it fronts is untouched."
                    testId="remove-row"
                  />
                </span>
              </>
            )
          )}
        </div>
        {row.runtime && (
          <div className="text-[0.6875rem]">
            <Link
              href={engineLogsHref(row.node, row.runtime)}
              className="underline"
              data-testid="runtime-logs"
            >
              {failure || status === "stopped" ? "what its engine said" : "its log"}
            </Link>
          </div>
        )}
        {row.runtime && autoStart !== null && (
          <label
            className="mt-0.5 flex items-center gap-1 text-[0.6875rem] text-[color:var(--muted)]"
            title="Whether it starts when Eugene starts, after an update or a reboot. A model you stop stays stopped either way, until you start it."
          >
            <input
              type="checkbox"
              checked={autoStart}
              disabled={busy !== null}
              data-testid="auto-start"
              onChange={async (e) => {
                const value = e.target.checked;
                if (await onAutoStart(row.node, row.runtime as string, value)) {
                  setSavedAutoStart({ value, over: autoStartNow });
                }
              }}
            />
            Start when Eugene starts
          </label>
        )}
      </td>
    </tr>
  );
}
