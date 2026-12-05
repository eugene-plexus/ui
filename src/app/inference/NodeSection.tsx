"use client";

import { useState } from "react";

import { ApiError, api, describeError } from "@/lib/api";
import type { NodeDetail, Row } from "@/lib/inferenceRows";
import type { ContextLookup } from "@/lib/modelContext";
import { describeBudget, targetFor, type TargetNode } from "@/lib/nodeBudget";
import { labelOf } from "@/lib/nodeLabels";
import { ownBuildSpec } from "@/lib/ownBuild";
import type { EngineDescriptor, EngineInstall, ExecTrust, Runtime } from "@/lib/types";

import { EngineManagement } from "./EngineManagement";
import { RowView } from "./RowView";
import {
  engineWord,
  inFlight,
  INSTALL_POLL_MS,
  installProgress,
  type AutoStartHandler,
  type InstallStart,
} from "./shared";

export function NodeSection({
  name,
  node,
  localName,
  rows,
  detail,
  now,
  busy,
  onAct,
  onAutoStart,
  onRemove,
  contexts,
  marked,
}: {
  name: string | null;
  node: TargetNode | null;
  localName: string | null;
  rows: Row[];
  /** This node's own view of its runtimes and devices, from the Issues
   * poll; null while it has not answered. */
  detail: NodeDetail | null;
  now: number;
  busy: string | null;
  onAct: (node: string | null, runtime: string, action: "start" | "stop" | "restart") => void;
  onAutoStart: AutoStartHandler;
  onRemove: (row: Row) => void;
  /** Each served model's context window, said beside its name. */
  contexts: ContextLookup;
  /** The driver whose row the tree selected, if one. */
  marked?: string | null;
}) {
  const label = labelOf(name) ?? node?.label ?? "this host";
  // The node's engines, lifted here from the engines line so a stopped
  // runtime's row can say the reason it cannot start (S3: Skip leaves a
  // runtime declared with no engine to run it, and the reason is here).
  const [engines, setEngines] = useState<EngineDescriptor[] | null>(null);
  // An engine installed from a row's "Install and start", then that row's
  // runtime started (CX1). The engines line reads its list again after.
  const [installStart, setInstallStart] = useState<InstallStart | null>(null);
  const [enginesRead, setEnginesRead] = useState(0);

  async function installEngine(engine: string, runtime: string) {
    const target = targetFor(name, localName);
    const path = `/v1/engines/${encodeURIComponent(engine)}/install`;
    setInstallStart({ runtime, text: `Installing ${engineWord(engine)}…`, error: null });
    let record: EngineInstall;
    try {
      // Row 42: the one vLLM install Eugene makes is its container image.
      record = await api.post<EngineInstall>(
        target,
        path,
        engine === "vllm" ? { variant: "container" } : {},
      );
    } catch (err) {
      // 409: an install is already under way; follow that one.
      if (!(err instanceof ApiError && err.status === 409)) throw err;
      record = await api.get<EngineInstall>(target, path);
    }
    while (inFlight(record.state)) {
      setInstallStart({ runtime, text: installProgress(record), error: null });
      await new Promise((resolve) => setTimeout(resolve, INSTALL_POLL_MS));
      record = await api.get<EngineInstall>(target, path);
    }
    if (record.state !== "done") {
      throw new Error(record.error ?? record.message ?? `The install ended ${record.state}.`);
    }
  }

  async function installAndStart(row: Row, engine: string) {
    if (!row.runtime) return;
    const runtime = row.runtime;
    try {
      await installEngine(engine, runtime);
      setInstallStart(null);
      setEnginesRead((n) => n + 1);
      onAct(row.node, runtime, "start");
    } catch (err) {
      setInstallStart({
        runtime,
        text: "",
        error: `${engineWord(engine)} could not be installed: ${describeError(err)}`,
      });
    }
  }

  // Row 8: Eugene's own account will not run the program a runtime's
  // `binary` names. Its own build of the engine runs instead: installed
  // first when there is none, then the runtime declared without `binary`.
  async function useOwnBuild(row: Row, engine: string, declared: Runtime) {
    if (!row.runtime) return;
    const runtime = row.runtime;
    try {
      if (engines?.find((e) => e.engine === engine)?.available !== true) {
        await installEngine(engine, runtime);
      }
      setInstallStart({
        runtime,
        text: `Switching to Eugene's ${engineWord(engine)}…`,
        error: null,
      });
      await api.patch<Runtime>(
        targetFor(name, localName),
        `/v1/runtimes/${encodeURIComponent(runtime)}`,
        ownBuildSpec(declared),
      );
      setInstallStart(null);
      setEnginesRead((n) => n + 1);
      onAct(row.node, runtime, "start");
    } catch (err) {
      setInstallStart({
        runtime,
        text: "",
        error: `Eugene's own ${engineWord(engine)} could not be used: ${describeError(err)}`,
      });
    }
  }

  // Row 8c: the owner approves a program one other account can change, as
  // the node showed it (its path and SHA-256), then the runtime starts.
  async function approveProgram(row: Row, trust: ExecTrust) {
    if (!row.runtime) return;
    const runtime = row.runtime;
    try {
      setInstallStart({ runtime, text: "Approving…", error: null });
      await api.post(targetFor(name, localName), "/v1/exec-approvals", {
        path: trust.path,
        sha256: trust.sha256,
      });
      setInstallStart(null);
      onAct(row.node, runtime, "start");
    } catch (err) {
      setInstallStart({
        runtime,
        text: "",
        error: `${trust.path} was not approved: ${describeError(err)}`,
      });
    }
  }

  return (
    <section className="section-panel">
      <div className="section-heading flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-ui text-base font-semibold break-all">
          {label}
          {node?.local ? " · here" : ""}
        </h2>
        {node && !node.reachable && (
          <span
            className="text-sm"
            style={{ color: "var(--status-error-fg)" }}
            title={node.lastError ?? undefined}
          >
            down{node.lastError ? ` — ${node.lastError}` : ""}
          </span>
        )}
        {node && (
          <span className="text-sm text-[color:var(--muted)]">{describeBudget(node.budget)}</span>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-[color:var(--muted)]">Nothing serving on this machine.</p>
      ) : (
        <div className="min-w-0" data-testid="models-panel">
          <table className="block w-full text-left text-sm xl:table xl:table-fixed">
            <caption className="sr-only">Models and backends on {label}</caption>
            <thead className="font-ui hidden text-xs text-[color:var(--muted)] xl:table-header-group">
              <tr>
                <th className="w-[42%] px-3 pb-3 font-medium">Model / backend</th>
                <th className="w-[33%] px-3 pb-3 font-medium">Status</th>
                <th className="w-[25%] px-3 pb-3 font-medium">Controls</th>
              </tr>
            </thead>
            <tbody className="block xl:table-row-group">
              {rows.map((row) => (
                <RowView
                  key={row.key}
                  row={row}
                  engines={engines}
                  detail={detail}
                  now={now}
                  busy={busy}
                  onAct={onAct}
                  onAutoStart={onAutoStart}
                  onRemove={onRemove}
                  onInstallAndStart={installAndStart}
                  onUseOwnBuild={useOwnBuild}
                  onApproveProgram={approveProgram}
                  installStart={installStart?.runtime === row.runtime ? installStart : null}
                  contexts={contexts}
                  marked={marked !== null && marked !== undefined && row.driver === marked}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <EngineManagement
        target={targetFor(name, localName)}
        reachable={node?.reachable ?? true}
        onEngines={setEngines}
        readAgain={enginesRead}
        label={label}
        nodeName={name}
        rows={rows}
      />
    </section>
  );
}
