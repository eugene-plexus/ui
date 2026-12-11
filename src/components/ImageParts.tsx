"use client";

/**
 * An image model's parts and LoRAs (row 67a).
 *
 * A stable-diffusion.cpp model is often several files: the diffusion
 * model, a VAE and one or more text encoders. The Library pairs the parts
 * it finds beside the model ("automatic"); every slot stays the person's
 * choice, and a settings profile can pick another file for any of them.
 * A profile also holds an ordered stack of LoRAs, each with a weight.
 *
 * Only files the Library already lists are offered: the Library is the
 * home of model files, and a node reaches each one by its own mapping.
 */

import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import type { LibraryModel, LibraryModelList, ModelProfile } from "@/lib/types";

export type LoraEntry = NonNullable<ModelProfile["loras"]>[number];
export type ImageSlotRow = NonNullable<LibraryModel["image"]>["slots"][number];

/** The slots that take a text encoder, as stable-diffusion.cpp names them. */
const ENCODER_SLOTS = ["llm", "llm_vision", "t5xxl", "clip_l", "clip_g"];

const SLOT_WORDS: Record<string, string> = {
  vae: "VAE",
  tae: "tiny VAE",
  taesd: "tiny VAE",
  clip_l: "CLIP-L text encoder",
  clip_g: "CLIP-G text encoder",
  t5xxl: "T5-XXL text encoder",
  llm: "text encoder",
  llm_vision: "vision encoder",
  text_encoder: "text encoder",
  diffusion_model: "diffusion model",
  model: "model",
};

const SOURCE_WORDS: Record<string, string> = {
  bundled: "inside the model file",
  same_folder: "found beside it",
  profile: "from a settings profile",
};

/** `t5xxl` as a person reads it. */
export function slotWord(id: string): string {
  return SLOT_WORDS[id] ?? id.replace(/_/g, " ");
}

/** The file's own name, from a path in either platform's spelling. */
export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

/** Whether this Library entry makes images (row 67a). */
export function isImageModel(model: LibraryModel): boolean {
  return model.task === "image_generation" || model.image != null;
}

/**
 * The slot a pick is saved under. The Library names a missing text encoder
 * `text_encoder` when it cannot tell which one the model takes; the pick is
 * saved under the encoder's own slot, or `llm` when the file does not say.
 */
export function savedSlot(slot: string, pick: LibraryModel | undefined): string {
  if (slot !== "text_encoder") return slot;
  const own = pick?.component?.slot;
  return own && ENCODER_SLOTS.includes(own) ? own : "llm";
}

/** The Library's files that can fill a slot: parts of the same role. */
export function candidatesFor(slot: ImageSlotRow, library: LibraryModel[]): LibraryModel[] {
  return library.filter(
    (item) =>
      item.kind === "component" && item.component?.role === slot.kind && item.status === "present",
  );
}

/**
 * A LoRA's warning, never a refusal: one made for another family usually
 * fails or makes noise, and the person may know better.
 */
export function loraWarning(lora: LibraryModel | undefined, model: LibraryModel): string | null {
  const made = lora?.lora?.baseFamily;
  const family = model.image?.family;
  if (!made || !family || made === family) return null;
  return `made for ${made}; this model is ${family}`;
}

/** Whether a LoRA adapts a language model (row 61), not an image model. */
export function isTextAdapter(item: LibraryModel): boolean {
  return item.kind === "lora" && item.lora?.task === "text";
}

/** Every LoRA and part the Library lists, read once for the form. */
export function useLibraryItems(): LibraryModel[] | null {
  const [items, setItems] = useState<LibraryModel[] | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        let cursor: string | undefined;
        let loaded: LibraryModel[] = [];
        do {
          const params = new URLSearchParams({ limit: "200" });
          if (cursor) params.set("cursor", cursor);
          const list = await api.get<LibraryModelList>("library", `/v1/models?${params}`);
          loaded = [...loaded, ...(list.models ?? [])];
          cursor = list.nextCursor;
        } while (cursor);
        if (live) setItems(loaded.filter((m) => m.kind === "lora" || m.kind === "component"));
      } catch {
        if (live) setItems([]);
      }
    })();
    return () => {
      live = false;
    };
  }, []);
  return items;
}

