/**
 * The images door (`POST /v1/images/generations` and `/edits`, P4): the
 * request a form builds, and the pictures read back, streamed or not.
 *
 * An edit is the OpenAI SDK's multipart form: one reference image as
 * `image`, several as `image[]` once each, and a `mask` where the model
 * lists `image_mask`. Every answer is `b64_json` (P4-1). A stream is SSE
 * events: `*.partial_image` while it draws, `*.completed` per finished
 * picture (the last carrying `usage` and `x_eugene_plexus`), or `error`
 * when a backend stops after the first.
 *
 * Streaming, editing and a mask are offered only where the model's
 * listing says so (`image_streaming`, `image_edits`, `image_mask`); the
 * form sends none of them for a model that does not list it.
 *
 * Row 67a-3: a local engine's own settings (`image_local` in the listing)
 * go as `x_eugene_plexus.image`: in the JSON body, or as the form's
 * `x_eugene_plexus` field in JSON text for an edit. A stream from an
 * engine that reports progress also asks for it, and hears
 * `x_eugene_plexus.progress` events, which an OpenAI client skips.
 */

import type { FormField } from "./doorRequest";
import { sseEvents } from "./sse";

export type ImageMode = "generate" | "edit";
export const IMAGE_QUALITIES = ["auto", "low", "medium", "high", "standard", "hd"] as const;
export const IMAGE_OUTPUT_FORMATS = ["png", "jpeg", "webp"] as const;

export interface ImageDraft {
  mode: ImageMode;
  prompt: string;
  /** Raw text; empty means not sent. */
  n: string;
  size: string;
  /** Empty means not sent. */
  quality: string;
  outputFormat: string;
  stream: boolean;
  partialImages: string;
  /** A local engine's settings, as typed; empty boxes are its defaults. */
  local: LocalDraft;
  /** Ask a streaming local engine for its progress (set by the page, not typed). */
  progress?: boolean;
}

export interface LocalDraft {
  negativePrompt: string;
  steps: string;
  cfg: string;
  seed: string;
  sampler: string;
  scheduler: string;
  strength: string;
}

export const EMPTY_LOCAL_DRAFT: LocalDraft = {
  negativePrompt: "",
  steps: "",
  cfg: "",
  seed: "",
  sampler: "",
  scheduler: "",
  strength: "",
};

export const EMPTY_IMAGE_DRAFT: ImageDraft = {
  mode: "generate",
  prompt: "A red fox asleep in fresh snow, soft morning light",
  n: "",
  size: "",
  quality: "",
  outputFormat: "",
  stream: false,
  partialImages: "",
  local: EMPTY_LOCAL_DRAFT,
};

type Bound = { name: string; key: string; min: number; max: number; whole: boolean };

const LOCAL_NUMBERS: Array<Bound & { field: keyof LocalDraft }> = [
  { field: "steps", name: "Steps", key: "steps", min: 1, max: 500, whole: true },
  { field: "cfg", name: "Guidance", key: "cfg", min: 0, max: 100, whole: false },
  { field: "seed", name: "Seed", key: "seed", min: -1, max: 4294967295, whole: true },
  { field: "strength", name: "Strength", key: "strength", min: 0, max: 1, whole: false },
];

/** `x_eugene_plexus.image` from the boxes typed, or a sentence naming the bad one. */
export function localImage(
  local: LocalDraft,
  progress: boolean,
): { image: Record<string, string | number | boolean> | null } | { error: string } {
  const image: Record<string, string | number | boolean> = {};
  if (local.negativePrompt.trim()) image.negative_prompt = local.negativePrompt.trim();
  for (const bound of LOCAL_NUMBERS) {
    const raw = local[bound.field].trim();
    if (!raw) continue;
    const value = Number(raw);
    if (
      !Number.isFinite(value) ||
      (bound.whole && !Number.isInteger(value)) ||
      value < bound.min ||
      value > bound.max
    ) {
      return {
        error: `${bound.name} must be ${bound.whole ? "a whole number" : "a number"} from ${bound.min} to ${bound.max}.`,
      };
    }
    image[bound.key] = value;
  }
  if (local.sampler.trim()) image.sampler = local.sampler.trim();
  if (local.scheduler.trim()) image.scheduler = local.scheduler.trim();
  if (progress) image.progress = true;
  return { image: Object.keys(image).length ? image : null };
}

type Settings = Record<string, string | number | boolean | object>;

/** The fields the two modes share, or a sentence naming the bad one. */
function settings(draft: ImageDraft): { values: Settings } | { error: string } {
  if (!draft.prompt.trim()) return { error: "Describe the picture." };
  const values: Settings = {};
  if (draft.n.trim()) {
    const n = Number(draft.n);
    if (!Number.isInteger(n) || n < 1 || n > 10)
      return { error: "Pictures must be a whole number from 1 to 10." };
    values.n = n;
  }
  if (draft.size.trim()) values.size = draft.size.trim();
  if (draft.quality) values.quality = draft.quality;
  if (draft.outputFormat) values.output_format = draft.outputFormat;
  if (draft.stream) {
    values.stream = true;
    if (draft.partialImages.trim()) {
      const p = Number(draft.partialImages);
      if (!Number.isInteger(p) || p < 0 || p > 3)
        return { error: "Partial pictures must be 0 to 3." };
      values.partial_images = p;
    }
  }
  const local = localImage(
    draft.local ?? EMPTY_LOCAL_DRAFT,
    Boolean(draft.stream && draft.progress),
  );
  if ("error" in local) return local;
  if (local.image) values.x_eugene_plexus = { image: local.image };
  return { values };
}

