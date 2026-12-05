"use client";

import { useEffect, useRef, useState } from "react";

import { FolderPicker } from "@/components/FolderPicker";

import { buttonClass, type ListCopy } from "./shared";

/**
 * Editor for an ordered list of strings — `path_list`, `url_list` and
 * `string_list`.
 *
 * Rows are keyed by index deliberately. Entries are edited in place and
 * the list is short; a synthetic id would have to survive a round-trip
 * through a plain `string[]` on the wire, which it cannot.
 *
 * Empty rows are kept in local state while typing and stripped on the
 * way out, so adding a row doesn't immediately produce a validation
 * error for an entry the operator hasn't finished typing. The server
 * rejects duplicates rather than silently de-duplicating them — two
 * spellings of one directory would scan it twice, two spellings of one
 * standby would report it twice, and dropping one of the operator's
 * entries without saying so is worse than an error either way.
 */
export function StringListInput({
  value,
  pending,
  onChange,
  copy,
  browseTarget = null,
}: {
  value: string[];
  pending: boolean;
  onChange: (newValue: unknown) => void;
  copy: ListCopy;
  /** When set, each row gets a Browse button over this target's host. */
  browseTarget?: string | null;
}) {
  // Rows live here, empties included, so a freshly added row survives
  // until it is typed into. The parent only ever sees trimmed, non-empty
  // paths — propagating an empty string would make "add directory"
  // immediately produce a validation error for a path nobody has
  // finished typing.
  const [rows, setRows] = useState<string[]>(value);
  const mirrored = useRef<string>(JSON.stringify(value));
  // Which row's Browse is open, if any.
  const [browsing, setBrowsing] = useState<number | null>(null);

  // Resync when the value changes from outside: a reload after save, or
  // a revert. Compared against what we last pushed up, so our own
  // round-trips don't clobber a half-typed row.
  useEffect(() => {
    const incoming = JSON.stringify(value);
    if (incoming !== mirrored.current) {
      mirrored.current = incoming;
      setRows(value);
    }
  }, [value]);

  function update(next: string[]) {
    setRows(next);
    const cleaned = next.map((p) => p.trim()).filter((p) => p.length > 0);
    mirrored.current = JSON.stringify(cleaned);
    onChange(cleaned);
  }

  const rowClass = `flex-1 rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2 ${
    copy.mono ? "font-mono text-xs" : "text-sm"
  } outline-none transition-colors hover:border-[color:var(--border-hover)] focus:border-[color:var(--accent-left)] disabled:cursor-not-allowed disabled:opacity-50`;

  return (
    <div className="flex flex-col gap-2">
      {rows.length === 0 && (
        <p className="text-sm text-[color:var(--muted)] italic">{copy.empty}</p>
      )}
      {rows.map((path, index) => (
        <div key={index} className="flex items-center gap-2">
          <input
            type="text"
            value={path}
            spellCheck={false}
            placeholder={copy.placeholder}
            onChange={(e) => {
              const next = [...rows];
              next[index] = e.target.value;
              update(next);
            }}
            disabled={pending}
            className={rowClass}
          />
          {browseTarget !== null && (
            <button
              type="button"
              onClick={() => setBrowsing(index)}
              disabled={pending}
              className={buttonClass}
              title="Pick a directory on the machine this component runs on."
            >
              browse
            </button>
          )}
          <button
            type="button"
            onClick={() => update(rows.filter((_, i) => i !== index))}
            disabled={pending}
            className={buttonClass}
            title={copy.removeTitle}
          >
            remove
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setRows([...rows, ""])}
        disabled={pending}
        className={`${buttonClass} w-fit`}
      >
        {copy.addLabel}
      </button>
      {browsing !== null && browseTarget !== null && (
        <FolderPicker
          target={browseTarget}
          initialPath={rows[browsing] || null}
          onClose={() => setBrowsing(null)}
          onPick={(path) => {
            const next = [...rows];
            next[browsing] = path;
            update(next);
            setBrowsing(null);
          }}
        />
      )}
    </div>
  );
}
