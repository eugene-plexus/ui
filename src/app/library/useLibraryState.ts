"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { useDownloads } from "@/components/DownloadsPanel";
import { ApiError, api, describeError, displayFailure, type DisplayFailure } from "@/lib/api";
import {
  type FitQuestion,
  type ModelEligibility,
  eligibilityEngines,
  judge,
} from "@/lib/eligibility";
import { fitQuestion, useTargetNode } from "@/lib/nodeBudget";
import { postEligibility } from "@/lib/useEligibility";
import { usePolling } from "@/lib/usePolling";
import type {
  EngineDescriptor,
  EngineList,
  LibraryModel,
  LibraryModelList,
  ModelRelocated,
  Runtime,
  RuntimeList,
  Scan,
} from "@/lib/types";

import { RUNTIME_POLL_MS, SCAN_POLL_MS } from "./shared";

export function useLibraryState() {
  const [models, setModels] = useState<LibraryModel[] | null>(null);
  const [loadingMoreModels, setLoadingMoreModels] = useState(false);
  const modelsLoad = useRef<AbortController | null>(null);
  const [lastScanAt, setLastScanAt] = useState<string | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [engines, setEngines] = useState<EngineDescriptor[] | null>(null);
  // A failed engine read is not "this node has no engines": treating it
  // as one put "no engine" on every row and hid Run whenever the picked
  // node was slow or down.
  const [enginesError, setEnginesError] = useState<string | null>(null);
  // The Library's verdicts on every model against the picked node's
  // engines (LS1). Null while unknown; the error says why when the Library
  // refused or did not answer.
  const [eligibility, setEligibility] = useState<Map<string, ModelEligibility> | null>(null);
  const [eligibilityError, setEligibilityError] = useState<string | null>(null);
  // What the picked node has LOADED, which neither the library nor the
  // engine list knows -- and without it this page told Troy a model that
  // was serving on Amish_Station would not fit there, and offered to
  // start it. See `lib/runningModel.ts`.
  const [runtimes, setRuntimes] = useState<Runtime[]>([]);
  // Which node Launch goes to, and whose engines and memory the detail
  // pane is about. One choice for both -- see `nodeBudget.ts`.
  const picker = useTargetNode();
  const target = picker.selected?.target ?? null;
  const [selected, setSelected] = useState<string | null>(null);
  // What the last move of a missing model's profiles did, shown on the model
  // that has them now (row 22). Cleared when another model is picked.
  const [moved, setMoved] = useState<ModelRelocated | null>(null);
  // The detail pane holds the "Add a prepared model" form instead (LS3).
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<DisplayFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const { downloads, reload: reloadDownloads, active: activeDownloads } = useDownloads();

  // A finished download links here as `/library?model=<id>`. Applied
  // once, so selecting something else afterwards is not fought by the
  // URL that got you here.
  const searchParams = useSearchParams();
  const requestedModel = searchParams.get("model");
  const requestedNode = searchParams.get("node");
  const [appliedNode, setAppliedNode] = useState(false);
  useEffect(() => {
    if (appliedNode || !requestedNode || !picker.loaded) return;
    if (picker.nodes.some((n) => n.name === requestedNode)) picker.select(requestedNode);
    setAppliedNode(true);
  }, [appliedNode, requestedNode, picker]);
  const [appliedRequest, setAppliedRequest] = useState(false);
  useEffect(() => {
    if (appliedRequest || !requestedModel) return;
    setSelected(requestedModel);
    setAppliedRequest(true);
  }, [appliedRequest, requestedModel]);

  const loadModels = useCallback(async () => {
    modelsLoad.current?.abort();
    const controller = new AbortController();
    modelsLoad.current = controller;
    setLoadingMoreModels(false);
    try {
      let cursor: string | undefined;
      let loaded: LibraryModel[] = [];
      do {
        const params = new URLSearchParams({ limit: "200" });
        if (cursor) params.set("cursor", cursor);
        const list = await api.get<LibraryModelList>("library", `/v1/models?${params}`, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        loaded = [...loaded, ...(list.models ?? [])];
        setModels(loaded);
        setLastScanAt(list.lastScanAt ?? null);
        setError(null);
        cursor = list.nextCursor;
        setLoadingMoreModels(Boolean(cursor));
      } while (cursor);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
      // The library's own sentence, not `err.message`'s status line.
      setError(displayFailure(err));
    } finally {
      if (!controller.signal.aborted) setLoadingMoreModels(false);
    }
  }, []);

  const loadScan = useCallback(async () => {
    try {
      setScan(await api.get<Scan>("library", "/v1/scan"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      // A scan-state read failing is not worth blanking the page; the
      // model list above it is still true.
    }
  }, []);

  useEffect(() => {
    void loadModels();
    void loadScan();
    return () => modelsLoad.current?.abort();
  }, [loadModels, loadScan]);

  // Engines change only when an operator installs one, so this is a
  // one-shot read per node rather than part of any poll -- and it is
  // the PICKED node's engines, because "can this format be launched"
  // is a question about the machine it would be launched on.
  useEffect(() => {
    if (target === null) return;
    let cancelled = false;
    // Unknown again while the new node is asked, so the previous node's
    // engines are never shown as this one's.
    setEngines(null);
    setEnginesError(null);
    void (async () => {
      try {
        const list = await api.get<EngineList>(target, "/v1/engines");
        if (!cancelled) setEngines(list.engines ?? []);
      } catch (err) {
        if (cancelled || (err instanceof ApiError && err.status === 401)) return;
        setEnginesError(describeError(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [target]);

  // Asked again whenever the engines or the models change: one call, and
  // the answer is per node, so the previous node's is cleared first.
  const modelIds = models?.map((m) => m.id).join(",") ?? null;
  // Each engine's own fit on the picked node too (LS6), at the Library's
  // guidance context, as the fit panel is.
  const pickedBudget = picker.selected?.budget ?? null;
  const fitKey = picker.selected ? JSON.stringify(fitQuestion(pickedBudget)) : null;
  useEffect(() => {
    setEligibility(null);
    setEligibilityError(null);
    if (engines === null || modelIds === null) return;
    let cancelled = false;
    void (async () => {
      try {
        const judged = await judge(postEligibility, {
          engines: eligibilityEngines(engines),
          fit: fitKey ? (JSON.parse(fitKey) as FitQuestion) : null,
        });
        if (!cancelled) setEligibility(new Map(judged.models.map((m) => [m.modelId, m])));
      } catch (err) {
        if (cancelled || (err instanceof ApiError && err.status === 401)) return;
        setEligibilityError(describeError(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [engines, modelIds, fitKey]);

  // Soft, and per the picked node: `node:<name>` reaches another
  // machine's own agent, which is the only party that knows what it has
  // loaded. A node that does not answer means "nothing known", which
  // reads on the page as the state before this feature existed.
  const loadRuntimes = useCallback(async () => {
    if (target === null) return;
    try {
      const list = await api.get<RuntimeList>(target, "/v1/runtimes");
      setRuntimes(list.runtimes ?? []);
    } catch {
      setRuntimes([]);
    }
  }, [target]);
  usePolling(loadRuntimes, RUNTIME_POLL_MS, target !== null);

  // Poll only while a walk is in flight, and reload the models once it
  // settles rather than on every tick — the list does not change
  // mid-scan, only at the end when the store is replaced.
  const scanning = scan?.state === "scanning";
  useEffect(() => {
    if (!scanning) return;
    const id = setInterval(() => void loadScan(), SCAN_POLL_MS);
    return () => clearInterval(id);
  }, [scanning, loadScan]);

  // The library scans the destination directory itself when a
  // download finishes, so the thing that goes stale here is the model
  // list. Reload it when the number of active transfers drops.
  const [previousActive, setPreviousActive] = useState(0);
  useEffect(() => {
    if (activeDownloads < previousActive) void loadModels();
    setPreviousActive(activeDownloads);
  }, [activeDownloads, previousActive, loadModels]);

  const [wasScanning, setWasScanning] = useState(false);
  useEffect(() => {
    if (scanning) setWasScanning(true);
    else if (wasScanning) {
      setWasScanning(false);
      void loadModels();
    }
  }, [scanning, wasScanning, loadModels]);

  async function startScan(full: boolean) {
    setBusy(true);
    try {
      setScan(await api.post<Scan>("library", "/v1/scan", { full }));
      setError(null);
    } catch (err) {
      setError(displayFailure(err));
    } finally {
      setBusy(false);
    }
  }

  async function cancelScan() {
    setBusy(true);
    try {
      setScan(await api.delete<Scan>("library", "/v1/scan"));
    } catch (err) {
      setError(displayFailure(err));
    } finally {
      setBusy(false);
    }
  }

  const current = models?.find((m) => m.id === selected) ?? null;

  return {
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
  };
}
