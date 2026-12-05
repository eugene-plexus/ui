"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ApiError, api, describeError } from "@/lib/api";
import { describeControlRoot } from "@/lib/controlRoot";
import { type Row, type Sources, buildRows, nodeDetails, runtimeOf } from "@/lib/inferenceRows";
import { loadKey, rememberLoadSeconds } from "@/lib/loadMemory";
import { targetFor, useTargetNode } from "@/lib/nodeBudget";
import { labelOf } from "@/lib/nodeLabels";
import { formatSelection } from "@/lib/resourceTree";
import { useIssues } from "@/lib/useIssues";
import { usePolling } from "@/lib/usePolling";
import { useServedContexts } from "@/lib/useServedContexts";
import type {
  ComponentPlacementList,
  DriversInfo,
  RoutingTableView,
  RuntimeList,
  RuntimePlacementList,
} from "@/lib/types";

import { dedupe, POLL_MS, scopeOf } from "./shared";

export function useInferenceState() {
  const picker = useTargetNode();
  const localName = picker.nodes.find((n) => n.local)?.name ?? null;
  const contexts = useServedContexts();
  const searchParams = useSearchParams();
  const router = useRouter();
  const scope = useMemo(() => scopeOf(searchParams.get("sel")), [searchParams]);

  const [sources, setSources] = useState<Sources | null>(null);
  // The Issues poll already reads every node's own `/v1/runtimes` and
  // `/v1/node`, which is where `flags`, `lastRestart`, `localPath` and
  // the device list live -- none of them on the control root's union
  // view. Shared rather than fetched again: a second poll would double
  // the traffic to every machine in the install to render two lines.
  const { facts } = useIssues();
  // `now` ticks on this screen's own cadence so elapsed counts up
  // between those slower reads. What it counts from is `lastRestart`, an
  // absolute instant, so a stale read cannot make the number wrong.
  const [now, setNow] = useState(() => Date.now());
  const [gaps, setGaps] = useState<string[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const missing: string[] = [];
    const soft =
      <T>(what: string) =>
      (err: unknown): T | null => {
        if (err instanceof ApiError && err.status === 401) throw err;
        missing.push(`${what}: ${describeError(err)}`);
        return null;
      };
    try {
      const [drivers, routing, placement, runtimes] = await Promise.all([
        api.get<DriversInfo>("gateway", "/v1/admin/drivers").catch(soft<DriversInfo>("gateway")),
        api
          .get<RoutingTableView>("gateway", "/v1/admin/routing")
          .catch(soft<RoutingTableView>("routing table")),
        api
          .get<ComponentPlacementList>("control", "/v1/components")
          .catch(soft<ComponentPlacementList>("control root")),
        api
          .get<RuntimePlacementList>("control", "/v1/runtimes")
          .catch(soft<RuntimePlacementList>("control root runtimes")),
      ]);
      // Without a control root the local agent is the only place
      // runtimes can be read from, and it is read.
      const localRuntimes =
        runtimes === null
          ? await api.get<RuntimeList>("agent", "/v1/runtimes").catch(soft<RuntimeList>("agent"))
          : null;
      setSources({ drivers, routing, placement, runtimes, localRuntimes });
      setGaps(dedupe(missing));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setGaps([describeError(err)]);
    }
  }, []);

  usePolling(load, POLL_MS);
  const tick = useCallback(() => setNow(Date.now()), []);
  usePolling(tick, POLL_MS);

  const rows = useMemo(() => (sources ? buildRows(sources, localName) : []), [sources, localName]);
  const details = useMemo(() => nodeDetails(facts), [facts]);

  /** Watch a load finish, so the next one can be estimated. */
  const wasLoading = useRef(new Map<string, string>());
  const lastLook = useRef<number | null>(null);
  useEffect(() => {
    const seenAt = Date.now();
    const fresh = lastLook.current !== null && seenAt - lastLook.current <= 2 * POLL_MS;
    lastLook.current = seenAt;
    const previous = wasLoading.current;
    const next = new Map<string, string>();
    for (const row of rows) {
      if (!row.runtime || !row.runtimeStatus) continue;
      next.set(row.key, row.runtimeStatus);
      const before = previous.get(row.key);
      const finished =
        (before === "loading" || before === "starting") && row.runtimeStatus === "ready";
      if (!finished || !fresh) continue;
      const started = runtimeOf(row, details)?.lastRestart;
      if (!started) continue;
      const at = Date.parse(started);
      if (Number.isNaN(at)) continue;
      rememberLoadSeconds(loadKey(row.node, row.model), (seenAt - at) / 1000);
    }
    wasLoading.current = next;
  }, [rows, details]);

  const controlRoot = useMemo(() => describeControlRoot(sources?.routing?.control_root), [sources]);

  const byNode = useMemo(() => {
    const groups = new Map<string | null, Row[]>();
    for (const row of rows) {
      const list = groups.get(row.node) ?? [];
      list.push(row);
      groups.set(row.node, list);
    }
    return groups;
  }, [rows]);

  const allNodes = useMemo(() => {
    const names: (string | null)[] = picker.nodes.map((n) => n.name);
    for (const name of byNode.keys()) if (!names.includes(name)) names.push(name);
    return names;
  }, [picker.nodes, byNode]);

  const nodeOrder = useMemo(() => {
    if (!scope) return allNodes;
    const owns = (name: string | null) =>
      scope.driver === null
        ? (name ?? null) === (scope.node ?? null)
        : (byNode.get(name) ?? []).some(
            (r) => r.driver === scope.driver && (scope.anyNode || (r.node ?? null) === scope.node),
          );
    const mine = allNodes.filter(owns);
    if (mine.length === 0 && scope.driver !== null && !scope.anyNode) return [scope.node];
    return mine;
  }, [scope, allNodes, byNode]);

  function failed(verb: string, name: string, node: string | null, err: unknown) {
    const where = labelOf(node ?? localName) ?? "this machine";
    setActionError(`Could not ${verb} ${name} on ${where}: ${describeError(err)}`);
  }

  async function remove(row: Row) {
    const key = `${row.node ?? ""}/${row.runtime ?? row.driver ?? ""}:remove`;
    setBusy(key);
    setActionError(null);
    try {
      const target = targetFor(row.node, localName);
      if (row.runtime) {
        await api.delete<void>(target, `/v1/runtimes/${encodeURIComponent(row.runtime)}`);
      } else if (row.driver) {
        await api.delete<void>(target, `/v1/components/${encodeURIComponent(row.driver)}`);
      }
      if (scope?.driver && scope.driver === row.driver) {
        const sel = formatSelection({ type: "backendsNode", node: row.node, name: null });
        router.replace(`/inference?sel=${encodeURIComponent(sel)}`);
      }
      await load();
    } catch (err) {
      failed("remove", row.runtime ?? row.driver ?? "this backend", row.node, err);
    } finally {
      setBusy(null);
    }
  }

  async function setAutoStart(node: string | null, runtime: string, value: boolean) {
    setBusy(`${node ?? ""}/${runtime}:autoStart`);
    setActionError(null);
    try {
      await api.put(
        targetFor(node, localName),
        `/v1/runtimes/${encodeURIComponent(runtime)}/auto-start`,
        { autoStart: value },
      );
      return true;
    } catch (err) {
      failed("change whether Eugene starts", runtime, node, err);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function act(node: string | null, runtime: string, action: "start" | "stop" | "restart") {
    const key = `${node ?? ""}/${runtime}:${action}`;
    setBusy(key);
    setActionError(null);
    try {
      await api.post(
        targetFor(node, localName),
        `/v1/runtimes/${encodeURIComponent(runtime)}/${action}`,
        {},
      );
      await load();
    } catch (err) {
      failed(action, runtime, node, err);
    } finally {
      setBusy(null);
    }
  }

  return {
    picker,
    localName,
    contexts,
    scope,
    sources,
    now,
    gaps,
    actionError,
    setActionError,
    busy,
    rows,
    details,
    controlRoot,
    byNode,
    nodeOrder,
    remove,
    setAutoStart,
    act,
  };
}