export function buildGenerateBody(
  model: string,
  draft: ImageDraft,
): { body: Record<string, unknown> } | { error: string } {
  const shared = settings(draft);
  if ("error" in shared) return shared;
  return { body: { model, prompt: draft.prompt, ...shared.values } };
}

export function buildEditForm(
  model: string,
  draft: ImageDraft,
  images: readonly File[],
  mask: File | null,
): { form: FormData; fields: FormField[] } | { error: string } {
  if (images.length === 0) return { error: "Choose a picture to edit." };
  const shared = settings(draft);
  if ("error" in shared) return shared;
  const form = new FormData();
  const fields: FormField[] = [];
  const add = (name: string, value: string) => {
    form.append(name, value);
    fields.push({ name, value });
  };
  add("model", model);
  add("prompt", draft.prompt);
  // One picture is `image`, several are `image[]` once each: the SDK's form.
  const key = images.length === 1 ? "image" : "image[]";
  for (const image of images) {
    form.append(key, image, image.name);
    fields.push({ name: key, file: image.name });
  }
  if (mask) {
    form.append("mask", mask, mask.name);
    fields.push({ name: "mask", file: mask.name });
  }
  for (const [name, value] of Object.entries(shared.values))
    add(name, typeof value === "object" ? JSON.stringify(value) : String(value));
  return { form, fields };
}

/** What a picture is, from its named format or its first bytes. */
export function mimeForImage(format: string | undefined, b64: string): string {
  const named: Record<string, string> = {
    png: "image/png",
    jpeg: "image/jpeg",
    jpg: "image/jpeg",
    webp: "image/webp",
    svg: "image/svg+xml",
  };
  if (format && named[format]) return named[format]!;
  if (b64.startsWith("iVBOR")) return "image/png";
  if (b64.startsWith("/9j/")) return "image/jpeg";
  if (b64.startsWith("UklGR")) return "image/webp";
  return "image/png";
}

export interface Picture {
  src: string;
  revisedPrompt: string | null;
}

export interface ImagesAnswer {
  pictures: Picture[];
  usage: { input_tokens?: number; output_tokens?: number; total_tokens?: number } | null;
  routing: Record<string, unknown> | null;
  /** Set when a stream stopped before its pictures were finished. */
  truncatedBy: string | null;
}

interface ImagesBody {
  data?: Array<{ b64_json?: string; revised_prompt?: string }>;
  output_format?: string;
  usage?: ImagesAnswer["usage"];
  x_eugene_plexus?: Record<string, unknown>;
}

export function answerFromImages(body: ImagesBody): ImagesAnswer {
  return {
    pictures: (body.data ?? [])
      .filter((d) => d.b64_json)
      .map((d) => ({
        src: `data:${mimeForImage(body.output_format, d.b64_json!)};base64,${d.b64_json}`,
        revisedPrompt: d.revised_prompt ?? null,
      })),
    usage: body.usage ?? null,
    routing: body.x_eugene_plexus ?? null,
    truncatedBy: null,
  };
}

/** A local engine's progress (row 67a-3), as the gateway's event says it. */
export interface ImageProgress {
  stage: string;
  step?: number;
  steps?: number;
  queue_position?: number;
}

/** Progress in a few words. */
export function progressWords(progress: ImageProgress): string {
  if (progress.queue_position) return `waiting: ${progress.queue_position} ahead`;
  const stage = progress.stage.replace(/_/g, " ");
  return progress.step != null && progress.steps
    ? `${stage}: step ${progress.step} of ${progress.steps}`
    : stage;
}

interface StreamEvent {
  type?: string;
  b64_json?: string;
  output_format?: string;
  partial_image_index?: number;
  usage?: ImagesAnswer["usage"];
  x_eugene_plexus?: Record<string, unknown> & { progress?: ImageProgress };
  error?: { message?: string };
}

/**
 * Read a streamed answer. `onPartial` is handed each partial picture as it
 * is drawn; the answer holds the finished ones. A stream that ends with
 * none finished, or with an `error` event, is cut short.
 */
export async function readImageStream(
  response: Response,
  onPartial: (src: string, index: number) => void,
  onFirst?: () => void,
  onProgress?: (progress: ImageProgress) => void,
): Promise<ImagesAnswer> {
  const answer: ImagesAnswer = { pictures: [], usage: null, routing: null, truncatedBy: null };
  for await (const { event, data } of sseEvents(response)) {
    let parsed: StreamEvent;
    try {
      parsed = JSON.parse(data) as StreamEvent;
    } catch {
      continue;
    }
    onFirst?.();
    const type = parsed.type ?? event ?? "";
    if (type === "error" || parsed.error) {
      answer.truncatedBy = parsed.error?.message ?? "the stream failed";
      continue;
    }
    if (type === "x_eugene_plexus.progress") {
      const progress = parsed.x_eugene_plexus?.progress;
      if (progress && typeof progress.stage === "string") onProgress?.(progress);
      continue;
    }
    if (!parsed.b64_json) continue;
    const src = `data:${mimeForImage(parsed.output_format, parsed.b64_json)};base64,${parsed.b64_json}`;
    if (type.endsWith(".partial_image")) {
      onPartial(src, parsed.partial_image_index ?? 0);
    } else if (type.endsWith(".completed")) {
      answer.pictures.push({ src, revisedPrompt: null });
      if (parsed.usage) answer.usage = parsed.usage;
      if (parsed.x_eugene_plexus) answer.routing = parsed.x_eugene_plexus;
    }
  }
  if (answer.pictures.length === 0 && answer.truncatedBy === null) {
    answer.truncatedBy = "the stream ended before a picture was finished";
  }
  return answer;
}
