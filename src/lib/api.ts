/**
 * Browser-side API client.
 *
 * Talks to the same-origin proxy at `/api/proxy/<target>/<path>`, which
 * **the agent serves** (`eugene_plexus_agent/routes/proxy.py`) and which
 * forwards to the component that target names. Same origin as the page
 * itself, because the agent also serves the page. This module only deals
 * in relative paths and JSON.
 *
 * v0.2: every request automatically gets `Authorization: Bearer <token>`
 * when the user has an active session. 401 responses are intercepted
 * here — the session token is cleared and the browser is redirected to
 * `/login`. Routes that need to opt out of the redirect (the login form
 * itself, the auth-init endpoint on the wizard) pass `{ skipAuth: true }`.
 */

import type { ProxyTarget } from "./config";
import {
  bearerFor,
  clearOperationsSession,
  getOperationsSession,
  OperationsError,
} from "./operations";
import { clearSessionToken, getSessionToken } from "./session";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    public readonly body: unknown,
    public readonly target?: ProxyTarget,
  ) {
    super(`HTTP ${status} ${statusText}`);
    this.name = "ApiError";
  }
}

/**
 * The sentence a component wrote, out of whatever envelope carried it.
 *
 * Every component in this install answers a failure with an RFC 7807
 * `Problem` whose `detail` is the operator's next action — *"Set
 * `advertiseUrl` in that node's agent config"*, not *"resolution
 * failed"*. FastAPI nests that document one level down, as
 * `{detail: {title, detail, status, …}}`, and a screen that renders the
 * body instead of reading it shows the operator a JSON document to
 * parse by eye. That is exactly how the worker-node gateway failure was
 * reported: a paragraph of punctuation with one usable sentence inside
 * it.
 *
 * Four shapes, because two of them really do occur:
 * `/v1/chat/completions` answers with OpenAI's `{error: {message}}` so
 * SDKs can build their exception types, and everything else answers
 * with a `Problem` — nested under `detail` when FastAPI raised it,
 * bare when a component returned it directly.
 *
 * Returns null when the body carries no sentence, so a caller can fall
 * back to the status line rather than printing "null".
 */
export function problemMessage(body: unknown): string | null {
  if (typeof body !== "object" || body === null) {
    return typeof body === "string" && body.trim() !== "" ? body : null;
  }
  const record = body as Record<string, unknown>;

  const openai = record.error;
  if (typeof openai === "string") return openai;
  if (typeof openai === "object" && openai !== null) {
    const message = (openai as Record<string, unknown>).message;
    if (typeof message === "string") return message;
  }

  const detail = record.detail;
  if (typeof detail === "string") return detail;
  if (typeof detail === "object" && detail !== null) {
    const inner = detail as Record<string, unknown>;
    if (typeof inner.detail === "string") return inner.detail;
    if (typeof inner.title === "string") return inner.title;
  }

  if (typeof record.title === "string") return record.title;
  return null;
}

/** What to put on screen when a call failed: the component's own
 * sentence when it wrote one, and the status line when it did not. */
export function describeError(e: unknown): string {
  const outage = libraryOutage(e);
  if (outage) return outage.message;
  if (e instanceof ApiError) {
    const message = problemMessage(e.body) ?? `${e.status} ${e.statusText}`;
    if (
      e.status === 401 &&
      e.target &&
      e.target !== "agent" &&
      !message.toLowerCase().includes(e.target.toLowerCase())
    ) {
      return `${e.target} refused authentication (HTTP 401): ${message}`;
    }
    return message;
  }
  return e instanceof Error ? e.message : String(e);
}

export type DisplayFailure = string | ApiError;

export function displayFailure(error: unknown): DisplayFailure {
  return error instanceof ApiError ? error : describeError(error);
}

