"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ApiError, api, describeError } from "@/lib/api";
import { dailyPoints, hourlyPoints, tilesFrom, totalsFromHours } from "@/lib/metricsCharts";
import type { ClientUsageSummary, PersonList, RoutingTableView } from "@/lib/types";
import { usePolling } from "@/lib/usePolling";

import { LONG_HOURS, POLL_MS, settle, type MetricRequest, type MetricsSummary } from "./types";

export function useMetricsData() {
  const [hours, setHours] = useState(24);
  const [model, setModel] = useState<string>("");
  const [summary, setSummary] = useState<MetricsSummary | null>(null);
  const [totals, setTotals] = useState<MetricsSummary | null>(null);
  const [hourly, setHourly] = useState<MetricsSummary | null>(null);
  const [clientUsage, setClientUsage] = useState<ClientUsageSummary | null>(null);
  const [recent, setRecent] = useState<MetricRequest[] | null>(null);
  const [routing, setRouting] = useState<RoutingTableView | null>(null);
  const [routingError, setRoutingError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);
  const [recentError, setRecentError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [disabled, setDisabled] = useState(false);
  const [loading, setLoading] = useState(true);
  // Which selection the numbers on screen are for. Changing the window
  // or the model starts a new read, and nothing used to discard an older
  // one still in flight: the last week's read, slower than the hour's,
  // could land after it and put a week of numbers under "Last hour".
  const selection = `${hours}|${model}|${outcome}`;
  const [shownFor, setShownFor] = useState<string | null>(null);
  const readSeq = useRef(0);
  // When the numbers on screen were read, and whether a Refresh press is
  // still waiting. The button used to give no sign it had done anything.
  const [readAt, setReadAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Each person's name, so Recent requests says who and not an ID (CX1).
  // Soft: only the owner and directory administrators may read the list,
  // and anyone else sees the ID as before.
  const [personNames, setPersonNames] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    void api
      .get<PersonList>("control", "/v1/people")
      .then((list) =>
        setPersonNames(
          new Map((list.people ?? []).map((p) => [p.id, p.displayName?.trim() || p.name])),
        ),
      )
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    const seq = ++readSeq.current;
    const current = () => seq === readSeq.current;
    setError(null);
    try {
      const since = encodeURIComponent(new Date(Date.now() - hours * 3600_000).toISOString());
      const scoped = model ? `&model=${encodeURIComponent(model)}` : "";
      const modelOnly = model ? `model=${encodeURIComponent(model)}&` : "";
      // `since` stays the LAST query parameter on the /v1/metrics reads:
      // the window test parses it off the URL tail.
      // The two side reads fail on their own. An older gateway has no
      // `/v1/metrics/clients`, and one refused read used to reject the
      // whole `Promise.all` and leave the page showing only an error.
      const [[s, t, h], r, c, capacity] = await Promise.all([
        Promise.all([
          api.get<MetricsSummary>("gateway", `/v1/metrics?${modelOnly}since=${since}`),
          api.get<MetricsSummary>("gateway", `/v1/metrics?groupBy=total${scoped}&since=${since}`),
          api.get<MetricsSummary>(
            "gateway",
            `/v1/metrics?groupBy=total&bucket=hour${scoped}&since=${since}`,
          ),
        ]),
        settle(
          api.get<{ requests: MetricRequest[] }>(
            "gateway",
            `/v1/metrics/requests?${modelOnly}${outcome ? `outcome=${outcome}&` : ""}limit=25`,
          ),
        ),
        settle(api.get<ClientUsageSummary>("gateway", `/v1/metrics/clients?since=${since}`)),
        settle(api.get<RoutingTableView>("gateway", "/v1/admin/routing")),
      ]);
      if (!current()) return;
      setSummary(s);
      setTotals(t);
      setHourly(h);
      setRouting(capacity.ok && Array.isArray(capacity.value.slots) ? capacity.value : null);
      setRoutingError(capacity.ok ? null : describeError(capacity.error));
      if (c.ok) {
        setClientUsage(c.value);
        setClientError(null);
      } else {
        setClientUsage(null);
        setClientError(describeError(c.error));
      }
      if (r.ok) {
        setRecent(r.value.requests ?? []);
        setRecentError(null);
      } else {
        setRecent(null);
        setRecentError(describeError(r.error));
      }
      setDisabled(false);
      setShownFor(`${hours}|${model}|${outcome}`);
      setReadAt(Date.now());
    } catch (e) {
      if (!current()) return;
      // 503 is the gateway saying metrics are switched off, which is a
      // different thing from an error and gets a different screen: one
      // has a fix on the Config page, the other does not.
      if (e instanceof ApiError && e.status === 503) {
        setDisabled(true);
      } else {
        // The gateway's own sentence when it wrote one. `e.message` is
        // the status line ("HTTP 500 …"), which says a read failed and
        // not why.
        setError(describeError(e));
      }
    } finally {
      if (current()) setLoading(false);
    }
  }, [hours, model, outcome]);

  // Poll rather than refresh-only, and keep the previous render while a
  // refetch is in flight — no skeleton, no layout jump.
  usePolling(load, POLL_MS);

  const long = hours > LONG_HOURS;
  const tiles = useMemo(() => {
    const kept = totals ? tilesFrom(totals.groups) : null;
    if (!long || !hourly) return kept;
    // A long window's counts are the hours' sums, rollups included; its
    // first token and decode speed are the kept requests' medians.
    const sums = totalsFromHours(hourly.groups);
    return {
      requests: sums.requests,
      errors: sums.errors,
      cascaded: sums.cascaded,
      swappedIn: sums.swappedIn,
      latencyP50: sums.latencyMean,
      ttftP50: kept?.ttftP50 ?? null,
      decodeP50: kept?.decodeP50 ?? null,
      decodeSamples: kept?.decodeSamples ?? 0,
    };
  }, [totals, hourly, long]);

  const points = useMemo(
    () =>
      hourly
        ? (long ? dailyPoints : hourlyPoints)(hourly.groups, hourly.windowStart, hourly.windowEnd)
        : [],
    [hourly, long],
  );

  const models = useMemo(() => {
    const names = new Set<string>();
    for (const g of summary?.groups ?? []) if (g.model) names.add(g.model);
    for (const slot of routing?.slots ?? []) names.add(slot.model);
    if (model) names.add(model);
    return [...names].sort();
  }, [summary, model, routing]);

  const anyStreamed = points.some((p) => p.ttftP50 !== null);
  const anyDecode = points.some((p) => p.decodeP50 !== null);

  const exportSnapshot = useCallback(() => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            readAt: new Date(readAt!).toISOString(),
            selection: { hours, model: model || null },
            scopes: {
              capacity: "current, all models",
              clients: "selected window, all models",
              recent: "latest 25 retained matching requests, independent of time window",
              recentOutcome: outcome || "all",
            },
            summary,
            totals,
            hourly,
            routing,
            routingError,
            clientUsage,
            clientError,
            recent,
            recentError,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `gateway-metrics-${new Date(readAt!).toISOString().replace(/[:.]/g, "-")}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [
    readAt,
    hours,
    model,
    outcome,
    summary,
    totals,
    hourly,
    routing,
    routingError,
    clientUsage,
    clientError,
    recent,
    recentError,
  ]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  return {
    hours,
    setHours,
    model,
    setModel,
    outcome,
    setOutcome,
    summary,
    totals,
    routing,
    routingError,
    clientUsage,
    clientError,
    recent,
    recentError,
    error,
    disabled,
    loading,
    selection,
    shownFor,
    readAt,
    refreshing,
    personNames,
    long,
    tiles,
    points,
    models,
    anyStreamed,
    anyDecode,
    exportSnapshot,
    refresh,
  };
}
