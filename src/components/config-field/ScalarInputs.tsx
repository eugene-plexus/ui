"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { REDACTED } from "@/lib/configValue";
import { roleChoiceLabel } from "@/lib/modelRoles";
import type { ConfigField as ConfigFieldDef } from "@/lib/types";

import { buttonClass, type ControlProps } from "./shared";

/**
 * A stored secret, which this page never sees -- only the word that
 * says one exists.
 *
 * The box used to hold that word itself: ten dots that were the text
 * `<redacted>`, so a click and a paste produced `<redacted>sk-new...`,
 * which the component accepts (it refuses only the exact string) and
 * every request then failed to authenticate. The placeholder meant to
 * warn about it could never show, because the box was never empty.
 *
 * So the box is empty while the stored key stands, and emptying it again
 * after typing means "keep the stored one", not "save nothing". Removing
 * a stored key is its own button, which sends `null` -- the contract's
 * revert-to-default.
 */
export function SecretInput({
  controlProps,
  value,
  saved,
  pending,
  onChange,
  className,
}: {
  controlProps: ControlProps;
  value: unknown;
  /** A key is stored on the component. */
  saved: boolean;
  pending: boolean;
  onChange: (value: unknown) => void;
  className: string;
}) {
  const [shown, setShown] = useState(false);
  const typed = typeof value === "string" && value !== REDACTED ? value : "";
  const removing = saved && value === null;
  const placeholder = removing
    ? "Removed when you save."
    : saved
      ? "Saved and hidden. Type a new key to replace it."
      : "Not set.";
  return (
    <div className="flex items-center gap-2">
      <input
        {...controlProps}
        type={shown ? "text" : "password"}
        autoComplete="new-password"
        spellCheck={false}
        value={typed}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value === "" && saved ? REDACTED : e.target.value)}
        disabled={pending}
        className={className}
      />
      {typed !== "" && (
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-pressed={shown}
          disabled={pending}
          className={buttonClass}
        >
          {shown ? "Hide" : "Show"}
        </button>
      )}
      {saved && typed === "" && (
        <button
          type="button"
          onClick={() => onChange(removing ? REDACTED : null)}
          disabled={pending}
          className={buttonClass}
        >
          {removing ? "Keep it" : "Remove"}
        </button>
      )}
    </div>
  );
}

/** Native datalists filter by the current text: `auto` hides every model.
 * Keep the complete discovered list visible, with an explicit manual override. */
export function SuggestedStringInput({
  field,
  value,
  controlProps,
  locked,
  className,
  onChange,
}: {
  field: ConfigFieldDef;
  value: unknown;
  controlProps: ControlProps;
  locked: boolean;
  className: string;
  onChange: (value: unknown) => void;
}) {
  const [manual, setManual] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestions = [...new Set(field.suggestions ?? [])];
  const text =
    typeof value === "string"
      ? value
      : typeof value === "number" || typeof value === "boolean"
        ? String(value)
        : "";
  const index = value == null ? -1 : suggestions.indexOf(text);
  const showManual = manual || (index < 0 && text !== "");
  // Option values are UI-only tokens, so any model name can be entered safely.
  const selected = showManual ? "manual" : index >= 0 ? `choice-${index}` : "unset";

  useEffect(() => {
    if (manual && document.activeElement !== inputRef.current) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [manual]);

  return (
    <div className="flex flex-col gap-2">
      <select
        {...controlProps}
        value={selected}
        onChange={(e) => {
          if (e.target.value === "manual") {
            // Opening the text box alone must not change the saved setting.
            setManual(true);
          } else {
            setManual(false);
            onChange(suggestions[Number(e.target.value.slice("choice-".length))]);
          }
        }}
        disabled={locked}
        className={className}
      >
        {selected === "unset" && (
          <option value="unset" disabled>
            {value == null || value === "" ? "Not set" : "Choose a value"}
          </option>
        )}
        {suggestions.map((suggestion, i) => (
          <option key={suggestion} value={`choice-${i}`}>
            {roleChoiceLabel(suggestion) ??
              (suggestion === "auto"
                ? "Automatic (auto)"
                : suggestion === "off"
                  ? "Off"
                  : suggestion)}
          </option>
        ))}
        <option value="manual">Enter manually…</option>
      </select>
      {showManual && (
        <input
          ref={inputRef}
          {...controlProps}
          id={`${controlProps.id}-manual`}
          aria-label={`${field.label}: manual value`}
          type="text"
          value={text}
          placeholder={
            typeof field.unsetResolvesTo === "string" ? field.unsetResolvesTo : undefined
          }
          pattern={field.pattern ?? undefined}
          onChange={(e) => {
            // Typing a discovered name must not remove the input mid-edit.
            setManual(true);
            onChange(e.target.value);
          }}
          disabled={locked}
          className={className}
        />
      )}
    </div>
  );
}

/**
 * Read-only summary for `model_slots`, linking to the Routing page that
 * owns the editing (2026-09-21). The JSON textarea this replaced lives on
 * — as the expert override on that page, beside the routing table the
 * structured editor reads. Two editors for one setting is how the two
 * drift, so this one is a sentence and a link.
 */
export function ModelSlotsSummary({ value }: { value: unknown }) {
  const slots = Array.isArray(value) ? value : [];
  const names = slots
    .map((s) => (typeof s === "object" && s !== null ? (s as Record<string, unknown>).model : null))
    .filter((m): m is string => typeof m === "string" && m.trim() !== "");
  return (
    <p
      className="text-sm leading-relaxed text-[color:var(--muted)]"
      data-testid="model-slots-summary"
    >
      {slots.length === 0
        ? "No priority lists."
        : `${slots.length} priority ${slots.length === 1 ? "list" : "lists"}: ${names.join(", ")}.`}{" "}
      Edited on{" "}
      <Link href="/routing?sel=gateway" className="underline">
        the gateway&rsquo;s Routing page
      </Link>
      , where each entry shows what serves it right now.
    </p>
  );
}
