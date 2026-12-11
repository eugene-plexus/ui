import type { Row } from "@/lib/inferenceRows";
import { parseSelection } from "@/lib/resourceTree";
import { repeatsModel } from "@/lib/servedLine";
import { formatBytesShort } from "@/lib/tasks";
import type {
  ContainerRuntime,
  EngineContainer,
  EngineDescriptor,
  EngineInstall,
  ManagedEngine,
  ManagedImage,
  RuntimeStatus,
} from "@/lib/types";

export const POLL_MS = 3000;
export const INSTALL_POLL_MS = 1000;

export const STATUS_TONE: Record<RuntimeStatus, string> = {
  ready: "var(--status-success-fg)",
  draining: "var(--status-warn-fg)",
  copying: "var(--status-warn-fg)",
  loading: "var(--status-warn-fg)",
  starting: "var(--status-warn-fg)",
  exited: "var(--status-warn-fg)",
  stopped: "var(--muted)",
  crashed: "var(--status-error-fg)",
};

export const STATUS_HELP: Record<RuntimeStatus, string> = {
  ready: "Loaded and answering. The only state apps can reach.",
  draining:
    "Out of routing while the answers it is running finish: an engine update, a check, or a drain you asked for. New requests go to its other copies, or wait for it.",
  copying: "Copying the model onto this machine's disk. The engine starts when the copy lands.",
  loading: "Answering, but still reading the model into memory.",
  starting: "Started, and not answering yet.",
  stopped:
    "Not running and not being restarted: stopped by you, unloaded after its idle timeout, or autoStart is off. The stop reason says which.",
  exited: "Its engine exited; Eugene is starting it again.",
  crashed: "Its engine failed to start several times, so Eugene stopped trying.",
};

export const BACKEND_LABEL: Record<string, string> = {
  openai_compat_http: "OpenAI-compatible endpoint",
  claude_code_cli: "Claude Code CLI",
  codex_cli: "Codex CLI",
  gemini_api: "Google Gemini API",
};

/**
 * What the tree asked to see (2026-09-29): everything (the Backends
 * branch), one machine's backends (`backends:node:<name>`), or one
 * backend (`driver:<name>@<node>`), whose row is marked and whose machine
 * is the only section shown. The page is the same page in every case;
 * a backend's Overview in the tree is this page opened on it.
 */
export interface Scope {
  node: string | null;
  /** Set for one backend: the driver's name. */
  driver: string | null;
  /** True when the token named no machine (a legacy bare driver name). */
  anyNode: boolean;
}

export function scopeOf(sel: string | null): Scope | null {
  const selection = parseSelection(sel);
  if (!selection) return null;
  if (selection.type === "driver") {
    return { node: selection.node, driver: selection.name, anyNode: selection.node === null };
  }
  if (selection.type === "backendsNode") {
    return { node: selection.node, driver: null, anyNode: false };
  }
  return null;
}

/** A row's "Install and start": the install's progress, or why it failed. */
export interface InstallStart {
  runtime: string;
  text: string;
  error: string | null;
}

/** Saves whether a runtime starts when Eugene does; true when it did. */
export type AutoStartHandler = (
  node: string | null,
  runtime: string,
  value: boolean,
) => Promise<boolean>;

/**
 * Whether a row's driver says nothing its other names do not. A model that
 * Eugene runs has a driver called `<runtime>-driver`, and the runtime is
 * named for the model, so the line would give a third spelling of one name.
 * An account's driver is the prefix of every model it lists, said above.
 */
export function driverIsImplied(row: Row): boolean {
  if (!row.driver) return true;
  if (row.account) return true;
  return (
    (row.runtime !== null && repeatsModel(row.driver, row.runtime)) ||
    (row.model !== null && repeatsModel(row.driver, row.model))
  );
}

/**
 * A runtime that is stopped and whose engine the node does not have: the
 * state Skip leaves (S3), and the one state in which "press start" is
 * not the advice. Null otherwise, including while the engines are unknown.
 */
export function stoppedForWantOfEngine(
  row: Row,
  engines: EngineDescriptor[] | null,
): string | null {
  if (!row.runtime || !row.engine || engines === null) return null;
  if (row.runtimeStatus !== "stopped" && row.runtimeStatus !== "crashed") return null;
  const descriptor = engines.find((e) => e.engine === row.engine);
  if (!descriptor || descriptor.available) return null;
  return row.engine;
}