/** What the model page says about an image model, a LoRA or a part. */
export function ImagePartsFacts({ model }: { model: LibraryModel }) {
  if (isTextAdapter(model)) {
    const bases = model.lora?.baseModelIds ?? [];
    return (
      <p className="text-sm text-[color:var(--muted)]" data-testid="lora-facts">
        Language model adapter{model.lora?.rank ? `, rank ${model.lora.rank}` : ""}.{" "}
        {bases.length === 0
          ? "Its base model is not in your Library."
          : `It fits ${bases.length === 1 ? "one model" : `${bases.length} models`} in your Library.`}{" "}
        Add it to a settings profile of its base model, under Also load these adapters.
      </p>
    );
  }
  if (model.kind === "lora") {
    return (
      <p className="text-sm text-[color:var(--muted)]" data-testid="lora-facts">
        LoRA{model.lora?.baseFamily ? ` for ${model.lora.baseFamily}` : ""}
        {model.lora?.rank ? `, rank ${model.lora.rank}` : ""}. Add it to an image model&rsquo;s
        settings profile to use it.
      </p>
    );
  }
  if (model.kind === "component") {
    return (
      <p className="text-sm text-[color:var(--muted)]" data-testid="component-facts">
        A {slotWord(model.component?.slot ?? model.component?.role ?? "part")}
        {model.component?.family ? ` for ${model.component.family}` : ""}. Image models use it from
        their settings profile.
      </p>
    );
  }
  const image = model.image;
  if (!image) return null;
  return (
    <section className="space-y-1 text-sm" data-testid="image-parts">
      <h3 className="font-ui font-semibold">Parts</h3>
      {image.engineNote && (
        <p className="status-warn rounded-[var(--radius)] border px-3 py-2">{image.engineNote}</p>
      )}
      <ul className="space-y-0.5">
        {image.slots.map((slot) => (
          <li key={slot.id} data-testid={`image-slot-${slot.id}`}>
            <span className="text-[color:var(--muted)]">{slotWord(slot.id)}:</span>{" "}
            {slot.path ? (
              <>
                <span className="font-mono">{fileName(slot.path)}</span>{" "}
                <span className="text-[color:var(--muted)]">
                  ({SOURCE_WORDS[slot.source] ?? slot.source})
                </span>
              </>
            ) : (
              <span className={slot.required ? "text-status-warn" : "text-[color:var(--muted)]"}>
                {slot.required ? "missing" : "none"}
                {slot.need ? ` — ${slot.need}` : ""}
              </span>
            )}
          </li>
        ))}
      </ul>
      {(image.missing ?? []).length > 0 && (
        <p className="text-status-warn" data-testid="image-missing">
          Pick the missing {image.missing!.map(slotWord).join(" and ")} in a settings profile before
          it can run.
        </p>
      )}
    </section>
  );
}

/**
 * The profile form's part pickers and LoRA stack. `slots` holds only the
 * person's own picks: an empty pick means the automatic file.
 */
