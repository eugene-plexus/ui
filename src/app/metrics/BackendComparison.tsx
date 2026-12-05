"use client";

import Link from "next/link";

import { More } from "@/components/Help";
import { ModelName } from "@/components/ModelName";
import { labelOf } from "@/lib/nodeLabels";

import { groupKey, ms, type MetricsGroup, type MetricsSummary } from "./types";

/** The share of prompt tokens served from the engine's cache (PC5). A dash
 * when no backend in the group said: an engine that reports nothing must
 * not read as one that reused nothing. */
function ReusedCell({ cache }: { cache?: MetricsGroup["promptCache"] }) {
  if (!cache || cache.promptTokens <= 0) {
    return (
      <span
        className="text-[color:var(--muted)]"
        title="No backend in this group reported how much of a prompt came from its cache."
      >
        &mdash;
      </span>
    );
  }
  const share = (100 * cache.cachedTokens) / cache.promptTokens;
  return (
    <span
      title={`${cache.cachedTokens.toLocaleString()} of ${cache.promptTokens.toLocaleString()} prompt tokens from the cache, over ${cache.requests} request(s) that reported`}
    >
      {share.toFixed(0)}%
    </span>
  );
}

/** How often a returning conversation went back to its replica (PC4). A
 * dash when none returned: a first turn has no replica to go back to. An
 * evicted turn went back too, and is counted here as well as in its own
 * column. */
function SameReplicaCell({ affinity }: { affinity?: MetricsGroup["affinity"] }) {
  const evicted = affinity?.evicted ?? 0;
  const home = affinity ? affinity.hit + evicted : 0;
  const returning = affinity ? home + affinity.moved : 0;
  if (!affinity || returning === 0) {
    return (
      <span
        className="text-[color:var(--muted)]"
        title="No conversation in this group came back while there was more than one replica to choose from."
      >
        &mdash;
      </span>
    );
  }
  return (
    <span
      title={`${home} went back to their replica, ${affinity.moved} moved because it was full or gone, ${affinity.new} started a conversation`}
    >
      {home}/{returning}
    </span>
  );
}

/** Turns that went back to their replica and found their history gone
 * (CB5): the engine reused less than the whole of the previous prompt. On a
 * backend, that says this model needs more context or another replica,
 * where the rest of the row shows only a slow model. A dash when no turn
 * went home, or the gateway is older than the count. */
function EvictedCell({ affinity }: { affinity?: MetricsGroup["affinity"] }) {
  const evicted = affinity?.evicted;
  const home = affinity ? affinity.hit + (evicted ?? 0) : 0;
  if (!affinity || evicted === undefined || home === 0) {
    return (
      <span
        className="text-[color:var(--muted)]"
        title="No conversation in this group went back to a replica it had used, so nothing could be evicted."
      >
        &mdash;
      </span>
    );
  }
  return (
    <span
      title={
        evicted
          ? `${evicted} of ${home} turns that went back to their replica found their history gone: this model needs more context or another replica.`
          : `None of ${home} turns that went back to their replica found their history gone.`
      }
    >
      {evicted}
    </span>
  );
}

