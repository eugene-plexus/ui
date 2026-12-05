"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

import { CatalogueSourcesInput } from "@/components/CatalogueSources";
import { FolderPicker } from "@/components/FolderPicker";
import { Help } from "@/components/Help";
import { api, describeError } from "@/lib/api";
import { REDACTED, formatValue, rawText, readValue, unsetSentence } from "@/lib/configValue";
import type { Component, ConfigField as ConfigFieldDef, RuntimeList } from "@/lib/types";

import { LibraryFoldersInput } from "./config-field/LibraryFoldersInput";
import { PathMappingsInput } from "./config-field/PathMappingsInput";
import { ModelSlotsSummary, SecretInput, SuggestedStringInput } from "./config-field/ScalarInputs";
import { ShareCredentialsInput } from "./config-field/ShareCredentialsInput";
import {
  baseInputClass,
  buttonClass,
  COMPOUND_VALUE_TYPES,
  normalizeUrl,
  NOT_A_CHOICE,
  PATH_LIST_COPY,
  sameValue,
  STRING_LIST_COPY,
  stringsOf,
  URL_LIST_COPY,
  withEmpty,
} from "./config-field/shared";
import { StringListInput } from "./config-field/StringListInput";

/**
 * Render a single config field's input based on its `valueType`.
 *
 * A component's own `/v1/config/schema` carries everything needed to
 * drive the UI: label, description, default, valueType, validation
 * hints, sensitive flag, restart-required flag. This is the
 * OpenClaw-mistake fix made concrete — no per-component UI code, the
 * form follows the schema. Adding a knob to a component is a
 * server-side change only.
 */