export function libraryOutage(error: unknown): { message: string; cause: string } | null {
  if (
    !(error instanceof ApiError) ||
    error.target !== "library" ||
    ![0, 502, 503, 504].includes(error.status)
  )
    return null;
  const cause = problemMessage(error.body) ?? `${error.status} ${error.statusText}`;
  const body = error.body as
    | { detail?: { title?: string; component?: string; cause?: string } }
    | undefined;
  if (
    body?.detail?.component === "library" ||
    (body?.detail?.title &&
      ![
        "Upstream unreachable",
        "Library not answering",
        "Target not on this node",
        "Target not in topology",
      ].includes(body.detail.title))
  )
    return null;
  if (cause.startsWith("The Library") && cause.includes("Running models keep serving"))
    return { message: cause, cause: body?.detail?.cause ?? cause };
  if (
    !/library at .*did not answer|connection refused|actively refused|proxy.*(502|503|504)/i.test(
      cause,
    ) &&
    !["Upstream unreachable", "Target not on this node", "Target not in topology"].includes(
      body?.detail?.title ?? "",
    )
  )
    return null;
  const observed = /connection refused|actively refused/i.test(cause)
    ? "connection refused"
    : /timed? out|timeout/i.test(cause)
      ? "the check timed out"
      : `the request failed (${error.status || "no answer"})`;
  return {
    message: `The Library is not answering (${observed}). Running models keep serving, and machines start models from their own copies.`,
    cause,
  };
}

interface RequestOptions {
  /** When true, don't attach the Bearer token and don't redirect on 401.
   * Used by the login form and the wizard's `/v1/auth/initialize` call —
   * both expect to talk to the agent without an existing session. */
  skipAuth?: boolean;
  /** Use this bearer instead of the stored session token.
   *
   * Exactly one caller: the first-run wizard, which needs a control-root
   * token to mint a join token. Between initializing the agent and
   * enrolling it, the agent and the root genuinely hold different signing
   * keys — the agent mints its own random per-restart one, the root mints
   * the install's — so the session in `localStorage` is not a credential
   * the root accepts.
   *
   * **This used to be a second header.** `x-eugene-plexus-upstream-
   * authorization` existed because the old Next proxy spent the request's
   * `Authorization` on its own lookup: finding where `control` lives
   * meant calling the agent's bearer-protected `/v1/components`, so one
   * header could not be both credentials at once and a 401 at the
   * resolver surfaced as "no control component in the agent topology" —
   * alarming, false, and on record twice. The agent resolves targets in
   * process now and spends no credential doing it, so there is one
   * header again and it means what it says.
   *
   * A 401 here is the *supplied* token being refused, not the session, so
   * it does not clear the session or bounce to /login. */
  bearer?: string;
  /** Client-side timeout in milliseconds. When the request exceeds this,
   * the fetch is aborted and a friendly `ApiError` (`status=0`,
   * `statusText='request timed out'`) is thrown. Useful for endpoints
   * whose upstream may hang (a chat completion waiting on a wedged
   * local engine). Unset = no client-side timeout. */
  timeoutMs?: number;
  signal?: AbortSignal;
}

function proxyUrl(target: ProxyTarget, path: string): string {
  return `/api/proxy/${target}${path.startsWith("/") ? path : `/${path}`}`;
}

/** The headers every proxied call carries: content type, accept, the
 * session bearer, and the second upstream credential the wizard needs.
 * Shared so a streaming request cannot drift from a JSON one on auth --
 * which would show up only as a 401 on exactly one code path. */
function proxyHeaders(init: RequestInit, options: RequestOptions, accept: string): Headers {
  const headers = new Headers(init.headers);
  // A form sets its own content type, boundary included; naming one here
  // would send a multipart body the server cannot split.
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (!headers.has("accept")) {
    headers.set("accept", accept);
  }
  if (!headers.has("authorization")) {
    const token = options.bearer ?? (options.skipAuth ? null : getSessionToken());
    if (token) {
      headers.set("authorization", `Bearer ${token}`);
    }
  }
  return headers;
}

/**
 * Row 39: a person who is not the owner runs the console with a named
 * session and an operations token per machine. When this tab holds no
 * owner session but holds theirs, each request carries the token of the
 * machine that serves its target. The root refusing the named session at
 * an exchange ends it and returns them to `/administration`; a machine or
 * an owner-only route refusing a request is that answer, shown in place.
 */
async function operationsBearer(
  target: ProxyTarget,
  headers: Headers,
  options: RequestOptions,
): Promise<void> {
  if (options.skipAuth || options.bearer || headers.has("authorization")) return;
  if (getSessionToken() !== null) return;
  const session = getOperationsSession();
  if (session === null) return;
  try {
    const token = await bearerFor(session, target);
    if (token) headers.set("authorization", `Bearer ${token}`);
  } catch (e) {
    if (e instanceof OperationsError) {
      if (e.status === 401) operationsRefused();
      throw new ApiError(e.status, "operations token refused", e.body, target);
    }
    throw e;
  }
}

