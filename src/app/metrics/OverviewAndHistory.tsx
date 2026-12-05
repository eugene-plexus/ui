"use client";

import Link from "next/link";

import { DashboardSection } from "@/components/GatewayOperations";
import { HourChart, RequestOutcomes, StatTile } from "@/components/MetricsCharts";
import { percentage } from "@/lib/gatewayDashboard";
import { compact, dayLabel, msLabel, type HourPoint, type Tiles } from "@/lib/metricsCharts";

import {
  ms,
  REFUSAL_WORDS,
  SERIES,
  SERIES_ERROR,
  SERIES_SOFT,
  type Band,
  type MetricsSummary,
} from "./types";

/** The line (row 11): how long requests waited in it over the window, what
 * waits now, what was refused and why, and what the wait did. Nothing is
 * shown when nothing waited, so an idle install keeps a quiet page. */
export function WaitingInLine({
  totals,
  summary,
}: {
  totals: MetricsSummary | null;
  summary: MetricsSummary;
}) {
  const groups = totals?.groups ?? summary.groups;
  const queued = groups.find((g) => g.queuedMs)?.queuedMs ?? null;
  const moves = groups.reduce((n, g) => n + (g.tierMoves ?? 0), 0);
  const outran = groups.reduce((n, g) => n + (g.outranReserve ?? 0), 0);
  const waiting = (summary.queue ?? []).filter((q) => Object.values(q.waiting).some((n) => n > 0));
  const refused = Object.entries(summary.refused ?? {}).filter(([, n]) => n > 0);
  if (!queued && waiting.length === 0 && refused.length === 0 && !moves && !outran) return null;
  return (
    <section
      aria-label="Waiting in line"
      className="font-ui mb-6 space-y-2 rounded-[var(--radius)] border border-[color:var(--border)] p-3 text-sm"
    >
      <h2 className="font-semibold">Waiting in line</h2>
      {queued && (
        <p className="flex flex-wrap items-baseline gap-2">
          <span>Waited in line</span>
          <strong>{ms(queued.p50)}</strong>
          <span className="text-[color:var(--muted)]">
            median · {ms(queued.p95 ?? queued.p90)} p95
          </span>
        </p>
      )}
      {waiting.length > 0 && (
        <ul className="space-y-1">
          {waiting.map((q) => {
            const total = Object.values(q.waiting).reduce((n, v) => n + v, 0);
            const what = q.runtime
              ? `${q.model ?? q.runtime}${q.node ? ` on ${q.node}` : ""}`
              : null;
            const bands = (Object.entries(q.waiting) as [Band, number][])
              .filter(([, n]) => n > 0)
              .map(([band, n]) => `${n} ${band === "sheddable" ? "dropped first" : band}`)
              .join(", ");
            return (
              <li key={`${q.model}|${q.runtime}|${q.node}`} className="flex flex-wrap gap-2">
                <span>
                  {what
                    ? `${total} waiting for ${what}`
                    : `${total} waiting for its key's turn (${q.model ?? "any model"})`}
                </span>
                <span className="text-[color:var(--muted)]">
                  {bands}
                  {q.slots ? ` · ${q.running} of ${q.slots} slots busy` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {refused.length > 0 && (
        <p>
          {`Refused: ${refused
            .map(([code, n]) => `${n} ${REFUSAL_WORDS[code] ?? code}`)
            .join(", ")}`}
        </p>
      )}
      {moves > 0 && <p>{`Moved to the next target after waiting: ${moves}`}</p>}
      {outran > 0 && (
        <p>
          {`Answers longer than the room kept for them: ${outran}. `}
          <Link href="/config?sel=gateway#answerReserveFloorTokens" className="underline">
            Raise the smallest room kept for an answer
          </Link>
        </p>
      )}
    </section>
  );
}

export function OverviewAndHistory({
  tiles,
  totals,
  summary,
  points,
  long,
  anyStreamed,
  anyDecode,
}: {
  tiles: Tiles | null;
  totals: MetricsSummary | null;
  summary: MetricsSummary;
  points: HourPoint[];
  long: boolean;
  anyStreamed: boolean;
  anyDecode: boolean;
}) {
  return (
    <>
      {tiles && tiles.requests > 0 && (
        <section
          id="overview"
          aria-label="Window at a glance"
          className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
        >
          <StatTile
            label="Requests"
            value={compact(tiles.requests)}
            sub="recorded in selected window"
          />
          <StatTile
            label="Failed"
            value={compact(tiles.errors)}
            sub={
              tiles.requests > 0
                ? `${percentage(tiles.errors, tiles.requests)} of requests`
                : undefined
            }
            tone="error"
          />
          <StatTile
            label="Failed over"
            value={compact(tiles.cascaded)}
            sub="tried more than one backend"
          />
          <StatTile
            label={long ? "Mean latency" : "Median latency"}
            value={tiles.latencyP50 !== null ? ms(tiles.latencyP50) : null}
            sub="whole request"
          />
          <StatTile
            label="First token"
            value={tiles.ttftP50 !== null ? ms(tiles.ttftP50) : null}
            sub="median, streamed requests"
          />
          <StatTile
            label="Decode speed"
            value={tiles.decodeP50 !== null ? `${tiles.decodeP50.toFixed(1)} tok/s` : null}
            sub={
              tiles.decodeP50 !== null
                ? `median over ${tiles.decodeSamples} streamed request${
                    tiles.decodeSamples === 1 ? "" : "s"
                  }`
                : "needs streamed requests with token counts"
            }
          />
          <RequestOutcomes requests={tiles.requests} errors={tiles.errors} />
        </section>
      )}

      <WaitingInLine totals={totals} summary={summary} />

      {points.length > 1 && tiles && tiles.requests > 0 && (
        <DashboardSection
          id="history"
          title="Performance over time"
          description={
            long
              ? "Daily buckets · counts summed, latency is the mean · local time"
              : "Hourly buckets · edge buckets may be partial · local time"
          }
        >
          <div aria-label="History" className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <HourChart
              title="Requests"
              points={points}
              timeLabel={long ? dayLabel : undefined}
              per={long ? "day" : "hour"}
              kind="bars"
              format={(v) => compact(Math.round(v))}
              series={[{ name: "Requests", value: (p) => p.requests, color: SERIES }]}
            />
            <HourChart
              title="Failed"
              caption="requests no backend served"
              points={points}
              timeLabel={long ? dayLabel : undefined}
              per={long ? "day" : "hour"}
              kind="bars"
              format={(v) => compact(Math.round(v))}
              series={[{ name: "Failed", value: (p) => p.errors, color: SERIES_ERROR }]}
            />
            {long ? (
              <HourChart
                title="Latency"
                caption="whole request, mean per day"
                points={points}
                timeLabel={dayLabel}
                per="day"
                kind="lines"
                format={(v) => msLabel(v)}
                series={[{ name: "mean", value: (p) => p.latencyMean ?? null, color: SERIES }]}
              />
            ) : (
              <HourChart
                title="Latency"
                caption="whole request, per hour"
                points={points}
                kind="lines"
                format={(v) => msLabel(v)}
                series={[
                  { name: "p50", value: (p) => p.latencyP50, color: SERIES },
                  { name: "p90", value: (p) => p.latencyP90, color: SERIES_SOFT },
                ]}
              />
            )}
            {anyDecode ? (
              <HourChart
                title="Decode speed"
                caption="tokens per second after the first token"
                points={points}
                kind="lines"
                format={(v) => `${v.toFixed(1)} tok/s`}
                axisFormat={(v) => `${Math.round(v)}`}
                series={[{ name: "tok/s (p50)", value: (p) => p.decodeP50, color: SERIES }]}
              />
            ) : anyStreamed ? (
              <HourChart
                title="First token"
                caption="median, streamed requests"
                points={points}
                kind="lines"
                format={(v) => msLabel(v)}
                series={[{ name: "TTFT (p50)", value: (p) => p.ttftP50, color: SERIES }]}
              />
            ) : null}
            {anyDecode && anyStreamed && (
              <HourChart
                title="First token"
                caption="median, streamed requests"
                points={points}
                kind="lines"
                format={(v) => msLabel(v)}
                series={[{ name: "TTFT (p50)", value: (p) => p.ttftP50, color: SERIES }]}
              />
            )}
            <HourChart
              title="Failovers & cold starts"
              caption={long ? "requests per day" : "requests per hour"}
              points={points}
              timeLabel={long ? dayLabel : undefined}
              per={long ? "day" : "hour"}
              kind="lines"
              format={(v) => compact(Math.round(v))}
              series={[
                { name: "Failovers", value: (p) => p.cascaded ?? null, color: SERIES },
                {
                  name: "Cold starts",
                  value: (p) => p.swappedIn ?? null,
                  color: SERIES_SOFT,
                },
              ]}
            />
          </div>
        </DashboardSection>
      )}
    </>
  );
}