export function BackendComparison({
  summary,
  contexts,
}: {
  summary: MetricsSummary;
  contexts: (model: string) => number | null | undefined;
}) {
  return (
    <details className="section-panel mb-6" data-testid="backend-measurements">
      <summary className="font-ui cursor-pointer text-sm font-semibold">
        Backend comparison{" "}
        <span className="ml-2 font-normal text-[color:var(--muted)]">
          {summary.groups.length} measured model/backend combinations · expand all measurements
        </span>
      </summary>
      {summary.groups.length === 0 ? (
        <p className="font-ui text-sm text-[color:var(--muted)]">
          Nothing was served in this window. Send a message from the{" "}
          <Link href="/playground" className="underline">
            playground
          </Link>{" "}
          and come back.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[color:var(--border)] text-left">
                <th className="py-2 pr-3 font-medium">Model</th>
                <th className="py-2 pr-3 font-medium">Backend</th>
                <th className="py-2 pr-3 text-right font-medium">Requests</th>
                <th className="py-2 pr-3 text-right font-medium">Median</th>
                <th className="py-2 pr-3 text-right font-medium">Slowest</th>
                <th
                  className="py-2 pr-3 text-right font-medium"
                  title="Median time to the first token. On a local engine it is mostly prompt processing."
                >
                  First token
                </th>
                <th
                  className="py-2 pr-3 text-right font-medium"
                  title="Share of prompt tokens served from the engine's prompt cache, over requests whose backend reported it."
                >
                  Reused
                </th>
                <th
                  className="py-2 pr-3 text-right font-medium"
                  title="Of the requests that continued a conversation seen before, how many went back to the replica that already held it."
                >
                  Same replica
                </th>
                <th
                  className="py-2 pr-3 text-right font-medium"
                  title="Of those that went back to their replica, how many found their history gone. Many means this model needs more context or another replica."
                >
                  Evicted
                </th>
                <th
                  className="py-2 pr-3 text-right font-medium"
                  title="Tokens per second AFTER the first token — prefill excluded. The number people mean by tok/s."
                >
                  Decode
                </th>
                <th
                  className="py-2 pr-3 text-right font-medium"
                  title="Tok/s over the whole attempt, prefill included. Lower than Decode on long prompts."
                >
                  Tokens/sec
                </th>
                <th
                  className="py-2 pr-3 text-right font-medium"
                  title="Time spent deciding where to send the request: resolving the model, picking a backend, and any routing-table refresh."
                >
                  Routing
                </th>
                <th
                  className="py-2 pr-3 text-right font-medium"
                  title="What Eugene Plexus itself cost: the local hop to the driver plus the driver's own work. Measured rather than assumed."
                >
                  Overhead
                </th>
                <th className="py-2 pr-3 text-right font-medium">Failed</th>
                <th className="py-2 pr-3 text-right font-medium">Failed over</th>
                <th className="py-2 text-right font-medium">Woken</th>
              </tr>
            </thead>
            <tbody>
              {summary.groups.map((g) => (
                <tr key={groupKey(g)} className="border-b border-[color:var(--border)] align-top">
                  <td className="py-2 pr-3 font-mono break-all">
                    {g.model ? <ModelName name={g.model} context={contexts(g.model)} /> : "—"}
                  </td>
                  <td className="py-2 pr-3">
                    <span className="font-mono">{g.driver ?? "—"}</span>
                    {/* By runtime NAME, so two replicas of one model stay
                distinguishable — the case balancing exists for.
                Absent for hosted and CLI backends, which have no
                runtime of ours. */}
                    {g.runtime && <span className="text-[color:var(--muted)]"> · {g.runtime}</span>}
                    {g.node && (
                      <span className="text-[color:var(--muted)]"> @ {labelOf(g.node)}</span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">{g.requests}</td>
                  <td className="py-2 pr-3 text-right font-mono">{ms(g.latencyMs.p50)}</td>
                  <td className="py-2 pr-3 text-right font-mono">{ms(g.latencyMs.max)}</td>
                  <td className="py-2 pr-3 text-right font-mono">
                    {g.ttftMs ? (
                      ms(g.ttftMs.p50)
                    ) : (
                      <span
                        className="text-[color:var(--muted)]"
                        title="Nothing in this group streamed, so there was no first token to time."
                      >
                        &mdash;
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    <ReusedCell cache={g.promptCache} />
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    <SameReplicaCell affinity={g.affinity} />
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    <EvictedCell affinity={g.affinity} />
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    {g.decodeTokensPerSecond ? (
                      <>
                        {g.decodeTokensPerSecond.p50.toFixed(1)}
                        <span
                          className="text-[color:var(--muted)]"
                          title={`Median over ${g.decodeTokensPerSecond.samples} streamed request(s) with token counts`}
                        >
                          {" "}
                          ({g.decodeTokensPerSecond.samples})
                        </span>
                      </>
                    ) : (
                      <span
                        className="text-[color:var(--muted)]"
                        title="Needs streamed requests that reported token counts and decoded for at least 250 ms. Not the same as zero."
                      >
                        &mdash;
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    {g.tokensPerSecond ? (
                      <>
                        {g.tokensPerSecond.p50.toFixed(1)}
                        <span
                          className="text-[color:var(--muted)]"
                          title={`Median over ${g.tokensPerSecond.samples} request(s) that reported token counts`}
                        >
                          {" "}
                          ({g.tokensPerSecond.samples})
                        </span>
                      </>
                    ) : (
                      <span
                        className="text-[color:var(--muted)]"
                        title="This backend reported no token counts for these requests, so there is no rate. Not the same as zero."
                      >
                        unreported
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    {g.routingMs ? (
                      ms(g.routingMs.p50)
                    ) : (
                      <span className="text-[color:var(--muted)]">&mdash;</span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    {g.overheadMs ? (
                      ms(g.overheadMs.p50)
                    ) : (
                      <span
                        className="text-[color:var(--muted)]"
                        title="This backend does not report its own call time, so overhead cannot be computed. Not the same as none."
                      >
                        unreported
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    {g.errors > 0 ? (
                      <span className="text-status-error">{g.errors}</span>
                    ) : (
                      <span className="text-[color:var(--muted)]">0</span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    {g.cascaded > 0 ? (
                      g.cascaded
                    ) : (
                      <span className="text-[color:var(--muted)]">0</span>
                    )}
                  </td>
                  <td className="py-2 text-right font-mono">
                    {g.swappedIn > 0 ? (
                      <>
                        {g.swappedIn}
                        {g.waitedMs && (
                          <span className="text-[color:var(--muted)]"> ({ms(g.waitedMs.p50)})</span>
                        )}
                      </>
                    ) : (
                      <span className="text-[color:var(--muted)]">0</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* What each column measures: for whoever asks, not under every table. */}
      <More
        summary="How these are measured"
        summaryClassName="text-[0.6875rem] text-[color:var(--muted)] underline"
        className="mt-3"
        testId="metrics-how-measured"
      >
        <div className="space-y-1 text-[0.6875rem] text-[color:var(--muted)]">
          <p>
            <strong>Decode</strong> is tok/s after the first token. <strong>Tokens/sec</strong>{" "}
            includes prefill. Both are measured on the backend that answered, so a failover does not
            count against it. The number in brackets is how many requests the median covers.
          </p>
          <p>
            <strong>First token</strong> includes the hop to the driver, so on a local engine it is
            mostly prompt processing. For real prefill numbers, use the{" "}
            <Link href="/library" className="underline">
              benchmark
            </Link>
            .
          </p>
          <p>
            <strong>Overhead</strong> is what Eugene itself costs: the gap between the backend’s own
            time and the gateway’s. Compare it with the median; on a local install it is usually
            small.
          </p>
        </div>
      </More>
    </details>
  );
}
