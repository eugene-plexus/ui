"use client";

import Link from "next/link";

import { engineName as engineLabel } from "@/lib/issues";
import { formatBytesShort } from "@/lib/tasks";
import type { LibraryModel, ModelProfile, PreparedDetail } from "@/lib/types";

/** A fact a prepared model may lack, as the page names it. */
const PREPARED_FACT_WORDS: Record<string, string> = {
  architecture: "architecture",
  contextLength: "context",
  diskBytes: "on disk",
  files: "its files",
  source: "made from",
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-[color:var(--muted)]">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** What a prepared model's provenance file says (LS3), and since LS7 what
 * the Library knows of it and what it cannot say, with why. */
function PreparedFacts({ model, prepared }: { model: LibraryModel; prepared: PreparedDetail }) {
  const source = prepared.source;
  const repo = source?.repoId ? [source.repoId, source.file].filter(Boolean).join(" · ") : null;
  const shared = (prepared.files ?? []).filter((f) => f.shared);
  return (
    <>
      <Row label="prepared for">{engineLabel(prepared.engine)}</Row>
      {prepared.mode && (
        <Row label="runs with">
          {prepared.mode}
          <span className="ml-2 text-[color:var(--muted)]">on the machine that prepared it</span>
        </Row>
      )}
      {shared.length > 0 && (
        <Row label="shared files">
          {shared.length} file{shared.length === 1 ? "" : "s"} its engine&rsquo;s other models in
          this folder use too (
          {formatBytesShort(shared.reduce((sum, f) => sum + (f.sizeBytes ?? 0), 0))})
        </Row>
      )}
      {(prepared.missing ?? [])
        .filter((m) => m.fact !== "source")
        .map((m) => (
          <Row key={m.fact} label={PREPARED_FACT_WORDS[m.fact] ?? m.fact}>
            <span data-testid={`prepared-missing-${m.fact}`} className="text-[color:var(--muted)]">
              not known: {m.reason}
            </span>
          </Row>
        ))}
      <Row label="entry file">
        <span className="font-mono text-[0.625rem] break-all">
          {prepared.entryPath ?? prepared.entry}
        </span>
        {prepared.entryFound === false && (
          <span className="ml-2 text-[color:var(--muted)]">
            not on the Library&rsquo;s machine; the machine that runs it checks it when it starts
          </span>
        )}
      </Row>
      <Row label="made by">
        {prepared.recipe
          ? `${prepared.recipe}${prepared.recipeVersion ? ` ${prepared.recipeVersion}` : ""}`
          : "prepared outside Eugene"}
      </Row>
      <Row label="made from">
        {prepared.sourceModelId ? (
          <Link
            href={`/library?model=${encodeURIComponent(prepared.sourceModelId)}`}
            className="underline"
          >
            {source?.path ?? prepared.sourceModelId}
          </Link>
        ) : (
          (repo ??
          source?.path ??
          `not known: ${prepared.missing?.find((m) => m.fact === "source")?.reason ?? "it names none"}`)
        )}
      </Row>
      <Row label="provenance">
        <span className="text-[color:var(--muted)]">
          {model.name}.eugene-prepared.json; delete it to remove the model from the Library. The
          engine&rsquo;s files are not touched.
        </span>
      </Row>
    </>
  );
}

/**
 * The facts worth showing about one model.
 *
 * Declarative rows rather than a built-up array: conditional `<Row>`
 * elements read as what they are, and JSX pushed into an array is a
 * shape React tooling has to be told is safe.
 */
export function Facts({
  model,
  profiles,
}: {
  model: LibraryModel;
  profiles: ModelProfile[] | null | undefined;
}) {
  const caps = model.capabilities;
  const capabilityList = caps
    ? [
        caps.chat && "chat",
        caps.embedding && "search model",
        caps.rerank && "result sorter",
        caps.vision && "vision",
        caps.chatTemplate && "chat template",
      ].filter(Boolean)
    : [];
  const sampling = model.gguf?.recommendedSampling ?? model.safetensors?.recommendedSampling;
  const samplingParts = sampling
    ? [
        sampling.temperature != null && `temperature ${sampling.temperature}`,
        sampling.topP != null && `top-p ${sampling.topP}`,
        sampling.topK != null && `top-k ${sampling.topK}`,
        sampling.minP != null && `min-p ${sampling.minP}`,
      ].filter(Boolean)
    : [];

  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[130px_minmax(0,1fr)]">
      <Row label="format">
        <span className="font-mono">{model.format}</span>
      </Row>

      {model.architecture && <Row label="architecture">{model.architecture}</Row>}

      {model.prepared && <PreparedFacts model={model} prepared={model.prepared} />}

      {model.gguf?.quantization && (
        <Row label="quantization">
          <span className="font-mono">{model.gguf.quantization}</span>
          {model.gguf.fileType != null && (
            <span className="ml-2 text-[color:var(--muted)]">file_type {model.gguf.fileType}</span>
          )}
          {/* Both labels reported, neither silently preferred: a
              requantized file keeps its old name more often than a
              metadata field is wrong, but not always. */}
          {model.gguf.quantizationDisagrees && (
            <span className="status-warn ml-2 px-1">metadata and filename disagree</span>
          )}
        </Row>
      )}

      {model.safetensors?.dtype && (
        <Row label="dtype">
          <span className="font-mono">{model.safetensors.dtype}</span>
        </Row>
      )}

      {model.contextLength != null && (
        <Row label="context">
          {model.contextLength.toLocaleString()}
          {/* The model's trained context, not what an engine will serve
              — that depends on the launch flags and is reported on the
              runtime. Showing only one of the two tells a comfortable
              lie. A prepared model's is the one it was prepared for. */}
          {model.format === "prepared" ? (
            <span className="ml-2 text-[color:var(--muted)]">
              as prepared; preparing it again changes it
            </span>
          ) : (
            <span
              className="ml-2 text-[color:var(--muted)]"
              title="The runtime's contextSize sets the context used when serving."
            >
              as trained; your launch settings decide
            </span>
          )}
        </Row>
      )}

      {model.parameters != null ? (
        <Row label="parameters">{model.parameters.toLocaleString()}</Row>
      ) : (
        model.sizeLabel && (
          <Row label="size label">
            {model.sizeLabel}
            <span className="ml-2 text-[color:var(--muted)]">
              author-supplied; GGUF carries no exact count
            </span>
          </Row>
        )
      )}

      {model.sizeBytes != null && (
        <Row label="on disk">
          <span title={`${model.sizeBytes.toLocaleString()} bytes`}>
            {formatBytesShort(model.sizeBytes)}
          </span>{" "}
          across {model.fileCount ?? 1} file
          {(model.fileCount ?? 1) === 1 ? "" : "s"}
          {model.format === "prepared" && (
            <span className="ml-2 text-[color:var(--muted)]">
              its own files; the model it was made from is counted there
            </span>
          )}
        </Row>
      )}

      {model.gguf?.shardCount != null && model.gguf.shardCount > 1 && (
        <Row label="shards">{model.gguf.shardCount} (launched from the first)</Row>
      )}

      {model.gguf?.projectorPath && (
        <Row label="projector">
          <span className="font-mono text-[0.625rem] break-all">{model.gguf.projectorPath}</span>
        </Row>
      )}

      {model.gguf?.speculation?.mtpHead && <Row label="drafting">its own MTP prediction head</Row>}
      {(model.gguf?.speculation?.draftFiles ?? []).map((file) => (
        <Row key={file.path} label={file.kind === "mtp" ? "MTP head" : "draft model"}>
          <span className="font-mono text-[0.625rem] break-all">{file.path}</span>
        </Row>
      ))}

      {model.safetensors?.repoId && (
        <Row label="repo">
          {model.safetensors.repoId}
          {model.safetensors.revision && (
            <span className="ml-2 font-mono text-[color:var(--muted)]">
              {model.safetensors.revision.slice(0, 12)}
            </span>
          )}
        </Row>
      )}

      {capabilityList.length > 0 && <Row label="capabilities">{capabilityList.join(", ")}</Row>}

      {samplingParts.length > 0 && (
        <Row label="sampling">
          <span data-testid="author-sampling">
            {samplingParts.join(", ")} · the model author&apos;s ·{" "}
            {profiles === undefined
              ? "checking the default profile"
              : profiles === null
                ? "default profile unavailable; use cannot be confirmed"
                : profiles.find((profile) => profile.default)?.authorSampling === false
                  ? "not used: the default profile turns it off"
                  : "used when a request and the default profile set none"}
          </span>
        </Row>
      )}
    </dl>
  );
}