function operationsRefused(): void {
  clearOperationsSession();
  if (typeof window === "undefined") return;
  if (!window.location.pathname.startsWith("/administration")) {
    window.location.replace("/administration/?reason=expired");
  }
}

function inOperations(options: RequestOptions): boolean {
  return (
    !options.skipAuth &&
    !options.bearer &&
    getSessionToken() === null &&
    getOperationsSession() !== null
  );
}

/**
 * The stored session this request will carry, or null when it carries
 * none (a public call, or a caller-supplied bearer).
 *
 * Read BEFORE the request is sent, because that is the question a 401
 * answers: "was the session I sent refused?". Read after, it gives the
 * wrong answer to every request but the first when several are in
 * flight together - the first 401 clears the token, and the rest would
 * find it gone and report a person who was never signed in.
 */
function sessionCarried(options: RequestOptions): string | null {
  if (options.skipAuth || options.bearer) return null;
  return getSessionToken();
}

/** Problem `type` URIs emitted by the local agent proxy itself when the
 * browser's console session has been revoked or refused during token exchange
 * (ui#21). A 401 from another component without one of these types is that
 * component's own failure and must not sign the operator out of the console. */
const AGENT_SESSION_REFUSAL_TYPES = new Set([
  "https://github.com/eugene-plexus/agent#token-revoked",
  "https://github.com/eugene-plexus/agent#exchange-refused",
]);

function problemType(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const record = body as Record<string, unknown>;
  const detail = record.detail;
  if (typeof detail === "object" && detail !== null) {
    const innerType = (detail as Record<string, unknown>).type;
    if (typeof innerType === "string") return innerType;
  }
  return typeof record.type === "string" ? record.type : null;
}

function isSessionRefusal(target: ProxyTarget, body: unknown): boolean {
  if (target === "agent") return true;
  const type = problemType(body);
  return type !== null && AGENT_SESSION_REFUSAL_TYPES.has(type);
}

/**
 * A 401 on a request that used the stored session: clear it and bounce
 * to `/login`, which reads `next` to return here once signed in.
 *
 * `reason=expired` only when a session was actually sent, so the login
 * page can say "your session ended" to the person it happened to and
 * say nothing to someone arriving with no session at all. One function
 * for both the JSON and the streaming path: the streaming path had no
 * 401 handling at all, so a playground turn sent on an expired session
 * failed in place and left the dead token stored for the next click.
 */
function sessionRefused(sent: string | null): void {
  clearSessionToken();
  if (typeof window === "undefined") return;
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  // Avoid redirect loops if we're already on /login.
  if (!window.location.pathname.startsWith("/login")) {
    window.location.replace(`/login?next=${next}${sent !== null ? "&reason=expired" : ""}`);
  }
}

/**
 * POST that hands back the raw `Response` so the caller can read a
 * stream off it.
 *
 * Deliberately NOT part of `jsonRequest`: that function's contract is
 * "give me the parsed body", and it reads the whole response to deliver
 * it. A streaming caller needs the opposite, and conflating the two is
 * how a "streaming" client ends up awaiting `.text()` and rendering
 * everything at once -- which is precisely the shape of the gap M10 was
 * built to close.
 */
export async function postStream(
  target: ProxyTarget,
  path: string,
  body: unknown,
  options: RequestOptions = {},
): Promise<Response> {
  return openStream(target, path, { method: "POST", body: JSON.stringify(body) }, options);
}

/**
 * Any request that hands back the raw `Response`, with the caller's own
 * body and `accept`: a multipart upload, an audio answer, a video file.
 * The playground's other doors (`lib/doorRequest.ts`) read bytes, text or
 * a stream off it themselves. Same session handling as every call here.
 */
export async function fetchRaw(
  target: ProxyTarget,
  path: string,
  init: { method: "GET" | "POST"; body?: BodyInit; accept: string },
  options: RequestOptions = {},
): Promise<Response> {
  return openStream(target, path, { method: init.method, body: init.body }, options, init.accept);
}

/** GET that hands back the raw `Response`: a follow, like `GET /v1/logs/stream`. */
export async function getStream(
  target: ProxyTarget,
  path: string,
  options: RequestOptions = {},
): Promise<Response> {
  return openStream(target, path, { method: "GET" }, options);
}

