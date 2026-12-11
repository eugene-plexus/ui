"use client";

import { expertHint } from "@/lib/vocabulary";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";

import { ConfigFieldInput } from "@/components/ConfigField";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LibraryFailure } from "@/components/LibraryFailure";
import { ApiError, api, describeError, displayFailure, type DisplayFailure } from "@/lib/api";
import { loadConfigTrio } from "@/lib/configTrio";
import { formatValue } from "@/lib/configValue";
import { type ContextSuggestion, suggestContext } from "@/lib/contextSuggestion";
import { describeAdmission } from "@/lib/launchPreview";
import { DEFAULT_PROFILE_NAME, composeSpec } from "@/lib/launchSpec";
import { libraryFoldersHref } from "@/lib/libraryReach";
import type { TargetNode } from "@/lib/nodeBudget";
import { labelOf } from "@/lib/nodeLabels";
import { builtFieldLabel, builtOn, editedSinceBuilt, measuredLine } from "@/lib/profileBuild";
import { ACTS_WHEN_UNSET, speculationFields } from "@/lib/speculation";
import {
  isSearchFile,
  modeToSave,
  offersModes,
  runsAs,
  runsAsLine,
  type ModeChoice,
} from "@/lib/searchModels";

import { ImagePartsFields, isImageModel, type LoraEntry } from "./ImageParts";
import { type AdapterEntry, AdapterFields, loadsAdapters, nameProblem } from "./LanguageAdapters";
import { ProfileBenchmark } from "./ProfileBenchmark";
import { ProfileBuilder } from "./ProfileBuilder";
import { RunsAs } from "./RunsAs";
import type {
  Admission,
  ConfigField,
  EngineDescriptor,
  LibraryModel,
  ModelProfile,
  ModelProfileList,
  ModelProfileSpec,
  Runtime,
  RuntimePlacement,
} from "@/lib/types";

/**
 * Named launch profiles for one model, and the button that turns one
 * into a running engine.
 *
 * ## Where the form comes from
 *
 * The flag inputs are rendered from the **agent's** engine
 * `flagSchema` — a standard `ConfigSchema`, so the same generic field
 * renderer that draws every component's settings draws these too, with
 * no engine-specific UI code. The library never sees that schema and
 * never validates a flag; it stores what it is given, and the agent
 * rejects an unknown key when a runtime is actually created. Two
 * validators would be two copies of engine knowledge, and the stale one
 * would live in the component that never launches anything.
 *
 * ## Where the launch happens
 *
 * Here, in the caller — not in the library. Read the profile from the
 * library (8082), POST a runtime to the agent (8079) with the
 * model's path and the profile's flags. `ModelProfileSpec`'s field names
 * are `RuntimeSpec`'s field names precisely so this is a copy rather
 * than a translation, which is what lets the library hold no engine
 * knowledge and never call the agent.
 *
 * ## This is the expert path
 *
 * Since S3 of the hobbyist UX plan, **Run** (`RunButton`, above this
 * section on the model detail) does all of this with one click: it makes
 * the `default` profile at the context that fits when the model has
 * none, installs the engine if the person says yes, and starts the
 * runtime. What this editor adds is *several* profiles — a long-context
 * one and a fast one on the same file, two copies pinned to two GPUs —
 * and a hand on every flag. Nothing here is required for a first run.
 */

// `RuntimeCreate` and `composeSpec` live in `lib/launchSpec.ts` since S3,
// shared with one-click Run so the two paths declare the same runtime.

