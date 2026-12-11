"use client";

import { useState } from "react";

import { BestRoute } from "@/components/BestRoute";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CopyButton } from "@/components/CopyButton";
import { DeleteModel } from "@/components/DeleteModel";
import { LibraryFailure } from "@/components/LibraryFailure";
import { ModelRoleChips } from "@/components/ModelRoles";
import { MovedModel, MovedNotice, profilesPhrase } from "@/components/MovedModel";
import { KeepModel } from "@/components/OllamaKeep";
import { PrepareControl, entryForFile } from "@/components/PrepareModel";
import { ProfileEditor } from "@/components/ProfileEditor";
import { RunButton } from "@/components/RunButton";
import { RunsAsNote } from "@/components/RunsAsNote";
import { api, displayFailure, type DisplayFailure } from "@/lib/api";
import {
  type EngineVerdict,
  type ModelEligibility,
  ENGINE_FIT_CLASS,
  LEVEL_CLASS,
  LEVEL_WORDS,
  betterAfterPreparing,
  betterRouteLine,
  fitLine,
  fitModelOf,
  levelEngine,
  runnable,
} from "@/lib/eligibility";
import { engineName as engineLabel } from "@/lib/issues";
import { type TargetNode } from "@/lib/nodeBudget";
import { runModelOf, startPreparation } from "@/lib/oneClickRun";
import { describeRunning, runningModel, runtimesForModel } from "@/lib/runningModel";
import { isSearchFile, kindOfFile, kindWords } from "@/lib/searchModels";
import type {
  EngineDescriptor,
  LibraryModel,
  ModelProfile,
  ModelRelocated,
  Runtime,
} from "@/lib/types";

import { EngineFitNote, FitPanel, OllamaNote, RunningPanel } from "./FitPanels";
import { ImagePartsFacts } from "@/components/ImageParts";

import { Facts } from "./ModelFacts";
import { buttonClass, engineName, relativeAge } from "./shared";

