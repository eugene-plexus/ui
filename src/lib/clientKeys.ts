/**
 * "Use it from your apps": the three strings, and what each app does with them.
 *
 * Hobbyist UX §6.1 and §7 S4. §0.8 measured the state this replaces: the
 * only key a person could get was the **operator session token**, shown
 * in the playground's diagnostic panel nineteen clicks in, expiring in
 * fourteen days; the base URL was a guess labelled as one, wrong on any
 * port-remapped install; and §3's sixth-most-common failure across every
 * comparable project — the `/v1` suffix, a key field that must not be
 * empty, the exact model id — was shown nowhere together.
 *
 * Everything here is a function of its arguments: which agent holds the
 * records, what the three strings are, and what each app's config looks
 * like with them substituted. No React, no fetching, so the recipes can
 * be asserted without a browser — which matters more than usual, because
 * a wrong `apiBase` in a snippet is a support thread rather than a bug
 * report.
 */

import {
  KEY_VARIABLE,
  claudeCodeMcpCommand,
  geminiCliMcpConfig,
  mcpAddress,
} from "./antigravityPlugin";
import type { ComponentPlacementList } from "./types";

// --- where the records live ------------------------------------------

/** Any enrolled agent forwards to the active install registry. */
export function clientKeyTarget(
  _placement: ComponentPlacementList | null,
  localNode: string | null,
): { target: string; node: string | null; derived: "local" } {
  return { target: "agent", node: localNode, derived: "local" };
}

// --- the key, as a person reads it -----------------------------------

/** `…k9Q0Xz`, the only part of a key a record can show. */
export function keyLabel(tail: string): string {
  return `…${tail}`;
}

/**
 * "made 15 Sep, valid until 15 Sep 2027" — or what is wrong with it.
 *
 * Revoked and expired are different sentences on purpose: one is
 * something the operator did, the other is something that happened, and
 * a person debugging a 401 needs to know which.
 */