export function ProfileEditor({
  model,
  engines,
  node,
  onChanged,
  onProfilesLoaded,
}: {
  model: LibraryModel;
  /** Engines that can load this model's format ON THE TARGET NODE. Empty
   * when none can — profiles are still editable then, they just have
   * nothing to launch into. */
  engines: EngineDescriptor[];
  /** Where Launch goes. Null until the picker has resolved; the local
   * node when the install has one host. */
  node: TargetNode | null;
  onChanged: () => void;
  onProfilesLoaded?: (profiles: ModelProfile[] | null) => void;
}) {
  const [profiles, setProfiles] = useState<ModelProfile[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<DisplayFailure | null>(null);
  const [launched, setLaunched] = useState<string | null>(null);
  // Declared and left stopped (autoStart false), not started.
  const [launchedStopped, setLaunchedStopped] = useState(false);
  const [launching, setLaunching] = useState<string | null>(null);
  // What a NEW profile should start its contextSize at, asked of the
  // target node before the form renders: undefined while asking, null
  // when the model's own context fits (or nobody could say), else the
  // largest context that fits entirely in that node's GPU memory.
  const [prefillContext, setPrefillContext] = useState<ContextSuggestion | null | undefined>(
    undefined,
  );

  const load = useCallback(async () => {
    try {
      const list = await api.get<ModelProfileList>(
        "library",
        `/v1/models/${encodeURIComponent(model.id)}/profiles`,
      );
      setProfiles(list.profiles ?? []);
      onProfilesLoaded?.(list.profiles ?? []);
      setError(null);
    } catch (err) {
      onProfilesLoaded?.(null);
      if (err instanceof ApiError && err.status === 401) return;
      setError(displayFailure(err));
    }
  }, [model.id, onProfilesLoaded]);

  useEffect(() => {
    void load();
  }, [load]);

  // Discover scored this file at the library's guidance context; a profile
  // that leaves contextSize to the engine is scored at the model's own. Ask
  // the node, with the flags the form would otherwise start empty, so the
  // form can start at a number that fits instead of one that is refused.
  const probeEngine = engines[0]?.engine ?? null;
  const { id: modelId, path: modelPath, contextLength: modelContext } = model;
  const searchFile = isSearchFile(model.capabilities);
  useEffect(() => {
    // A search model is not sized to the card: the agent starts it with its own small
    // window, and the largest context that fits would be a setting that beat it.
    if (!creating || !node || !probeEngine || searchFile) {
      setPrefillContext(null);
      return;
    }
    let cancelled = false;
    setPrefillContext(undefined);
    void (async () => {
      // A MoE model on a card smaller than its file starts at the context
      // its experts-in-RAM way allows (A3c); `suggestContext` says why.
      const suggestion = await suggestContext(
        { id: modelId, path: modelPath, contextLength: modelContext },
        node.target,
        probeEngine,
      );
      if (!cancelled) setPrefillContext(suggestion);
    })();
    return () => {
      cancelled = true;
    };
  }, [creating, node, probeEngine, modelId, modelPath, modelContext, searchFile]);

  async function setContext(profile: ModelProfile, context: number) {
    setError(null);
    const spec: ModelProfileSpec = {
      name: profile.name,
      engine: profile.engine,
      mode: profile.mode ?? undefined,
      default: profile.default ?? false,
      flags: { ...(profile.flags ?? {}), contextSize: context },
      extraArgs: profile.extraArgs ?? undefined,
      env: profile.env ?? undefined,
      notes: profile.notes ?? undefined,
      maxTokens: profile.maxTokens,
      temperature: profile.temperature,
      topP: profile.topP,
      topK: profile.topK,
      minP: profile.minP,
      authorSampling: profile.authorSampling,
    };
    try {
      await api.put<ModelProfile>(
        "library",
        `/v1/models/${encodeURIComponent(model.id)}/profiles/${encodeURIComponent(profile.id)}`,
        spec,
      );
      await load();
      onChanged();
    } catch (err) {
      setError(displayFailure(err));
    }
  }

  async function remove(profile: ModelProfile) {
    setError(null);
    try {
      await api.delete<void>(
        "library",
        `/v1/models/${encodeURIComponent(model.id)}/profiles/${encodeURIComponent(profile.id)}`,
      );
      await load();
      onChanged();
    } catch (err) {
      setError(displayFailure(err));
    }
  }

  /** `start: false` declares the runtime and leaves it stopped, to start or
   * switch to later: two large prepared models are not loaded at once just
   * to have both declared (LS3). */
  async function launch(profile: ModelProfile, start = true) {
    // One launch at a time. The runtime's name is derived from the model
    // and the profile, so a second click posted the SAME name while the
    // first was still out: the first answered "Starting X" and the second
    // a 409, and both stayed on screen, one green and one red.
    if (launching !== null) return;
    setLaunching(profile.id);
    setError(null);
    setLaunched(null);
    setLaunchedStopped(!start);
    const spec = composeSpec(model, profile, { autoStart: start });
    try {
      if (node && !node.local && node.name) {
        // Another node: through the control root, which forwards the
        // declaration to that node's agent and records it in the
        // install's topology. Forward first, record second, so a runtime
        // the agent refuses never appears declared — the agent is where
        // "does this model path exist here" can be answered, and on an
        // install whose library is on another host the honest failure is
        // exactly that. It is relayed, not predicted.
        const placed = await api.post<RuntimePlacement>("control", "/v1/runtimes", {
          node: node.name,
          spec,
        });
        setLaunched(placed.name);
      } else {
        const runtime = await api.post<Runtime>("agent", "/v1/runtimes", spec);
        setLaunched(runtime.name);
      }
    } catch (err) {
      setError(displayFailure(err));
    } finally {
      setLaunching(null);
    }
  }

  const canLaunch = engines.some((e) => e.available) && model.status === "present";
  // What the panel predicts for: the default profile, else the first.
  const previewProfile = profiles?.find((p) => p.default) ?? profiles?.[0] ?? null;

  return (
    <section id="launch-profiles" className="mt-2">
      <div className="flex items-center justify-between">
        <h3 className="font-ui text-xs font-semibold tracking-wide uppercase">
          Launch profiles
          <span className="ml-2 font-normal tracking-normal text-[color:var(--muted)] normal-case">
            for experts
          </span>
        </h3>
        {!creating && (
          <button type="button" onClick={() => setCreating(true)} className={buttonClass}>
            new profile
          </button>
        )}
      </div>

      <p className="mt-1 text-sm leading-relaxed text-[color:var(--muted)]">
        Saved settings for this model. Run makes one called{" "}
        <span className="font-mono">{DEFAULT_PROFILE_NAME}</span> with a context size that fits.
        Save more to compare speed, longer context or different GPUs.
      </p>

      {/* It measures how fast a model writes. A search model does not write. */}
      {!searchFile && (
        <ProfileBuilder
          model={model}
          profiles={profiles ?? []}
          engines={engines}
          node={node}
          onSaved={async () => {
            await load();
            onChanged();
          }}
        />
      )}

      {canLaunch && node && previewProfile && (
        <LaunchPreview
          model={model}
          profile={previewProfile}
          node={node}
          onSetContext={(context) => setContext(previewProfile, context)}
        />
      )}

      {error && (
        <p
          className="status-error mt-2 rounded-[var(--radius)] border px-3 py-2 text-sm"
          role="alert"
        >
          {error && <LibraryFailure error={error} />}
        </p>
      )}
      {/* From M6 a launch ends routable: the agent declares a companion
          inference-driver beside the runtime, following it by name, so
          the gateway serves the alias the moment the engine is ready.
          M2's acceptance run found the gap this message used to
          describe; M6 closed it. What is still honestly said here is
          that "ready" is the engine's to reach, not the button's. */}
      {launched && launchedStopped && (
        <p className="status-success mt-2 rounded-[var(--radius)] border px-3 py-2 text-sm leading-relaxed">
          Added <span className="font-mono">{launched}</span>
          {node && !node.local ? ` on ${node.label}` : ""}, stopped. Start it, or switch to it, on
          the{" "}
          <a href="/inference" className="underline">
            Inference
          </a>{" "}
          page.
        </p>
      )}
      {launched && !launchedStopped && (
        <p className="status-success mt-2 rounded-[var(--radius)] border px-3 py-2 text-sm leading-relaxed">
          Starting <span className="font-mono">{launched}</span>
          {node && !node.local ? ` on ${node.label}` : ""}. Watch it load on the{" "}
          <a href="/inference" className="underline">
            Inference
          </a>{" "}
          page; a large quant takes a while. It is served once the engine reports{" "}
          <span className="font-mono">ready</span>.
        </p>
      )}

      {creating && prefillContext === undefined && node && (
        <p className="mt-3 text-sm text-[color:var(--muted)]" data-testid="context-probe">
          Asking {node.label} what context fits&hellip;
        </p>
      )}
      {creating && (prefillContext !== undefined || !node) && (
        <ProfileForm
          suggestedContext={prefillContext?.tokens ?? null}
          suggestedWay={prefillContext?.way ?? "whole"}
          nodeLabel={node?.label ?? null}
          model={model}
          engines={engines}
          onCancel={() => setCreating(false)}
          onSaved={async () => {
            setCreating(false);
            await load();
            onChanged();
          }}
        />
      )}

      <div className="mt-3 flex flex-col gap-2">
        {profiles?.length === 0 && !creating && (
          <p className="text-sm text-[color:var(--muted)] italic">
            None yet. Press Run above and one called{" "}
            <span className="font-mono not-italic">{DEFAULT_PROFILE_NAME}</span> is made for you at
            the context that fits this machine. Make one here only to choose the flags yourself.
          </p>
        )}
        {profiles?.map((p) =>
          editing === p.id ? (
            <ProfileForm
              key={p.id}
              model={model}
              engines={engines}
              existing={p}
              onCancel={() => setEditing(null)}
              onSaved={async () => {
                setEditing(null);
                await load();
                onChanged();
              }}
            />
          ) : (
            <ProfileRow
              key={p.id}
              profile={p}
              model={model}
              node={node}
              canLaunch={canLaunch}
              launching={launching}
              onEdit={() => setEditing(p.id)}
              onDelete={() => void remove(p)}
              onLaunch={() => void launch(p)}
              onAddStopped={() => void launch(p, false)}
            />
          ),
        )}
      </div>
    </section>
  );
}

/**
 * What Launch will do on the picked node, before it is pressed (M11).
 *
 * The agent's admission dry run, with exactly the spec Launch would send,
 * so there is no second opinion for it to disagree with. Two answers it
 * gives that the fit panel above cannot: whether the model is ON that
 * node at all -- the library names a model by its path on the library's
 * host, and a node elsewhere reaches it through a mapping or not at all
 * -- and whether THIS profile's context fits beside what is already
 * running there. Before this, both were learned from a crashed runtime.
 */
function LaunchPreview({
  model,
  profile,
  node,
  onSetContext,
}: {
  model: LibraryModel;
  profile: ModelProfile;
  node: TargetNode;
  onSetContext: (context: number) => Promise<void>;
}) {
  const [admission, setAdmission] = useState<Admission | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setAdmission(null);
    setFailure(null);
    void (async () => {
      try {
        const result = await api.post<Admission>(
          node.target,
          "/v1/runtimes/admission",
          composeSpec(model, profile),
        );
        if (!cancelled) setAdmission(result);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return;
        if (!cancelled) setFailure(describeError(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [model, profile, node]);

  if (failure) {
    return (
      <p className="mt-2 text-sm text-[color:var(--muted)]">
        Could not ask {node.label} what a launch would do: {failure}
      </p>
    );
  }
  if (!admission) return null;

  const preview = describeAdmission(admission, node.label, node.target);
  const tone =
    preview.tone === "ok"
      ? "status-success"
      : preview.tone === "warn"
        ? "status-warn"
        : "status-error";
  return (
    <div
      className={`${tone} mt-2 rounded-[var(--radius)] border px-3 py-2 text-sm leading-relaxed`}
      data-testid="launch-preview"
    >
      <p className="font-ui font-semibold">
        {preview.headline}
        <span className="ml-2 font-normal opacity-70">
          profile <span className="font-mono">{profile.name}</span>
        </span>
      </p>
      {preview.detail && <p className="mt-0.5 break-all">{preview.detail}</p>}
      {preview.suggestedContext != null && (
        <p className="mt-1.5">
          <button
            type="button"
            className={buttonClass}
            data-testid="set-context"
            onClick={() => void onSetContext(preview.suggestedContext as number)}
          >
            Set contextSize to {preview.suggestedContext.toLocaleString()} on this profile
          </button>
          <span className="ml-2 opacity-70">
            the largest context at which this file fits entirely in {node.label}&rsquo;s GPU memory
          </span>
        </p>
      )}
      {preview.fixTarget && (
        <p className="mt-1">
          <Link href={libraryFoldersHref(node.name)} className="underline">
            Say where {node.label} mounts the Library&rsquo;s folder
          </Link>
          {" — Library → "}
          {node.label}
          {" → Folders. Set it on the folder itself to cover every machine of that kind."}
        </p>
      )}
    </div>
  );
}

function ProfileRow({
  profile,
  model,
  node,
  canLaunch,
  launching,
  onEdit,
  onDelete,
  onLaunch,
  onAddStopped,
}: {
  profile: ModelProfile;
  model: LibraryModel;
  node: TargetNode | null;
  canLaunch: boolean;
  /** The profile whose launch is in flight, if any. */
  launching: string | null;
  onEdit: () => void;
  onDelete: () => void;
  onLaunch: () => void;
  onAddStopped: () => void;
}) {
  const flags = Object.entries(profile.flags ?? {});
  const env = Object.entries(profile.env ?? {});
  // Said only when a person chose: Auto is what every profile was before.
  const chosenMode = profile.mode != null && profile.mode !== "auto";
  const searches = runsAs(model.capabilities, profile.mode).kind !== "chat";
  return (
    <div className="rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-medium">{profile.name}</span>
          {profile.default && (
            <span className="badge rounded bg-[color:var(--border)] px-1 text-[0.5625rem] tracking-wider uppercase">
              default
            </span>
          )}
          {profile.builtBy && (
            <span
              className="badge rounded bg-[color:var(--border)] px-1 text-[0.5625rem] tracking-wider uppercase"
              title={`Built on ${labelOf(profile.builtBy.node)} on ${builtOn(profile.builtBy)}`}
            >
              {editedSinceBuilt(profile) ? "built, edited since" : "built"}
            </span>
          )}
          <span className="font-mono text-[color:var(--muted)]">{profile.engine}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onLaunch}
            disabled={!canLaunch || launching !== null}
            className={buttonClass}
            title={
              canLaunch
                ? expertHint("Declare a runtime on the agent using this model and these flags.")
                : "No installed engine can load this model."
            }
          >
            {launching === profile.id ? "launching…" : "launch"}
          </button>
          <button
            type="button"
            onClick={onAddStopped}
            disabled={!canLaunch || launching !== null}
            className={buttonClass}
            title={
              canLaunch
                ? expertHint(
                    "Declare the runtime and leave it stopped, to start or switch to later. It stays stopped when Eugene restarts.",
                  )
                : "No installed engine can load this model."
            }
          >
            add stopped
          </button>
          <button type="button" onClick={onEdit} className={buttonClass}>
            edit
          </button>
          {/* Asked, because it sits beside edit and looks the same, and a
              profile is the tuning someone found by trial: the library
              keeps no other copy of it. */}
          <ConfirmButton
            label="delete"
            prompt={`The ${profile.name} settings are gone for good.`}
            onConfirm={onDelete}
            className={buttonClass}
          />
        </div>
      </div>
      {(flags.length > 0 || env.length > 0 || profile.extraArgs?.length) && (
        <p className="mt-1 font-mono text-[0.625rem] break-all text-[color:var(--muted)]">
          {[
            ...flags.map(([k, v]) => `${k}=${JSON.stringify(v)}`),
            ...env.map(([k, v]) => `${k}=${v}`),
            ...(profile.extraArgs ?? []),
          ].join("  ")}
        </p>
      )}
      {chosenMode && (
        <p className="mt-1" data-testid="profile-runs-as">
          {runsAsLine(model.capabilities, profile.mode)}
        </p>
      )}
      {profile.notes && <p className="mt-1 text-[color:var(--muted)] italic">{profile.notes}</p>}
      {measuredLine(profile) && (
        <p className="mt-1" data-testid="profile-measured" data-edited={editedSinceBuilt(profile)}>
          {measuredLine(profile)}
        </p>
      )}
      {!searches && <ProfileBenchmark model={model} profile={profile} node={node} />}
      {generationFields.some(({ key }) => profile[key] != null) && (
        <p className="mt-1 text-[color:var(--muted)]" data-testid="profile-generation">
          {generationFields
            .filter(({ key }) => profile[key] != null)
            .map(({ key, label }) => `${label}: ${profile[key]}`)
            .join(" · ")}
          {/* Stored, and used only while this is the default profile. */}
          {!profile.default && " (not in use: only the default profile's are)"}
        </p>
      )}
    </div>
  );
}

/**
 * A flag as a profile holds it. Unset is NOT the flag schema's `default`:
 * the agent passes nothing for an unset flag, so the engine decides -- and
 * the editor used to fill every unset box with the schema default, so a
 * profile read as if it set values it did not, and clearing a box snapped it
 * back (settings never lie, 2026-09-30). The adapter's stated default is kept
 * as a sentence, attributed to it.
 */
function asProfileFlag(field: ConfigField, engine: string, trained: number | null): ConfigField {
  const stated =
    field.default !== undefined && field.default !== null
      ? ` This machine's ${engine} adapter lists its default as ${formatValue(field, field.default)}.`
      : "";
  const unsetMeans =
    field.key === "contextSize" && trained != null
      ? `Not set: not passed, so ${engine} takes the model's trained context, ${trained.toLocaleString()}.`
      : `Not set: not passed, so ${engine} decides for itself.${stated}`;
  return { ...field, default: undefined, unsetMeans };
}

/** What a blank generation default falls back to, from the gateway. */
function fallbackFor(
  key: GenerationKey,
  gateway: Record<string, unknown> | null,
  model: LibraryModel,
  authorSampling: boolean,
): string {
  const author = model.gguf?.recommendedSampling ?? model.safetensors?.recommendedSampling;
  if (authorSampling && key !== "maxTokens" && author?.[key] != null) {
    return `not set: the model author's ${author[key]}`;
  }
  if (key === "topP" || key === "topK" || key === "minP") {
    return "not set: not sent; the engine's default applies";
  }
  const value = gateway?.[key === "maxTokens" ? "defaultMaxTokens" : "defaultTemperature"];
  if (gateway === null) return "not set: gateway default unavailable";
  if (value === null || value === undefined) {
    return key === "maxTokens"
      ? "not set: no cap"
      : "not set: not sent; the engine's default applies";
  }
  return `not set: the gateway's ${String(value)}`;
}

type GenerationKey = "maxTokens" | "temperature" | "topP" | "topK" | "minP";

const generationFields: {
  key: GenerationKey;
  label: string;
  min: number;
  max?: number;
  step: number;
}[] = [
  { key: "maxTokens", label: "Maximum output tokens", min: 1, step: 1 },
  { key: "temperature", label: "Temperature", min: 0, max: 2, step: 0.01 },
  { key: "topP", label: "Top-p", min: 0, max: 1, step: 0.01 },
  { key: "topK", label: "Top-k", min: 0, step: 1 },
  { key: "minP", label: "Min-p", min: 0, max: 1, step: 0.01 },
];

function ProfileForm({
  model,
  engines,
  existing,
  suggestedContext = null,
  suggestedWay = "whole",
  nodeLabel = null,
  onCancel,
  onSaved,
}: {
  model: LibraryModel;
  engines: EngineDescriptor[];
  existing?: ModelProfile;
  /** For a NEW profile: the contextSize to start at, from the target
   * node's admission dry run. Null when the model's own context fits. */
  suggestedContext?: number | null;
  /** Which way of running `suggestedContext` was worked out for (A3c), so
   * the note under it says which. */
  suggestedWay?: "whole" | "experts";
  nodeLabel?: string | null;
  onCancel: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const [name, setName] = useState(existing?.name ?? suggestedName(model));
  const [engine, setEngine] = useState(existing?.engine ?? engines[0]?.engine ?? "llama_cpp");
  // What to start the file as (MR3). Auto reads the file's header.
  const [mode, setMode] = useState<ModeChoice>(existing?.mode ?? "auto");
  const [flags, setFlags] = useState<Record<string, unknown>>(() => ({
    ...(existing?.flags ?? {}),
    ...(!existing && suggestedContext != null ? { contextSize: suggestedContext } : {}),
  }));
  const [extraArgs, setExtraArgs] = useState((existing?.extraArgs ?? []).join(" "));
  // Row 67a: an image model's own part picks and its LoRA stack, in order.
  const [slots, setSlots] = useState<Record<string, string>>(() => ({
    ...(existing?.slots ?? {}),
  }));
  const [loras, setLoras] = useState<LoraEntry[]>(() => [...(existing?.loras ?? [])]);
  const image = isImageModel(model);
  // Row 61: a language model's adapters, each served as `<alias>:<name>`.
  const [adapters, setAdapters] = useState<AdapterEntry[]>(() => [...(existing?.adapters ?? [])]);
  const [env, setEnv] = useState(
    Object.entries(existing?.env ?? {})
      .map(([k, v]) => `${k}=${v}`)
      .join("\n"),
  );
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [isDefault, setIsDefault] = useState(existing?.default ?? false);
  const [generation, setGeneration] = useState({
    maxTokens: existing?.maxTokens?.toString() ?? "",
    temperature: existing?.temperature?.toString() ?? "",
    topP: existing?.topP?.toString() ?? "",
    topK: existing?.topK?.toString() ?? "",
    minP: existing?.minP?.toString() ?? "",
  });
  const [authorSampling, setAuthorSampling] = useState(existing?.authorSampling !== false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<DisplayFailure | null>(null);

  const descriptor = engines.find((e) => e.engine === engine);
  const schema = descriptor?.flagSchema;
  // What a blank generation value falls back to: the gateway's own answer
  // defaults, read rather than written as "Use fallback" (settings never lie).
  const [gatewayDefaults, setGatewayDefaults] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    let live = true;
    loadConfigTrio("gateway").then(
      (trio) => {
        if (live) setGatewayDefaults(trio.doc as Record<string, unknown>);
      },
      () => {
        if (live) setGatewayDefaults(null);
      },
    );
    return () => {
      live = false;
    };
  }, []);

  async function save() {
    setSaving(true);
    setError(null);
    const defaults: Partial<Pick<ModelProfileSpec, GenerationKey>> = {};
    for (const field of generationFields) {
      if (generation[field.key].trim() === "") continue;
      const value = Number(generation[field.key]);
      if (
        !Number.isFinite(value) ||
        value < field.min ||
        (field.max != null && value > field.max) ||
        ((field.key === "maxTokens" || field.key === "topK") && !Number.isInteger(value))
      ) {
        setError(
          `${field.label} must be ${field.step === 1 ? `a whole number of at least ${field.min}` : `between ${field.min} and ${field.max}`}.`,
        );
        setSaving(false);
        return;
      }
      defaults[field.key] = value;
    }
    // Adapters show only for an engine that loads them, and what is not
    // shown is not saved.
    const holdsAdapters = !image && loadsAdapters(engine) && adapters.length > 0;
    if (holdsAdapters) {
      const problem = adapters
        .map((a, i) =>
          nameProblem(
            a.name,
            adapters.filter((_, j) => j !== i).map((o) => o.name),
          ),
        )
        .find((p) => p != null);
      if (problem) {
        setError(`Adapter name: ${problem}`);
        setSaving(false);
        return;
      }
    }
    const spec: ModelProfileSpec = {
      name: name.trim(),
      ...defaults,
      engine,
      // Nothing for Auto, and nothing for an engine that cannot start a search model:
      // a replace that omits it clears it, which is what Auto means.
      mode: offersModes(engine) ? modeToSave(mode) : undefined,
      default: isDefault,
      authorSampling,
      // Empty values are dropped rather than stored as nulls: an unset
      // flag must not become `--flag null` on a command line.
      flags: Object.fromEntries(
        Object.entries(flags).filter(([, v]) => v !== null && v !== undefined && v !== ""),
      ),
      extraArgs: extraArgs.trim() ? extraArgs.trim().split(/\s+/) : [],
      env: parseEnv(env),
      // Sent whole, as every field is: a PUT that left them out would drop them.
      slots: Object.keys(slots).length > 0 ? slots : undefined,
      loras: loras.length > 0 ? loras : undefined,
      adapters: holdsAdapters ? adapters : undefined,
      notes: notes.trim() || undefined,
    };
    try {
      const base = `/v1/models/${encodeURIComponent(model.id)}/profiles`;
      if (existing) {
        // PUT, not PATCH: `flags` is a document, and merge semantics
        // give no way to express removing a flag.
        await api.put<ModelProfile>("library", `${base}/${encodeURIComponent(existing.id)}`, spec);
      } else {
        await api.post<ModelProfile>("library", base, spec);
      }
      await onSaved();
    } catch (err) {
      setError(displayFailure(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3 rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-3">
      {error && (
        <p
          className="status-error mb-2 rounded-[var(--radius)] border px-3 py-2 text-sm"
          role="alert"
        >
          {error && <LibraryFailure error={error} />}
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[color:var(--muted)]">name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="long context"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[color:var(--muted)]">engine</span>
          <select
            value={engine}
            onChange={(e) => setEngine(e.target.value as typeof engine)}
            className={inputClass}
          >
            {/* The profile's own engine, when this machine does not offer it:
                a select whose value matches no option shows the FIRST one,
                so the page read llama_cpp about a profile saved for vllm. */}
            {!engines.some((e) => e.engine === engine) && (
              <option value={engine}>{engine} (not offered by this machine)</option>
            )}
            {engines.map((e) => (
              <option key={e.engine} value={e.engine}>
                {e.engine}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            checked={isDefault}
            onChange={(e) => setIsDefault(e.target.checked)}
            className="h-4 w-4"
          />
          <span>default</span>
        </label>
      </div>

      {/* Only llama.cpp starts a model as a search model; another engine refuses one. */}
      {offersModes(engine) && (
        <div className="mt-3" data-testid="profile-runs-as-control">
          <RunsAs
            capabilities={model.capabilities}
            mode={mode}
            onChange={setMode}
            disabled={saving}
          />
        </div>
      )}

      {/* Rendered from the agent's flagSchema, so adding a curated
          flag to an engine adapter is a server-side change only. */}
      {schema ? (
        <div className="mt-3">
          {/* SD1: "Draft with" offers only what this model's file and
              folder hold; "Reuse repeated text" is acted on when unset. */}
          {speculationFields(schema.fields, model, flags).map((field) => (
            <Fragment key={field.key}>
              <ConfigFieldInput
                field={
                  ACTS_WHEN_UNSET.has(field.key)
                    ? field
                    : asProfileFlag(field, engine, model.contextLength ?? null)
                }
                value={flags[field.key]}
                pending={saving}
                onChange={(v) => setFlags((prev) => ({ ...prev, [field.key]: v }))}
              />
              {/* PB2: a field the settings builder set says so, and says
                  when it has been changed since (settings never lie). */}
              {existing?.builtBy && field.key in (existing.builtBy.flags ?? {}) && (
                <p
                  className="-mt-1 mb-2 text-[0.75rem] text-[color:var(--muted)]"
                  data-testid={`built-${field.key}`}
                >
                  {builtFieldLabel(
                    existing.builtBy,
                    JSON.stringify(flags[field.key] ?? null) ===
                      JSON.stringify(existing.builtBy.flags[field.key] ?? null)
                      ? "built"
                      : "edited",
                  )}
                </p>
              )}
            </Fragment>
          ))}
          {!existing && suggestedContext != null && (
            <p
              className="mt-1 text-sm text-[color:var(--muted)]"
              data-testid="context-prefill-note"
            >
              {suggestedWay === "experts" ? (
                <>
                  contextSize starts at {suggestedContext.toLocaleString()}. That is the longest it
                  can be with every layer on {nodeLabel ?? "this machine"}&rsquo;s graphics card and
                  the experts in system memory.
                </>
              ) : (
                <>
                  contextSize starts at {suggestedContext.toLocaleString()}: the largest context at
                  which this file fits entirely in {nodeLabel ?? "this machine"}&rsquo;s GPU memory.
                </>
              )}
              {suggestedWay === "whole" && model.contextLength != null && (
                <>
                  {" "}
                  The model allows {model.contextLength.toLocaleString()}; above the prefilled value
                  the launch spills into host memory or is refused.
                </>
              )}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-3 text-sm text-[color:var(--muted)]">
          No flag schema available for <span className="font-mono">{engine}</span> — the agent did
          not report one. You can still set extra arguments below.
        </p>
      )}

      {image && (
        <ImagePartsFields
          model={model}
          slots={slots}
          onSlots={setSlots}
          loras={loras}
          onLoras={setLoras}
          disabled={saving}
        />
      )}

      {!image && loadsAdapters(engine) && (
        <AdapterFields
          model={model}
          engine={engine}
          adapters={adapters}
          onAdapters={setAdapters}
          disabled={saving}
        />
      )}

      {/* An image model takes none of a chat answer's defaults (row 67a). */}
      {!image && (
        <fieldset className="mt-3 space-y-2 text-sm">
          <legend className="font-medium">Generation defaults</legend>
          <p className="text-[color:var(--muted)]">
            When this is the default profile, these values fill any parameter an app omits. Changes
            apply within the gateway’s profile refresh interval, without restarting the model. Blank
            fields use enabled author values, then{" "}
            <Link href="/config?sel=gateway#defaultMaxTokens" className="underline">
              the gateway&rsquo;s answer defaults
            </Link>
            . Each blank field says what applies.
          </p>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={authorSampling}
              onChange={(event) => setAuthorSampling(event.target.checked)}
            />
            Use the model author&apos;s sampling where this profile sets none
          </label>
          {generationFields.map((field) => (
            <label key={field.key} className="flex flex-col gap-1">
              <span>{field.label}</span>
              <input
                type="number"
                min={field.min}
                max={field.max}
                step={field.step}
                value={generation[field.key]}
                placeholder={fallbackFor(field.key, gatewayDefaults, model, authorSampling)}
                onChange={(event) =>
                  setGeneration({ ...generation, [field.key]: event.target.value })
                }
                className={inputClass}
              />
            </label>
          ))}
        </fieldset>
      )}

      <label className="mt-3 flex flex-col gap-1 text-sm">
        <span className="text-[color:var(--muted)]">
          extra arguments — the escape hatch for flags the curated surface misses
        </span>
        <input
          type="text"
          value={extraArgs}
          onChange={(e) => setExtraArgs(e.target.value)}
          placeholder="--no-mmap"
          spellCheck={false}
          className={`${inputClass} font-mono`}
        />
      </label>

      <label className="mt-3 flex flex-col gap-1 text-sm">
        <span className="text-[color:var(--muted)]">
          environment, one <span className="font-mono">KEY=value</span> per line — where{" "}
          <span className="font-mono">CUDA_VISIBLE_DEVICES</span> goes to pin this to one GPU
        </span>
        <textarea
          value={env}
          onChange={(e) => setEnv(e.target.value)}
          rows={2}
          spellCheck={false}
          className={`${inputClass} font-mono`}
        />
      </label>

      <label className="mt-3 flex flex-col gap-1 text-sm">
        <span className="text-[color:var(--muted)]">
          notes — tuning is empirical and the reasoning evaporates
        </span>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="OOMs above 24 layers on the 3090"
          className={inputClass}
        />
      </label>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || !name.trim()}
          className={buttonClass}
        >
          {saving ? "saving…" : existing ? "save" : "create"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className={buttonClass}>
          cancel
        </button>
      </div>
    </div>
  );
}

const buttonClass =
  "action-button font-ui rounded-[var(--radius)] border border-[color:var(--border)] px-2 py-1 text-sm transition-colors hover:border-[color:var(--border-hover)] hover:bg-[color:var(--panel-hover)] disabled:cursor-not-allowed disabled:opacity-30";

const inputClass =
  "rounded-[var(--radius)] border border-[color:var(--border)] bg-[color:var(--panel-soft)] px-3 py-2 text-sm outline-none transition-colors hover:border-[color:var(--border-hover)] focus:border-[color:var(--accent-left)]";

/** `KEY=value` per line. Blank lines and lines without `=` are ignored
 * rather than rejected — a half-typed line should not block a save. */
function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

function suggestedName(model: LibraryModel): string {
  return (model.profileCount ?? 0) === 0 ? DEFAULT_PROFILE_NAME : "";
}
