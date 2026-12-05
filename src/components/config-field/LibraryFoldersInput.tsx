"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { FolderPicker } from "@/components/FolderPicker";
import {
  type MountBoxes,
  type MountShape,
  libraryFoldersHref,
  mountBoxProblem,
  mountBoxes,
  parseFolders,
  withMountBoxes,
} from "@/lib/libraryReach";
import type { LibraryFolder } from "@/lib/types";

/**
 * Editor for `library_folders` (2026-09-14): the Library's folders, each
 * with its path on the Library's host and its mounts -- where Linux/macOS
 * nodes and Windows nodes find the same directory. Stated once here;
 * every node inherits the mount of its kind. The Folders page renders
 * the same field as a grid against every node, with a picker per node;
 * this is the generic editor's whole-field view of it.
 */
export function LibraryFoldersInput({
  value,
  pending,
  onChange,
  browseTarget,
}: {
  value: unknown;
  pending: boolean;
  onChange: (newValue: unknown) => void;
  browseTarget: string | null;
}) {
  const incoming = parseFolders(value);
  const [rows, setRows] = useState<LibraryFolder[]>(incoming);
  // The mount boxes as typed, one entry per row, filled on the row's first
  // edit. See `MountBoxes`: read back through the saved list, a Windows
  // box lost its first keystroke.
  const [boxes, setBoxes] = useState<(MountBoxes | undefined)[]>([]);
  const mirrored = useRef<string>(JSON.stringify(incoming));
  const [browsing, setBrowsing] = useState<number | null>(null);

  useEffect(() => {
    const serialized = JSON.stringify(parseFolders(value));
    if (serialized !== mirrored.current) {
      mirrored.current = serialized;
      setRows(parseFolders(value));
      setBoxes([]);
    }
  }, [value]);

  function boxesFor(index: number): MountBoxes {
    return boxes[index] ?? mountBoxes(rows[index] ?? { path: "", mounts: [] });
  }

  function update(next: LibraryFolder[]) {
    setRows(next);
    const complete = next
      .map((f) => ({
        path: f.path.trim(),
        mounts: (f.mounts ?? []).map((m) => m.trim()),
        kind: f.kind,
      }))
      .filter((f) => f.path.length > 0)
      .map((f) => ({
        path: f.path,
        mounts: f.mounts.filter((m) => m.length > 0),
        ...(f.kind === "ollama" ? { kind: f.kind } : {}),
      }));
    mirrored.current = JSON.stringify(complete);
    onChange(complete);
  }

  function setMount(index: number, shape: MountShape, text: string) {
    const next = { ...boxesFor(index), [shape]: text };
    setBoxes((prev) => {
      const copy = [...prev];
      copy[index] = next;
      return copy;
    });
    update(rows.map((f, i) => (i === index ? withMountBoxes(f, next) : f)));
  }

  const inputClass =
    "min-w-0 flex-1 rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2 font-mono text-xs outline-none transition-colors hover:border-[color:var(--border-hover)] focus:border-[color:var(--accent-left)] disabled:cursor-not-allowed disabled:opacity-50";
  const buttonClass =
    "action-button font-ui shrink-0 rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-1 text-sm transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:cursor-not-allowed disabled:opacity-30";

  return (
    <div className="flex flex-col gap-3" data-testid="library-folders-input">
      {rows.length === 0 && (
        <p className="text-sm text-[color:var(--muted)] italic">
          No folders. Add the directory where your models already are; nothing is moved or copied.
        </p>
      )}
      <p className="text-sm text-[color:var(--muted)]">
        A folder&rsquo;s mounts cover every machine of that kind. A machine that mounts it elsewhere
        gets its own <em>override</em>, on{" "}
        <Link
          href={libraryFoldersHref(null)}
          className="underline"
          data-testid="node-overrides-link"
        >
          Library &rarr; Folders
        </Link>{" "}
        or as <em>Library folder overrides</em> in its agent Config.
      </p>
      {rows.map((folder, index) => (
        <div
          key={index}
          className="flex flex-col gap-1.5 rounded-[var(--radius)] border border-[color:var(--border)] p-2"
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={folder.path}
              spellCheck={false}
              placeholder="/models  (on the machine the Library runs on)"
              aria-label="Folder on the Library's machine"
              onChange={(e) => {
                const next = [...rows];
                next[index] = { ...folder, path: e.target.value };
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
                title="Pick the directory on the machine the Library runs on."
              >
                browse
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setBoxes((prev) => prev.filter((_, i) => i !== index));
                update(rows.filter((_, i) => i !== index));
              }}
              disabled={pending}
              className={buttonClass}
              title="Stop cataloguing this folder. Nothing on disk is touched."
            >
              remove
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-2 text-[0.6875rem] text-[color:var(--muted)]">
            <span className="w-full sm:w-auto">mounted on Linux/macOS machines at</span>
            <input
              type="text"
              value={boxesFor(index).posix}
              spellCheck={false}
              placeholder="/mnt/models  (blank: same path, or not reachable)"
              aria-label="Mount on Linux and macOS machines"
              onChange={(e) => setMount(index, "posix", e.target.value)}
              disabled={pending}
              className={`${inputClass} ${
                mountBoxProblem(boxesFor(index).posix, "posix")
                  ? "border-[color:var(--status-error-border)]"
                  : ""
              }`}
            />
            <span className="w-full sm:w-auto">on Windows machines at</span>
            <input
              type="text"
              value={boxesFor(index).windows}
              spellCheck={false}
              placeholder="\\\\NAS\\models"
              aria-label="Mount on Windows machines"
              onChange={(e) => setMount(index, "windows", e.target.value)}
              disabled={pending}
              className={`${inputClass} ${
                mountBoxProblem(boxesFor(index).windows, "windows")
                  ? "border-[color:var(--status-error-border)]"
                  : ""
              }`}
            />
          </div>
          {(["posix", "windows"] as const).map((shape) => {
            const problem = mountBoxProblem(boxesFor(index)[shape], shape);
            return problem ? (
              <p
                key={shape}
                className="pl-2 text-[0.6875rem]"
                style={{ color: "var(--status-error-fg)" }}
                data-testid={`mount-problem-${shape}`}
              >
                {problem}
              </p>
            ) : null;
          })}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setRows([...rows, { path: "", mounts: [] }])}
          disabled={pending}
          className={`${buttonClass} w-fit`}
        >
          add folder
        </button>
        <a href="/library/folders?sel=library" className="text-[0.6875rem] underline">
          every machine&rsquo;s view of these folders: Library → Folders
        </a>
      </div>
      {browsing !== null && browseTarget !== null && (
        <FolderPicker
          target={browseTarget}
          initialPath={rows[browsing]?.path || null}
          onClose={() => setBrowsing(null)}
          onPick={(path) => {
            const next = [...rows];
            const row = next[browsing] ?? { path: "", mounts: [] };
            next[browsing] = { ...row, path };
            update(next);
            setBrowsing(null);
          }}
        />
      )}
    </div>
  );
}
