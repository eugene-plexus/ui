import type { SkipReason } from "@/lib/types";

// Only while a scan is running. Nothing changes between scans, so a
// steady poll would be asking a component that reads disks to do work on
// a timer for no reason.
export const SCAN_POLL_MS = 700;

// What the picked node is running. Slower than the Inference screen's
// 3 s because this page is not a dashboard, fast enough that Run flipping
// to "Running" needs no refresh.
export const RUNTIME_POLL_MS = 5000;

export const SKIP_REASON_LABEL: Record<SkipReason, string> = {
  projector: "vision projector",
  draft: "speculative-decoding companion",
  shard_member: "shard of a split model",
  adapter: "LoRA adapter",
  older_revision: "older cache revision",
  not_a_model: "not a model",
  unreadable_header: "could not be read",
  unsupported_format: "unsupported format",
  incomplete_download: "partial download",
};

export const buttonClass =
  "action-button font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-1 text-sm text-[color:var(--foreground)] transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:cursor-not-allowed disabled:opacity-30";

export const primaryAction =
  "action-button action-button--primary font-ui rounded-[var(--radius)] bg-[color:var(--accent-left)] px-3 py-1 text-sm font-medium text-[color:var(--on-accent-left)] transition-[filter] hover:brightness-110";

/** Engine names as a person says them. */
export function engineName(engine: string): string {
  return engine === "llama_cpp" ? "llama.cpp" : engine === "vllm" ? "vLLM" : engine;
}

export function relativeAge(iso: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return iso;
  const seconds = Math.max(0, (Date.now() - then) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}
