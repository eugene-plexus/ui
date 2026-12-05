"use client";

import Link from "next/link";

import { CopyButton } from "@/components/CopyButton";
import { ModelName } from "@/components/ModelName";
import { logsHref } from "@/lib/logs";
import { formatTimestamp } from "@/lib/relativeTime";
import type { ClientUsageSummary } from "@/lib/types";

import { ms, REFUSAL_WORDS, type MetricRequest } from "./types";

export function ClientUsageAndRequests({
  clientUsage,
  clientError,
  outcome,
  setOutcome,
  recent,
  recentError,
  personNames,
  contexts,
}: {
  clientUsage: ClientUsageSummary | null;
  clientError: string | null;
  outcome: string;
  setOutcome: (v: string) => void;
  recent: MetricRequest[] | null;
  recentError: string | null;
  personNames: Map<string, string>;
  contexts: (model: string) => number | null | undefined;
}) {
  return (
    <>
      {clientError && (
        <section className="section-panel mt-6" aria-label="Usage by client key">
          <h2 className="section-heading font-ui text-base font-semibold">Usage by client key</h2>
          <p className="text-status-error text-sm" role="status">
            Could not read usage by client key: {clientError}
          </p>
        </section>
      )}

      {clientUsage && (
        <section className="section-panel mt-6 overflow-x-auto" aria-label="Usage by client key">
          <h2 className="section-heading font-ui text-base font-semibold">Usage by client key</h2>
          <p className="mb-2 text-sm text-[color:var(--muted)]">
            All models on this gateway in the selected window, whatever the filter above says.
            Tokens are reported usage only; failed attempts may use unreported tokens. This is not a
            billing total.{" "}
            <Link href="/connect" data-testid="metrics-manage-keys" className="underline">
              Manage keys on Connect apps
            </Link>
            .
          </p>
          {clientUsage.truncated && (
            <p role="status" className="status-warn text-sm">
              Older per-key history has expired; these totals cover retained requests only.
            </p>
          )}
          {clientUsage.rowsDropped > 0 && (
            <p role="status" className="status-warn text-sm">
              Some measurements were dropped. Per-key totals are incomplete.
            </p>
          )}
          {clientUsage.clients?.length ? (
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {[
                    "Key",
                    "Requests",
                    "Served",
                    "Failed",
                    "Attempts",
                    "Prompt tokens",
                    "Completion tokens",
                    "Incomplete usage",
                  ].map((heading) => (
                    <th className="p-2" key={heading}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {clientUsage.clients.map((c) => (
                  <tr key={c.clientKeyId} className="border-t border-[color:var(--border)]">
                    <td className="p-2">
                      {c.clientKeyName}
                      <code className="block text-[0.625rem] text-[color:var(--muted)]">
                        {c.clientKeyId}
                      </code>
                    </td>
                    {[
                      c.requests,
                      c.served,
                      c.failed,
                      c.attempts,
                      c.promptTokens,
                      c.completionTokens,
                      c.incompleteUsageRequests,
                    ].map((n, i) => (
                      <td key={i} className="p-2">
                        {n.toLocaleString()}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-[color:var(--muted)]">
              No retained client-key requests in this window. Operator requests and older
              unattributed history are excluded.
            </p>
          )}
        </section>
      )}

      <div id="requests" className="mt-7 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-ui text-base font-semibold">Request investigation</h2>
        <select
          aria-label="Request outcome"
          value={outcome}
          onChange={(e) => setOutcome(e.target.value)}
          className="font-ui rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2 text-sm"
        >
          <option value="">All outcomes</option>
          <option value="error">Failures</option>
          <option value="cascaded">Failovers</option>
          <option value="served">Served</option>
          <option value="refused">Refused</option>
        </select>
      </div>
      {recent && recent.length === 0 && (
        <p className="section-panel mt-3 text-sm text-[color:var(--muted)]">
          No retained requests match this model and outcome.
        </p>
      )}
      {recentError && (
        <section className="section-panel mt-6" aria-label="Recent requests">
          <h2 className="section-heading font-ui text-base font-semibold">Recent requests</h2>
          <p className="text-status-error text-sm" role="status">
            Could not read recent requests: {recentError}
          </p>
        </section>
      )}

      {recent && recent.length > 0 && (
        <section className="section-panel mt-6">
          <h2 className="section-heading font-ui text-base font-semibold">Recent requests</h2>
          <p className="mb-3 text-sm text-[color:var(--muted)]">
            Latest 25 retained requests for this model and outcome, independent of the time window
            above. Newest first; each attempt and routing decision is shown below.
          </p>
          <ul className="space-y-1">
            {recent.map((r, i) => (
              <li
                key={`${r.startedAt}-${i}`}
                className="rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-2 font-mono text-[0.6875rem]"
              >
                <span className="text-[color:var(--muted)]">
                  <span title={new Date(r.startedAt).toLocaleString()}>
                    {formatTimestamp(r.startedAt)}
                  </span>
                </span>{" "}
                <span className={r.outcome === "served" ? "" : "text-status-error"}>
                  {r.outcome === "refused" && r.refusal
                    ? `refused: ${REFUSAL_WORDS[r.refusal] ?? r.refusal}`
                    : r.outcome}
                </span>{" "}
                {r.clientKeyId && (
                  <span title={r.clientKeyId} className="mr-2">
                    {r.clientKeyName ?? r.clientKeyId}
                  </span>
                )}
                {r.personId && (
                  <span
                    className="mr-2"
                    title={`${r.personId} · App: ${r.appClientId ?? "unknown"}`}
                  >
                    Person:{" "}
                    {r.personId === "operator"
                      ? "Owner"
                      : (personNames.get(r.personId) ?? r.personId)}
                  </span>
                )}
                <ModelName
                  name={r.requestedModel}
                  context={contexts(r.requestedModel)}
                  className="break-all"
                />{" "}
                <span className="text-[color:var(--muted)]">
                  {ms(r.elapsedMs ?? r.totalMs)}
                  {r.completionTokens != null && ` · ${r.completionTokens} tok`}
                  {r.streamed && " · streamed"}
                  {r.swappedIn && ` · woken after ${ms(r.waitedMs ?? 0)}`}
                  {r.queuedMs ? ` · ${ms(r.queuedMs)} in line` : ""}
                  {r.band && r.band !== "interactive" && ` · ${r.band}`}
                  {r.tierMoves ? ` · moved to the next target` : ""}
                  {r.tier != null && r.tier > 1 && ` · tier ${r.tier}`}
                  {/* A refresh is the surprising cost: HTTP to the agent
                  and to every driver, inside this request. Called out
                  rather than left to be inferred from the number. */}
                  {r.routingMs != null &&
                    ` · ${ms(r.routingMs)} routing${r.refreshed ? " (refreshed)" : ""}`}
                </span>
                {/* The id is what a log search or a bug report
                    needs, and it is too long to retype. */}
                {r.requestId && (
                  <div className="flex items-center gap-1 break-all text-[color:var(--muted)]">
                    <span>Request {r.requestId}</span>
                    <CopyButton
                      text={r.requestId}
                      label="Copy request ID"
                      title="Copy request ID"
                      iconOnly
                      className="shrink-0"
                    />
                    {(r.outcome === "error" || r.tries.some((t) => !t.served)) && (
                      <Link
                        href={logsHref({ q: r.requestId })}
                        className="ml-2 shrink-0 underline"
                        data-testid="metrics-request-logs"
                      >
                        Logs →
                      </Link>
                    )}
                  </div>
                )}
                {r.tries.length > 0 && (
                  <div className="mt-1 pl-4 text-[color:var(--muted)]">
                    {r.tries.map((t, j) => (
                      <div key={j}>
                        {t.served ? "✓" : "✗"} {t.driver} {ms(t.elapsedMs)}
                        {t.firstMs != null && ` · first token ${ms(t.firstMs)}`}
                        {t.backendMs != null &&
                          ` (${ms(t.backendMs)} backend, ${ms(
                            Math.max(0, t.elapsedMs - t.backendMs),
                          )} us)`}
                        {t.error && ` — ${t.error}`}
                        {t.retryDisposition &&
                          ` · ${
                            t.retryDisposition === "indeterminate"
                              ? "outcome unknown; not replayed"
                              : t.retryDisposition === "safe"
                                ? "safe to retry before output"
                                : "request refused"
                          }`}
                        {t.usageKnown !== true && " · usage unknown (not zero cost)"}
                      </div>
                    ))}
                  </div>
                )}
                {r.candidates && r.candidates.length > 0 && (
                  <div className="mt-1 pl-4 text-[color:var(--muted)]">
                    considered{r.strategy ? ` (${r.strategy})` : ""}:{" "}
                    {r.candidates.map((c, j) => (
                      <span key={j}>
                        {j > 0 && ", "}
                        <span className={c.eligible ? "" : "opacity-60"}>
                          {c.driver}
                          {c.tier > 1 && ` t${c.tier}`}
                          {c.eligible
                            ? c.inFlight != null && ` ${c.inFlight}/${c.slots ?? 1}`
                            : ` — ${c.reason ?? "not eligible"}`}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
