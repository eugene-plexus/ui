"use client";

/**
 * What each backend actually did.
 *
 * The questions this page exists to answer, in the order they get
 * asked:
 *
 *   1. How fast does it feel — first token, and decode speed?
 *   2. Which of my backends is faster for this model?
 *   3. Is anything failing?
 *   4. What is idle unload costing me?
 *   5. Is a later tier quietly serving everything?
 *   6. What did last night look like?
 *
 * Three restraints are deliberate and should survive edits.
 *
 * **"Unreported" is not "zero".** A backend that did not report token
 * counts leaves `tokensPerSecond` null. Rendering that as `0 tok/s` says
 * "slow" where it means "unmeasured", and the operator cannot recover
 * the difference from the screen. The same rule covers `ttftMs` and
 * `decodeTokensPerSecond` (null when nothing streamed) and every chart
 * point (a missing hour breaks the line rather than drawing a zero).
 *
 * **These numbers describe this box only.** Not a benchmark, and not a
 * ranking of hardware. Same line M3 locked for quant guidance: state
 * what happened here, never what is better in general.
 *
 * **A small sample says so.** Generation latency is long-tailed and a
 * first request against a cold backend can be twenty times a warm one,
 * so a median over two samples is nearly meaningless. The sample count
 * is shown next to every throughput figure rather than buried.
 *
 * Two numbers are deliberately different and both shown: `Tokens/sec`
 * is the whole serving attempt (prefill included), `Decode` is tokens
 * over the time after the first streamed event. The gap between them IS
 * the prefill cost — collapsing them into one number was the defect.
 *
 * The overview charts read `groupBy=total`, because percentiles cannot
 * be recombined client-side: the install-wide p50 is the server's to
 * compute over raw rows, never a merge of per-backend p50s.
 */

import Link from "next/link";
import { Activity, Download, Radio } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { GatewayCapacity, GatewayEfficiency } from "@/components/GatewayOperations";
import { MetricsExportPanel } from "@/components/MetricsExport";
import { durationLabel } from "@/lib/gatewayDashboard";
import { withContext } from "@/lib/modelContext";
import { clockTime } from "@/lib/relativeTime";
import { useServedContexts } from "@/lib/useServedContexts";

import { BackendComparison } from "./BackendComparison";
import { ClientUsageAndRequests } from "./ClientUsageAndRequests";
import { OverviewAndHistory } from "./OverviewAndHistory";
import { WINDOWS } from "./types";
import { useMetricsData } from "./useMetricsData";

