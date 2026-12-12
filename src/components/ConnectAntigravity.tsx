"use client";

/**
 * The Antigravity plugin download (row 79): Eugene's models as tools in
 * Antigravity, in one file.
 *
 * The zip is made here, in the browser, from the gateway's address and the key
 * the person chooses: the key they just made (it is shown once), or one they
 * paste. It is written into the file they download and nowhere else; nothing
 * is sent anywhere to make it.
 */

import { useEffect, useState } from "react";

import { PLUGIN_FILE, mcpAddress, pluginZip } from "@/lib/antigravityPlugin";

export function ConnectAntigravity({
  baseUrl,
  freshKey,
}: {
  /** The address the card shows, `/v1` and all. Empty when it is not known. */
  baseUrl: string;
  /** The key on screen now, if one was just made. */
  freshKey: string | null;
}) {
  const [key, setKey] = useState(freshKey ?? "");
  const [typed, setTyped] = useState(false);
  // A key made after the card opened takes the field, unless one was typed: the
  // person chose that one, and a key made for another app must not replace it.
  useEffect(() => {
    if (freshKey && !typed) setKey(freshKey);
  }, [freshKey, typed]);

  const address = baseUrl ? mcpAddress(baseUrl) : "";
  const chosen = key.trim();
  const missing = !address
    ? "The gateway's address is not known yet."
    : !chosen
      ? "Make a key above, or paste one, to put in the plugin."
      : null;

  function download() {
    if (missing) return;
    const bytes = pluginZip(address, chosen);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = PLUGIN_FILE;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div
      data-testid="connect-antigravity"
      className="mt-3 border-t border-[color:var(--border)] pt-2"
    >
      <p className="font-ui text-sm font-semibold">Antigravity plugin</p>
      <p className="font-ui mt-1 text-[0.6875rem] text-[color:var(--muted)]">
        Lets Antigravity list your models and hand work to them. The key goes into the file and
        nowhere else.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          type="password"
          value={key}
          onChange={(e) => {
            setKey(e.target.value);
            // Emptied, the field takes the next key made again.
            setTyped(e.target.value.trim() !== "");
          }}
          aria-label="Key for the plugin"
          data-testid="antigravity-key"
          placeholder="Key for the plugin"
          autoComplete="off"
          className="font-ui min-w-0 flex-1 rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-2 py-1 text-sm"
        />
        <button
          type="button"
          onClick={download}
          disabled={missing !== null}
          data-testid="antigravity-download"
          className="font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-1 text-sm disabled:opacity-50"
        >
          Download plugin
        </button>
      </div>
      {missing ? (
        <p
          data-testid="antigravity-missing"
          className="font-ui mt-1 text-[0.6875rem] text-[color:var(--muted)]"
        >
          {missing}
        </p>
      ) : (
        <p className="font-ui mt-1 text-[0.6875rem] text-[color:var(--muted)]">
          Unzip it, then install the folder with{" "}
          <code className="font-mono">agy plugin install &lt;folder&gt;</code>. It connects to{" "}
          <code className="font-mono">{address}</code>.
        </p>
      )}
    </div>
  );
}