export function ImagePartsFields({
  model,
  slots,
  onSlots,
  loras,
  onLoras,
  disabled = false,
  library: given,
}: {
  model: LibraryModel;
  slots: Record<string, string>;
  onSlots: (next: Record<string, string>) => void;
  loras: LoraEntry[];
  onLoras: (next: LoraEntry[]) => void;
  disabled?: boolean;
  /** For tests; read from the Library when absent. */
  library?: LibraryModel[];
}) {
  const read = useLibraryItems();
  const library = given ?? read ?? [];
  const [adding, setAdding] = useState("");
  const rows = model.image?.slots ?? [];
  const listed = new Set(rows.map((r) => r.id));
  // A pick saved under a slot the model does not list (a text encoder saved
  // under its own slot) is shown, so the form never hides what will be sent.
  const extra = Object.keys(slots).filter((id) => !listed.has(id));
  // The pick that fills the Library's `text_encoder` placeholder row.
  const encoderPick = listed.has("text_encoder")
    ? extra.find((id) => ENCODER_SLOTS.includes(id))
    : undefined;
  const byPath = new Map(library.map((m) => [m.path, m]));

  function pick(slot: ImageSlotRow, path: string) {
    const next = { ...slots };
    const choice = byPath.get(path);
    const key = savedSlot(slot.id, choice);
    delete next[slot.id];
    if (slot.id === "text_encoder" && encoderPick) delete next[encoderPick];
    if (path) next[key] = path;
    onSlots(next);
  }

  function move(index: number, by: number) {
    const target = index + by;
    if (target < 0 || target >= loras.length) return;
    const next = [...loras];
    [next[index], next[target]] = [next[target]!, next[index]!];
    onLoras(next);
  }

  // A language model's adapter (row 61) never joins an image model's stack.
  const loraFiles = library.filter(
    (m) => m.kind === "lora" && m.status === "present" && !isTextAdapter(m),
  );

  return (
    <div className="mt-3 space-y-3 text-sm" data-testid="image-parts-fields">
      <fieldset className="space-y-2">
        <legend className="font-medium">Parts</legend>
        {rows.map((slot) => {
          const own = slot.id === "text_encoder" ? encoderPick : slot.id;
          const value = (own && slots[own]) || "";
          const choices = candidatesFor(slot, library);
          return (
            <label key={slot.id} className="flex flex-col gap-1">
              <span className="text-[color:var(--muted)]">{slotWord(slot.id)}</span>
              <select
                aria-label={`${slotWord(slot.id)} for this profile`}
                data-testid={`slot-${slot.id}`}
                value={value}
                disabled={disabled}
                onChange={(e) => pick(slot, e.target.value)}
                className={inputClass}
              >
                <option value="">
                  {slot.path
                    ? `automatic: ${fileName(slot.path)}`
                    : slot.required
                      ? "automatic: none found"
                      : "none"}
                </option>
                {value && !choices.some((c) => c.path === value) && (
                  <option value={value}>{fileName(value)} (not in the Library now)</option>
                )}
                {choices.map((c) => (
                  <option key={c.id} value={c.path}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
        {extra
          .filter((id) => id !== encoderPick)
          .map((id) => (
            <p key={id} className="text-[color:var(--muted)]" data-testid={`slot-extra-${id}`}>
              {slotWord(id)}: <span className="font-mono">{fileName(slots[id]!)}</span>{" "}
              <button
                type="button"
                className={buttonClass}
                disabled={disabled}
                onClick={() => {
                  const next = { ...slots };
                  delete next[id];
                  onSlots(next);
                }}
              >
                remove
              </button>
            </p>
          ))}
      </fieldset>

      <fieldset className="space-y-2" data-testid="lora-stack">
        <legend className="font-medium">LoRAs</legend>
        {loras.length === 0 && <p className="text-[color:var(--muted)]">None.</p>}
        <ol className="space-y-1">
          {loras.map((entry, index) => {
            const file = byPath.get(entry.path);
            const warning = loraWarning(file, model);
            return (
              <li key={`${entry.path}-${index}`} className="space-y-0.5" data-testid="lora-row">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono">{file?.name ?? fileName(entry.path)}</span>
                  <label className="flex items-center gap-1">
                    <span className="text-[color:var(--muted)]">weight</span>
                    <input
                      type="number"
                      step={0.05}
                      min={-4}
                      max={4}
                      aria-label={`Weight of ${file?.name ?? fileName(entry.path)}`}
                      value={entry.weight}
                      disabled={disabled}
                      onChange={(e) => {
                        const weight = Number(e.target.value);
                        if (!Number.isFinite(weight)) return;
                        onLoras(loras.map((l, i) => (i === index ? { ...l, weight } : l)));
                      }}
                      className={`${inputClass} w-24`}
                    />
                  </label>
                  <button
                    type="button"
                    className={buttonClass}
                    aria-label={`Move ${file?.name ?? fileName(entry.path)} up`}
                    disabled={disabled || index === 0}
                    onClick={() => move(index, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={buttonClass}
                    aria-label={`Move ${file?.name ?? fileName(entry.path)} down`}
                    disabled={disabled || index === loras.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={buttonClass}
                    aria-label={`Remove ${file?.name ?? fileName(entry.path)}`}
                    disabled={disabled}
                    onClick={() => onLoras(loras.filter((_, i) => i !== index))}
                  >
                    remove
                  </button>
                </div>
                {warning && (
                  <p className="text-status-warn text-xs" data-testid="lora-warning">
                    {warning}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="LoRA to add"
            value={adding}
            disabled={disabled || loraFiles.length === 0}
            onChange={(e) => setAdding(e.target.value)}
            className={inputClass}
          >
            <option value="">
              {loraFiles.length === 0 ? "no LoRAs in the Library" : "choose a LoRA"}
            </option>
            {loraFiles.map((l) => (
              <option key={l.id} value={l.path}>
                {l.name}
                {loraWarning(l, model) ? ` (${loraWarning(l, model)})` : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={buttonClass}
            disabled={disabled || !adding}
            onClick={() => {
              onLoras([...loras, { path: adding, weight: 1 }]);
              setAdding("");
            }}
          >
            add LoRA
          </button>
        </div>
      </fieldset>
    </div>
  );
}

const buttonClass =
  "action-button font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-1 text-sm transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:cursor-not-allowed disabled:opacity-30";

const inputClass =
  "rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2 text-sm outline-none transition-colors hover:border-[color:var(--border-hover)] focus:border-[color:var(--accent-left)]";