export default function MetricsPage() {
  const contexts = useServedContexts();
  const {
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
  } = useMetricsData();

  return (
    <AppShell
      controls={
        <>
          <select
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            aria-label="Time window"
            className="font-ui rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-1 text-sm"
          >
            {WINDOWS.map((w) => (
              <option key={w.hours} value={w.hours}>
                {w.label}
              </option>
            ))}
          </select>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            aria-label="Model"
            className="font-ui max-w-72 rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-1 text-sm"
          >
            <option value="">All models</option>
            {models.map((m) => (
              <option key={m} value={m}>
                {withContext(m, contexts(m))}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!summary || shownFor !== selection || !!error || disabled}
            onClick={exportSnapshot}
            className="action-button font-ui inline-flex items-center gap-2 rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-1 text-sm disabled:opacity-50"
          >
            <Download size={14} aria-hidden />
            Export
          </button>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="action-button font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-1 text-sm transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:opacity-50"
          >
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
          {readAt !== null && (
            <span data-testid="metrics-as-of" className="font-ui text-sm text-[color:var(--muted)]">
              as of {clockTime(readAt)}
            </span>
          )}
          {/* The previous numbers stay while the new ones load (no
              skeleton, no jump), so say they are the previous ones. */}
          {shownFor !== null && shownFor !== selection && (
            <span
              data-testid="metrics-updating"
              role="status"
              className="font-ui text-sm text-[color:var(--muted)]"
            >
              Updating…
            </span>
          )}
        </>
      }
    >
      {/* The shell is h-dvh with overflow hidden, so the page owns its
          scroll. Without this the dashboard renders below the fold with
          no way to reach it — found by Troy on the live install, whose
          copy/paste grabbed rows no scrollbar could. */}
      <main data-testid="metrics-scroll" className="relative z-10 min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
          <header className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-[color:var(--border)] pb-5">
            <div>
              <p className="font-ui mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest text-[color:var(--muted)]">
                <Activity size={15} aria-hidden />
                GATEWAY OBSERVABILITY
              </p>
              <h1 className="font-ui text-3xl font-semibold tracking-tight">
                Traffic. Performance. Reliability.
              </h1>
              <p className="mt-2 text-sm text-[color:var(--muted)]">
                Every request through this gateway, from routing decision to final token.
              </p>
            </div>
            <div className="font-ui space-y-2 text-xs text-[color:var(--muted)]">
              <p className="flex items-center gap-2">
                <Radio size={14} aria-hidden />
                Auto-refresh every 15 seconds
              </p>
              {summary && readAt && (
                <p title={new Date(summary.gatewayStartedAt).toLocaleString()}>
                  Gateway uptime · {durationLabel(readAt - Date.parse(summary.gatewayStartedAt))}
                </p>
              )}
            </div>
            <nav
              aria-label="Dashboard sections"
              className="font-ui flex w-full flex-wrap gap-x-5 gap-y-2 text-xs"
            >
              {[
                ["overview", "Overview"],
                ["history", "Performance"],
                ["capacity", "Capacity"],
                ["efficiency", "Efficiency"],
                ["requests", "Requests"],
                ["export", "Export"],
              ].map(([id, label]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className="underline decoration-[color:var(--border)] underline-offset-4 hover:decoration-current"
                >
                  {label}
                </a>
              ))}
            </nav>
          </header>

          {loading && <p className="font-ui text-sm text-[color:var(--muted)]">Loading…</p>}

          {disabled && (
            <section className="rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] p-4">
              <h2 className="font-ui mb-2 text-base font-semibold">Not recording</h2>
              <p className="text-sm leading-relaxed text-[color:var(--muted)]">
                This gateway is not retaining request metrics. Turn on{" "}
                <span className="font-mono">Retain request metrics</span> on the{" "}
                <Link href="/config?sel=gateway#metricsEnabled" className="underline">
                  Settings page
                </Link>
                ; saving it restarts the gateway. Earlier traffic is not recovered.
              </p>
            </section>
          )}

          {error && (
            <p className="text-status-error font-ui text-sm" role="alert">
              {error}
            </p>
          )}
          {error && summary && (
            <p
              role="status"
              className="status-warn mb-4 rounded-[var(--radius)] border p-3 text-sm"
            >
              Refresh failed. Showing the last successful snapshot from{" "}
              {readAt ? clockTime(readAt) : "an earlier read"}.
            </p>
          )}

          {summary && !disabled && shownFor === selection && (
            <>
              {summary.rowsDropped > 0 && (
                <p
                  className="font-ui mb-4 rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2 text-sm"
                  role="status"
                >
                  {summary.rowsDropped.toLocaleString()} measurement
                  {summary.rowsDropped === 1 ? "" : "s"} were dropped because the recorder could not
                  keep up, so these numbers are a sample. Inference was not affected.
                </p>
              )}
              {summary.truncated && !long && (
                <p className="font-ui mb-4 text-sm text-[color:var(--muted)]">
                  Part of this window is older than the retention setting, so it is not included.
                </p>
              )}
              {summary.truncated && long && (
                <p
                  data-testid="metrics-long-window"
                  className="font-ui mb-4 text-sm text-[color:var(--muted)]"
                >
                  Hours older than the retention setting come from hourly totals: counts and mean
                  latency, no percentiles. First token, decode speed and the tables below cover the
                  requests kept whole.
                </p>
              )}

              <OverviewAndHistory
                tiles={tiles}
                totals={totals}
                summary={summary}
                points={points}
                long={long}
                anyStreamed={anyStreamed}
                anyDecode={anyDecode}
              />

              <GatewayCapacity routing={routing} error={routingError} readAt={readAt} />
              <GatewayEfficiency total={totals?.groups[0]} />

              <BackendComparison summary={summary} contexts={contexts} />

              <ClientUsageAndRequests
                clientUsage={clientUsage}
                clientError={clientError}
                outcome={outcome}
                setOutcome={setOutcome}
                recent={recent}
                recentError={recentError}
                personNames={personNames}
                contexts={contexts}
              />

              <p className="mt-8 text-[0.6875rem] text-[color:var(--muted)]">
                Recorded on this machine, beside the gateway&rsquo;s config. Nothing is sent
                anywhere unless you name a collector under Export, and then only counters, timings
                and traces: never a prompt or an answer. A standby promoted later starts with no
                history.
              </p>
            </>
          )}
          <MetricsExportPanel />
        </div>
      </main>
    </AppShell>
  );
}
