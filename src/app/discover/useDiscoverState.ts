"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useDownloads } from "@/components/DownloadsPanel";
import { ApiError, api, displayFailure, type DisplayFailure } from "@/lib/api";
import { rememberDownloadTarget } from "@/lib/downloadHandoff";
import { engineLists, hubFormatFor, runsHubModelsAsTheyAre } from "@/lib/eligibility";
import { useTargetNode } from "@/lib/nodeBudget";
import { startDownloadAndRun } from "@/lib/oneClickRun";
import { DEFAULT_PLANNED_CONTEXT, usePlannedContext } from "@/lib/plannedContext";
import { shortName } from "@/lib/starter";
import { useCandidateEligibility, useNodeEngines } from "@/lib/useEligibility";
import type {
  CatalogueSearchPage,
  CatalogueSearchResult,
  CatalogueSort,
  CatalogueSourceStatus,
  Download,
  HostHardware,
  StarterModel,
} from "@/lib/types";

import {
  KIND_LABEL,
  kindQuery,
  PREFS_KEY,
  SEARCH_DEBOUNCE_MS,
  SORT_LABEL,
  selectionFromParams,
  type DiscoverPrefs,
  type KindFilter,
  type LevelFilter,
  type Selection,
} from "./shared";

export function useDiscoverState() {
  const router = useRouter();
  const replace = router.replace;
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  // The filter the person chose; until they choose, the default below.
  const [chosenLevel, setChosenLevel] = useState<LevelFilter | null>(null);
  const [sort, setSort] = useState<CatalogueSort>("downloads");
  // Row 67a-2: which kind of model the hub is asked for.
  const [kind, setKind] = useState<KindFilter>("");
  const [results, setResults] = useState<CatalogueSearchResult[] | null>(null);
  // What each source answered (LS4); null when the search failed.
  const [statuses, setStatuses] = useState<CatalogueSourceStatus[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<DisplayFailure | null>(null);

  // `?repo=` seeds the selection, so a reload keeps the repo open and a
  // link from anywhere else lands on the detail — the `?sel=` rule the
  // tree already follows, applied to this screen's own subject.
  const [selection, setSelection] = useState<Selection | null>(() =>
    selectionFromParams(new URLSearchParams(searchParams.toString())),
  );
  const queryString = searchParams.toString();
  useEffect(() => {
    setSelection(selectionFromParams(new URLSearchParams(queryString)));
  }, [queryString]);
  const chooseSelection = useCallback(
    (next: Selection) => {
      setSelection(next);
      const params = new URLSearchParams(window.location.search);
      for (const name of ["repo", "source", "listed", "download"]) params.delete(name);
      params.set("repo", next.repo);
      if (next.source) params.set("source", next.source);
      if (next.listed) params.set("listed", `${next.listed.engine}:${next.listed.id}`);
      replace(`/discover?${params}`, { scroll: false });
    },
    [replace],
  );
  // CX4: the one planned context, unless the person tries another here; a
  // try is not saved, so the next visit starts from the setting again.
  const planned = usePlannedContext();
  const [tried, setContextLength] = useState<number | null>(null);
  const contextLength = tried ?? planned ?? DEFAULT_PLANNED_CONTEXT;
  // What the library made of the query: `repo` means it parsed as a
  // pasted reference and `results` holds that one repo.
  const [interpreted, setInterpreted] = useState<"search" | "repo">("search");
  const [starterBusy, setStarterBusy] = useState<string | null>(null);
  // The starter card's own refusal, shown on the card that was pressed.
  // It went to the search results' error line, in the other column.
  const [starterError, setStarterError] = useState<DisplayFailure | null>(null);

  const [hardware, setHardware] = useState<HostHardware | null>(null);
  // Whose memory the verdicts are about: the chosen node's, defaulting
  // to this one. The library's own reading below is about the host the
  // library runs on, which on a multi-host install is a different
  // machine -- see `nodeBudget.ts`.
  const { nodes, selected, select, budget, loaded: nodesLoaded } = useTargetNode();
  // Which engines the verdicts are about: the picked node's, as its own
  // agent reports them (LS2). The Library judges; this page only asks.
  const { engines, error: enginesError } = useNodeEngines(selected?.target ?? null);
  const where = selected?.label ?? "this machine";
  // Troy, 2026-10-09: open on *Works here now* when an engine here runs a
  // hub's models as they are; on *Everything* otherwise, so a node with no
  // engine, or Strata alone, does not open on an empty list.
  const enginesKnown =
    nodesLoaded && (selected === null || engines !== null || enginesError !== null);
  const level: LevelFilter = chosenLevel ?? (runsHubModelsAsTheyAre(engines) ? "works_here" : "");
  // The node's engines' own lists (LS4), sent with the search as `accepts`
  // is sent to the judge.
  const lists = useMemo(() => (engines ? engineLists(engines) : null), [engines]);
  const { downloads, reload: reloadDownloads, active } = useDownloads();
  // Files a transfer is writing right now, by their path in the repo.
  const inFlightFiles = useMemo(
    () =>
      new Set(
        downloads
          .filter((d) => !["done", "failed", "cancelled"].includes(d.state))
          .flatMap((d) => d.files.map((f) => f.path)),
      ),
    [downloads],
  );
  const [showDownloads, setShowDownloads] = useState(false);
  useEffect(() => {
    const revealDownloads = () => {
      if (window.location.hash === "#downloads") setShowDownloads(true);
    };
    revealDownloads();
    window.addEventListener("hashchange", revealDownloads);
    return () => window.removeEventListener("hashchange", revealDownloads);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(query.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [query]);

  // Preferences restored after mount, the way the playground does it —
  // a lazy initializer reading localStorage would render differently
  // than the static export's prerender and React would warn.
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const prefs = JSON.parse(raw) as DiscoverPrefs;
        const chosen = prefs.chosenLevel;
        if (chosen === "" || chosen === "works_here" || chosen === "other_engine") {
          setChosenLevel(chosen);
        }
        if (typeof prefs.sort === "string" && prefs.sort in SORT_LABEL) setSort(prefs.sort);
        if (typeof prefs.kind === "string" && prefs.kind in KIND_LABEL) setKind(prefs.kind);
      }
    } catch {
      // Private mode or a stale shape: the defaults stand.
    }
    setPrefsLoaded(true);
  }, []);

  useEffect(() => {
    if (!prefsLoaded) return;
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          ...(chosenLevel !== null ? { chosenLevel } : {}),
          sort,
          ...(kind ? { kind } : {}),
        } satisfies DiscoverPrefs),
      );
    } catch {
      // The screen just does not remember.
    }
  }, [prefsLoaded, chosenLevel, sort, kind]);

  useEffect(() => {
    void (async () => {
      try {
        setHardware(await api.get<HostHardware>("library", "/v1/hardware"));
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return;
        // Fit verdicts will say "no GPU detected" on their own; a failed
        // hardware read is not worth a page-level error.
      }
    })();
  }, []);

  // **Only the newest search may answer.**
  const searchSeq = useRef(0);
  // A filter whose engines all load one format asks the hub for that
  // format only, so a page of thirty is not mostly rows it then hides. Not
  // for an image kind: the format is the language-model engines' answer.
  const hubFormat = kind ? null : hubFormatFor(level === "" ? null : level, engines);
  const search = useCallback(async () => {
    const mine = ++searchSeq.current;
    const current = () => mine === searchSeq.current;
    setSearching(true);
    setSearchError(null);
    try {
      // Every source together; the node's engines' lists go with it.
      const page = await api.post<CatalogueSearchPage>("library", "/v1/catalogue/search", {
        sort,
        limit: 30,
        ...(debouncedQuery ? { q: debouncedQuery } : {}),
        ...(hubFormat ? { format: hubFormat } : {}),
        ...kindQuery(kind),
        ...(lists ? { engines: lists } : {}),
      });
      if (!current()) return;
      setResults(page.results ?? []);
      setStatuses(page.sources ?? null);
      setInterpreted(page.interpretedAs === "repo" ? "repo" : "search");
      // A pasted link named one repo. Selecting it is the whole point:
      // making someone click the only row is the click this removes.
      if (page.interpretedAs === "repo" && page.interpretedFrom) {
        const row = (page.results ?? [])[0];
        chooseSelection({
          repo: page.interpretedFrom,
          source: row?.hubSource ?? null,
          listed: null,
        });
      }
    } catch (err) {
      if (!current()) return;
      if (err instanceof ApiError && err.status === 401) return;
      setResults([]);
      setStatuses(null);
      setInterpreted("search");
      setSearchError(displayFailure(err));
    } finally {
      if (current()) setSearching(false);
    }
  }, [debouncedQuery, hubFormat, sort, kind, lists, chooseSelection]);

  // Every row's facts, judged in one call; a row is as good as its best format.
  const rowFacts = useMemo(() => (results ?? []).flatMap((r) => r.facts ?? []), [results]);
  const { byId: rowVerdicts, error: eligibilityError } = useCandidateEligibility(engines, rowFacts);

  /** Fetch a starter entry's one recommended file. */
  const downloadStarter = useCallback(
    async (model: StarterModel) => {
      setStarterBusy(model.repo);
      setStarterError(null);
      try {
        const created = await api.post<Download>("library", "/v1/downloads", {
          repo: model.repo,
          revision: "main",
          files: [model.file],
        });
        rememberDownloadTarget(created.id, selected);
        chooseSelection({ repo: model.repo, source: null, listed: null });
        await reloadDownloads();
      } catch (err) {
        setStarterError(displayFailure(err));
      } finally {
        setStarterBusy(null);
      }
    },
    [reloadDownloads, selected, chooseSelection],
  );

  /** The pick, downloaded and run on the picked machine: one task in the
   * tray, as Home's "Download and run" (CX1). */
  const downloadAndRunStarter = useCallback(
    async (model: StarterModel) => {
      if (!selected) return;
      setStarterBusy(model.repo);
      setStarterError(null);
      startDownloadAndRun(
        {
          repo: model.repo,
          file: model.file,
          label: shortName(model.baseModel),
          sizeBytes: model.sizeBytes,
        },
        selected,
      );
      chooseSelection({ repo: model.repo, source: null, listed: null });
      try {
        await reloadDownloads();
      } finally {
        setStarterBusy(null);
      }
    },
    [reloadDownloads, selected, chooseSelection],
  );

  // Not before the node's engines are known: the filter's default and the
  // lists sent both rest on them, and a first search without them is spent
  // twice.
  useEffect(() => {
    if (enginesKnown) void search();
  }, [search, enginesKnown]);

  return {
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
  };
}
