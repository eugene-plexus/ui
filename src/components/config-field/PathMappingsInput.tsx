"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { FolderPicker } from "@/components/FolderPicker";
import { libraryFoldersHref } from "@/lib/libraryReach";
import type { PathMapping } from "@/lib/types";

/** Whatever the server or the draft holds, as rows. Junk entries are
 * dropped rather than rendered as blanks that would be re-sent. */
function parseMappings(value: unknown): PathMapping[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const record = item as Record<string, unknown>;
    if (typeof record.from !== "string" || typeof record.to !== "string") return [];
    return [{ from: record.from, to: record.to }];
  });
}

/**
 * Editor for `path_mappings` (M11): rows of `from` → `to`.
 *
 * `from` is a directory as ANOTHER machine states it — the library's
 * model root, spelled exactly as the library lists it — so the input
 * offers the library's roots as suggestions and accepts anything typed.
 * `to` is the same directory on the host this component runs on, so its
 * Browse lists that host. Both sides are kept in local state until they
 * are non-empty, the same way the list editor above keeps a half-typed
 * row: a half-filled mapping must not reach the server as a rejected
 * patch. The server validates shape (absolute on both sides, no
 * duplicate `from`) and never existence; the Test button does that,
 * against the library's real files.
 */
export function PathMappingsInput({
  value,
  pending,
  onChange,
  browseTarget,
  suggestions,
}: {
  value: unknown;
  pending: boolean;
  onChange: (newValue: unknown) => void;
  browseTarget: string | null;
  suggestions: string[];
}) {
  const incoming = parseMappings(value);
  const [rows, setRows] = useState<PathMapping[]>(incoming);
  const mirrored = useRef<string>(JSON.stringify(incoming));
  const [browsing, setBrowsing] = useState<number | null>(null);

  useEffect(() => {
    const serialized = JSON.stringify(parseMappings(value));
    if (serialized !== mirrored.current) {
      mirrored.current = serialized;
      setRows(parseMappings(value));
    }
  }, [value]);

  function update(next: PathMapping[]) {
    setRows(next);
    const complete = next
      .map((m) => ({ from: m.from.trim(), to: m.to.trim() }))
      .filter((m) => m.from.length > 0 && m.to.length > 0);
    mirrored.current = JSON.stringify(complete);
    onChange(complete);
  }

  const inputClass =
    "min-w-0 flex-1 rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2 font-mono text-xs outline-none transition-colors hover:border-[color:var(--border-hover)] focus:border-[color:var(--accent-left)] disabled:cursor-not-allowed disabled:opacity-50";
  const buttonClass =
    "action-button font-ui shrink-0 rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-1 text-sm transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:cursor-not-allowed disabled:opacity-30";
  const datalistId = suggestions.length > 0 ? "cf-path-mappings-from" : undefined;

  return (
    <div className="flex flex-col gap-2">
      {rows.length === 0 && (
        <p className="text-sm text-[color:var(--muted)] italic">
          No overrides. This machine inherits each Library folder&rsquo;s mount, set on{" "}
          <Link
            href={libraryFoldersHref(null)}
            className="underline"
            data-testid="folder-mounts-link"
          >
            Library &rarr; Folders
          </Link>
          . Add a row only if it mounts a folder somewhere else.
        </p>
      )}
      {rows.map((mapping, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={mapping.from}
            list={datalistId}
            spellCheck={false}
            placeholder="/models  (the Library folder, as the Library lists it)"
            aria-label="Library folder, as the Library states it"
            onChange={(e) => {
              const next = [...rows];
              next[index] = { ...mapping, from: e.target.value };
              update(next);
            }}
            disabled={pending}
            className={inputClass}
          />
          <span className="text-sm text-[color:var(--muted)]" aria-hidden="true">
            →
          </span>
          <input
            type="text"
            value={mapping.to}
            spellCheck={false}
            placeholder="Z:\\models  (where it is on this machine)"
            aria-label="The same directory on this host"
            onChange={(e) => {
              const next = [...rows];
              next[index] = { ...mapping, to: e.target.value };
              update(next);
            }}
            disabled={pending}
            className={inputClass}
          />
          {browseTarget !== null && (
            <button
              type="button"
              onClick={() => setBrowsing(index)}
              disabled={pending}
              className={buttonClass}
              title="Pick the directory on the machine this agent runs on."
            >
              browse
            </button>
          )}
          <button
            type="button"
            onClick={() => update(rows.filter((_, i) => i !== index))}
            disabled={pending}
            className={buttonClass}
            title="Remove this override; this machine goes back to the folder's mount. Nothing on disk is touched."
          >
            remove
          </button>
        </div>
      ))}
      {datalistId && (
        <datalist id={datalistId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
      <button
        type="button"
        onClick={() => setRows([...rows, { from: suggestions[0] ?? "", to: "" }])}
        disabled={pending}
        className={`${buttonClass} w-fit`}
      >
        add override
      </button>
      {browsing !== null && browseTarget !== null && (
        <FolderPicker
          target={browseTarget}
          initialPath={rows[browsing]?.to || null}
          onClose={() => setBrowsing(null)}
          onPick={(path) => {
            const next = [...rows];
            const row = next[browsing] ?? { from: "", to: "" };
            next[browsing] = { ...row, to: path };
            update(next);
            setBrowsing(null);
          }}
        />
      )}
    </div>
  );
}