export function keyStatus(
  key: { createdAt: string; expiresAt: string; revokedAt?: string | null },
  now: Date = new Date(),
): { text: string; tone: "ok" | "warn" | "off" } {
  if (key.revokedAt) {
    return { text: `turned off ${shortDate(key.revokedAt)}`, tone: "off" };
  }
  const expires = new Date(key.expiresAt);
  if (expires.getTime() <= now.getTime()) {
    return { text: `expired ${shortDate(key.expiresAt)}`, tone: "off" };
  }
  const days = Math.round((expires.getTime() - now.getTime()) / 86_400_000);
  const made = `made ${shortDate(key.createdAt)}`;
  if (days <= 14)
    return { text: `${made}, expires in ${days} day${days === 1 ? "" : "s"}`, tone: "warn" };
  return { text: `${made}, good until ${shortDate(key.expiresAt)}`, tone: "ok" };
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** "last used 3 min ago", or "no use recorded" (the authority stamps it to the minute). */
export function lastUsedText(
  lastUsedAt: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!lastUsedAt) return "no use recorded";
  const then = new Date(lastUsedAt).getTime();
  if (Number.isNaN(then)) return "no use recorded";
  const minutes = Math.max(0, Math.floor((now.getTime() - then) / 60_000));
  if (minutes < 1) return "last used just now";
  if (minutes < 60) return `last used ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `last used ${hours} h ago`;
  return `last used ${Math.floor(hours / 24)} days ago`;
}

/** The choices for how long an old key keeps working after a rotation. */
export const ROTATE_OVERLAPS: readonly { label: string; seconds: number }[] = [
  { label: "Stop now", seconds: 0 },
  { label: "1 hour", seconds: 3_600 },
  { label: "1 day", seconds: 86_400 },
  { label: "7 days", seconds: 604_800 },
  { label: "30 days", seconds: 2_592_000 },
];
export const DEFAULT_ROTATE_OVERLAP = 86_400;

interface RotationFields {
  readonly id: string;
  readonly tail: string;
  readonly retiresAt?: string | null;
  readonly replacedBy?: string | null;
}

function dateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "replaced by …x7Yb2c, works until 22 Oct 14:05", or null for a key that is not replaced. */
export function rotationNote(
  key: RotationFields,
  keys: readonly RotationFields[],
  now: Date = new Date(),
): string | null {
  if (!key.replacedBy || !key.retiresAt) return null;
  const next = keys.find((k) => k.id === key.replacedBy);
  const label = next ? keyLabel(next.tail) : "a newer key";
  const over = new Date(key.retiresAt).getTime() <= now.getTime();
  return `replaced by ${label}, ${over ? "stopped" : "works until"} ${dateTime(key.retiresAt)}`;
}

/** The machine an app's key belongs to: `app:<id>@<node>` names it. */
export function appKeyNode(name: string): string | null {
  const match = /^app:[^@]+@(.+)$/.exec(name);
  return match?.[1] ?? null;
}

// --- the recipes ------------------------------------------------------

export interface Recipe {
  /** The app's own name, as its docs spell it. */
  readonly name: string;
  /** Where the snippet goes, or what to press. One line. */
  readonly where: string;
  /** The snippet, ready to paste. Empty when the app has no file. */
  readonly snippet: string;
  /** What to watch for. Optional, one sentence. */
  readonly note?: string;
  /**
   * A second place, for an app that reads from two. Codex names an
   * environment variable in its file and reads the key from it, so the
   * file and the key are two things to paste in two places -- and one
   * block holding both would put the key in a file that is not meant to
   * carry it, or put an unquoted `NAME=value` line into TOML that Codex
   * then refuses to read.
   */
  readonly then?: { readonly where: string; readonly snippet: string };
}

export interface Strings {
  /** The gateway's base URL, already carrying `/v1`. */
  readonly baseUrl: string;
  /** The bearer. A client key, or whatever the person typed. */
  readonly key: string;
  /** The model id, exactly as `/v1/models` spells it. */
  readonly model: string;
  /**
   * The model's context window in tokens, as `GET /v1/models` reports it
   * (`lib/modelContext.ts`). `null` or absent when the gateway does not
   * say, and then no recipe writes a number it was not given (settings
   * never lie): the recipe says the window is unknown and names the line.
   */
  readonly contextWindow?: number | null;
}

/** A window worth writing down: a positive whole number of tokens. */
function knownWindow(s: Strings): number | null {
  const w = s.contextWindow;
  return typeof w === "number" && Number.isFinite(w) && w > 0 ? Math.floor(w) : null;
}

/**
 * What Claude Code keeps free for each reply on a model id it does not
 * recognise. From its environment-variable reference: "For a model ID
 * Claude Code can't resolve to a model it knows, the default is 32000".
 */
export const CLAUDE_CODE_UNKNOWN_MODEL_OUTPUT_TOKENS = 32_000;

/**
 * `CLAUDE_CODE_MAX_OUTPUT_TOKENS` for a window, or `null` to leave
 * Claude Code's own 32,000 alone.
 *
 * **Why a line at all.** Claude Code subtracts the reply room from the
 * window before it decides to compact ("Increasing this value reduces
 * the effective context window available before auto-compaction"), so a
 * 32k local model told its real window and nothing else would leave
 * Claude Code about 768 tokens of conversation before it compacts --
 * reasoned from that sentence, not run.
 * The gateway's capacity budget also reserves a turn's whole
 * `max_tokens` (cache-aware balancing, record §9), so 32,000 on a 64k
 * pool holds one Claude Code turn where two would fit by real use.
 *
 * **Why a quarter.** It is a choice, not a measurement: three quarters
 * of the window for the conversation and a quarter for one reply, 8,192
 * tokens on a 32k model. Where a quarter is already 32,000 or more (a
 * 128k window and up) the line would only restate Claude Code's default,
 * so it is left out.
 */
export function claudeCodeOutputTokens(window: number): number | null {
  const quarter = Math.floor(window / 4);
  return quarter > 0 && quarter < CLAUDE_CODE_UNKNOWN_MODEL_OUTPUT_TOKENS ? quarter : null;
}

/** The environment variable Codex's provider entry names for the key. */
export const CODEX_KEY_VARIABLE = "EUGENE_API_KEY";

/**
 * A TOML basic string. JSON's string escapes (`\"`, `\\`, `\n`, `\uXXXX`)
 * are all TOML basic-string escapes too, and `JSON.stringify` never emits
 * one TOML lacks, so a model id with a quote in it stays one string.
 */
function tomlString(value: string): string {
  return JSON.stringify(value);
}

/**
 * The origin, with the `/v1` taken back off.
 *
 * **Every other recipe on this card wants the `/v1` and this one must
 * not have it.** `ANTHROPIC_BASE_URL` is a root: the client appends
 * `/v1/messages` itself, so handing it `…/v1` produces requests to
 * `/v1/v1/messages` and a 404 that reads as "your gateway is wrong".
 * Measured against Claude Code 2.1.207, which asks for
 * `POST /v1/messages?beta=true`.
 */
export function anthropicBaseUrl(s: Strings): string {
  return s.baseUrl.replace(/\/v1\/?$/, "");
}

/**
 * The origin, with `/v1` or `/v1beta` taken back off.
 *
 * Measured against Gemini CLI 0.64.0 and `google-genai` 2.31.0
 * (`specs/docs/design/gemini-door.md`): both append `/v1beta` (or `/v1`
 * when `api_version="v1"`) to the base URL themselves, so handing them
 * `…/v1` produces `/v1/v1beta/...` and a 404.
 */
export function geminiBaseUrl(s: Strings): string {
  return s.baseUrl.replace(/\/v1(?:beta)?\/?$/, "");
}

/**
 * One recipe per app people actually point at a local endpoint.
 *
 * Chosen from §2's field survey and §3's failure #6 — *"The `apiBase`
 * differs for each tool. Otherwise, getting 404"* — so each says where
 * the value goes as well as what it is.
 *
 * **Claude Code was deliberately absent until R4, and it leads now.**
 * It takes `ANTHROPIC_BASE_URL`, which must answer the Anthropic
 * Messages API at `/v1/messages` — a shape this gateway did not serve,
 * so a recipe for it would have 404'd for everyone who followed it.
 * The gateway serves it since R4, and this recipe is written from a
 * measured run rather than from the documentation: see
 * `specs/docs/acceptance/anthropic-messages-measurement.md`.
 *
 * **Codex follows it (2026-10-03).** It speaks only the Responses API,
 * which the gateway serves since the Responses door; there was no
 * recipe, and the audit found the one people would write from Codex's
 * docs misses two lines that matter (`env_key`, `model_context_window`).
 *
 * **Gemini CLI follows Codex (row 76).** The gateway serves the Gemini
 * API door (`/v1beta/models/...` and `/v1/models/...`) since row 58,
 * with `GOOGLE_GEMINI_BASE_URL` taking the bare origin without `/v1`.
 */
export function recipes(s: Strings): Recipe[] {
  return [
    claudeCode(s),
    codex(s),
    geminiCli(s),
    antigravityCli(s),
    ...mcpRecipes(s),
    ...openAiRecipes(s),
  ];
}

/**
 * Antigravity CLI (`agy`), measured with 1.5.26 in row 79
 * (`specs/docs/design/rows/row-79.md`).
 *
 * - `modelProvider: "gemini"` in its settings file, with `GEMINI_API_KEY`
 *   and `GOOGLE_GEMINI_BASE_URL`, makes it speak the Gemini API to that
 *   origin: `POST /v1beta/models/<name>:streamGenerateContent`, key in
 *   `x-goog-api-key`. The gateway's Gemini door answers it.
 * - It asks only for Gemini model names (it refuses any other `--model`),
 *   so the request reaches `role:chat` unless the name is mapped.
 * - Each turn carries its own system prompt and tools, about 42 KB.
 */
function antigravityCli(s: Strings): Recipe {
  return {
    name: "Antigravity CLI",
    where: "Environment variables, set where you start agy",
    snippet: [`GOOGLE_GEMINI_BASE_URL=${geminiBaseUrl(s)}`, `GEMINI_API_KEY=${s.key}`].join("\n"),
    note:
      "No /v1 on the base URL: agy adds /v1beta itself. agy asks for Gemini model names, which " +
      "go to role:chat unless mapped under Settings → Gateway → Gemini model names. Each turn " +
      "sends about 16,000 tokens of instructions and tools, so choose a model with a larger " +
      "context. To keep agy on Google and hand work to your models instead, use the " +
      "Antigravity plugin below.",
    then: {
      where:
        "~/.gemini/antigravity-cli/settings.json (merge it in), or a file for one session " +
        "with agy --settings <file>",
      snippet: JSON.stringify({ modelProvider: "gemini" }, null, 2),
    },
  };
}

/**
 * Eugene's MCP server (row 79): the apps keep their own model and get
 * `list_models`, `model_status`, `ask_model` and `embed` as tools. The
 * address is `/mcp` on the origin, beside `/v1`, not under it.
 */
function mcpRecipes(s: Strings): Recipe[] {
  const address = mcpAddress(s.baseUrl);
  const what =
    "Adds your models as tools: the app keeps its own model and can list yours, ask one, " +
    "or make embeddings. Each call counts against this key's limits.";
  const variable = {
    where: "Environment variable, set where you start it",
    snippet: `${KEY_VARIABLE}=${s.key}`,
  };
  return [
    {
      name: "Claude Code (MCP)",
      where: "A terminal (PowerShell, or any POSIX shell)",
      snippet: claudeCodeMcpCommand(address),
      note:
        `${what} The command names ${KEY_VARIABLE}, not the key, so the key stays out of your ` +
        "shell's history: Claude Code reads the variable each time it starts.",
      then: variable,
    },
    {
      name: "Gemini CLI (MCP)",
      where: "~/.gemini/settings.json (merge it in)",
      snippet: geminiCliMcpConfig(address),
      note:
        `${what} Gemini CLI reads ${KEY_VARIABLE} when it starts. httpUrl works in every ` +
        "Gemini CLI version. Avoid gemini mcp add --header: it puts the key on the command line.",
      then: variable,
    },
  ];
}

/**
 * Claude Code, as of 2.1.288 (upstream drift audit, 2026-10-03).
 *
 * **`CLAUDE_CODE_EFFORT_LEVEL=unset` is gone.** It was never a value
 * Claude Code documents (low, medium, high, xhigh, max, auto), and its
 * reason -- the door refused `output_config.effort` -- stopped being
 * true on 2026-09-23.
 *
 * **The window is the new line.** Claude Code assumes 200K for a model id
 * it does not recognise and compacts against that, and the docs say
 * `CLAUDE_CODE_MAX_CONTEXT_TOKENS` "applies directly" to such an id. A
 * local model's id is exactly that case; a hosted Claude's id resolves to
 * a model Claude Code knows, where the variable is inert and harmless.
 * The gateway words an overflow `prompt is too long` since the same
 * contract, which is what Claude Code compacts on when the number is
 * still wrong.
 */
function claudeCode(s: Strings): Recipe {
  const window = knownWindow(s);
  const reply = window === null ? null : claudeCodeOutputTokens(window);
  const lines = [
    `ANTHROPIC_BASE_URL=${anthropicBaseUrl(s)}`,
    `ANTHROPIC_AUTH_TOKEN=${s.key}`,
    `ANTHROPIC_MODEL=${s.model}`,
  ];
  if (window !== null) lines.push(`CLAUDE_CODE_MAX_CONTEXT_TOKENS=${window}`);
  if (reply !== null) lines.push(`CLAUDE_CODE_MAX_OUTPUT_TOKENS=${reply}`);

  const auth =
    "No /v1 on the base URL: Claude Code adds it. Use ANTHROPIC_AUTH_TOKEN, not " +
    "ANTHROPIC_API_KEY, which needs a one-off approval and, with a Claude subscription, " +
    "is ignored so your Anthropic token is sent instead.";
  const size =
    window === null
      ? " This model's window is not known yet: set CLAUDE_CODE_MAX_CONTEXT_TOKENS " +
        "yourself, or Claude Code assumes 200,000 tokens and the model runs out first."
      : " CLAUDE_CODE_MAX_CONTEXT_TOKENS is this model's window, so Claude Code sums up " +
        "older turns before the window fills. It assumes 200,000 tokens otherwise." +
        (reply === null
          ? ""
          : " CLAUDE_CODE_MAX_OUTPUT_TOKENS leaves room for your conversation: Claude Code " +
            "otherwise keeps 32,000 tokens free for each reply.");
  return {
    name: "Claude Code",
    where: "Environment variables",
    snippet: lines.join("\n"),
    note: auth + size,
  };
}

/**
 * Codex, as of 0.160.0, every key read in its source (drift audit,
 * 2026-10-03).
 *
 * - A custom provider is the only way to point Codex at another
 *   endpoint, and it speaks the Responses API only (`wire_api` accepts
 *   `responses` and refuses the removed `chat`), which the gateway serves.
 * - **`env_key` is mandatory in practice**: since openai/codex#39214 a
 *   custom provider no longer inherits ambient auth, so without it Codex
 *   sends no key and the gateway answers 401.
 * - **`model_context_window`**: Codex falls back to 272,000 tokens for a
 *   model it has no metadata for (`models-manager/src/model_info.rs`),
 *   compacts against that, and treats a real overflow as the end of the
 *   conversation. Written only when the gateway knows the window.
 * - `model`, `model_provider` and `model_context_window` are top-level
 *   keys, so they come before the `[model_providers.eugene]` header: in
 *   TOML a key after a header belongs to that table, and both structs
 *   are `deny_unknown_fields`.
 * - No `[features] multi_agent = false`: the gateway takes Codex's
 *   `namespace` tools since specs 8c41b85's contract.
 */
function codex(s: Strings): Recipe {
  const window = knownWindow(s);
  const top = [`model_provider = "eugene"`, `model = ${tomlString(s.model)}`];
  if (window !== null) top.push(`model_context_window = ${window}`);
  const provider = [
    "[model_providers.eugene]",
    `name = "Eugene Plexus"`,
    `base_url = ${tomlString(s.baseUrl)}`,
    `env_key = ${tomlString(CODEX_KEY_VARIABLE)}`,
    `wire_api = "responses"`,
  ];
  const size =
    window === null
      ? " This model's window is not known yet: add model_context_window yourself, or " +
        "Codex assumes 272,000 tokens and stops when the model runs out."
      : " model_context_window is this model's window. Without it, Codex assumes 272,000 " +
        "tokens and stops when the model runs out of room.";
  return {
    name: "Codex",
    where: "~/.codex/config.toml",
    snippet: [...top, "", ...provider].join("\n"),
    note:
      `Codex reads the key from ${CODEX_KEY_VARIABLE}, the variable env_key names, ` +
      "and sends none without it." +
      size,
    then: {
      where: "Environment variable, set where you start Codex",
      snippet: `${CODEX_KEY_VARIABLE}=${s.key}`,
    },
  };
}

/**
 * Gemini CLI, measured in row 58 (`specs/docs/design/gemini-door.md`).
 *
 * - `GOOGLE_GEMINI_BASE_URL` takes the bare origin (no `/v1` or `/v1beta`):
 *   Gemini CLI appends `/v1beta/models/...` itself and sends the key in
 *   `x-goog-api-key`.
 * - `GEMINI_MODEL` picks the Eugene model id directly; background calls
 *   that request built-in Gemini names (such as the routing classifier)
 *   resolve via `geminiModelNames` or fall back to `role:chat`.
 */
function geminiCli(s: Strings): Recipe {
  const lines = [
    `GOOGLE_GEMINI_BASE_URL=${geminiBaseUrl(s)}`,
    `GEMINI_API_KEY=${s.key}`,
    `GEMINI_MODEL=${s.model}`,
  ];
  return {
    name: "Gemini CLI",
    where: "Environment variables",
    snippet: lines.join("\n"),
    note:
      "No /v1 or /v1beta on the base URL: Gemini CLI adds /v1beta itself. " +
      "Built-in Gemini model names (such as its routing classifier) fall back to role:chat " +
      "unless mapped under Settings → Gateway → Gemini model names.",
  };
}

/**
 * Google GenAI Python SDK (`google-genai`), measured with 2.31.0 in row 58
 * (`specs/docs/design/gemini-door.md` §4).
 */
function googleGenAiSdk(s: Strings): Recipe {
  const snippet = [
    "from google import genai",
    "from google.genai import types",
    "",
    "client = genai.Client(",
    `    api_key=${JSON.stringify(s.key)},`,
    `    http_options=types.HttpOptions(base_url=${JSON.stringify(geminiBaseUrl(s))}),`,
    ")",
    `reply = client.models.generate_content(model=${JSON.stringify(s.model)}, contents="Say hello in five words.")`,
  ].join("\n");
  return {
    name: "Google GenAI SDK",
    where: "Python (google-genai)",
    snippet,
    note:
      "No /v1 or /v1beta on base_url: the SDK adds /v1beta by default " +
      '(or /v1 when api_version="v1").',
  };
}

/** The apps that speak the OpenAI shape, `/v1` and all. */
function openAiRecipes(s: Strings): Recipe[] {
  return [
    {
      name: "Continue",
      where: "~/.continue/config.yaml",
      snippet: [
        "models:",
        "  - name: Eugene Plexus",
        "    provider: openai",
        `    model: ${s.model}`,
        `    apiBase: ${s.baseUrl}`,
        `    apiKey: ${s.key}`,
        "    roles: [chat, edit, apply]",
      ].join("\n"),
    },
    {
      name: "Cline",
      where: "Settings → API Provider → OpenAI Compatible",
      snippet: [`Base URL:  ${s.baseUrl}`, `API Key:   ${s.key}`, `Model ID:  ${s.model}`].join(
        "\n",
      ),
      note: "Cline has no config file for this; the three values go in its settings panel.",
    },
    {
      name: "Open WebUI",
      where: "Settings → Connections → OpenAI API",
      snippet: [`URL:  ${s.baseUrl}`, `Key:  ${s.key}`].join("\n"),
      note:
        "Open WebUI lists the endpoint's models, so there is no model to type. " +
        "For images, pick a vision model with its projector loaded; PNG and JPEG are supported.",
    },
    {
      name: "SillyTavern",
      where: "API → Chat Completion → Custom (OpenAI-compatible)",
      snippet: [
        `Custom Endpoint:  ${s.baseUrl}`,
        `Custom API Key:   ${s.key}`,
        `Model:            ${s.model}`,
      ].join("\n"),
    },
    {
      name: "OpenCode",
      where: "opencode.json",
      snippet: JSON.stringify(
        {
          provider: {
            "eugene-plexus": {
              npm: "@ai-sdk/openai-compatible",
              name: "Eugene Plexus",
              options: { baseURL: s.baseUrl, apiKey: s.key },
              models: { [s.model]: { name: s.model } },
            },
          },
        },
        null,
        2,
      ),
    },
    hermesAgent(s),
    openClaw(s),
    {
      name: "Any OpenAI SDK",
      where: "Environment variables",
      snippet: [`OPENAI_BASE_URL=${s.baseUrl}`, `OPENAI_API_KEY=${s.key}`].join("\n"),
      note: "The Python and JS SDKs, aider and most harnesses read these two.",
    },
    googleGenAiSdk(s),
    {
      name: "curl",
      where: "A terminal",
      snippet: curlLine(s),
    },
  ];
}

/**
 * A YAML double-quoted string. YAML's double-quoted escapes include every
 * one `JSON.stringify` emits, so a model id holding `: ` or `#` stays one
 * string instead of becoming a map or a comment.
 */
function yamlString(value: string): string {
  return JSON.stringify(value);
}

/** Hermes refuses a smaller window at startup (`MINIMUM_CONTEXT_LENGTH`). */
export const HERMES_MINIMUM_WINDOW = 64_000;

/**
 * Hermes Agent, measured with v0.22.2 on 2026-10-15.
 *
 * - `provider: custom` with `base_url` (the `/v1` included) is its
 *   documented self-hosted path, and it speaks Chat Completions there by
 *   default. The key goes in the file: `OPENAI_API_KEY` is read only when
 *   the base URL is OpenAI's or equals `OPENAI_BASE_URL`
 *   (`hermes_cli/runtime_provider.py`).
 * - **`context_length`**: Hermes reads a window from `/models` only under
 *   top-level keys such as `context_length`, and the gateway reports it
 *   under `x_eugene_plexus`, so without the line Hermes falls back to its
 *   own default. Written only when the gateway knows the window.
 * - **It rejects a window under 64,000 tokens at startup**
 *   (`agent/agent_init.py`, `_enforce_minimum_context`). The recipe still
 *   writes the real window and says so; a larger number would get past
 *   the check and then overflow the model.
 * - The Hermes home is `%LOCALAPPDATA%\hermes` on Windows and `~/.hermes`
 *   elsewhere (`hermes_constants.py`).
 */
function hermesAgent(s: Strings): Recipe {
  const window = knownWindow(s);
  const lines = [
    "model:",
    `  default: ${yamlString(s.model)}`,
    "  provider: custom",
    `  base_url: ${yamlString(s.baseUrl)}`,
    `  api_key: ${yamlString(s.key)}`,
  ];
  if (window !== null) lines.push(`  context_length: ${window}`);
  const floor = HERMES_MINIMUM_WINDOW.toLocaleString("en-US");
  const size =
    window === null
      ? ` This model's window is not known yet: add context_length yourself (at least ${floor}), ` +
        "or Hermes assumes its own default, which may be more than the model has."
      : window < HERMES_MINIMUM_WINDOW
        ? ` Hermes refuses a window under ${floor} tokens, and this model's is ` +
          `${window.toLocaleString("en-US")}. Give the model a larger context in its profile, ` +
          "or choose another model."
        : " context_length is this model's window, so Hermes compacts before it fills.";
  return {
    name: "Hermes Agent",
    where: "~/.hermes/config.yaml (Windows: %LOCALAPPDATA%\\hermes\\config.yaml)",
    snippet: lines.join("\n"),
    note: "Or run hermes model, choose Custom endpoint and enter the same three values." + size,
  };
}

/** OpenClaw's own reply cap for self-hosted models it discovers. */
export const OPENCLAW_SELF_HOSTED_MAX_TOKENS = 8_192;

/**
 * `maxTokens` for a window: OpenClaw's self-hosted default, or a quarter
 * of a smaller window so the reply never takes the whole of it. A choice,
 * like Claude Code's quarter, not a measurement.
 */
export function openClawMaxTokens(window: number): number {
  return Math.min(OPENCLAW_SELF_HOSTED_MAX_TOKENS, Math.floor(window / 4));
}

/**
 * OpenClaw, as of v2026.10.3 (read in its source, 2026-10-13).
 *
 * - A custom provider under `models.providers`, `api: "openai-completions"`,
 *   which its docs use for llama.cpp, vLLM and MLX. `mode: "merge"` keeps
 *   OpenClaw's built-in providers (it is the default; written so a reader
 *   merging by hand sees it).
 * - The model is referred to as `<provider>/<id>`; OpenClaw splits at the
 *   first `/`, so a model id with slashes in it still works.
 * - **`contextWindow` and `maxTokens`**: a model declared inline without
 *   them gets 200,000 for both (`DEFAULT_CONTEXT_TOKENS`,
 *   `model.inline-provider.ts`), so OpenClaw compacts too late and asks for
 *   replies longer than the window. Written only when the gateway knows
 *   the window.
 * - Tools are on unless `compat.supportsTools` is `false`, and a LAN
 *   `baseUrl` is trusted as configured, so neither needs a line.
 * - JSON is valid JSON5, so the snippet parses in OpenClaw's file.
 */
function openClaw(s: Strings): Recipe {
  const window = knownWindow(s);
  const model: Record<string, unknown> = {
    id: s.model,
    name: s.model,
    compat: { supportsUsageInStreaming: true, supportsReasoningEffort: true },
  };
  if (window !== null) {
    model.contextWindow = window;
    model.maxTokens = openClawMaxTokens(window);
  }
  const config = {
    agents: { defaults: { model: { primary: `eugene-plexus/${s.model}` } } },
    models: {
      mode: "merge",
      providers: {
        "eugene-plexus": {
          baseUrl: s.baseUrl,
          apiKey: s.key,
          api: "openai-completions",
          models: [model],
        },
      },
    },
  };
  const size =
    window === null
      ? " This model's window is not known yet: add contextWindow and maxTokens yourself, or " +
        "OpenClaw assumes 200,000 tokens for both and the model runs out first."
      : " contextWindow is this model's window, so OpenClaw compacts before it fills; maxTokens " +
        "keeps each reply to a part of it.";
  return {
    name: "OpenClaw",
    where: "~/.openclaw/openclaw.json",
    snippet: JSON.stringify(config, null, 2),
    note:
      "Merge these keys into your file rather than replacing it. OpenClaw names the model " +
      `eugene-plexus/${s.model}.` +
      size +
      " For a reasoning model, add reasoning: true to its model entry to enable thinking controls.",
  };
}

/** The one-liner that proves the others should work. */
export function curlLine(s: Strings): string {
  const body = JSON.stringify({
    model: s.model,
    messages: [{ role: "user", content: "Say hello in five words." }],
  });
  return [
    `curl ${shellQuote(`${s.baseUrl}/chat/completions`)}`,
    `  -H ${shellQuote(`Authorization: Bearer ${s.key}`)}`,
    `  -H ${shellQuote("Content-Type: application/json")}`,
    `  -d ${shellQuote(body)}`,
  ].join(" \\\n");
}

/** Single-quote for a POSIX shell. Same rule as the diagnostic panel's. */
function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

// --- what is missing, said before the person pastes anything ---------

/**
 * Why these strings will not work yet, in the order a person hits them.
 *
 * P8: every state has a next step. An empty card with three blank boxes
 * is the disabled composer §0.3 measured, one screen over.
 */
export function blockers(args: {
  baseUrl: string | null;
  key: string | null;
  model: string | null;
}): string[] {
  const out: string[] = [];
  if (!args.baseUrl) {
    out.push("The address is not known yet: the gateway has not said which port it listens on.");
  }
  if (!args.model) {
    out.push("No model is running, so there is no model id to give an app. Start one first.");
  }
  if (!args.key) {
    out.push("Make a key below. An app will not connect without one, even on your own machine.");
  }
  return out;
}