async function openStream(
  target: ProxyTarget,
  path: string,
  init: RequestInit,
  options: RequestOptions,
  accept = "text/event-stream",
): Promise<Response> {
  const sent = sessionCarried(options);
  const operations = inOperations(options);
  const headers = proxyHeaders(init, options, accept);
  await operationsBearer(target, headers, options);
  const response = await fetch(proxyUrl(target, path), {
    ...init,
    headers,
    signal: options.signal,
  });
  if (!response.ok) {
    const text = await response.text();
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // keep the raw text
    }
    // In operations mode a 401 is one machine's or route's answer, shown in
    // place; only the exchange refusing the named session ends it. In owner
    // mode, only a 401 refusing the console session itself ends it (ui#21).
    if (
      response.status === 401 &&
      !operations &&
      !options.skipAuth &&
      !options.bearer &&
      isSessionRefusal(target, parsed)
    ) {
      sessionRefused(sent);
    }
    throw new ApiError(response.status, response.statusText, parsed, target);
  }
  return response;
}

async function jsonRequest<T>(
  target: ProxyTarget,
  path: string,
  init: RequestInit = {},
  options: RequestOptions = {},
): Promise<T> {
  const url = proxyUrl(target, path);
  const headers = proxyHeaders(init, options, "application/json");
  const sent = sessionCarried(options);
  const operations = inOperations(options);
  await operationsBearer(target, headers, options);

  // Per-call timeout via AbortController. Without this, a hung upstream
  // component (e.g. a completion waiting on a stuck local engine)
  // can leave the UI's request pending indefinitely — disabled buttons,
  // hung loading states, no way to recover except a hard page refresh.
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  if (options.timeoutMs != null && options.timeoutMs > 0) {
    const controller = new AbortController();
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs);
    init = { ...init, signal: controller.signal };
  }

  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", ...init, headers });
  } catch (e) {
    if (timedOut) {
      throw new ApiError(
        0,
        "request timed out",
        {
          detail: `Request to ${target}${path} exceeded ${options.timeoutMs}ms — the upstream component is hung or unreachable.`,
        },
        target,
      );
    }
    throw e;
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
  const text = await response.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  if (
    response.status === 401 &&
    !operations &&
    !options.skipAuth &&
    !options.bearer &&
    isSessionRefusal(target, parsed)
  ) {
    // Session expired or token rejected — clear it and bounce to login.
    sessionRefused(sent);
  }
  if (!response.ok) {
    throw new ApiError(response.status, response.statusText, parsed, target);
  }
  return parsed as T;
}

type WriteListener = (target: ProxyTarget, path: string) => void;
const writeListeners = new Set<WriteListener>();

/**
 * Be told of every write this page makes, after it answers -- success or
 * not, since a refused PATCH can still have applied its other keys.
 *
 * **Settings never lie** (2026-09-30): the settings cache in `configTrio`
 * was thrown away only by the Settings editor's own saves, so a change
 * made on the Routing, Folders or Reach page, or by the wizard, read back
 * as the old value for as long as the cache lasted.
 */
export function onWrite(listener: WriteListener): () => void {
  writeListeners.add(listener);
  return () => {
    writeListeners.delete(listener);
  };
}

async function written<T>(target: ProxyTarget, path: string, call: Promise<T>): Promise<T> {
  try {
    return await call;
  } finally {
    for (const listener of writeListeners) {
      try {
        listener(target, path);
      } catch {
        // A listener is a cache; it never fails the write it heard about.
      }
    }
  }
}

export const api = {
  get: <T>(target: ProxyTarget, path: string, options?: RequestOptions) =>
    jsonRequest<T>(target, path, { method: "GET" }, options),
  post: <T>(target: ProxyTarget, path: string, body: unknown, options?: RequestOptions) =>
    written(
      target,
      path,
      jsonRequest<T>(target, path, { method: "POST", body: JSON.stringify(body) }, options),
    ),
  patch: <T>(target: ProxyTarget, path: string, body: unknown, options?: RequestOptions) =>
    written(
      target,
      path,
      jsonRequest<T>(target, path, { method: "PATCH", body: JSON.stringify(body) }, options),
    ),
  // PUT exists for launch profiles, which replace whole-document rather
  // than merging: `flags` is a document, and merge semantics give no way
  // to express removing a flag.
  put: <T>(target: ProxyTarget, path: string, body: unknown, options?: RequestOptions) =>
    written(
      target,
      path,
      jsonRequest<T>(target, path, { method: "PUT", body: JSON.stringify(body) }, options),
    ),
  delete: <T>(target: ProxyTarget, path: string, options?: RequestOptions) =>
    written(target, path, jsonRequest<T>(target, path, { method: "DELETE" }, options)),
};
