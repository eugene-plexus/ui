"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { EligibilityDot } from "@/components/EligibilityDot";
import { FitBadge, formatBytes } from "@/components/FitBadge";
import { LibraryFailure } from "@/components/LibraryFailure";
import { ModelCard } from "@/components/ModelCard";
import { ModelDownloadAction } from "@/components/ModelDownloadAction";
import { PrepareControl } from "@/components/PrepareModel";
import { QuantReference } from "@/components/QuantReference";
import { ApiError, api, describeError, displayFailure, type DisplayFailure } from "@/lib/api";
import { rememberDownloadTarget } from "@/lib/downloadHandoff";
import { eligibilityEngines, type EligibilityCandidate } from "@/lib/eligibility";
import { engineName } from "@/lib/issues";
import { fitQuery, fitQuestion, type NodeBudget, type TargetNode } from "@/lib/nodeBudget";
import { startDownloadAndPrepare, startPreparation } from "@/lib/oneClickRun";
import { useCandidateEligibility } from "@/lib/useEligibility";
import type {
  CatalogueCandidate,
  CatalogueFile,
  CatalogueModel,
  CataloguePreflight,
  Download,
  EngineDescriptor,
  EngineModelList,
  SupportedModel,
} from "@/lib/types";

import { CandidateTable, DraftPairing, OtherFiles, VisionPairing } from "./CandidateTable";
import { ImageParts } from "./ImageParts";
import { CANDIDATE_GUESS, groupDraftFiles, smallButton, type DraftKind } from "./shared";

/**
 * *Download and prepare* for an entry of an engine's own list (LS5): the one
 * action that takes it from the hub to running (download, preparation,
 * settings, launch). A copy already on disk is prepared where it is.
 */
function ListedPreparation({
  repo,
  source,
  revision,
  engine,
  entry,
  candidate,
  descriptor,
  node,
  where,
}: {
  repo: string;
  source: string | null;
  revision: string | null;
  engine: string;
  entry: SupportedModel;
  /** The version the entry names, in this repo at its revision. */
  candidate: CatalogueCandidate | null;
  descriptor: EngineDescriptor | null;
  node: TargetNode | null;
  where: string;
}) {
  const owned = candidate?.alreadyOwned ?? null;
  const cannotRun =
    descriptor !== null &&
    !descriptor.available &&
    !eligibilityEngines([descriptor])[0]!.installable;
  return (
    <PrepareControl
      engine={engine}
      entry={entry}
      node={node}
      where={where}
      download={owned ? null : (candidate?.sizeBytes ?? entry.sizeBytes ?? null)}
      disabledReason={
        cannotRun
          ? `${engineName(engine)} cannot run on ${where}.`
          : candidate === null
            ? `${repo} at this revision has no ${entry.source.file ?? "file of this entry"}.`
            : null
      }
      onStart={(preparation) => {
        if (!node || !candidate) return "";
        if (owned)
          return startPreparation(
            {
              id: owned.modelId,
              name: entry.title,
              path: owned.path,
              format: "gguf",
              contextLength: null,
            },
            node,
            preparation,
          );
        return startDownloadAndPrepare(
          {
            repo,
            files: candidate.files.map((file) => file.path),
            revision,
            source,
            label: entry.title,
          },
          node,
          preparation,
        );
      }}
    />
  );
}

