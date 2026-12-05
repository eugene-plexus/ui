"use client";

import Link from "next/link";
import { Suspense } from "react";

import { AppShell } from "@/components/AppShell";
import { labelOf } from "@/lib/nodeLabels";

import { NodeSection } from "./NodeSection";
import { buttonClass } from "./shared";
import { useInferenceState } from "./useInferenceState";

/**
 * Inference — everything the gateway can route to, wherever it runs and
 * whoever runs it.
 *
 * This replaced the Runtimes page on 2026-09-12, on the operator's
 * report from the first two-machine install. "Runtime" is this project's
 * word for an engine process it supervises. The operator's question is
 * *what is serving*, and that set includes backends nobody here
 * supervises — an Ollama on the worker, a cloud CLI — and runtimes on
 * other nodes, none of which the old page could show: it read the local
 * agent alone, so on a worker it said no engines were installed and no
 * runtimes existed, while the only model in the install was being served
 * from that very machine through a driver the page had no row for.
 *
 * The gateway never made that distinction. It routes to *drivers*, and a
 * driver fronting Ollama is as routable as a companion driver fronting a
 * llama.cpp process. Only the UI had a category for one and not the
 * other. So this screen's rows are the gateway's drivers, joined to the
 * install's runtimes where a driver follows one, grouped by the node the
 * control root places each on.
 *
 * **Four sources, every one of them soft.** The gateway's drivers and
 * routing views, the control root's placement of components and its
 * union of runtimes. A sealed root, a gateway in safe mode or an
 * unreachable node each remove a column's worth of information and are
 * named at the top, rather than taking the screen down: the page an
 * operator opens when something is wrong must not be the page that
 * fails because something is wrong.
 *
 * **The control root line.** Where the gateway's node list came from —
 * its own agent, the `controlUrl` setting, or nowhere — and whether the
 * root answered on the last refresh. Until 2026-09-13 nothing set that
 * field, so a two-machine install came up with its worker enrolled,
 * reachable and invisible to routing while every surface said "fine";
 * and a root sealed after a container restart left this screen empty
 * with nothing saying why. The gateway reports both now, on
 * `RoutingTableView.control_root`, and this is the screen an operator
 * has open when it matters.
 *
 * **Acting on a runtime on another node** goes through that node's
 * agent — the `node:<name>` proxy target — because start, stop and
 * restart are per-agent by nature and the control root forwards only
 * declarations, by design. The operator's own token is accepted at every
 * agent in the install, which is what makes this a console rather than
 * a privilege.
 */

export default function InferencePage() {
  // `useSearchParams` suspends during prerender, so the boundary is
  // required rather than decorative.
  return (
    <Suspense fallback={null}>
      <InferencePageInner />
    </Suspense>
  );
}

