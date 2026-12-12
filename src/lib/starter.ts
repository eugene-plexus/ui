/**
 * What the starter set says on screen, and how a context length is written.
 *
 * Hobbyist UX §6.3 and §6.5. Discovery answers "which version of this
 * model" once you have a model; nothing answered "which model", and a
 * person with no candidate cannot use a search box. The starter set is
 * that answer, and this module is the half of it that is words.
 *
 * Pure, no fetching, no React, for the same reason `home.ts` is: the
 * states a 32 GB card, a laptop, a CPU-only box and a hub that cannot be
 * reached each produce are worth asserting without a browser.
 *
 * **The context is written beside every verdict.** §0's measurement was
 * that the badge reads a bare `fits` while the context it was scored at
 * sits in a tooltip -- so the verdict looks like a property of the model
 * when it is a property of the model *and a number the person can
 * change*. `fitLabel` is why the badge can say `fits at 32k`.
 */

import { verdictWord } from "./fitWords";
import type { EngineDescriptor, Fit, StarterModel, StarterSet } from "./types";

/** `32k`, `262k`, `4,096`. Powers of two get the short form because that
 * is how everyone writes them; anything else keeps its digits, since a
 * rounded `75k` for 75,520 would be a number nobody could type back. */
export function contextLabel(tokens: number): string {
  if (tokens >= 1024 && tokens % 1024 === 0) return `${tokens / 1024}k`;
  return tokens.toLocaleString();
}

/** `fits at 32k` — the verdict and the number it depends on, together.
 * The word is `fitWords`'s, so a split with its experts in RAM reads
 * `experts in RAM at 16k` and never as a dense spill. */
export function fitLabel(fit: Fit | null | undefined): string {
  if (!fit) return "unknown";
  // An image model's fit has no context (row 67a).
  if (fit.contextLength == null) return verdictWord(fit);
  return `${verdictWord(fit)} at ${contextLabel(fit.contextLength)}`;
}

/** `16 Sep 2026`: when the hub's ranking behind this set was made. Null
 * for an operator's own list, which has no such date. */
export function rankedOn(set: StarterSet | null): string | null {
  if (!set?.rankedAt) return null;
  const parsed = new Date(set.rankedAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Where the set came from, in one line: the hub and the date, or the
 * operator's own list (row 80). */
export function sourceLine(set: StarterSet | null): string | null {
  if (!set) return null;
  if (set.source === "configured") return "Your own list, from the Library's Starter model list.";
  const date = rankedOn(set);
  const hub = set.hub ?? "the hub";
  return date ? `Most downloaded on ${hub}, as of ${date}.` : null;
}

/** The hub could not be reached when the Library last asked. */
export function hubOffline(set: StarterSet | null): boolean {
  return set?.source === "hub" && set.hubReachable === false;
}

/** S80-C3: a licence outside the common open ones is marked, never hidden. */
export function licenceNote(model: StarterModel): string | null {
  return model.openLicense === false ? "read the licence before commercial use" : null;
}

/**
 * The architectures the picked machine's llama.cpp build loads, for the
 * starter request (row 80): the `gguf` requirement of the llama.cpp
 * engine's `accepts`. Null when there is no such list to send, which the
 * Library answers without checking architectures.
 */
export function starterArchitectures(
  engines: EngineDescriptor[] | null | undefined,
): string[] | null {
  const llama = (engines ?? []).find((e) => e.engine === "llama_cpp");
  const names = (llama?.accepts ?? [])
    .filter((need) => need.format === "gguf")
    .flatMap((need) => need.architectures ?? []);
  return names.length ? [...new Set(names)].sort() : null;
}

/** The entry the set recommends, resolved against its own list. */
export function recommendedModel(set: StarterSet | null): StarterModel | null {
  const wanted = set?.recommended?.sizeClass;
  if (!set || !wanted) return null;
  return (set.models ?? []).find((m) => m.sizeClass === wanted) ?? null;
}

/**
 * The whole set, largest first — which is the order someone scanning for
 * "the biggest one I can run" reads in, and puts the recommendation near
 * the top without the list pretending to be ranked by quality.
 */
export function orderedModels(set: StarterSet | null): StarterModel[] {
  return [...(set?.models ?? [])].sort((a, b) => b.sizeBytes - a.sizeBytes);
}

/** `Qwen3.5-4B` — the model's own name without the publisher, which is
 * what a person recognises and what fits on a card. */
export function shortName(baseModel: string): string {
  return baseModel.split("/").pop() ?? baseModel;
}

/** `2.74 GB` for a download, decimal, because that is what publishers
 * quote and what the person will watch tick up. */
export function downloadSize(bytes: number): string {
  return `${(bytes / 1e9).toFixed(bytes >= 1e10 ? 0 : 1)} GB`;
}
