export interface Percentiles {
  p50: number;
  p90: number;
  p95?: number;
  p99?: number;
  max: number;
}

export type Band = "interactive" | "background" | "sheddable";

/** One runtime's line now (row 11), or requests waiting only for their key's turn. */
export interface QueueRuntime {
  model?: string | null;
  runtime?: string | null;
  node?: string | null;
  waiting: Record<Band, number>;
  running: number;
  slots?: number | null;
}

/** Why the queue refused a request, in the words the page uses (`QueueRefusalCode`). */
export const REFUSAL_WORDS: Record<string, string> = {
  key_queue_full: "key's line full",
  queue_full: "queue full",
  set_aside: "set aside",
  key_queue_timeout: "waited too long for the key",
  queue_timeout: "waited too long",
  still_starting: "still starting",
  shutting_down: "gateway restarting",
  rate_limited: "over the key's requests a minute",
};

export interface Throughput {
  p50: number;
  p90?: number;
  samples: number;
}

export interface MetricsGroup {
  bucketStart?: string;
  model?: string;
  driver?: string;
  runtime?: string | null;
  node?: string | null;
  backend?: string | null;
  requests: number;
  errors: number;
  cascaded: number;
  swappedIn: number;
  latencyMs: Percentiles;
  tokensPerSecond?: Throughput | null;
  /** Time to first token over streamed serving attempts; null when
   * nothing in the group streamed. */
  ttftMs?: Percentiles | null;
  /** Tokens over the time AFTER the first streamed event — prefill
   * excluded. Its samples can be fewer than tokensPerSecond's. */
  decodeTokensPerSecond?: Throughput | null;
  waitedMs?: Percentiles | null;
  routingMs?: Percentiles | null;
  overheadMs?: Percentiles | null;
  /** Prompt and cached tokens over the requests whose backend reported a
   * cached count (PC5); null when none did, which is not zero reuse. */
  promptCache?: { requests: number; promptTokens: number; cachedTokens: number } | null;
  /** What conversation affinity did (PC4); null when it had no choice.
   * `evicted` (CB5) went back to its replica and found its history gone;
   * absent from a gateway older than metrics v12. */
  affinity?: { hit: number; new: number; moved: number; evicted?: number } | null;
  tierCounts?: Record<string, number>;
  /** Row 11: how long requests waited in line; null when none waited. */
  queuedMs?: Percentiles | null;
  /** Requests that moved to the slot's next target after waiting. */
  tierMoves?: number;
  /** Answers longer than the room their turn kept for them (CB-C2). */
  outranReserve?: number;
}

export interface MetricsSummary {
  windowStart: string;
  windowEnd: string;
  gatewayStartedAt: string;
  rowsDropped: number;
  truncated?: boolean;
  groups: MetricsGroup[];
  /** Row 11: refusals in the window, by `QueueRefusalCode`. */
  refused?: Record<string, number> | null;
  /** Row 11: what waits in line now. */
  queue?: QueueRuntime[] | null;
}

export interface MetricAttempt {
  retryDisposition?: "safe" | "terminal" | "indeterminate" | null;
  usageKnown?: boolean;
  driver: string;
  runtime?: string | null;
  backend?: string | null;
  elapsedMs: number;
  served: boolean;
  error?: string | null;
  /** The driver's own measurement of its backend call. `elapsedMs`
   * minus this is what the control plane itself cost. Null when the
   * backend did not report one. */
  backendMs?: number | null;
  /** Time to this attempt's first streamed event. Null for
   * non-streamed attempts — the response arrived whole. */
  firstMs?: number | null;
}

/** One backend the balancer considered. The inputs to the decision, not
 * a score - there is no score, least-busy is a sort. */
export interface MetricCandidate {
  driver: string;
  tier: number;
  eligible: boolean;
  reason?: string | null;
  inFlight?: number | null;
  slots?: number | null;
}

export interface MetricRequest {
  requestId?: string | null;
  elapsedMs?: number | null;
  clientKeyId?: string | null;
  clientKeyName?: string | null;
  personId?: string | null;
  appClientId?: string | null;
  startedAt: string;
  requestedModel: string;
  servedModel?: string | null;
  attempts: number;
  tier?: number;
  totalMs: number;
  waitedMs?: number;
  swappedIn?: boolean;
  streamed?: boolean;
  promptTokens?: number | null;
  completionTokens?: number | null;
  outcome: "served" | "error" | "refused";
  /** Row 11: how long it waited in line, its band, and why it was refused. */
  queuedMs?: number | null;
  band?: Band | null;
  refusal?: string | null;
  tierMoves?: number | null;
  tries: MetricAttempt[];
  routingMs?: number | null;
  refreshed?: boolean;
  strategy?: string | null;
  candidates?: MetricCandidate[];
}

export const WINDOWS: { label: string; hours: number }[] = [
  { label: "Last hour", hours: 1 },
  { label: "Last 24 hours", hours: 24 },
  { label: "Last 7 days", hours: 24 * 7 },
  // Row 38: past the gateway's retention the hours come from its stored
  // rollups, which keep counts and means, and are drawn by the day.
  { label: "Last 30 days", hours: 24 * 30 },
  { label: "Last 90 days", hours: 24 * 90 },
];

/** Windows longer than this are drawn by the day, from counts and means. */
export const LONG_HOURS = 24 * 7;

export const POLL_MS = 15_000;

/** The series colors. Marks wear these; text never does. The p90
 * companion is the SAME hue washed toward the background — a lightness
 * step, not a second identity — and errors live in their own chart, in
 * the status color, because editorial's status-red against its green
 * accent fails red-green colorblind separation inside one chart
 * (measured), and position separates what hue cannot. */
export const SERIES = "var(--accent-left)";
export const SERIES_SOFT = "color-mix(in oklab, var(--accent-left) 45%, var(--background))";
export const SERIES_ERROR = "var(--status-error-fg)";

/** Milliseconds as something readable at a glance across four orders of
 * magnitude — a wake is seconds, a cached answer is milliseconds. */
export function ms(value: number): string {
  if (value < 1000) return `${value} ms`;
  if (value < 60_000) return `${(value / 1000).toFixed(1)} s`;
  return `${Math.round(value / 60_000)} min`;
}

export function groupKey(g: MetricsGroup): string {
  return JSON.stringify([g.bucketStart, g.model, g.driver, g.runtime, g.node, g.backend]);
}

export type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

/** A read that answers with its failure instead of rejecting. */
export function settle<T>(p: Promise<T>): Promise<Settled<T>> {
  return p.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
}
