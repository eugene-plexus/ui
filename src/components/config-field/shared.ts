/** An option value no component can send, for a value no option matches. */
export const NOT_A_CHOICE = "\u0000not-a-choice";

/** One button style, shared by every editor here that has a button. */
export const buttonClass =
  "action-button font-ui shrink-0 rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-1 text-sm transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:cursor-not-allowed disabled:opacity-30";

export const baseInputClass =
  "w-full rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2 text-sm outline-none transition-colors hover:border-[color:var(--border-hover)] focus:border-[color:var(--accent-left)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[color:var(--border)]";

export type ControlProps = {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid"?: true;
};

/** Value types whose editor is several controls rather than one input. */
export const COMPOUND_VALUE_TYPES = new Set<string>([
  "path_list",
  "url_list",
  "string_list",
  "library_folders",
  "path_mappings",
  "share_credentials",
  "catalogue_sources",
  "model_slots",
]);

export function sameValue(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/** The strings a list holds, and none of what is not a string: those are
 * counted and said by `readValue`, not drawn as `[object Object]`. */
export function stringsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/**
 * Topology URLs come back with a trailing slash (pydantic's AnyUrl
 * normalises them that way) while a saved peer reference usually
 * doesn't. Strip it on both sides so "http://x:1/" and "http://x:1"
 * don't render as different selections.
 */
export function normalizeUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

/** The words that differ between a list of paths and a list of URLs. */
export type ListCopy = {
  empty: string;
  placeholder: string;
  addLabel: string;
  removeTitle: string;
  /** Monospace suits a filesystem path; a URL reads better without it. */
  mono: boolean;
};

/** A list editor's words, with what the component says an empty list
 * means in place of the generic line. */
export function withEmpty(copy: ListCopy, unsetMeans: string | undefined): ListCopy {
  return unsetMeans ? { ...copy, empty: unsetMeans } : copy;
}

export const PATH_LIST_COPY: ListCopy = {
  // Generic on purpose: this editor serves the agent's trusted engine
  // directories too, where "wherever you keep models" was untrue. What an
  // empty list means is the field's `unsetMeans`, when it says.
  empty: "None.",
  placeholder: "D:\\models",
  addLabel: "add directory",
  removeTitle: "Stop scanning this directory. The files in it are untouched.",
  mono: true,
};

export const URL_LIST_COPY: ListCopy = {
  // Was the control root's standby sentence, shown under the gateway's
  // browser origins too -- where empty means ANY website may call it. Each
  // field now says what its own empty list means (`unsetMeans`).
  empty: "None.",
  placeholder: "http://other-host:8083",
  addLabel: "add address",
  removeTitle: "Stop replicating to this address. Nothing on that host is touched.",
  mono: false,
};

export const STRING_LIST_COPY: ListCopy = {
  empty: "None.",
  placeholder: "anthropic/*",
  addLabel: "add pattern",
  removeTitle: "Remove this entry.",
  mono: true,
};