function InferencePageInner() {
  const {
    picker,
    localName,
    contexts,
    scope,
    sources,
    now,
    gaps,
    actionError,
    setActionError,
    busy,
    rows,
    details,
    controlRoot,
    byNode,
    nodeOrder,
    remove,
    setAutoStart,
    act,
  } = useInferenceState();

  return (
    <AppShell
      controls={
        <>
          <span className="font-ui text-sm text-[color:var(--muted)]">
            {rows.length === 0
              ? "nothing serving"
              : `${rows.length} backend${rows.length === 1 ? "" : "s"} across ${nodeOrder.length} machine${nodeOrder.length === 1 ? "" : "s"}`}
          </span>
          {/* These two stay here and are not replaced by the navigation's
            Library and Config links. They are actions on this screen —
            each carries a sentence saying what it does to the install —
            where the nav says only where a screen lives. */}
          <Link
            href="/library"
            className={buttonClass}
            title="Pick a model you own, choose the machine, and launch it. The gateway routes to it when the engine is ready."
          >
            Launch a model
          </Link>
          <Link
            href="/backends/add"
            className={buttonClass}
            title="Connect something you already run: Ollama, LM Studio, an OpenAI-compatible server or a cloud CLI. A short form asks what it needs."
          >
            Add an external backend
          </Link>
        </>
      }
    >
      <main className="flex min-h-0 flex-1 flex-col">
        {controlRoot?.tone === "warn" && (
          <div
            className={
              controlRoot.tone === "warn"
                ? "status-warn border-b px-4 py-2 text-sm"
                : "border-b border-[color:var(--border)] px-4 py-1.5 text-[0.6875rem] text-[color:var(--muted)]"
            }
            title={controlRoot.detail ?? undefined}
            data-testid="control-root"
          >
            {controlRoot.text}
          </div>
        )}
        {gaps.length > 0 && (
          <div className="status-warn border-b px-4 py-2 text-sm">
            <span className="font-semibold">Partial view.</span>{" "}
            {gaps.map((g, i) => (
              <span key={g}>
                {i > 0 ? " · " : ""}
                {g}
              </span>
            ))}
          </div>
        )}
        {actionError && (
          <div
            className="status-error flex items-start gap-3 border-b px-4 py-2 text-sm"
            role="alert"
          >
            <span className="flex-1">{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="font-ui shrink-0 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-5 overflow-y-auto p-4 lg:p-6">
          {scope && (
            <p className="text-sm text-[color:var(--muted)]" data-testid="inference-scope">
              {scope.driver && sources !== null && !rows.some((r) => r.driver === scope.driver)
                ? `Nothing named ${scope.driver}${scope.node ? ` on ${labelOf(scope.node)}` : ""} is listed; showing ${labelOf(scope.node) ?? "everything"}.`
                : scope.driver
                  ? `Showing ${scope.driver}${scope.node ? ` on ${labelOf(scope.node)}` : ""}.`
                  : `Showing ${labelOf(scope.node ?? localName) ?? "this machine"} only.`}{" "}
              <Link href="/inference?sel=backends" className="underline">
                Show everything
              </Link>
            </p>
          )}
          {sources === null ? (
            <p className="text-sm text-[color:var(--muted)]">Loading…</p>
          ) : rows.length === 0 && picker.loaded ? (
            <EmptyState />
          ) : null}

          {nodeOrder.map((name) => (
            <NodeSection
              key={name ?? "__local"}
              name={name}
              node={picker.nodes.find((n) => n.name === name) ?? null}
              localName={localName}
              rows={byNode.get(name) ?? []}
              detail={details.get(name) ?? null}
              now={now}
              busy={busy}
              onAct={act}
              onAutoStart={setAutoStart}
              onRemove={remove}
              contexts={contexts}
              marked={scope?.driver ?? null}
            />
          ))}
          {controlRoot?.tone === "muted" && (
            <details className="text-xs text-[color:var(--muted)]">
              <summary className="cursor-pointer">Connection details</summary>
              <p
                className="mt-2 [overflow-wrap:anywhere]"
                data-testid="control-root"
                title={controlRoot.detail ?? undefined}
              >
                {controlRoot.text}
              </p>
            </details>
          )}
        </div>
      </main>
    </AppShell>
  );
}

function EmptyState() {
  return (
    <div
      data-testid="inference-empty"
      className="max-w-2xl space-y-3 text-sm text-[color:var(--muted)]"
    >
      <p className="font-ui text-sm font-semibold text-[color:var(--foreground)]">
        Nothing is serving yet.
      </p>
      {/* The directions say where the buttons go. This used to send an
          external backend to "the Config page" beside a button that opens
          /backends/add. */}
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <Link href="/library" className="underline">
            Launch a model
          </Link>{" "}
          you own from the Library. Pick the machine, and it serves once it is ready.
        </li>
        <li>
          <Link href="/backends/add" className="underline">
            Add an external backend
          </Link>{" "}
          you already run, such as Ollama, an OpenAI-compatible server or a cloud CLI.
        </li>
      </ul>
    </div>
  );
}