export function engineWord(engine: string): string {
  if (engine === "llama_cpp") return "llama.cpp";
  if (engine === "vllm") return "vLLM";
  if (engine === "mlx") return "MLX";
  if (engine === "kev") return "Kev";
  if (engine === "strata") return "Strata";
  if (engine === "sd_cpp") return "stable-diffusion.cpp";
  return engine;
}

/** Row 42 review S4: which images an uninstall removes, with their size. */
export function containerUninstallPrompt(engine: string, pulled: ManagedImage): string {
  const name = engineWord(engine);
  const size = pulled.sizeBytes ? ` (${formatBytesShort(pulled.sizeBytes)})` : "";
  const images = [`${name} ${pulled.version}${size}`];
  if (pulled.previousVersion) images.push(`${name} ${pulled.previousVersion}`);
  return (
    `Remove the ${name} container images Eugene pulled: ${images.join(" and ")}? ` +
    "Images that were on this machine before Eugene stay. Models and saved settings stay. " +
    "Stop its models first."
  );
}

export function containerRuntimeLine(
  runtime: ContainerRuntime | null,
  container: EngineContainer,
): string {
  if (runtime == null) return container.reason ?? "Container runtime not reported.";
  if (!runtime.usable) {
    return [runtime.error, runtime.fix].filter(Boolean).join(" ") || "Container runtime unusable.";
  }
  const kind = runtime.kind === "podman" ? "Podman" : "Docker";
  const version = runtime.version ? ` ${runtime.version}` : "";
  return `${kind}${version}, ${runtime.gpus ? "GPUs available" : "no GPUs reach containers"}`;
}

/**
 * Row 73 (call 73-C1): what the Engines page says when no C compiler is set
 * and none is on PATH. The agent refuses the install with the same words.
 */
export const VLLM_COMPILER_MISSING =
  "vLLM needs a C compiler. Point Eugene at yours, or cancel the install until you have one.";

/**
 * Row 73: the ways vLLM can run on this machine, in the words of a runtime's
 * Source setting. Installed by Eugene only where the agent installs it (Linux).
 */
export function vllmWays(e: EngineDescriptor): string[] {
  const ways: string[] = [];
  if (e.acquisition?.policy === "managed") ways.push("Installed by Eugene");
  if (e.container) ways.push("Official container image");
  ways.push("My own vLLM");
  return ways;
}

/**
 * Row 73: a Python engine Eugene installed, from what its install recorded:
 * "Python 3.12.8 · PyTorch 2.14.0+cu130 · 14 GB". Null for a release-archive build.
 */
export function pythonEnvironmentLine(managed: ManagedEngine): string | null {
  const python = managed.python;
  if (!python) return null;
  const parts: string[] = [];
  if (python.pythonVersion) parts.push(`Python ${python.pythonVersion}`);
  if (python.torchVersion) parts.push(`PyTorch ${python.torchVersion}`);
  if (managed.sizeBytes) parts.push(formatBytesShort(managed.sizeBytes));
  return parts.length ? parts.join(" · ") : null;
}

export function installProgress(state: EngineInstall): string {
  // Row 42: a pull counts layers, not bytes; its message says how far it is.
  if (state.engine === "vllm" && state.message) return state.message;
  const total = state.bytesTotal ?? 0;
  if (state.state === "downloading" && total > 0) {
    const percent = Math.min(100, Math.round(((state.bytesDownloaded ?? 0) / total) * 100));
    return `downloading ${percent}% of ${formatBytesShort(total)}`;
  }
  return `${state.state}…`;
}

export function inFlight(state: string | undefined): boolean {
  return (
    state === "resolving" ||
    state === "downloading" ||
    state === "verifying" ||
    state === "extracting"
  );
}

export function dedupe(items: string[]): string[] {
  return Array.from(new Set(items));
}

export const buttonClass =
  "action-button font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-1 text-sm transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)]";
export const smallButton =
  "action-button action-button--compact font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-0.5 text-[0.6875rem] transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:cursor-not-allowed disabled:opacity-30";
export const dangerButton =
  "action-button action-button--danger action-button--compact font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-0.5 text-[0.6875rem] transition-colors hover:border-[color:var(--status-error-border)] hover:text-[color:var(--status-error-fg)] disabled:cursor-not-allowed disabled:opacity-30";