export function ModelDetail({
  model,
  engines,
  enginesError,
  eligibilityError,
  verdicts,
  level,
  node,
  nodes,
  runtimes,
  moved,
  onChanged,
  onRelocated,
  onRuntimesChanged,
  onDeleted,
  adapters = [],
}: {
  model: LibraryModel;
  /** Row 61: the Library's adapters that fit this model. */
  adapters?: LibraryModel[];
  /** Null while the picked node has not said which engines it has. */
  engines: EngineDescriptor[] | null;
  /** Why the engine read failed, when it did. */
  enginesError: string | null;
  /** Why the Library's judge did not answer, when it did not. */
  eligibilityError: string | null;
  /** The Library's verdict per engine (LS1), best first; null while
   * unknown. */
  verdicts: EngineVerdict[] | null;
  level: ModelEligibility["level"] | null;
  node: TargetNode | null;
  /** What the picked node is running, so this page does not offer to
   * start something that is already up. */
  runtimes: Runtime[];
  /** What moving this model's profiles here did, until another model is picked. */
  moved: ModelRelocated | null;
  onChanged: () => void;
  /** A missing model's profiles moved to another entry: select that one. */
  onRelocated: (done: ModelRelocated) => void;
  onRuntimesChanged: () => void;
  /** Every node, so Delete can ask each whether it runs this model (LS8). */
  nodes: TargetNode[];
  onDeleted: () => void;
}) {
  const [error, setError] = useState<DisplayFailure | null>(null);
  // Counts the profile saves under this model, so the line under Run is never about
  // a profile that has since been edited (MR3).
  const [profilesVersion, setProfilesVersion] = useState(0);
  const [keepFinished, setKeepFinished] = useState(false);
  const [modelProfiles, setModelProfiles] = useState<ModelProfile[] | null | undefined>(undefined);

  // Which engines could load this model at all, and which of those are
  // installed here. Two different answers with two different fixes.
  // Since LS1 the Library judges (`verdicts`); an MLX-quantized directory
  // is narrowed to the MLX engine there, not here.
  const enginesKnown = engines !== null;
  const descriptor = (v: EngineVerdict) => (engines ?? []).find((e) => e.engine === v.engine);
  const capable = verdicts
    ? runnable(verdicts)
        .map(descriptor)
        .filter((e): e is EngineDescriptor => e !== undefined)
    : [];
  const usable = capable.filter((e) => e.available);
  // Whose fit the panel shows (LS6): the engine Run would pick, else the one
  // the dot is about. Never another engine's number in its place.
  const fitEngine =
    usable[0]?.engine ?? (verdicts ? levelEngine(verdicts)?.engine : undefined) ?? null;
  const fitEngineModel = fitModelOf((engines ?? []).find((e) => e.engine === fitEngine));
  const verdictFit = (engine: string | null | undefined) =>
    verdicts?.find((v) => v.engine === engine)?.fit ?? null;

  const running = runningModel(model, runtimes);
  const routingNames = [
    ...new Set(
      runtimesForModel(model, runtimes).flatMap((r) => (r.modelAlias ? [r.modelAlias] : [])),
    ),
  ];
  // The Library contract names `name` as the default Runtime.modelAlias.
  // A custom runtime alias takes precedence; an unstarted model can still hold roles.
  const roleModels = routingNames.length > 0 ? routingNames : [model.name];
  // LS9: when the preparing engine suits this machine better, Run asks with
  // preparing chosen (Troy's B54 change). Not for a prepared model itself.
  const route =
    model.status === "present" && model.format !== "prepared"
      ? betterAfterPreparing(verdicts)
      : null;
  // The machine's own name when it has one, even when it is this one:
  // this page has a node picker in its header, so a sentence about "this
  // machine" is a sentence that does not say which. An unenrolled box has
  // no name and gets the generic phrase, which is all there is to say.
  const where = node?.label ?? "this machine";

  function preparation(v: EngineVerdict) {
    return (
      <PrepareControl
        key={v.engine}
        engine={v.engine}
        entry={entryForFile(descriptor(v)?.supportedModels, model.path)}
        node={node}
        where={where}
        disabledReason={
          v.available || v.installable ? null : `${engineLabel(v.engine)} cannot run on ${where}.`
        }
        onStart={(chosen) => (node ? startPreparation(runModelOf(model), node, chosen) : "")}
      />
    );
  }

  async function forget() {
    setError(null);
    try {
      await api.delete<void>("library", `/v1/models/${encodeURIComponent(model.id)}`);
      onChanged();
    } catch (err) {
      setError(displayFailure(err));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-medium [overflow-wrap:anywhere]">{model.name}</h2>
        {model.displayName && (
          <p className="text-sm text-[color:var(--muted)]">{model.displayName}</p>
        )}
        <div className="mt-1 flex items-start gap-1">
          <p className="min-w-0 font-mono text-[0.625rem] break-all text-[color:var(--muted)]">
            {model.path}
          </p>
          {/* A path is copied far more often than it is read: into a
              terminal, a file manager, another tool's settings. */}
          <CopyButton
            text={model.path}
            label="Copy path"
            title="Copy path"
            iconOnly
            className="-mt-1 shrink-0"
          />
        </div>
      </div>

      {model.ollama && <OllamaNote ollama={model.ollama} name={model.name} />}
      {model.ollama && model.status === "present" && (
        <KeepModel
          model={model.id}
          onChanged={() => {
            setKeepFinished(true);
            setProfilesVersion((n) => n + 1);
            onChanged();
          }}
        />
      )}
      {model.keptFrom && <p>Kept from Ollama — served as {model.keptFrom.servedName}</p>}

      {roleModels.map((alias) => (
        <div key={alias}>
          <p className="text-sm text-[color:var(--muted)]">
            {routingNames.length > 0 ? "Routing name" : "Default routing name"}: {alias}
          </p>
          <ModelRoleChips model={alias} />
        </div>
      ))}

      {moved && <MovedNotice done={moved} />}

      {model.status === "missing" && (
        <div className="status-warn rounded-[var(--radius)] border px-3 py-2 text-sm leading-relaxed">
          {/* Where the file went, said by what is in it; the move waits for a
              click (row 22). */}
          <MovedModel model={model} onMoved={onRelocated} />
          <p className="mt-2 text-xs">
            {model.lastSeenAt ? `Last seen ${relativeAge(model.lastSeenAt)}. ` : ""}
            {profilesPhrase(model.profileCount ?? 0)} saved against it{" "}
            {model.profileCount === 1 ? "is" : "are"} kept here.
          </p>
          {/* Asked, because the profiles are the one thing here a rescan
              cannot bring back, and the prompt says how many go. */}
          <div className="mt-2">
            <ConfirmButton
              label="forget this entry and its profiles"
              prompt={`Its ${model.profileCount ?? 0} saved profile${
                model.profileCount === 1 ? "" : "s"
              } will be lost.`}
              onConfirm={forget}
              className={buttonClass}
            />
          </div>
          <p className="mt-1 text-[0.625rem]">
            No file is deleted. This only drops what we stored.
          </p>
        </div>
      )}

      {model.status === "unreadable" && (
        <p className="status-error rounded-[var(--radius)] border px-3 py-2 text-sm">
          {model.error ?? "this model could not be read"}
        </p>
      )}

      {error && (
        <p className="status-error rounded-[var(--radius)] border px-3 py-2 text-sm" role="alert">
          {error && <LibraryFailure error={error} />}
        </p>
      )}

      <Facts model={model} profiles={modelProfiles} />
      <ImagePartsFacts model={model} />
      {adapters.length > 0 && (
        <p className="text-sm text-[color:var(--muted)]" data-testid="model-adapters">
          {adapters.length === 1 ? "Adapter" : "Adapters"} that fit this model:{" "}
          <span className="font-mono">{adapters.map((a) => a.name).join(", ")}</span>. Add one to a
          settings profile under Also load these adapters, then ask for{" "}
          <span className="font-mono">&lt;model&gt;:&lt;name&gt;</span>.
        </p>
      )}

      {model.status === "present" && model.format === "prepared" && (
        // The Library does not read an engine's prepared files, and
        // llama.cpp's arithmetic is wrong for an engine that keeps its
        // experts in RAM (library-sources-and-engines.md §6.1): the engine's
        // own table answers (LS6), through the judge.
        <EngineFitNote
          engine={model.prepared?.engine ?? null}
          fit={verdictFit(model.prepared?.engine)}
          where={where}
        />
      )}

      {/* Whose fit it is waits for the node's engines and the Library's
          verdicts: before they answer, "not estimated" would be a claim
          about an engine nobody named. */}
      {model.status === "present" &&
        model.format !== "prepared" &&
        enginesKnown &&
        verdicts &&
        (fitEngineModel?.kind === "spill" ||
        fitEngineModel?.kind === "reserved_share" ||
        fitEngineModel?.kind === "image" ? (
          <FitPanel
            model={model}
            running={running}
            where={where}
            budget={node?.budget ?? null}
            ready={node !== null}
            engine={fitEngine}
            fitModel={fitEngineModel}
          />
        ) : (
          <EngineFitNote engine={fitEngine} fit={verdictFit(fitEngine)} where={where} />
        ))}

      {/* Nothing below is said about engines until the node has answered:
          "no engine can load this" was printed, and Run hidden, for as
          long as the question was in flight -- and for good when it
          failed. */}
      {!enginesKnown && (
        <p
          data-testid="engines-unknown"
          role={enginesError ? "alert" : "status"}
          className={`rounded-[var(--radius)] border px-3 py-2 text-sm ${
            enginesError ? "status-error" : "border-[color:var(--border)] text-[color:var(--muted)]"
          }`}
        >
          {enginesError
            ? `Could not ask ${where} which engines it has: ${enginesError}`
            : `Checking which engines ${where} has…`}
        </p>
      )}

      {/* The Library's verdict per engine: whether one can run it at all,
          and whether it is installed. Run asks to install it (S3). */}
      {verdicts && level && (
        <div data-testid="model-eligibility" className="text-sm">
          <p className={`${LEVEL_CLASS[level]} inline-flex items-center gap-2 font-medium`}>
            <span aria-hidden className="inline-block h-2 w-2 rounded-full bg-current" />
            {LEVEL_WORDS[level]}
          </p>
          {route && (
            <p data-testid="better-route" className="text-status-success font-ui text-sm">
              {betterRouteLine(route, engineLabel)}
            </p>
          )}
          <ul className="mt-1 text-xs text-[color:var(--muted)]">
            {verdicts.map((v) => (
              <li key={v.engine}>
                {engineLabel(v.engine)}
                {v.experimental ? " (experimental)" : ""}: {v.reason}
                {v.available
                  ? ""
                  : v.installable
                    ? `; not installed on ${where} yet`
                    : `; cannot run on ${where}`}
                {fitLine(v, engineLabel) && (
                  <span
                    data-testid="engine-fit"
                    className={`block pl-3 ${
                      v.fit?.estimated && v.fit.verdict ? ENGINE_FIT_CLASS[v.fit.verdict] : ""
                    }`}
                  >
                    fit, {fitLine(v, engineLabel)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {enginesKnown && !verdicts && (
        <p
          data-testid="eligibility-unknown"
          role={eligibilityError ? "alert" : "status"}
          className={`rounded-[var(--radius)] border px-3 py-2 text-sm ${
            eligibilityError
              ? "status-error"
              : "border-[color:var(--border)] text-[color:var(--muted)]"
          }`}
        >
          {eligibilityError
            ? `Could not ask the Library which engines can run this: ${eligibilityError}`
            : "Asking the Library which engines can run this…"}
        </p>
      )}

      {/* One click from a file to `ready` (S3). The profile editor below is
          the expert path; this is the one a first run takes.

          **Unless it is already up.** A page offering to start something
          that is running is what Troy hit on the live install, and
          "start a second copy on the same card" is an expert's
          deliberate act -- so it moves out of the primary slot rather
          than disappearing (`easy-default-expert-override`). */}
      {model.status === "present" && enginesKnown && capable.length > 0 && (
        <div data-testid="model-run">
          {route && !(running && !running.stopped) ? (
            <BestRoute
              route={route}
              prepare={preparation(route.prepare)}
              runNow={
                <RunButton
                  model={model}
                  node={node}
                  label={`Run now with ${engineLabel(route.asIs.engine)}`}
                />
              }
            />
          ) : running && !running.stopped ? (
            <RunningPanel
              model={model}
              node={node}
              running={running}
              where={where}
              onChanged={onRuntimesChanged}
            />
          ) : (
            <>
              <RunButton
                model={model}
                node={node}
                label={running ? "Start again" : "Run"}
                disabledReason={
                  usable.length === 0 && !capable.some((e) => e.acquisition?.installable)
                    ? `${capable.map((e) => e.engine).join(", ")} is not installed on ${node?.label ?? "this machine"}, and cannot be installed from here.`
                    : null
                }
              />
              <p className="mt-1 text-[0.6875rem] text-[color:var(--muted)]">
                {/* A runtime that exists and is stopped is a different
                    sentence from nothing at all: the settings are already
                    chosen, and why it stopped is the thing worth saying. */}
                {running
                  ? `${describeRunning(running, where)} Start it again and it is back on Home.`
                  : usable.length > 0 && model.format === "prepared"
                    ? `Starts ${model.name} on ${where} with ${engineLabel(model.prepared?.engine)}; ${
                        verdictFit(model.prepared?.engine)?.estimated
                          ? "its own table says what it needs, above"
                          : "its memory needs are not estimated"
                      }. Once it says ready, it is on Home.`
                    : usable.length > 0 && isSearchFile(model.capabilities)
                      ? // Not "on Home": nothing here writes text. Apps use it, and it stays up.
                        `Starts ${model.name} on ${where} as a ${kindWords(kindOfFile(model.capabilities))} and keeps it running for apps to use.`
                      : usable.length > 0
                        ? `Starts ${model.name} on ${where} with settings that fit. Once it says ready, it is on Home.`
                        : `${capable.map((e) => engineName(e.engine)).join(", ")} is not installed on ${where} yet; Run asks before installing it.`}
              </p>
              {/* What it will be started as, and where to change it (MR3). */}
              <RunsAsNote model={model} version={profilesVersion} />
            </>
          )}
        </div>
      )}

      {/* LS5: an engine that runs it only after preparing it offers that
          as its own action, beside Run, never instead of asking (B54); the
          one the best route names is inside Run's question instead (LS9). */}
      {model.status === "present" &&
        model.format !== "prepared" &&
        (verdicts ?? [])
          .filter((v) => v.verdict === "after_preparation" && v.engine !== route?.prepare.engine)
          .map((v) => preparation(v))}

      <ProfileEditor
        key={keepFinished ? "kept" : "original"}
        model={model}
        onProfilesLoaded={setModelProfiles}
        engines={usable.length > 0 ? usable : capable}
        node={node}
        onChanged={() => {
          setProfilesVersion((n) => n + 1);
          onChanged();
        }}
      />

      {model.status === "present" &&
        (model.ollama ? (
          <p data-testid="ollama-manages" className="text-[0.6875rem] text-[color:var(--muted)]">
            Ollama manages this model.
          </p>
        ) : (
          <DeleteModel model={model} nodes={nodes} onDeleted={onDeleted} />
        ))}
    </div>
  );
}
