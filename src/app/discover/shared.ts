import type { CatalogueFile, CatalogueSearchResult, CatalogueSort } from "@/lib/types";

// Long enough that ordinary typing produces one request, short enough
// that it doesn't feel laggy. The library caches upstream answers too;
// neither is a substitute for the other.
export const SEARCH_DEBOUNCE_MS = 350;

// The context lengths worth offering. Powers of two an operator actually
// launches with, not a continuous slider — the interesting thing is the
// step where the recommendation changes.
export const CONTEXT_CHOICES = [4096, 8192, 16384, 32768, 65536, 131072, 262144];

export const SORT_LABEL: Record<CatalogueSort, string> = {
  downloads: "most downloaded",
  trending: "trending",
  likes: "most liked",
  modified: "recently updated",
  created: "newest",
};

/** The engine filter, sort and the scoring context survive a reload, per
 * browser. The person who always scores at 32k was being reset to 8k every
 * visit, and the number silently decides every verdict on the screen. */
export const PREFS_KEY = "eugene-discover-prefs";

/**
 * Which models the list shows, by Troy's dot (L5, LS2). It replaced a
 * format filter that defaulted to GGUF for its own sake: what a person
 * wants to know is whether a model runs here, not what its files are
 * called. `""` is everything, ordered green, amber, red.
 */
export type LevelFilter = "" | "works_here" | "other_engine";

export const FILTER_LABEL: Record<LevelFilter, string> = {
  works_here: "Works here now",
  other_engine: "Works with another engine",
  "": "Everything",
};

/**
 * Which kind of model the search asks the hub for (row 67a-2). `""` is the
 * search as it always was; image models are the hub's text-to-image and
 * image-to-image tasks; LoRAs are image LoRAs (the hub's `lora` tag).
 */
export type KindFilter = "" | "images" | "loras";

export const KIND_LABEL: Record<KindFilter, string> = {
  "": "All kinds",
  images: "Image models",
  loras: "Image LoRAs",
};

/** The search fields a kind adds. */
export function kindQuery(kind: KindFilter): { task?: "image_generation"; kind?: "lora" } {
  if (kind === "images") return { task: "image_generation" };
  if (kind === "loras") return { task: "image_generation", kind: "lora" };
  return {};
}

/** What "approximate" means on a search row. */
export const ROW_GUESS =
  "Judged from the hub's listing, not from this repo's files. Open it for each version's answer.";
/** And on a version, when a fact could not be read before download. */
export const CANDIDATE_GUESS =
  "Something about this version could not be read before download; each reason says what was assumed.";

export interface DiscoverPrefs {
  contextLength?: number;
  /** The filter the person chose. Not `level`: that one was written on every
   * visit, so it mostly holds the old default rather than a choice (LS4). */
  chosenLevel?: LevelFilter;
  sort?: CatalogueSort;
  kind?: KindFilter;
}

/**
 * What is open on the right (LS4): a repo, the hub it is on (`null` is the
 * Library's default hub), and for a row from an engine's list, which entry.
 */
export interface Selection {
  repo: string;
  source: string | null;
  listed: { engine: string; id: string } | null;
}

export function selectionOf(result: CatalogueSearchResult): Selection {
  return {
    repo: result.repo,
    source: result.hubSource ?? null,
    listed:
      result.engine && result.supported ? { engine: result.engine, id: result.supported.id } : null,
  };
}

export function sameSelection(a: Selection | null, b: Selection | null): boolean {
  return (
    a !== null &&
    b !== null &&
    a.repo === b.repo &&
    a.source === b.source &&
    a.listed?.engine === b.listed?.engine &&
    a.listed?.id === b.listed?.id
  );
}

export function selectionKey(s: Selection): string {
  return [s.source ?? "", s.listed ? `${s.listed.engine}:${s.listed.id}` : "", s.repo].join("|");
}

export function rowKey(result: CatalogueSearchResult): string {
  return selectionKey({ ...selectionOf(result), source: result.source ?? null });
}

/** `?repo=` with `&source=` and `&listed=engine:id` when they say more. */
export function selectionFromParams(params: URLSearchParams): Selection | null {
  const repo = params.get("repo");
  if (!repo) return null;
  const listed = params.get("listed");
  const [engine, id] = listed ? listed.split(":", 2) : [];
  return {
    repo,
    source: params.get("source") || null,
    listed: engine && id ? { engine, id } : null,
  };
}

export type DraftKind = NonNullable<CatalogueFile["draftKind"]>;

export const DRAFT_LABELS: Record<DraftKind, string> = {
  mtp: "MTP head",
  simple: "draft model",
  dflash: "DFlash drafter",
  dspark: "DSpark drafter",
  eagle3: "EAGLE3 drafter",
};

export function groupDraftFiles(files: CatalogueFile[]) {
  return (Object.keys(DRAFT_LABELS) as DraftKind[]).flatMap((kind) => {
    const group = files
      .filter((file) => (file.draftKind ?? "simple") === kind)
      .sort((a, b) => a.sizeBytes - b.sizeBytes);
    return group.length ? [{ kind, files: group }] : [];
  });
}

export const smallButton =
  "action-button action-button--compact font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-0.5 text-[0.6875rem] transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:cursor-not-allowed disabled:opacity-30";

export const selectClass =
  "font-ui rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel)] px-2 py-1 text-sm outline-none focus:border-[color:var(--border-hover)]";

export function compactCount(value: number): string {
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(0)}k`;
  return String(value);
}
