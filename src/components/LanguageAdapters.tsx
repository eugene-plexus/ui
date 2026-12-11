"use client";

/**
 * A language model's LoRA adapters (row 61).
 *
 * A settings profile of a language model can hold adapters beside its
 * base. The engine loads each one when the runtime starts and applies it
 * only to a request for `<model alias>:<name>`; a request for the alias
 * alone gets the base model. The Library says which models each adapter
 * fits (`lora.baseModelIds`), so the form offers an adapter only to a
 * model it may fit, and only in the format the engine loads: a GGUF file
 * for llama.cpp, an adapter folder for vLLM. An image model's LoRAs are
 * another list (`ImageParts`), and neither list offers the other's files.
 */

import { useState } from "react";

import { fileName, isTextAdapter, useLibraryItems } from "./ImageParts";
import type { LibraryModel, ModelProfile } from "@/lib/types";

export type AdapterEntry = NonNullable<ModelProfile["adapters"]>[number];

/** The format of adapter each engine loads; an engine not named loads none. */
const ENGINE_FORMATS: Record<string, string> = { llama_cpp: "gguf", vllm: "safetensors" };

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const NAME_MAX = 64;

/** Whether this engine can load a language model's adapters. */
export function loadsAdapters(engine: string): boolean {
  return engine in ENGINE_FORMATS;
}

/**
 * The name an adapter starts with: its file or folder name without the
 * extension, in the characters a model id allows, and not one already
 * taken in this profile.
 */
export function adapterName(path: string, taken: string[]): string {
  const stem = fileName(path).replace(/\.(gguf|safetensors)$/i, "");
  let base = stem
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[^A-Za-z0-9]+/, "")
    .replace(/-+$/, "")
    .slice(0, NAME_MAX);
  if (!base) base = "adapter";
  let name = base;
  for (let n = 2; taken.includes(name); n += 1) {
    const suffix = `-${n}`;
    name = `${base.slice(0, NAME_MAX - suffix.length)}${suffix}`;
  }
  return name;
}

/** Why a name cannot be saved, or null when it can. */
export function nameProblem(name: string, others: string[]): string | null {
  if (!name) return "Give the adapter a name.";
  if (name.length > NAME_MAX || !NAME.test(name)) {
    return `Use up to ${NAME_MAX} letters, digits, dot, dash and underscore, starting with a letter or digit.`;
  }
  if (others.includes(name)) return "Another adapter in this profile has that name.";
  return null;
}

/**
 * The Library's adapters this profile may hold: a language model's, in
 * the engine's format, and not known to fit only other models. `matched`
 * is false for one whose base is not in the Library; the engine decides
 * when it loads.
 */
export function adapterChoices(
  model: LibraryModel,
  engine: string,
  library: LibraryModel[],
): { item: LibraryModel; matched: boolean }[] {
  const format = ENGINE_FORMATS[engine];
  if (!format) return [];
  const out: { item: LibraryModel; matched: boolean }[] = [];
  for (const item of library) {
    if (!isTextAdapter(item) || item.status !== "present" || item.format !== format) continue;
    const bases = item.lora?.baseModelIds ?? [];
    if (bases.includes(model.id)) out.push({ item, matched: true });
    else if (bases.length === 0) out.push({ item, matched: false });
  }
  return out;
}

/** The adapters the Library found for this model, for its row and its page. */
export function adaptersOf(model: LibraryModel, library: LibraryModel[]): LibraryModel[] {
  return library.filter(
    (item) => isTextAdapter(item) && (item.lora?.baseModelIds ?? []).includes(model.id),
  );
}

export function AdapterFields({
  model,
  engine,
  adapters,
  onAdapters,
  disabled = false,
  library: given,
}: {
  model: LibraryModel;
  engine: string;
  adapters: AdapterEntry[];
  onAdapters: (next: AdapterEntry[]) => void;
  disabled?: boolean;
  /** For tests; read from the Library when absent. */
  library?: LibraryModel[];
}) {
  const read = useLibraryItems();
  const library = given ?? read ?? [];
  const [adding, setAdding] = useState("");
  const held = new Set(adapters.map((a) => a.path));
  const choices = adapterChoices(model, engine, library).filter((c) => !held.has(c.item.path));

  function rename(index: number, name: string) {
    onAdapters(adapters.map((a, i) => (i === index ? { ...a, name } : a)));
  }

  function add() {
    const pick = choices.find((c) => c.item.path === adding)?.item;
    if (!pick) return;
    const entry: AdapterEntry = {
      name: adapterName(
        pick.path,
        adapters.map((a) => a.name),
      ),
      path: pick.path,
    };
    if (pick.lora?.rank) entry.rank = pick.lora.rank;
    onAdapters([...adapters, entry]);
    setAdding("");
  }

  return (
    <fieldset className="mt-3 space-y-2 text-sm" data-testid="adapter-fields">
      <legend className="font-medium">Also load these adapters</legend>
      <p className="text-[color:var(--muted)]">
        Each adapter is a model of its own on the endpoint: ask for{" "}
        <span className="font-mono">&lt;model&gt;:&lt;name&gt;</span>. A request for the model alone
        gets the base model. The adapters load when the runtime starts.
      </p>
      <ul className="space-y-1">
        {adapters.map((entry, index) => {
          const file = fileName(entry.path);
          const problem = nameProblem(
            entry.name,
            adapters.filter((_, i) => i !== index).map((a) => a.name),
          );
          return (
            <li key={entry.path} className="space-y-0.5" data-testid="adapter-row">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono">{file}</span>
                <span className="text-[color:var(--muted)]">named</span>
                <input
                  type="text"
                  aria-label={`Name of ${file}`}
                  value={entry.name}
                  disabled={disabled}
                  spellCheck={false}
                  onChange={(e) => rename(index, e.target.value)}
                  className={`${inputClass} w-48 font-mono`}
                />
                <span className="font-mono text-[color:var(--muted)]">
                  &lt;model&gt;:{entry.name}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${entry.name}`}
                  className={buttonClass}
                  disabled={disabled}
                  onClick={() => onAdapters(adapters.filter((_, i) => i !== index))}
                >
                  remove
                </button>
              </div>
              {problem && (
                <p className="text-status-warn text-xs" data-testid="adapter-name-problem">
                  {problem}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Adapter to add"
          value={adding}
          disabled={disabled || choices.length === 0}
          onChange={(e) => setAdding(e.target.value)}
          className={inputClass}
        >
          <option value="">
            {choices.length === 0 ? "no adapters for this model" : "choose an adapter"}
          </option>
          {choices.map(({ item, matched }) => (
            <option key={item.id} value={item.path}>
              {item.name}
              {matched ? "" : " (base not in your Library)"}
            </option>
          ))}
        </select>
        <button type="button" className={buttonClass} disabled={disabled || !adding} onClick={add}>
          add adapter
        </button>
      </div>
    </fieldset>
  );
}

const buttonClass =
  "action-button font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-1 text-sm transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:cursor-not-allowed disabled:opacity-30";

const inputClass =
  "rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2 text-sm outline-none transition-colors hover:border-[color:var(--border-hover)] focus:border-[color:var(--accent-left)]";