export function ConfigFieldInput({
  field,
  value,
  pending,
  topology,
  browseTarget,
  pathSuggestions,
  savedValue,
  error,
  onChange,
}: {
  field: ConfigFieldDef;
  value: unknown;
  pending: boolean;
  /** Why the component refused the value last saved here, if it did. Said
   * under the field and tied to its input, not only in the banner at the
   * top of a page that may be scrolled a long way from it. */
  error?: string | null;
  /** What the component last reported for this field, before any edit.
   * A secret needs it: the only sign a key is stored is the component
   * answering `<redacted>`, and an edit replaces the value that said so. */
  savedValue?: unknown;
  /** Current agent topology snapshot — used to render
   * `componentKindHint`-bearing fields as dropdowns. Null while
   * loading or when the parent decided not to fetch (e.g. the schema
   * has no peer-reference fields). The dropdown falls back to a free-
   * text URL input when topology is unavailable. */
  topology?: Component[] | null;
  /** The proxy target whose host a path field is about — the component
   * being edited. When set, `path_list` rows and a mapping's `to` get a
   * Browse button that lists THAT host's directories (M11). Absent, the
   * fields stay typeable and nothing is offered to browse. */
  browseTarget?: string | null;
  /** The library's configured model roots, offered as suggestions for a
   * mapping's `from` — which in every case this exists for is one. */
  pathSuggestions?: string[];
  onChange: (newValue: unknown) => void;
}) {
  // Whether the picker is open for a single `file_path` field. Held
  // here rather than in the branch that renders it, because hooks
  // cannot live inside `renderInput`.
  const [browsingPath, setBrowsingPath] = useState(false);
  const [runtimeChoices, setRuntimeChoices] = useState<
    { names: string[]; error?: never } | { names?: never; error: string } | null
  >(null);

  useEffect(() => {
    if (field.valueType !== "runtime_name") return;
    let cancelled = false;
    api
      .get<RuntimeList>("agent", "/v1/runtimes")
      .then((list) => {
        if (!cancelled) setRuntimeChoices({ names: list.runtimes.map((runtime) => runtime.name) });
      })
      .catch((err: unknown) => {
        if (!cancelled) setRuntimeChoices({ error: describeError(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [field.valueType]);

  // The field's name has to reach its input, or a screen reader announces
  // "edit text, blank" for every row of every Config page and clicking a
  // label focuses nothing. A single control gets `<label htmlFor>`; the
  // editors that are several controls (lists, mappings, folders) are a
  // group named by the label, since `htmlFor` can only name one element.
  const inputId = useId();
  const labelId = `${inputId}-label`;
  const descriptionId = `${inputId}-description`;
  const errorId = `${inputId}-error`;
  const compound = COMPOUND_VALUE_TYPES.has(field.valueType);
  const hasDescription = Boolean(field.description?.trim());
  const describedBy =
    [hasDescription ? descriptionId : null, error ? errorId : null].filter(Boolean).join(" ") ||
    undefined;
  const controlProps = {
    id: inputId,
    "aria-describedby": describedBy,
    ...(error ? { "aria-invalid": true as const } : {}),
  };
  // A secret's default is not shown (it has Remove), and the routing
  // summary is edited on its own page.
  const hasDefault =
    field.default !== undefined &&
    field.default !== null &&
    !field.sensitive &&
    field.valueType !== "model_slots";
  // `null` in the draft is the contract's "revert to the default".
  const resetting = hasDefault && value === null && savedValue != null;
  const canReset =
    hasDefault && value !== null && value !== undefined && !sameValue(value, field.default);
  // **Settings never lie** (2026-09-30): what the value is, before any widget
  // draws it -- itself, unset, or something no widget here can show.
  const reading = readValue(field, value);
  // Set by another part of the install, which rewrites it: shown, not edited.
  const locked = pending || Boolean(field.managedBy);
  // A secret stored on the component: the only sign is `<redacted>`.
  const secretSaved =
    field.valueType === "secret" && (savedValue === REDACTED || value === REDACTED);

  function renderInput() {
    if (field.valueType === "boolean") {
      // A checkbox has no "not set", and no "neither on nor off". Unset with
      // a default shows the default, which is what is in effect; anything a
      // checkbox cannot show is drawn half-set, and the line below says what
      // the machine holds. `Boolean(value)` drew both as a real choice.
      const shown =
        typeof value === "boolean" ? value : reading.kind === "unset" && field.default === true;
      const indeterminate =
        reading.kind === "unrepresentable" ||
        (reading.kind === "unset" && typeof field.default !== "boolean");
      return (
        <input
          {...controlProps}
          ref={(el) => {
            if (el) el.indeterminate = indeterminate;
          }}
          type="checkbox"
          checked={shown}
          onChange={(e) => onChange(e.target.checked)}
          disabled={locked}
          className="h-4 w-4 align-middle"
        />
      );
    }

    if (field.valueType === "enum" && field.enumValues) {
      const labels = field.enumLabels ?? [];
      // An optional enum with no default can be unset, and unset means
      // something. Without an option for it, `value=""` matched nothing and
      // the browser showed the FIRST option -- Troy's worker read "Edge"
      // while it followed releases (2026-09-29). And a value that is not one
      // of the choices is shown as itself, never as the first choice.
      const unsettable =
        !field.required &&
        (field.default === null || field.default === undefined) &&
        !field.enumValues.includes("");
      const showUnset = (unsettable || reading.kind === "unset") && !field.enumValues.includes("");
      const selected =
        reading.kind === "unrepresentable"
          ? NOT_A_CHOICE
          : reading.kind === "unset"
            ? ""
            : (value as string);
      return (
        <select
          {...controlProps}
          value={selected}
          onChange={(e) => {
            if (e.target.value === NOT_A_CHOICE) return;
            onChange(
              e.target.value === "" && !field.enumValues?.includes("") ? null : e.target.value,
            );
          }}
          disabled={locked}
          className={baseInputClass}
        >
          {reading.kind === "unrepresentable" && (
            <option value={NOT_A_CHOICE}>{reading.raw} (not one of the choices)</option>
          )}
          {showUnset && <option value="">Not set</option>}
          {field.enumValues.map((v, i) => (
            <option key={v} value={v}>
              {/* "" in enumValues is the "(use default)" sentinel for
                  the modelId field; show it as a friendly label. */}
              {v === "" ? "(use adapter default)" : (labels[i] ?? v)}
            </option>
          ))}
        </select>
      );
    }

    if (
      field.valueType === "integer" ||
      field.valueType === "number" ||
      field.valueType === "duration"
    ) {
      // A number box cannot show a string; it would go blank and read as
      // unset. Only a number is put in it -- the line below says the rest.
      const shown = typeof value === "number" && Number.isFinite(value) ? value : "";
      const hint = field.unsetResolvesTo ?? field.default;
      const numberInput = (
        <input
          {...controlProps}
          type="number"
          value={shown}
          placeholder={
            reading.kind === "unset" && typeof hint === "number" ? `not set (${hint})` : "not set"
          }
          step={field.valueType === "integer" ? 1 : "any"}
          min={field.minimum ?? undefined}
          max={field.maximum ?? undefined}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw === "") {
              onChange(null);
              return;
            }
            const parsed = field.valueType === "integer" ? parseInt(raw, 10) : parseFloat(raw);
            onChange(Number.isFinite(parsed) ? parsed : null);
          }}
          disabled={locked}
          className={baseInputClass}
        />
      );
      // Only bounded tuning controls benefit from a slider. Exact limits and
      // counts keep their number box, and an invalid value is never clamped.
      const sliderLabels: Record<string, [string, string]> = {
        defaultTemperature: ["More focused", "More varied"],
        documentsSortSeconds: ["Less time", "More time"],
      };
      const captions = sliderLabels[field.key];
      const effective = reading.kind === "unset" ? hint : shown;
      if (
        !captions ||
        typeof effective !== "number" ||
        !Number.isFinite(effective) ||
        field.minimum == null ||
        field.maximum == null ||
        field.minimum >= field.maximum ||
        effective < field.minimum ||
        effective > field.maximum
      )
        return numberInput;
      return (
        <div className="flex flex-col gap-2">
          <input
            type="range"
            aria-label={`${field.label} slider`}
            aria-describedby={describedBy}
            min={field.minimum}
            max={field.maximum}
            step="any"
            value={effective}
            aria-valuetext={`${effective}${reading.kind === "unset" ? " (default)" : ""}`}
            disabled={locked}
            onChange={(e) => onChange(Number(e.target.value))}
            className="h-8 w-full cursor-pointer accent-[color:var(--accent-left)] disabled:cursor-not-allowed disabled:opacity-50"
          />
          <div
            className="flex justify-between gap-2 text-xs text-[color:var(--muted)]"
            aria-hidden="true"
          >
            <span>
              {captions[0]} ({field.minimum})
            </span>
            <span>
              {captions[1]} ({field.maximum})
            </span>
          </div>
          {numberInput}
        </div>
      );
    }

    if (field.valueType === "secret") {
      return (
        <SecretInput
          controlProps={controlProps}
          value={value}
          saved={secretSaved}
          pending={locked}
          onChange={onChange}
          className={baseInputClass}
        />
      );
    }

    if (field.valueType === "path_list") {
      return (
        <StringListInput
          value={stringsOf(value)}
          pending={locked}
          onChange={onChange}
          copy={withEmpty(PATH_LIST_COPY, field.unsetMeans)}
          browseTarget={browseTarget ?? null}
        />
      );
    }

    if (field.valueType === "library_folders") {
      return (
        <LibraryFoldersInput
          value={value}
          pending={locked}
          onChange={onChange}
          browseTarget={browseTarget ?? null}
        />
      );
    }

    if (field.valueType === "path_mappings") {
      return (
        <PathMappingsInput
          value={value}
          pending={locked}
          onChange={onChange}
          browseTarget={browseTarget ?? null}
          suggestions={pathSuggestions ?? []}
        />
      );
    }

    if (field.valueType === "share_credentials") {
      return <ShareCredentialsInput value={value} pending={locked} onChange={onChange} />;
    }

    if (field.valueType === "catalogue_sources") {
      return <CatalogueSourcesInput value={value} pending={locked} onChange={onChange} />;
    }

    if (field.valueType === "url_list") {
      return (
        <StringListInput
          value={stringsOf(value)}
          pending={locked}
          onChange={onChange}
          copy={withEmpty(URL_LIST_COPY, field.unsetMeans)}
        />
      );
    }

    if (field.valueType === "string_list") {
      return (
        <StringListInput
          value={stringsOf(value)}
          pending={locked}
          onChange={onChange}
          copy={withEmpty(STRING_LIST_COPY, field.unsetMeans)}
        />
      );
    }

    if (field.valueType === "model_slots") {
      return <ModelSlotsSummary value={value} />;
    }

    if (field.valueType === "runtime_name" && runtimeChoices?.names) {
      const current = value ?? "";
      const known =
        typeof current === "string" && (current === "" || runtimeChoices.names.includes(current));
      return (
        <select
          {...controlProps}
          value={known ? current : NOT_A_CHOICE}
          onChange={(e) => {
            if (e.target.value !== NOT_A_CHOICE) onChange(e.target.value);
          }}
          disabled={locked}
          className={baseInputClass}
        >
          {!known && (
            <option value={NOT_A_CHOICE}>
              {typeof value === "string" ? value : rawText(value)} (not found)
            </option>
          )}
          <option value="">Not set</option>
          {runtimeChoices.names.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      );
    }

    if (field.componentKindHint && topology != null) {
      const matches = topology.filter(
        (c) => c.kind === field.componentKindHint && typeof c.url === "string",
      );
      const currentUrl = typeof value === "string" ? value : "";
      const currentNorm = normalizeUrl(currentUrl);
      const savedKnown =
        currentNorm === "" || matches.some((m) => normalizeUrl(m.url) === currentNorm);
      return (
        <select
          {...controlProps}
          value={currentNorm}
          onChange={(e) => onChange(e.target.value)}
          disabled={locked}
          className={baseInputClass}
        >
          {/* "(off)" was a lie for `controlUrl`, whose empty value is "found
              through the agent": a field that says what unset means is
              "Not set", and the line below says what that does. */}
          <option value="">{field.unsetMeans ? "Not set" : "(off)"}</option>
          {matches.map((c) => (
            <option key={c.name} value={normalizeUrl(c.url)}>
              {c.name}
            </option>
          ))}
          {!savedKnown && <option value={currentNorm}>(unknown: {currentNorm})</option>}
        </select>
      );
    }

    if (field.valueType === "string" && field.suggestions != null) {
      return (
        <SuggestedStringInput
          key={field.key}
          field={field}
          value={value}
          controlProps={controlProps}
          locked={locked}
          className={baseInputClass}
          onChange={onChange}
        />
      );
    }

    // Other text fields retain their path/URL autocomplete and Browse controls.
    const suggestions = field.suggestions ?? [];
    const datalistId = suggestions.length > 0 ? `cf-${field.key}-suggestions` : undefined;
    const browsable = field.valueType === "file_path" && browseTarget != null;
    return (
      <>
        <div className="flex gap-2">
          <input
            {...controlProps}
            type="text"
            value={
              typeof value === "string"
                ? value
                : typeof value === "number" || typeof value === "boolean"
                  ? String(value)
                  : ""
            }
            placeholder={
              reading.kind === "unset" && typeof field.unsetResolvesTo === "string"
                ? field.unsetResolvesTo
                : undefined
            }
            pattern={field.pattern ?? undefined}
            list={datalistId}
            onChange={(e) => onChange(e.target.value)}
            disabled={locked}
            className={baseInputClass}
          />
          {browsable && (
            <button
              type="button"
              onClick={() => setBrowsingPath(true)}
              disabled={locked}
              className={`${buttonClass} shrink-0`}
              data-testid={`browse-${field.key}`}
            >
              Browse
            </button>
          )}
        </div>
        {browsable && browsingPath && (
          <FolderPicker
            target={browseTarget}
            initialPath={(value as string | undefined) || null}
            onClose={() => setBrowsingPath(false)}
            onPick={(path) => {
              onChange(path);
              setBrowsingPath(false);
            }}
          />
        )}
        {datalistId && (
          <datalist id={datalistId}>
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        )}
      </>
    );
  }

  return (
    <div
      data-config-key={field.key}
      className="grid grid-cols-1 items-start gap-2 border-b border-[color:var(--border)] py-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-4"
    >
      <div className="flex flex-col gap-1">
        {compound ? (
          <span id={labelId} className="text-sm font-medium">
            {field.label}
            {field.required && <span className="text-status-error ml-1">*</span>}
          </span>
        ) : (
          <label id={labelId} htmlFor={inputId} className="text-sm font-medium">
            {field.label}
            {field.required && <span className="text-status-error ml-1">*</span>}
          </label>
        )}
        <details className="text-xs text-[color:var(--muted)]">
          <summary className="cursor-pointer">Technical details</summary>
          <code className="mt-1 block font-mono text-[0.625rem] break-all">{field.key}</code>
        </details>
        {field.requiresRestart && (
          <span className="status-warn badge rounded-[var(--radius)] px-1.5 py-0.5 text-[0.5625rem] tracking-wider uppercase">
            restart required
          </span>
        )}
      </div>
      <div
        className="flex flex-col gap-2"
        role={compound ? "group" : undefined}
        aria-labelledby={compound ? labelId : undefined}
        aria-describedby={compound ? describedBy : undefined}
        aria-invalid={compound && error ? true : undefined}
      >
        {renderInput()}
        {field.valueType === "runtime_name" && runtimeChoices?.error != null && (
          <p className="text-status-warn text-sm">
            Runtimes unavailable: {runtimeChoices.error}. Type a name.
          </p>
        )}
        {error && (
          <p id={errorId} className="text-status-error text-sm" data-testid="config-field-error">
            Not saved: {error}
          </p>
        )}
        {reading.kind === "unrepresentable" && (
          <p className="text-status-warn text-sm" data-testid={`value-warning-${field.key}`}>
            This machine holds {reading.raw} here, which this field cannot show: {reading.reason}.
            Choose a value to replace it.
          </p>
        )}
        {reading.kind === "value" && reading.warning && (
          <p className="text-status-warn text-sm" data-testid={`value-warning-${field.key}`}>
            {reading.warning[0]?.toUpperCase()}
            {reading.warning.slice(1)}.
          </p>
        )}
        {reading.kind === "unset" &&
          !compound &&
          !secretSaved &&
          (field.valueType !== "secret" || Boolean(field.unsetMeans)) && (
            <p className="text-sm text-[color:var(--muted)]" data-testid={`unset-${field.key}`}>
              {unsetSentence(field)}
            </p>
          )}
        {field.pendingRestart && (
          <p className="text-status-warn text-sm" data-testid={`pending-${field.key}`}>
            Saved, not in effect yet: this runs on{" "}
            {field.sensitive || field.inEffect === undefined ? (
              "the value it started with"
            ) : (
              <span className="font-mono">{formatValue(field, field.inEffect)}</span>
            )}{" "}
            until it restarts.
          </p>
        )}
        {field.managedBy && (
          <p className="text-sm text-[color:var(--muted)]" data-testid={`managed-${field.key}`}>
            {field.managedBy}
          </p>
        )}
        {field.status && (
          <p
            className={
              field.status.level === "warning"
                ? "text-status-warn text-sm"
                : "text-sm text-[color:var(--muted)]"
            }
            data-testid={`status-${field.key}`}
          >
            {field.status.text}
          </p>
        )}
        {hasDescription && field.description && (
          // The component writes this in Markdown and some of it runs to
          // 250 words. The first sentence stays; the rest is one click away.
          <Help
            id={descriptionId}
            text={field.description}
            label={field.label}
            testId={`description-${field.key}`}
            className="text-sm leading-relaxed text-[color:var(--muted)]"
          />
        )}
        {hasDefault && (
          // The schema has always carried the default and PATCH has always
          // taken `null` to go back to it; nothing on the page said either.
          <p className="text-sm text-[color:var(--muted)]" data-testid={`default-${field.key}`}>
            Default: <span className="font-mono">{formatValue(field, field.default)}</span>
            {field.defaultSource && <span> · {field.defaultSource}</span>}
            {resetting ? (
              <span> · Goes back to the default when you save.</span>
            ) : (
              canReset && (
                <>
                  {" "}
                  <button
                    type="button"
                    onClick={() => onChange(null)}
                    disabled={locked}
                    className={`${buttonClass} ml-1`}
                  >
                    Reset to default
                  </button>
                </>
              )
            )}
          </p>
        )}
        {field.key === "advertiseUrl" && (
          <p className="text-sm text-[color:var(--muted)]">
            <Link href="/" className="underline">
              Reach it from other devices
            </Link>{" "}
            on Home does this in one click, restarts what must restart and offers to settle the
            firewall. What you type here wins.
          </p>
        )}
      </div>
    </div>
  );
}