export function RepoDetail({
  repo,
  source,
  listed,
  lists,
  contextLength,
  budget,
  engines,
  node,
  nodes,
  where,
  downloads,
  onDownloadStarted,
}: {
  repo: string;
  /** The hub it is on; null is the Library's default hub (LS4). */
  source: string | null;
  /** Opened from an engine's list: which entry, at its pinned revision. */
  listed: { engine: string; id: string } | null;
  /** The node's engines' own lists, to say which versions are on them. */
  lists: EngineModelList[];
  contextLength: number;
  budget: NodeBudget | null;
  engines: EngineDescriptor[] | null;
  /** The picked node: where a preparation runs (LS5). */
  node: TargetNode | null;
  nodes: readonly TargetNode[];
  where: string;
  downloads: Download[];
  onDownloadStarted: () => void;
}) {
  const [detail, setDetail] = useState<CatalogueModel | null>(null);
  const [error, setError] = useState<DisplayFailure | null>(null);
  const [loading, setLoading] = useState(true);
  const [projector, setProjector] = useState<string | null>(null);
  // Whether the vision part rides along. On by default: a person who
  // downloads a multimodal model without it gets a model that cannot
  // see, and discovers that days later in a chat.
  const [withVision, setWithVision] = useState(true);
  // The drafting companion (library#13). Off by default: it speeds the
  // model up only once its profile drafts with it (SD1, S1), and takes
  // memory of its own when it does.
  const [draft, setDraft] = useState<Partial<Record<DraftKind, string>>>({});
  const [withDraft, setWithDraft] = useState<Partial<Record<DraftKind, boolean>>>({});
  const [preflights, setPreflights] = useState<Record<string, CataloguePreflight>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const requestId = useRef(0);
  // Each version judged by its own facts, which the detail call read
  // (a folder's remote config.json included) before anything downloads.
  const facts = useMemo(
    () =>
      (detail?.candidates ?? [])
        .map((c) => c.facts)
        .filter((f): f is EligibilityCandidate => f != null),
    [detail],
  );
  // Each engine's own fit on the picked node, at the context above (LS6):
  // a version too large for every engine that would load it is red.
  const { byId: verdicts } = useCandidateEligibility(
    engines,
    facts,
    fitQuestion(budget, contextLength),
  );
  const answerFor = (candidate: CatalogueCandidate) =>
    candidate.facts ? verdicts?.get(candidate.facts.id) : undefined;
  // The entry this was opened from, if the node still lists it.
  const entry =
    listed === null
      ? undefined
      : lists.find((l) => l.engine === listed.engine)?.models.find((m) => m.id === listed.id);
  /** The engines whose own list names this version (the repo's file). */
  const listedBy = (candidate: CatalogueCandidate): string[] =>
    lists
      .filter((l) =>
        l.models.some(
          (m) => m.source.repoId === repo && m.source.file === candidate.files[0]?.path,
        ),
      )
      .map((l) => l.engine);
  // The hub, and for an engine's entry the revision it pins, on every call.
  const hubParam = { ...(source ? { source } : {}) };
  const pinned = entry?.source.revision ?? null;

  useEffect(() => {
    const id = ++requestId.current;
    setLoading(true);
    setPreflights({});
    void (async () => {
      try {
        // `fitQuery` points the library's arithmetic at this node's
        // memory. Without it every verdict is about the library's host.
        const params = new URLSearchParams({
          repo,
          ...hubParam,
          ...(pinned ? { revision: pinned } : {}),
          contextLength: String(contextLength),
          ...fitQuery(budget),
        });
        const body = await api.get<CatalogueModel>(
          "library",
          `/v1/catalogue/model?${params.toString()}`,
        );
        // A slower earlier request must not overwrite a newer answer —
        // the context control can fire several of these in a row.
        if (id !== requestId.current) return;
        setDetail(body);
        setError(null);
        setProjector((current) => current ?? (body.projectors ?? [])[0]?.path ?? null);
      } catch (err) {
        if (id !== requestId.current) return;
        if (err instanceof ApiError && err.status === 401) return;
        setError(displayFailure(err));
        setDetail(null);
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    })();
    // `hubParam` and `pinned` follow `source` and the entry, which the key fixes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, contextLength, budget]);

  const draftGroups = groupDraftFiles(detail?.draftFiles ?? []);
  const chosenDraft = (kind: DraftKind, files: CatalogueFile[]) =>
    files.find((file) => file.path === draft[kind]) ?? files[0];
  const selectedDrafts = draftGroups.flatMap(({ kind, files }) => {
    const file = chosenDraft(kind, files);
    return withDraft[kind] && file ? [file] : [];
  });

  async function preflight(candidate: CatalogueCandidate) {
    const weights = candidate.files[0]?.path;
    if (!weights) return;
    setBusy(candidate.label);
    setActionError(null);
    try {
      const params = new URLSearchParams({
        repo,
        ...hubParam,
        ...(pinned ? { revision: pinned } : {}),
        file: weights,
        contextLength: String(contextLength),
        ...fitQuery(budget),
      });
      const body = await api.get<CataloguePreflight>(
        "library",
        `/v1/catalogue/model/preflight?${params.toString()}`,
      );
      setPreflights((current) => ({ ...current, [candidate.label]: body }));
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusy(null);
    }
  }

  async function download(candidate: CatalogueCandidate) {
    setBusy(candidate.label);
    setActionError(null);
    try {
      const files = candidate.files.map((file) => file.path);
      // The vision part rides in the same download, into the same
      // directory — which is what pairs it: the scan finds a projector
      // beside its model and the launch line picks it up unaided.
      if (withVision && projector) files.push(projector);
      files.push(...selectedDrafts.map((file) => file.path));
      const created = await api.post<Download>("library", "/v1/downloads", {
        repo,
        // Named only when it is not the default hub.
        ...hubParam,
        revision: detail?.resolvedCommit ?? detail?.revision ?? "main",
        files,
      });
      rememberDownloadTarget(created.id, node);
      onDownloadStarted();
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusy(null);
    }
  }

  /** The companion alone, into the folder of a version already on the disk. */
  async function downloadDraftBeside(candidate: CatalogueCandidate, path: string) {
    const owned = candidate.alreadyOwned;
    if (!owned?.root || !owned.folder) return;
    setBusy(`draft:${candidate.label}`);
    setActionError(null);
    try {
      const created = await api.post<Download>("library", "/v1/downloads", {
        repo,
        ...hubParam,
        revision: detail?.resolvedCommit ?? detail?.revision ?? "main",
        files: [path],
        root: owned.root,
        subdirectory: owned.folder,
      });
      rememberDownloadTarget(created.id, node);
      onDownloadStarted();
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusy(null);
    }
  }

  if (error) {
    return (
      <p className="status-error rounded-[var(--radius)] border px-3 py-2 text-sm" role="alert">
        {error && <LibraryFailure error={error} />}
      </p>
    );
  }
  if (!detail) {
    return <p className="text-sm text-[color:var(--muted)]">loading {repo}…</p>;
  }

  const red = (candidate: CatalogueCandidate) => answerFor(candidate)?.level === "not_here";
  const suggested = detail.candidates.find((c) => c.label === detail.recommended?.label) ?? null;
  const recommendedCandidate = suggested && !red(suggested) ? suggested : null;
  const nothingRuns =
    detail.candidates.length > 0 &&
    detail.candidates.every((c) => answerFor(c) !== undefined && red(c));
  const recommendedPreflight = recommendedCandidate
    ? preflights[recommendedCandidate.label]
    : undefined;

  const projectors = detail.projectors ?? [];
  const projectorFile = projectors.find((p) => p.path === projector) ?? null;

  const warnings = (detail.warnings ?? []).filter((w) => !w.includes("listed under `projectors`"));
  // Row 67a-2: an image model's versions download with their parts.
  const imageCandidates = detail.candidates.filter(
    (c) => c.task === "image_generation" && c.kind !== "lora",
  );
  const firstImage =
    imageCandidates.find((c) => c.label === detail.recommended?.label) ?? imageCandidates[0];

  /** What the Download button fetches, said on the button. */
  const downloadLabel = (candidate: CatalogueCandidate) => {
    let label = `Download ${formatBytes(candidate.sizeBytes)}`;
    if (withVision && projectorFile) label += ` + ${formatBytes(projectorFile.sizeBytes)} vision`;
    if (selectedDrafts.length > 0)
      label += ` + ${formatBytes(selectedDrafts.reduce((sum, file) => sum + file.sizeBytes, 0))} drafting`;
    return label;
  };

  const downloadAction = (candidate: CatalogueCandidate, testId?: string) => (
    <ModelDownloadAction
      spec={{
        repo,
        source,
        revision: detail.resolvedCommit ?? detail.revision ?? "main",
        file: candidate.files[0]?.path ?? "",
        files: [
          ...candidate.files.map((file) => file.path),
          ...(withVision && projector ? [projector] : []),
          ...selectedDrafts.map((file) => file.path),
        ],
        label: candidate.files[0]?.path.split("/").pop() ?? repo,
      }}
      ownedModelId={candidate.alreadyOwned?.modelId}
      downloads={downloads}
      node={node}
      nodes={nodes}
      busy={busy !== null}
      downloadLabel={downloadLabel(candidate)}
      onDownload={() => void download(candidate)}
      onChanged={onDownloadStarted}
      testId={testId}
      runnable={!red(candidate)}
    />
  );

  return (
    <div className={`max-w-4xl space-y-4 ${loading ? "opacity-60 transition-opacity" : ""}`}>
      <div>
        <h2 className="font-ui text-base font-semibold">{detail.name ?? detail.repo}</h2>
        <p className="text-sm text-[color:var(--muted)]">
          {detail.owner}
          {detail.licenseLink ? (
            <>
              {" "}
              ·{" "}
              <a href={detail.licenseLink} target="_blank" rel="noreferrer" className="underline">
                {detail.licenseName ?? detail.license ?? "licence"}
              </a>
            </>
          ) : (
            (detail.licenseName ?? detail.license) && <> · {detail.licenseName ?? detail.license}</>
          )}
          {detail.parameters != null && <> · {(detail.parameters / 1e9).toFixed(1)}B parameters</>}
          {detail.architecture && <> · {detail.architecture}</>}
          {detail.contextLength != null && (
            <>
              {" "}
              ·{" "}
              <span title="What the model was trained for. Not what this machine can serve — that is what the fit verdicts below answer.">
                trained for {detail.contextLength.toLocaleString()} tokens
              </span>
            </>
          )}
          {projectors.length > 0 && (
            <>
              {" "}
              ·{" "}
              <span
                data-testid="takes-images"
                className="text-status-success"
                title="A vision part ships in this repository. Downloaded beside the model, it is found and used automatically when the model launches."
              >
                takes images
              </span>
            </>
          )}
          {detail.resolvedCommit && (
            <>
              {" "}
              ·{" "}
              <span title="Downloads fetch exactly this revision; a file replaced upstream mid-download is refetched.">
                pinned at {detail.resolvedCommit.slice(0, 7)}
              </span>
            </>
          )}
        </p>
      </div>

      {entry && listed && (
        <section
          data-testid="listed-entry"
          className="rounded-[var(--radius)] border border-[color:var(--border)] px-4 py-3 text-sm"
        >
          <p className="font-ui font-semibold">
            On {engineName(listed.engine)}&rsquo;s own list: {entry.title}
            {entry.recommended && <span className="text-status-success"> · recommended</span>}
            {entry.experimental && <span className="text-status-warn"> · experimental</span>}
          </p>
          {entry.about && <p className="mt-1">{entry.about}</p>}
          <p className="mt-1 text-[color:var(--muted)]">
            {entry.publisher && <>{entry.publisher} · </>}
            {entry.sizeBytes != null && <>{formatBytes(entry.sizeBytes)} to download · </>}
            the version {engineName(listed.engine)} names, at the revision it pins
            {entry.preparation?.note && (
              <>
                ; {engineName(listed.engine)} makes {entry.preparation.note} from it before it runs
              </>
            )}
          </p>
          {entry.license && <p className="mt-1">Its licence: {entry.license}</p>}
        </section>
      )}

      {entry && listed && entry.preparation && (
        <ListedPreparation
          repo={repo}
          source={source}
          revision={pinned ?? detail.resolvedCommit ?? null}
          engine={listed.engine}
          entry={entry}
          candidate={detail.candidates.find((c) => c.files[0]?.path === entry.source.file) ?? null}
          descriptor={(engines ?? []).find((e) => e.engine === listed.engine) ?? null}
          node={node}
          where={where}
        />
      )}

      {warnings.map((warning) => (
        <p key={warning} className="status-warn rounded-[var(--radius)] border px-3 py-2 text-sm">
          {warning}
        </p>
      ))}

      {firstImage && (
        <ImageParts
          repo={repo}
          source={source}
          revision={detail.resolvedCommit ?? detail.revision ?? "main"}
          candidates={imageCandidates}
          initial={firstImage}
          lists={lists}
          budget={budget}
          node={node}
          onDownloadStarted={onDownloadStarted}
        />
      )}

      {detail.chatTemplate === false && (
        <div
          data-testid="no-chat-template"
          className="status-warn rounded-[var(--radius)] border px-3 py-2 text-sm"
        >
          <p className="font-semibold">No chat template</p>
          <p className="mt-0.5">
            This looks like a base model: it continues text rather than holding a conversation, so
            chat apps get odd answers. Fine for raw completion.
          </p>
        </div>
      )}

      {recommendedCandidate && detail.recommended && (
        <section
          data-testid="repo-recommended"
          className="status-success rounded-[var(--radius)] border px-4 py-3 text-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-ui text-sm font-semibold">
              Suggested version: {detail.recommended.label}
            </p>
            {answerFor(recommendedCandidate) && (
              <EligibilityDot
                answer={answerFor(recommendedCandidate)!}
                where={where}
                guessNote={CANDIDATE_GUESS}
              />
            )}
            {(recommendedPreflight?.fit ?? recommendedCandidate.fit) && (
              <FitBadge
                fit={(recommendedPreflight?.fit ?? recommendedCandidate.fit)!}
                compact
                withContext
              />
            )}
          </div>
          <p className="mt-1">{detail.recommended.reason}</p>
          {detail.recommended.lowQualityWarning && (
            <p className="mt-1 font-semibold">{detail.recommended.lowQualityWarning}</p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {downloadAction(recommendedCandidate, "repo-recommended-download")}
            <button
              type="button"
              onClick={() => void preflight(recommendedCandidate)}
              disabled={busy !== null || !!recommendedPreflight}
              className={smallButton}
              data-testid="repo-recommended-check"
              title="Reads this file's metadata over the network (about 11 MB) so the verdict uses the model's real shape, not an estimate from its size."
            >
              {recommendedPreflight
                ? "exact fit checked"
                : busy === recommendedCandidate.label
                  ? "checking…"
                  : "check exact fit"}
            </button>
          </div>
        </section>
      )}

      {nothingRuns && (
        <p
          data-testid="repo-nothing-runs"
          className="status-error rounded-[var(--radius)] border px-4 py-3 text-sm"
        >
          <span className="font-ui font-semibold">Can not work on {where}.</span> No engine that can
          run there loads any version of this. Each version&rsquo;s dot below says why.
        </p>
      )}

      {projectors.length > 0 && (
        <VisionPairing
          projectors={projectors}
          chosen={projector}
          onChoose={setProjector}
          enabled={withVision}
          onEnabled={setWithVision}
        />
      )}

      {draftGroups.map(({ kind, files }) => (
        <DraftPairing
          key={kind}
          kind={kind}
          files={files}
          chosen={chosenDraft(kind, files)?.path ?? null}
          onChoose={(path) => setDraft((current) => ({ ...current, [kind]: path }))}
          enabled={withDraft[kind] ?? false}
          onEnabled={(enabled) => setWithDraft((current) => ({ ...current, [kind]: enabled }))}
          owned={detail.candidates.filter((c) => c.alreadyOwned?.root && c.alreadyOwned.folder)}
          busy={busy !== null}
          onFetchBeside={(candidate) => {
            const file = chosenDraft(kind, files);
            if (file) void downloadDraftBeside(candidate, file.path);
          }}
        />
      ))}

      {actionError && (
        <p className="status-error rounded-[var(--radius)] border px-3 py-2 text-sm" role="alert">
          {actionError}
        </p>
      )}

      <h3 className="font-ui text-sm font-semibold" data-testid="all-versions">
        All versions
      </h3>

      {detail.candidates.length === 0 ? (
        <p
          data-testid="no-candidates"
          className="rounded-[var(--radius)] border border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--muted)]"
        >
          Nothing here can be launched as a model: it may hold only documentation or formats this
          install does not serve. Other files are listed below.
        </p>
      ) : (
        <CandidateTable
          candidates={detail.candidates}
          contextLength={contextLength}
          recommended={recommendedCandidate?.label ?? null}
          preflights={preflights}
          busy={busy}
          downloadTitle={
            withVision && projectorFile
              ? `The chosen vision part (${formatBytes(projectorFile.sizeBytes)}) is fetched with it`
              : undefined
          }
          onPreflight={preflight}
          renderDownload={downloadAction}
          answerFor={answerFor}
          listedBy={listedBy}
          highlight={entry?.source.file ?? null}
          where={where}
        />
      )}

      {(detail.otherFiles ?? []).length > 0 && <OtherFiles files={detail.otherFiles ?? []} />}

      <QuantReference />

      <ModelCard repo={repo} source={source} />
    </div>
  );
}
