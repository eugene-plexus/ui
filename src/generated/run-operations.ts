export interface paths {
    "/v1/run-operations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Operations */
        get: operations["list_operations_v1_run_operations_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/assigned": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Assigned */
        get: operations["assigned_v1_run_operations_assigned_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Operation */
        get: operations["get_operation_v1_run_operations__id__get"];
        /** Submit */
        put: operations["submit_v1_run_operations__id__put"];
        post?: never;
        /** Dismiss */
        delete: operations["dismiss_v1_run_operations__id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/{id}/answer": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Answer */
        post: operations["answer_v1_run_operations__id__answer_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/{id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cancel */
        post: operations["cancel_v1_run_operations__id__cancel_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/{id}/claim": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Claim */
        post: operations["claim_v1_run_operations__id__claim_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/{id}/checkpoint": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Checkpoint */
        post: operations["checkpoint_v1_run_operations__id__checkpoint_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/{id}/profile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Profile */
        post: operations["profile_v1_run_operations__id__profile_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/{id}/prepared": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Prepared Model
         * @description The node prepared the model (LS5): list it and go on with it.
         */
        post: operations["prepared_model_v1_run_operations__id__prepared_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/{id}/files/state": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Prepared File State
         * @description What the library holds of one file of the preparation: whole (its
         *     size and SHA-256), and what has arrived of a send not complete.
         */
        post: operations["prepared_file_state_v1_run_operations__id__files_state_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/{id}/files": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Prepared File Chunk
         * @description One chunk of a file of the preparation, at `offset`: what has arrived
         *     so far, or 0 to start the file again (B104).
         */
        put: operations["prepared_file_chunk_v1_run_operations__id__files_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/run-operations/{id}/files/complete": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Prepared File Complete
         * @description Every byte is sent: checked against the size and SHA-256 the node
         *     states, then under its own name. Again for a file in place: no change.
         */
        post: operations["prepared_file_complete_v1_run_operations__id__files_complete_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /**
         * AdapterEntry
         * @description One LoRA adapter a language model's runtime holds beside its base
         *     (row 61). Unlike an image model's LoRA stack (`LoraStackEntry`),
         *     an adapter is not applied to every request: the engine loads it
         *     and applies it only to a request for `<model alias>:<name>`. A
         *     request for the model's own alias gets the base model alone. The
         *     same shape on a profile (`ModelProfileSpec.adapters`) and a
         *     runtime (`RuntimeSpec.adapters`), so composing one into the other
         *     is a copy.
         */
        AdapterEntry: {
            /**
             * Name
             * @description What a client adds to the model's alias to ask for this
             *     adapter: `<alias>:<name>` on `GET /v1/models`. Unique within
             *     one profile or runtime. No `:` or `/`, so the joined id reads
             *     one way.
             */
            name: string;
            /**
             * Path
             * @description The adapter, as the library spells it (`LibraryModel.path` of
             *     an item whose `kind` is `lora` and whose `lora.task` is
             *     `text`): a GGUF adapter file for llama.cpp, an adapter folder
             *     (`adapter_config.json`) for vLLM. A node resolves it to its
             *     own spelling at every spawn.
             */
            path: string;
            /**
             * Rank
             * @description The adapter's rank, as the library read it
             *     (`LoraDetail.rank`). vLLM must be told the largest rank it
             *     will load (`--max-lora-rank`); llama.cpp reads it from the
             *     file and ignores this.
             */
            rank?: number | null;
        };
        /** Answer */
        Answer: {
            /**
             * Answer
             * @enum {string}
             */
            answer: "install" | "skip";
        };
        /**
         * ChatTemplateFallback
         * @description A reviewed template Eugene can supply for this model family when
         *     its header confirms both the architecture and that it has no
         *     embedded chat template. Absent when that evidence is unknown,
         *     when the file embeds a template, or when Eugene has no reviewed
         *     fallback for this variant. A filename or a catalogue name alone
         *     is not evidence.
         *
         *     This is availability, not the template in effect. The model page
         *     can say "This model ships no chat template; Eugene supplies
         *     DeepSeek V4's" and name the engines below, while keeping
         *     `ModelCapabilities.chatTemplate` false. The running agent reports
         *     the effective template separately as `Runtime.chatTemplate`.
         *
         *     Default precedence is an explicit operator override, then the
         *     file's embedded template, then this fallback on an engine listed
         *     below, then the engine's own behaviour. The override is exposed
         *     through the engine's GUI flag schema. Missing fallback information
         *     does not block a launch: engine eligibility is still decided by
         *     the existing eligibility API, and untested engines remain eligible
         *     under that API's rules.
         */
        ChatTemplateFallback: {
            /**
             * Id
             * @description Eugene's template identifier; distinct variants have distinct ids.
             */
            id: string;
            /**
             * Name
             * @description Human-readable template name for the model page.
             */
            name: string;
            /**
             * Engines
             * @description Engines whose Eugene adapters can apply this fallback. This
             *     is not a list of engines proved to load the model; consult
             *     eligibility for that. No engine is rejected because it is
             *     absent from this list.
             */
            engines: components["schemas"]["EngineKind"][];
            /**
             * Sourceurl
             * Format: uri
             * @description Published upstream format or template used for the review.
             */
            sourceUrl: string;
        };
        /** Checkpoint */
        Checkpoint: {
            /** Lease */
            lease: string;
            /** Step */
            step: string;
            /** Engine */
            engine?: string | null;
            /** Runtime */
            runtime?: string | null;
            /** Runtimestatus */
            runtimeStatus?: string | null;
            /** Install */
            install?: {
                [key: string]: unknown;
            } | null;
            preparation?: components["schemas"]["PreparationStatus"] | null;
            /** Error */
            error?: string | null;
            /** Failedstep */
            failedStep?: string | null;
            /** Loadingsince */
            loadingSince?: number | null;
        };
        /** ClaimedOperation */
        ClaimedOperation: {
            /** Id */
            id: string;
            /** Node */
            node: string | null;
            intent: components["schemas"]["Intent"];
            model: components["schemas"]["LibraryModel"] | null;
            /**
             * Step
             * @enum {string}
             */
            step: "downloading" | "checking" | "awaiting-install" | "installing" | "preparing" | "settings" | "launching" | "loading" | "ready" | "skipped" | "failed" | "cancelled";
            /** Engine */
            engine?: string | null;
            /** Runtime */
            runtime?: string | null;
            /** Runtimestatus */
            runtimeStatus?: string | null;
            download?: components["schemas"]["Download"] | null;
            /** Install */
            install?: {
                [key: string]: unknown;
            } | null;
            preparation?: components["schemas"]["PreparationStatus"] | null;
            /** @description The model a preparation started from; `model` is then the prepared one. */
            preparedFrom?: components["schemas"]["LibraryModel"] | null;
            profile?: components["schemas"]["ModelProfile"] | null;
            /** Error */
            error?: string | null;
            /** Failedstep */
            failedStep?: string | null;
            /** Answer */
            answer?: ("install" | "skip") | null;
            /** Startedat */
            startedAt: number;
            /** Finishedat */
            finishedAt?: number | null;
            /** Loadingsince */
            loadingSince?: number | null;
            /**
             * Dismissed
             * @default false
             */
            dismissed: boolean;
            /** Lease */
            lease: string;
            /** Leaseuntil */
            leaseUntil: number;
        };
        /**
         * ComponentDetail
         * @description A single-file part of an image model (row 67a), on an item whose
         *     `kind` is `component`.
         */
        ComponentDetail: {
            role: components["schemas"]["ComponentRole"];
            /**
             * Slot
             * @description The slot it most likely fills, from its tensors: `vae`, `tae`,
             *     `clip_l`, `clip_g`, `t5xxl`, `llm`. A guess the person can
             *     override by choosing it for another slot.
             */
            slot?: string | null;
            /**
             * Family
             * @description What its tensors show it belongs to, when they show it (`t5`, `clip_l`, `clip_g`, `sdxl`).
             */
            family?: string | null;
        };
        /**
         * ComponentRole
         * @description Which part of an image model a file is (row 67a), read off its
         *     tensors. `diffusion` is the denoising network (UNet or diffusion
         *     transformer), `vae` turns latents into pixels (a TAE too), and
         *     `text_encoder` reads the prompt.
         * @enum {string}
         */
        ComponentRole: "diffusion" | "vae" | "text_encoder";
        /**
         * Download
         * @description One transfer job over N files. Records persist after they finish;
         *     `DELETE` forgets one.
         */
        Download: {
            /** Id */
            id: string;
            state: components["schemas"]["DownloadState"];
            /** Repo */
            repo: string;
            /**
             * Source
             * @description The `hf_hub` source it fetches from (LS4). Absent on a record
             *     from before LS4, or when none was named: the first enabled
             *     `hf_hub` source.
             */
            source?: string | null;
            /** Revision */
            revision?: string | null;
            /**
             * Resolvedcommit
             * @description The commit this download is pinned to. A resume that finds
             *     upstream serving a different digest for the same path
             *     reports it here rather than appending new bytes to old ones.
             */
            resolvedCommit?: string | null;
            /** Root */
            root?: string | null;
            /**
             * Destinationdirectory
             * @description Absolute directory the files will land in, resolved **before
             *     the first byte moves** so the operator can see where their
             *     model is going while there is still time to change it.
             */
            destinationDirectory?: string | null;
            /** Files */
            files: components["schemas"]["DownloadFile"][];
            /** Bytestotal */
            bytesTotal?: number | null;
            /** Bytesdownloaded */
            bytesDownloaded?: number | null;
            /**
             * Bytespersecond
             * @description Recent rate, not an average over the whole job.
             */
            bytesPerSecond?: number | null;
            /** Etaseconds */
            etaSeconds?: number | null;
            /**
             * Attempts
             * @description How many times the transfer has been (re)started, including
             *     automatic retries. Visible because a 40 GB fetch over a
             *     domestic link will meet transient failures, and the
             *     difference between a flaky connection and a dead one is
             *     this number moving.
             */
            attempts?: number | null;
            /**
             * Modelid
             * @description The library entry this download became, filled in after the
             *     post-completion scan of the destination directory. This is
             *     what closes discovery → download → library → profile →
             *     launch without the UI polling for a model to appear.
             */
            modelId?: string | null;
            /** Startedat */
            startedAt?: string | null;
            /** Finishedat */
            finishedAt?: string | null;
            /** Error */
            error?: string | null;
            /**
             * Errorcode
             * @description Upstream's own error code when it gave one — `GatedRepo` is
             *     the one that will actually happen, and it means "accept the
             *     licence on the model page" rather than anything the operator
             *     can fix here. Carried through so the UI can say that instead
             *     of surfacing a bare 401.
             */
            errorCode?: string | null;
            /**
             * Restartedfromzero
             * @description True when a resume found the remote file had changed and
             *     discarded the partial. Surfaced rather than silent: the
             *     operator is about to re-spend bandwidth they already spent,
             *     and the reason is that upstream requantized under the same
             *     filename.
             */
            restartedFromZero?: boolean | null;
            /**
             * Message
             * @description What the current phase is doing, for the progress dialog.
             */
            message?: string | null;
            /**
             * @description `DownloadSpec.profile`, kept until the model is in the Library
             *     and the profile is saved (row 67a-2).
             */
            profile?: components["schemas"]["ModelProfileSpec"] | null;
        };
        /** DownloadFile */
        DownloadFile: {
            /**
             * Path
             * @description Repo-relative source path.
             */
            path: string;
            /**
             * Destinationpath
             * @description Absolute path this file will occupy when it is done. While
             *     it is in flight the bytes live at this path plus `.part`.
             */
            destinationPath: string;
            /** Sizebytes */
            sizeBytes?: number | null;
            /** Bytesdownloaded */
            bytesDownloaded?: number | null;
            state: components["schemas"]["DownloadState"];
            /**
             * Sha256
             * @description Expected content digest, when upstream published one.
             */
            sha256?: string | null;
            /**
             * Verified
             * @description Whether the finished file matched its digest. Verification
             *     happens **before** the `.part` is renamed into place, so a
             *     file that exists at `destinationPath` was verified — and one
             *     that failed stays a `.part` with the record in `failed`,
             *     never silently retried into the same bytes.
             */
            verified?: boolean | null;
            role?: components["schemas"]["ModelFileRole"] | null;
            /** Error */
            error?: string | null;
        };
        /**
         * DownloadSpec
         * @description What to fetch and where to put it. The file list is explicit
         *     rather than inferred from the repo: "download the model" has to
         *     mean something exact by the time it reaches the transfer loop,
         *     and the catalogue detail response has already grouped the repo
         *     into candidates whose `files` can be passed straight through.
         */
        DownloadSpec: {
            /**
             * Repo
             * @description Upstream repo id.
             */
            repo: string;
            /**
             * Source
             * @description The `hf_hub` source to fetch from (`CatalogueSource.id`, a
             *     search result's `hubSource`, LS4). Absent: the first enabled
             *     `hf_hub` source. Kept on the record, so a resume asks the same
             *     hub with the same token.
             */
            source?: string | null;
            /**
             * Revision
             * @description Resolved to a commit at start and pinned for the life of
             *     the download, so a resume days later fetches the same bytes
             *     it began with.
             * @default main
             */
            revision: string | null;
            /**
             * Files
             * @description Repo-relative paths. Every shard of a split candidate, the
             *     projector if the operator wants vision, and for safetensors
             *     the sidecars as well as the weights. Take these from
             *     `CatalogueCandidate.files`, `CatalogueModel.projectors` and
             *     `CatalogueModel.draftFiles`.
             */
            files: string[];
            /**
             * Root
             * @description Which configured model root to write under. Must be one of
             *     them — this component will not write outside the
             *     directories the operator nominated. Defaults to the first,
             *     which is what the `path_list` config type has promised
             *     since M2.
             */
            root?: string | null;
            /**
             * Subdirectory
             * @description Relative destination under `root`, overriding the configured
             *     layout. Path traversal is rejected; the result must stay
             *     inside the root.
             */
            subdirectory?: string | null;
            /**
             * Filename
             * @description Override the written name of the **single-file** case. Rarely
             *     wanted: the upstream name is what the operator recognises,
             *     what the library will call it, and what
             *     `Runtime.modelAlias` defaults to — plainly-named files are
             *     the point. Rejected when `files` holds more than one entry,
             *     because renaming one shard of a set breaks the set.
             */
            filename?: string | null;
            /**
             * Keepfolders
             * @description Write each file at its repo path under the destination
             *     (`unet/diffusion_pytorch_model.safetensors`), not by its name
             *     alone (row 67a-2). For a folder layout whose parts share names
             *     (a diffusers folder: a `config.json` in every subfolder), which
             *     `CatalogueCandidate.keepFolders` says. Off, two files with one
             *     name are refused before a byte moves, naming both.
             * @default false
             */
            keepFolders: boolean | null;
            /**
             * @description A profile to save for the model this download becomes, once it
             *     is in the Library (row 67a-2): how an image model gets a part
             *     the Library already holds in another folder
             *     (`CatalogueCompanionPlan.downloads`). Saved with the same checks
             *     as `POST /v1/models/{id}/profiles`; a profile of that name
             *     already on the model is kept unchanged. A failure to save it is
             *     the download's `message`, never a failed download.
             */
            profile?: components["schemas"]["ModelProfileSpec"] | null;
        };
        /**
         * DownloadState
         * @description Named phases rather than a percentage, following M1's engine
         *     install for the same reason: the phases fail differently and the
         *     operator needs to know which one they are in. A stall in
         *     `downloading` is the network, a stall in `verifying` is the
         *     disk, and `verifying` *failing* is the one that means the bytes
         *     are wrong.
         *
         *     * `queued` — accepted, waiting on `maxConcurrentDownloads`.
         *     * `resolving` — asking upstream for the commit, sizes and
         *       digests. Where a gated repo's 401 surfaces.
         *     * `paused` — operator-stopped; the `.part` is kept and shows up
         *       in the next scan as `incomplete_download`.
         *     * `cancelled` — operator-abandoned; the `.part` is removed.
         *     * `failed` — the retry budget is spent. `resume` runs the same
         *       loop again.
         * @enum {string}
         */
        DownloadState: "queued" | "resolving" | "downloading" | "verifying" | "done" | "failed" | "paused" | "cancelled";
        /** DraftFile */
        DraftFile: {
            /**
             * Path
             * @description Absolute path, in the same folder as the model.
             */
            path: string;
            kind: components["schemas"]["DraftKind"];
            /** Sizebytes */
            sizeBytes?: number | null;
        };
        /**
         * DraftKind
         * @description How llama.cpp drafts with a companion file, read from the file
         *     itself:
         *
         *     * `mtp` — a separate MTP head: the `nextn` tensors of the last
         *       block and no first block (`--spec-type draft-mtp`).
         *     * `simple` — a whole small model named as a draft (`draft-*.gguf`)
         *       (`--spec-type draft-simple`).
         *     * `dflash` — a DFlash drafter (`--spec-type draft-dflash`).
         *     * `dspark` — a DSpark drafter (`--spec-type draft-dspark`).
         *     * `eagle3` — an EAGLE3 drafter (`--spec-type draft-eagle3`).
         *
         *     DFlash, DSpark and EAGLE3 are bound to a target model by their
         *     header: `general.architecture`, `<arch>.target_layers` and
         *     `<arch>.target_hidden_size`. DSpark uses the `dflash` architecture
         *     with a `markov_w1.weight` tensor.
         * @enum {string}
         */
        DraftKind: "mtp" | "simple" | "dflash" | "dspark" | "eagle3";
        /**
         * EngineKind
         * @description Which engine adapter constructs the argv and interprets
         *     readiness. Deliberately a closed enum rather than a free string:
         *     an engine is supported exactly when an adapter exists for it,
         *     and without an adapter there is nothing that knows how to start
         *     it or tell when it is ready.
         *
         *     `strata` is experimental. It launches Strata's Python HTTP
         *     server and native engine together, and loads a model Strata
         *     prepared (`ModelFormat` `prepared`): `RuntimeSpec.modelPath`
         *     names that model's provenance file (`PreparedProvenance`), whose
         *     `entry` is Strata's own JSON configuration. A runtime declared
         *     before LS3 may name the JSON configuration itself; that still
         *     launches. It does not accept an arbitrary GGUF, and does not yet
         *     prepare one itself (LS5).
         *
         *     `kev` drives upstream `python -m kev.serve` and loads Kev
         *     decision checkpoints (`kev_checkpoint` format) — a decision
         *     model, not a chat model: its server speaks the System One
         *     protocol and its companion driver serves `POST /v1/decide`,
         *     never completions. Like vLLM it loads the model *before*
         *     binding its port (read off `kev/serve.py` at the pinned commit
         *     and observed live 2026-09-22), so alive-and-refusing is
         *     `loading`; unlike every other engine it handles one request at
         *     a time, which its driver advertises as a concurrency limit.
         *     Its bind is hardcoded to loopback upstream, which is the
         *     posture Eugene wants: the gateway is the authenticated front
         *     door.
         *
         *     `sd_cpp` ("stable-diffusion.cpp", row 67a) drives upstream
         *     `sd-server` and loads image models: a GGUF or a single-file
         *     safetensors whose task is `image_generation`, with its companion
         *     files (VAE, text encoders) named one by one on the command line
         *     (`RuntimeSpec.slots`) and LoRAs applied per request
         *     (`RuntimeSpec.loras`). Like vLLM it loads before it binds its
         *     port, so alive-and-refusing is `loading`. It runs one generation
         *     at a time. Eugene never points it at a Library folder to scan
         *     (`--model-dir`) and never lets it download (`--autodl`): the
         *     Library is the home of every model file.
         *
         *     `llama_cpp` drives upstream `llama-server` and loads GGUF.
         *     `vllm` drives upstream `vllm serve` and loads safetensors.
         *     `mlx` drives upstream `mlx_lm.server` and loads MLX-format
         *     safetensors, on Apple silicon only; not experimental since its
         *     run on GitHub's macOS runners (A4, 2026-09-30). We never ship an engine — every
         *     one of them is an upstream project we wrap and track.
         *
         *     They differ in far more than argv, and that is why readiness
         *     is per-adapter rather than one shared TCP check:
         *     `llama-server` answers `/health` while it loads and reports that
         *     it is loading, whereas vLLM binds its port *before* loading the
         *     model and refuses connections until the model is in memory — so
         *     for minutes it is indistinguishable, over the network alone,
         *     from a process that died. `mlx_lm.server` is a third mechanism
         *     again and the most awkward: it serves HTTP immediately, and at
         *     the pinned release its `/health` answers a hardcoded
         *     `{"status": "ok"}` while the model is still loading on another
         *     thread, so **no read-only probe can tell loading from ready**.
         *     Its adapter proves residency by asking for one token, once per
         *     process, and only then treats the health endpoint as evidence.
         *     (Upstream `main` has since taught `/health` to answer 503
         *     `unavailable` while loading; the adapter reads that as loading
         *     too, so a future pin gets the cheap probe for free.) They
         *     differ in acquisition too: a llama.cpp build is fetched and
         *     verified by us, while vLLM and mlx-lm are Python packages the
         *     operator installs themselves. See `EngineAcquisition.policy`.
         *
         *     Lives here rather than on the agent because two components
         *     reference it: the agent's engines and runtimes, and a
         *     library `ModelProfile`, which names the engine its launch flags
         *     are written for.
         * @enum {string}
         */
        EngineKind: "llama_cpp" | "vllm" | "mlx" | "kev" | "strata" | "sd_cpp";
        /**
         * GgufDetail
         * @description GGUF-specific metadata, read from the file's KV block. Present
         *     iff `format` is `gguf`.
         */
        GgufDetail: {
            /**
             * Quantization
             * @description Human-readable quant tier, e.g. `"Q4_K_M"`. The vocabulary
             *     the operator's question is actually phrased in — "Q3_K_S vs
             *     2Q_K_M? No one knows" — and M3's guidance hangs off it.
             */
            quantization?: string | null;
            /**
             * Filetype
             * @description Raw `general.file_type` enum value, reported alongside the
             *     label rather than instead of it. It **does** distinguish the
             *     K-quant mixtures (verified: 14 is `Q4_K_S`, 15 is `Q4_K_M`),
             *     so the label is machine-read rather than guessed from a
             *     filename.
             *
             *     Reported raw because the quant families churn — imatrix
             *     variants, MXFP4, whatever is next — and a reader will meet
             *     values it does not know. The rule for those is to surface
             *     the number and the filename-derived label, never to map an
             *     unrecognised value onto a plausible neighbour: guidance
             *     built on a guess is worse than no guidance.
             */
            fileType?: number | null;
            /**
             * Quantizationdisagrees
             * @description True when the label derived from `fileType` and the label in
             *     the filename are not the same. Both are then reported and
             *     neither is silently preferred, because either one can be the
             *     wrong one — a requantized file keeps its old name more often
             *     than a metadata field is wrong, but not always.
             */
            quantizationDisagrees?: boolean | null;
            /**
             * Ggufversion
             * @description GGUF container version (3 for everything current).
             */
            ggufVersion?: number | null;
            /**
             * Shardcount
             * @description Number of `…-0000N-of-0000M.gguf` parts. 1 for a plain file.
             *     Only the first is on the launch line; the rest are `shard`
             *     files.
             */
            shardCount?: number | null;
            /**
             * Vocabsize
             * @description Token count. Worth reporting for its own sake and because it
             *     explains the scan cost: the tokenizer lives in the KV block,
             *     so a 248k-token vocab means ~10.9 MB of metadata to walk
             *     past before the quant can be read.
             */
            vocabSize?: number | null;
            /**
             * Expertbytes
             * @description Bytes of mixture-of-experts expert tensors (names carrying
             *     `_exps`), summed from the tensor table that follows the KV
             *     block: names, shapes and offsets, never a weight. 0 for a
             *     dense model. Null when the table was not read (a scan from
             *     before 2026-09-30, or a header cut short).
             *
             *     The number that tells a MoE model from a dense one of the
             *     same size: on Qwen3-30B-A3B Q4_K_M it is 16.35 GiB of 17.28,
             *     and everything else is 0.93 GiB, so a small card holds all of
             *     that plus the cache and llama.cpp moves only experts to system
             *     memory (`docs/design/moe-aware-fit.md` §0).
             */
            expertBytes?: number | null;
            /**
             * Lazybytes
             * @description Bytes of tensors llama.cpp reads lazily from a host memory
             *     mapping in its default `LLAMA_LAZY_MODE_AUTO` mode rather than
             *     loading into graphics memory — `per_layer_token_embd.weight`
             *     when larger than 4 GiB (Qwen 4 PLE, Gemma 4 PLE, DeepSeek V4.1
             *     and HY-V4-Flash Engram tables; `src/llama-model-loader.cpp`
             *     `lazy_read::add`). 0 when the model has none. Null when the
             *     tensor table was not read.
             */
            lazyBytes?: number | null;
            /**
             * Projectorpath
             * @description Absolute path to the vision projector found beside this
             *     model, if any. Becomes `--mmproj` on the launch line.
             *     llama-server can also find it unaided, but it is reported
             *     because "this model can see" is a fact the browser should
             *     show and a profile should be able to override.
             */
            projectorPath?: string | null;
            speculation?: components["schemas"]["GgufSpeculation"] | null;
            chatTemplateFallback?: components["schemas"]["ChatTemplateFallback"] | null;
            recommendedSampling?: components["schemas"]["RecommendedSampling"] | null;
            /**
             * Metadata
             * @description Selected raw KV pairs, verbatim, minus the tokenizer arrays.
             *     An escape hatch for the long tail — architecture-prefixed
             *     keys grow with upstream, and a reader that only ever exposes
             *     the fields it was written to understand goes blind on every
             *     model newer than itself.
             */
            metadata?: {
                [key: string]: unknown;
            } | null;
        };
        /**
         * GgufSpeculation
         * @description What this model can draft with when it runs with speculative
         *     decoding (docs/design/speculative-decoding.md, SD1). Read from
         *     the tensor table, by llama.cpp's own rule (b11719,
         *     `common_speculative_types_from_gguf`): a file carries an MTP head
         *     when it has `blk.<block_count-1>.nextn.eh_proj.weight`.
         *
         *     Absent on an entry scanned before SD1, which a rescan fills in.
         */
        GgufSpeculation: {
            /**
             * Mtphead
             * @description The model carries its own multi-token prediction head in this
             *     file, beside every other block. Its profile can then draft
             *     with "Model's own prediction head" (`--spec-type draft-mtp`
             *     with no draft file), which runs on the main weights and costs
             *     only a small context.
             *
             *     `<arch>.nextn_predict_layers` is not enough on its own: a
             *     separate MTP file (ggml-org's `mtp-*.gguf`) declares it too,
             *     and holds only the last block.
             */
            mtpHead: boolean;
            /**
             * Draftfiles
             * @description Companion files in this model's folder that it can draft
             *     with (`--spec-draft-model`). Also listed in `files` with the
             *     role `draft`, and skipped as models with the reason `draft`.
             *     Empty when there are none.
             */
            draftFiles: components["schemas"]["DraftFile"][];
        };
        /** HTTPValidationError */
        HTTPValidationError: {
            /** Detail */
            detail?: components["schemas"]["ValidationError"][];
        };
        /**
         * ImageModelDetail
         * @description An image model's own facts (row 67a), read off its files. Present
         *     when `task` is `image_generation`.
         */
        ImageModelDetail: {
            layout: components["schemas"]["ImageModelLayout"];
            /**
             * Family
             * @description The family the file declares or its tensors show: a GGUF's
             *     `general.architecture` (`flux`, `sd3`, `qwen_image`, ...), or
             *     what the tensor names show for a safetensors (`sd1`, `sdxl`,
             *     `flux`, ...). Free-form, never checked against a list: an
             *     engine decides what it runs when it loads.
             */
            family?: string | null;
            /**
             * Slots
             * @description Every slot the model's files show, with its automatic file:
             *     the model's own weights first. A `checkpoint` lists `model`
             *     alone.
             */
            slots: components["schemas"]["ImageSlot"][];
            /**
             * Missing
             * @description The ids of required slots no file fills, so the console says
             *     what to add before a launch fails. Empty: nothing known to be
             *     missing.
             */
            missing?: string[] | null;
            /**
             * Enginenote
             * @description Why no engine here runs this layout, when that is known: a
             *     diffusers folder that stable-diffusion.cpp does not load as a
             *     folder.
             */
            engineNote?: string | null;
        };
        /**
         * ImageModelLayout
         * @description How an image model's files are laid out (row 67a), which decides how
         *     an engine is given them.
         *
         *     * `checkpoint` — one file that holds everything: the diffusion
         *       network, its VAE and its text encoders (a Stable Diffusion 1.x or
         *       SDXL checkpoint). Started with the file alone (slot `model`).
         *     * `diffusion` — the diffusion network alone (a FLUX, Z-Image or
         *       Qwen-Image transformer, or a UNet without its VAE and encoders).
         *       It needs companion files in other slots (`ImageModelDetail.slots`).
         *     * `diffusers` — a diffusers folder (`model_index.json` with one
         *       subfolder per part). One model, never one per subfolder.
         * @enum {string}
         */
        ImageModelLayout: "checkpoint" | "diffusion" | "diffusers";
        /**
         * ImageSlot
         * @description One part of an image model and the file that fills it by default
         *     (row 67a). The default needs no choice from the person; each slot
         *     is still theirs to change on a profile (`ModelProfileSpec.slots`).
         */
        ImageSlot: {
            /**
             * Id
             * @description The engine's slot id (`ImageSlotFiles` keys).
             */
            id: string;
            kind: components["schemas"]["ComponentRole"];
            /**
             * Required
             * @description The model cannot start without this slot filled. Known from the
             *     model's own files (a diffusion network alone always needs a VAE
             *     and at least one text encoder). Which text encoder an
             *     architecture needs is the engine's knowledge: when nothing says,
             *     the engine names what is missing when it loads.
             * @default false
             */
            required: boolean | null;
            /**
             * Path
             * @description The automatic file, as the library spells it. Absent when `source` is `bundled` or `none`.
             */
            path?: string | null;
            /**
             * Modelid
             * @description The library item this file is, when it is one (a text encoder that is also a chat model, a component).
             */
            modelId?: string | null;
            source: components["schemas"]["ImageSlotSource"];
            /**
             * Need
             * @description When the slot is empty and required: what to add, in words
             *     ("Add a VAE for this model"). A failure that names its cause.
             */
            need?: string | null;
        };
        /** ImageSlotFiles1 */
        ImageSlotFiles1: string;
        /**
         * ImageSlotSource
         * @description Where an image model's slot file came from (row 67a).
         *
         *     * `bundled` — inside the model's own file (a checkpoint's VAE).
         *     * `same_folder` — a companion file found beside the model, of the
         *       kind the slot takes. The automatic choice.
         *     * `profile` — the person chose it on a profile (shown on the
         *       profile, not here).
         *     * `none` — nothing found. `ImageSlot.need` says what to add.
         * @enum {string}
         */
        ImageSlotSource: "bundled" | "same_folder" | "profile" | "none";
        /** Intent */
        Intent: {
            /** Node */
            node?: string | null;
            /** Modelid */
            modelId?: string | null;
            download?: components["schemas"]["DownloadSpec"] | null;
            preparation?: components["schemas"]["PreparationIntent"] | null;
            /** @description The engine the person agreed, at the click, to install if the node lacks it (CX3). Checking that stops for this engine goes straight on to installing; any other engine still waits for an answer. */
            installEngine?: components["schemas"]["EngineKind"] | null;
        };
        /**
         * KevCheckpointDetail
         * @description Kev-checkpoint-specific metadata. Present iff `format` is
         *     `kev_checkpoint`. The point of recording it is
         *     reproducibility: a checkpoint is only half a runnable model —
         *     the loader downloads the named base separately — so an operator
         *     restoring a node offline needs to know exactly which base
         *     weights, at which revision, the launch will ask for. The
         *     adapter, decision head, tokenizer and calibration/provenance
         *     files are all in `files` with their roles; the license rides the
         *     checkpoint's own metadata on disk.
         */
        KevCheckpointDetail: {
            /**
             * Basemodel
             * @description The base weights the adapter applies to, as
             *     `adapter_config.json` names them (e.g.
             *     `Qwen/Qwen3.5-0.8B-Base`). The half of the model this
             *     directory does NOT contain.
             */
            baseModel?: string | null;
            /**
             * Repoid
             * @description HuggingFace repo this came from, when the layout says so.
             */
            repoId?: string | null;
            /**
             * Revision
             * @description Snapshot revision, when the checkpoint sits in a HF cache.
             */
            revision?: string | null;
        };
        /**
         * LibraryItemKind
         * @description What a library item is (row 67a). Absent: `model`, as every item
         *     was before.
         *
         *     * `model` — something an engine runs: `LibraryModel.task` says what
         *       it does.
         *     * `lora` — a LoRA (low-rank adapter): weights applied on top of a
         *       base model, never run alone (`LoraDetail`). An image model's
         *       LoRAs are applied from a profile's stack
         *       (`ModelProfileSpec.loras`). A language model's adapters (row 61)
         *       are this kind too, with `lora.task` `text`: a GGUF with
         *       `general.type` `adapter`, and a safetensors adapter folder
         *       (`adapter_config.json` and its weights, no base weights). They
         *       are held beside their base by a profile's `adapters`, and
         *       `lora.baseModelIds` names the Library models they apply to.
         *       The task decides which list offers a LoRA: a `text` one is never
         *       offered to an image model's stack, an `image_generation` one
         *       never to a language model's adapters.
         *     * `component` — one part of an image model that is not a model by
         *       itself: a single-file VAE or text encoder (`ComponentDetail`).
         *       It fills a slot of an image model (`ImageSlotFiles`). A text
         *       encoder that is also a language model (a Qwen 3 GGUF) stays a
         *       `model` and can fill a slot too.
         * @enum {string}
         */
        LibraryItemKind: "model" | "lora" | "component";
        /**
         * LibraryModel
         * @description One launchable model on this host.
         *
         *     The format-independent facts are here; exactly one of `gguf`,
         *     `safetensors`, `kev` or `prepared` carries the rest. That split is not tidiness — a
         *     quant tier is a GGUF concept and an exact parameter count is a
         *     safetensors one, and flattening both into one object would
         *     produce a schema half of whose fields are null for any given
         *     model.
         */
        LibraryModel: {
            /**
             * Id
             * @description Stable handle for this model: the first 16 hex characters of
             *     the SHA-256 of its normalized absolute path. Normalized
             *     means absolute, canonical separators, case-folded on
             *     Windows, and **symlinks left unresolved**.
             *
             *     Derived rather than random so it survives restarts, since
             *     profiles are keyed to it. **Opaque to callers** — the
             *     normalization rules are fiddly enough that a client deriving
             *     it independently would sooner or later compute a handle the
             *     server does not recognise and get an unexplained 404. Use
             *     `GET /v1/models?path=` instead.
             *
             *     Not content addressing: no byte of the model is read to
             *     produce it. Hashing 40 GB on every scan is not on the table,
             *     and a content-derived identity would change when nothing the
             *     operator did changed.
             */
            id: string;
            /**
             * Path
             * @description Absolute path, verbatim, in the operator's own layout — the
             *     model's real identity, reported in full because the `id` is
             *     not human-readable and nothing here should be hidden behind
             *     a handle.
             *
             *     A `.gguf` file for GGUF (the **first** shard when split), a
             *     directory for safetensors (or one `.safetensors` file for an
             *     image model, a component or a LoRA that is a single file, row
             *     67a), the provenance file
             *     (`<name>.eugene-prepared.json`) for `prepared`. This is what
             *     goes on a runtime's `modelPath`.
             *
             *     **A path on the host this library runs on** — inside its
             *     container, if it runs in one. A node that runs the engine
             *     elsewhere reaches the same file through its agent's
             *     `pathMappings` (M11): the declaration keeps this spelling,
             *     and the node resolves its own at every spawn. So this string
             *     is both the model's identity install-wide and the left-hand
             *     side of any mapping that reaches it.
             */
            path: string;
            /**
             * Root
             * @description The configured root this model was found under. Two roots
             *     can hold the same filename, so this is how the UI
             *     disambiguates two entries that otherwise read alike — and
             *     how it tells the operator which drive to go plug back in.
             */
            root?: string | null;
            format: components["schemas"]["ModelFormat"];
            /**
             * Name
             * @description The filename with its extension stripped, the directory
             *     name for safetensors, or the provenance file's name without
             *     `.eugene-prepared.json` for `prepared`. An Ollama model keeps
             *     the tag it was first listed under while that tag exists;
             *     if it disappears, use the first remaining tag and log the
             *     change. A kept copy retains `keptFrom.servedName`.
             *     **Not derived from metadata**: the
             *     file's own name is what the operator downloaded, what they
             *     call it, and what `Runtime.modelAlias` defaults to — so
             *     plainly-named files mean the obvious name is already the
             *     right one.
             */
            name: string;
            /**
             * Displayname
             * @description The model's self-declared name from its metadata
             *     (`general.name` for GGUF), when it has one and it differs
             *     from `name`. Shown as a subtitle, never as the identity:
             *     metadata names are frequently the training-run name and
             *     collide across quants of one model.
             */
            displayName?: string | null;
            status: components["schemas"]["ModelStatus"];
            /**
             * Sizebytes
             * @description Total size of every file belonging to this model — all
             *     shards, and the projector when there is one. The number
             *     that answers "will this fit on the drive I am copying it
             *     to", which is why it is a sum rather than the weights file
             *     alone.
             *
             *     Absent for `prepared`: the engine's own files are not read,
             *     so their size is not known, and the provenance file's few
             *     bytes are not the model's size.
             */
            sizeBytes?: number | null;
            /**
             * Filecount
             * @description How many files make up this model. 1 for a plain single-file GGUF.
             */
            fileCount?: number | null;
            /**
             * Architecture
             * @description Model architecture as the file declares it — `general.architecture`
             *     for GGUF, `model_type` from `config.json` for safetensors.
             *     Free-form on purpose: new architectures ship constantly and
             *     an enum here would reject models that work fine.
             */
            architecture?: string | null;
            /**
             * Contextlength
             * @description Context length the **model** declares. Not what an engine
             *     will serve — that depends on the launch flags and available
             *     memory, and is reported by the agent as
             *     `RuntimeCapabilities.contextLength`. Both numbers are real
             *     and a UI that shows only this one tells a comfortable lie.
             */
            contextLength?: number | null;
            /**
             * Parameters
             * @description Exact parameter count, when the format gives one. Safetensors
             *     headers do (summed tensor shapes, from an ~11 KB read);
             *     **GGUF does not** — see `sizeLabel`. Optional because for
             *     most local models it is genuinely unavailable, and a schema
             *     that required it would be unfillable for every GGUF in
             *     existence.
             */
            parameters?: number | null;
            /**
             * Sizelabel
             * @description The author's own size label, e.g. `"27B"`
             *     (`general.size_label`). A display string, not a number, and
             *     not always present or accurate — it is what the person who
             *     uploaded the file typed. For GGUF it is usually the only
             *     answer available to "how big is this model".
             */
            sizeLabel?: string | null;
            capabilities?: components["schemas"]["ModelCapabilities"] | null;
            kind?: components["schemas"]["LibraryItemKind"] | null;
            /**
             * @description What the model does, for eligibility (row 67a). Absent: `text`.
             *     Only a `kind` `model` item has one.
             */
            task?: components["schemas"]["ModelTask"] | null;
            image?: components["schemas"]["ImageModelDetail"] | null;
            lora?: components["schemas"]["LoraDetail"] | null;
            component?: components["schemas"]["ComponentDetail"] | null;
            /**
             * Files
             * @description Every file that belongs to this model, with its role. This
             *     is what makes a sharded model legible as one thing, and what
             *     shows the operator that the 900 MB projector next to their
             *     model is accounted for rather than missed.
             */
            files?: components["schemas"]["ModelFile"][] | null;
            gguf?: components["schemas"]["GgufDetail"] | null;
            safetensors?: components["schemas"]["SafetensorsDetail"] | null;
            kev?: components["schemas"]["KevCheckpointDetail"] | null;
            prepared?: components["schemas"]["PreparedDetail"] | null;
            ollama?: components["schemas"]["OllamaDetail"] | null;
            keptFrom?: components["schemas"]["OllamaKept"] | null;
            /**
             * Profilecount
             * @description How many launch profiles are saved against this model. On
             *     the list so the browser can badge a tuned model without
             *     fetching every profile collection.
             */
            profileCount?: number | null;
            /**
             * Firstseenat
             * @description When a scan first found this model.
             */
            firstSeenAt?: string | null;
            /**
             * Lastseenat
             * @description When a scan last found it on disk. For a `missing` entry
             *     this is when it was last there, which is the only clue to
             *     what happened.
             */
            lastSeenAt?: string | null;
            /**
             * Modifiedat
             * @description Filesystem mtime of the weights. Part of the incremental-rescan key.
             */
            modifiedAt?: string | null;
            /**
             * Fingerprint
             * @description What the contents were when the scan last read them: `v1:` and
             *     a SHA-256 over the format, each file's role and size, the first
             *     1 MiB of each file (a safetensors file's whole JSON header
             *     instead, up to 100 MiB), eight evenly spaced 64 KiB blocks and
             *     the last 64 KiB. About 1.6 MiB is read per file, never the whole
             *     of a model.
             *
             *     It is **proof that two files are the same file**, which the
             *     `id` cannot be: it names no path and no date, so a file that
             *     moved has the same fingerprint at its new path
             *     (`POST /v1/models/{id}/relocate`). Sampled, so two files agree
             *     only when their sizes, headers and samples all agree. Kept on a
             *     `missing` entry, which is how a moved file is recognised.
             *     Absent when the files could not be read, and on an entry no
             *     scan has read since fingerprints began.
             */
            fingerprint?: string | null;
            /**
             * Movedto
             * @description On a `missing` entry: the `id` of the one `present` entry with
             *     the same `fingerprint`, which is where the file went. Absent
             *     when no entry matches, and when several do (then
             *     `GET /v1/models/{id}/relocate-candidates` lists them and the
             *     person picks). Worked out when the list is read, never stored.
             *     Nothing moves because of it: moving the profiles is
             *     `POST /v1/models/{id}/relocate`, after a click.
             */
            movedTo?: string | null;
            /**
             * Error
             * @description Why this entry is `unreadable` — a header that would not
             *     parse, a permission error, a truncated file. Named rather
             *     than dropped: a model the operator can see and we cannot
             *     explain is the worst of the three states.
             */
            error?: string | null;
        };
        /**
         * LoraDetail
         * @description A LoRA's facts (row 67a), on an item whose `kind` is `lora`. A
         *     language model's adapter (row 61) has `task` `text` and
         *     `baseModelIds`.
         */
        LoraDetail: {
            /** @description What the base model does. Absent when the file does not show it. */
            task?: components["schemas"]["ModelTask"] | null;
            /**
             * Basefamily
             * @description The family of base model it was trained on ("sdxl", "sd1",
             *     "flux"), shown as "SDXL LoRA". A family that looks wrong for a
             *     model is a warning, never a block: the engine decides when it
             *     loads, and its message is shown.
             */
            baseFamily?: string | null;
            familySource?: components["schemas"]["LoraFamilySource"] | null;
            /**
             * Basemodel
             * @description The base model's name as the file's metadata gives it, when it
             *     gives one (`general.base_model.0.name` in a GGUF,
             *     `base_model_name_or_path` in `adapter_config.json`).
             */
            baseModel?: string | null;
            /**
             * Rank
             * @description The adapter's rank, from its tensor shapes, or `r` in
             *     `adapter_config.json`.
             */
            rank?: number | null;
            /**
             * Basemodelids
             * @description Row 61, a language model's adapter only: the `id` of every
             *     Library model it applies to, found at each scan. A Library
             *     model is a base when it is a `model` whose `task` is `text`
             *     and either
             *     * the adapter is a GGUF and the model is a GGUF with the same
             *       `general.architecture`, `<arch>.block_count` and
             *       `<arch>.embedding_length`: the shape llama.cpp checks when it
             *       loads an adapter, so every quant of one base matches; or
             *     * its `name`, `displayName` or `safetensors.repoId` is the
             *       base the adapter's metadata names (the last part of the
             *       name, case-folded).
             *
             *     Empty: "base not in your Library". Saving a profile refuses an
             *     adapter, naming both, when the adapter is known not to fit the
             *     profile's model: a GGUF adapter whose shape differs from a GGUF
             *     model's, or a list that is not empty and leaves the model out.
             *     Otherwise the profile may hold it, and the engine decides when
             *     it loads.
             */
            baseModelIds?: string[] | null;
        };
        /**
         * LoraFamilySource
         * @description Where `LoraDetail.baseFamily` was read: the file's own metadata
         *     (kohya's `ss_base_model_version`, `modelspec.architecture`, a
         *     GGUF's `general.architecture`), or the shape of its tensors.
         * @enum {string}
         */
        LoraFamilySource: "metadata" | "tensors";
        /**
         * LoraStackEntry
         * @description One LoRA in an ordered stack (row 67a, Troy 2026-12-08: several at
         *     once, each with its own weight). The same shape on a profile
         *     (`ModelProfileSpec.loras`) and a runtime (`RuntimeSpec.loras`), so
         *     composing one into the other is a copy.
         */
        LoraStackEntry: {
            /**
             * Path
             * @description The LoRA file, as the library spells it (`LibraryModel.path` of
             *     an item whose `kind` is `lora`). A node resolves it to its own
             *     spelling at every spawn.
             */
            path: string;
            /**
             * Weight
             * @description How strongly it applies, as the engine takes it: 1.0 is full
             *     strength, 0 is none, and a negative weight is allowed.
             * @default 1
             */
            weight: number | null;
        };
        /**
         * Method
         * @enum {string}
         */
        Method: "link" | "copy";
        /**
         * MlxQuantization
         * @description Present when the directory's `config.json` carries an MLX-style
         *     top-level `quantization` block — the marker `mlx_lm.convert`
         *     writes and the one signal that distinguishes an MLX-converted
         *     directory from a vanilla HF safetensors export (which spells
         *     its quantization `quantization_config`, a different key).
         *     Load-bearing for engine choice, because **safetensors alone
         *     does not prove MLX compatibility** and an MLX-quantized
         *     directory packs its weights as integer tensors that no other
         *     engine here can load.
         *
         *     One honest caveat, recorded rather than papered over: an
         *     *unquantized* MLX conversion carries no such block and reads as
         *     a plain safetensors directory — absence means unknown, not
         *     incompatible. `parameters` for an MLX-quantized directory is the
         *     model's parameter count, recovered from the packed storage (each
         *     quantized module holds its `scales` times its group size); it
         *     is absent when a group size cannot be read. Until A4
         *     (2026-09-30) it counted packed storage elements instead, which
         *     read a 0.6B model as 93M.
         */
        MlxQuantization: {
            /**
             * Bits
             * @description Bits per weight, as the block declares it (e.g. 4).
             */
            bits?: number | null;
            /**
             * Groupsize
             * @description Quantization group size (`group_size`), when declared.
             */
            groupSize?: number | null;
        };
        /**
         * ModelCapabilities
         * @description What the model's own metadata says it can do. Distinct from the
         *     agent's `RuntimeCapabilities`, which is read back off a
         *     *running* engine: this is a property of the file, available
         *     before anything is launched, and it is what the launch flags
         *     have to be chosen from.
         */
        ModelCapabilities: {
            /**
             * Chat
             * @description Text generation — the default assumption for a causal model.
             *     False for an embedding model and for a reranker.
             */
            chat?: boolean | null;
            /**
             * Embedding
             * @description The model is a dedicated embedding model (a pooling type in
             *     its metadata, or non-causal attention): a *search model*, in
             *     the console's words. Load-bearing rather than informational:
             *     llama-server's own help says `--embedding` is "for use only
             *     with dedicated embedding models", and launching one of these
             *     as a chat model does not fail — it starts, and answers
             *     neither embeddings (a 501) nor chat (a 500, or text that
             *     means nothing), measured on b11552. The agent starts one
             *     correctly by itself: `RuntimeMode`.
             *
             *     False for a reranker, whose metadata carries a pooling type
             *     too: that one is `rerank`.
             */
            embedding?: boolean | null;
            /**
             * Rerank
             * @description The model is a reranker: it scores how well a passage answers
             *     a question instead of turning text into a vector (a pooling
             *     type of 4, `rank`, classifier output labels in its metadata,
             *     or a non-causal attention model with `cls.*` classifier
             *     tensors). The console says "sort results". It needs
             *     `--reranking` the way an embedder needs `--embeddings`, and
             *     the agent starts one that way by itself (`RuntimeMode`).
             *
             *     A classifier head identifies cross-encoders such as
             *     bge-reranker-v2-m3 even when neither pooling nor output-label
             *     metadata is present. A conversion with none of these markers
             *     can still require a `ModelProfileSpec.mode` override.
             */
            rerank?: boolean | null;
            /**
             * Vision
             * @description A vision projector was found for this model, so it can take
             *     images. See `GgufDetail.projectorPath`.
             */
            vision?: boolean | null;
            /**
             * Chattemplate
             * @description The file embeds its own chat template. When false, something
             *     has to supply one at launch, and a model answering strangely
             *     with no template is a common and confusing failure.
             *
             *     An available Eugene fallback (`GgufDetail.chatTemplateFallback`
             *     or `CataloguePreflight.chatTemplateFallback`) never changes
             *     this to true. Unknown metadata leaves this field absent.
             */
            chatTemplate?: boolean | null;
            /**
             * Decision
             * @description A decision model: it answers typed questions with structured
             *     probabilities through `POST /v1/systemone`, and it does not
             *     chat — `chat` is false whenever this is true, and offering
             *     it a conversation fails clearly instead of producing prose.
             *     True for a `kev_checkpoint`.
             */
            decision?: boolean | null;
            /**
             * Imagegeneration
             * @description An image model (row 67a): diffusion weights that make images
             *     from a prompt (`task` `image_generation`). `chat` is false
             *     whenever this is true. Read off the file itself, never off a
             *     list of known architectures: a GGUF whose tensors are diffusion
             *     blocks rather than a language model's, a single-file
             *     safetensors holding a UNet or a diffusion transformer, or a
             *     diffusers folder (`model_index.json`).
             */
            imageGeneration?: boolean | null;
        };
        /**
         * ModelFile
         * @description One file belonging to a model, and what part it plays.
         */
        ModelFile: {
            /**
             * Path
             * @description Absolute path.
             */
            path: string;
            role: components["schemas"]["ModelFileRole"];
            /** Sizebytes */
            sizeBytes?: number | null;
            /**
             * Slot
             * @description For a `vae` or `text_encoder` file, and for an image model's
             *     `weights`: the engine slot it fills (`ImageSlotFiles` keys:
             *     `diffusion_model`, `model`, `vae`, `tae`, `llm`, `t5xxl`,
             *     `clip_l`, `clip_g`, ...).
             */
            slot?: string | null;
        };
        /**
         * ModelFileRole
         * @description * `weights` — the file named on the launch line. Exactly one per
         *       model: the single `.gguf`, the first shard of a split one, or
         *       the primary safetensors file.
         *     * `shard` — the second through Nth part of a split model.
         *     * `projector` — a vision projector (`general.type: mmproj`),
         *       which is why it is a role here and not a model of its own.
         *     * `draft` — a speculative-decoding companion beside a GGUF model
         *       (`GgufSpeculation.draftFiles`): a separate MTP head or a small
         *       draft model. Like a projector, it belongs to the model beside
         *       it, and several quants of one model can share it.
         *     * `config` / `tokenizer` / `index` — safetensors sidecars.
         *     * `other` — present in the model's directory, counted in
         *       `sizeBytes`, not classified.
         *     * `vae` / `text_encoder` — an image model's companion (row 67a): a
         *       VAE (or TAE) that turns latents into pixels, or a text encoder
         *       (CLIP, T5, or a language model such as Qwen 3) that reads the
         *       prompt. `ModelFile.slot` says which slot of the engine it fills.
         *       Like a projector it is listed with the model it serves, so a
         *       delete keeps it while another model or profile names it. The
         *       same file may also be a library item of its own (a text-encoder
         *       GGUF is a chat model too).
         * @enum {string}
         */
        ModelFileRole: "weights" | "shard" | "projector" | "draft" | "config" | "tokenizer" | "index" | "other" | "vae" | "text_encoder";
        /**
         * ModelFormat
         * @description On-disk format of a model. A dimension of the data model rather
         *     than an assumption (locked 2026-09-08), and the differences are
         *     load-bearing rather than cosmetic.
         *
         *     * `gguf` — a single file, quantized, carrying its own metadata
         *       and tokenizer. Large models may be **split** into
         *       `…-00001-of-0000N.gguf` shards, of which only the first is
         *       named on a launch line. A multimodal GGUF ships its vision
         *       projector as a separate file in the same directory, which is
         *       not itself a model.
         *     * `safetensors` — a directory: `config.json` plus one or more
         *       weight files plus tokenizer files. Unquantized in practice,
         *       so **no quant tier** — a safetensors model is sized, not
         *       tiered, and the quant fields exist only on the GGUF side.
         *     * `kev_checkpoint` — a directory holding a rank-limited LoRA
         *       adapter (`adapter_config.json` + `adapter_model.safetensors`),
         *       a pointer/decision head (`head.pt`), tokenizer files and
         *       calibration/provenance artifacts (`provenance.json`), loaded
         *       by Kev's own loader on top of a separately downloaded base
         *       model named in the adapter config. Measured off the published
         *       `jaredpalmer/kev-0.8b` checkpoint on 2026-09-22. **Not an
         *       ordinary adapter**: a plain LoRA directory is skipped by the
         *       scanner on purpose, and the decision head is what makes this
         *       one a launchable model instead. Decision-only —
         *       `ModelCapabilities.decision`, never `chat`.
         *     * `prepared` — what one engine made for itself from another
         *       model, in the engine's own format: Strata's expert pack,
         *       lookup table and MTP helper, with its JSON configuration
         *       (library-sources-and-engines.md §4.5, Troy's L6). The library
         *       does not read the engine's files; a small provenance file
         *       beside them, `<name>.eugene-prepared.json`
         *       (`PreparedProvenance`), names the engine, its entry file and
         *       what it was made from, and is the model's path. Only the
         *       engine it was prepared for loads it
         *       (`ModelRequirement.preparedFor`).
         *
         *     Shared because it appears on both sides of a join: a library
         *     entry declares what a model *is*, and an engine's
         *     `ModelRequirement`s declare what it can *load*. The format is
         *     the first term of that join, not the whole of it
         *     (library-sources-and-engines.md).
         * @enum {string}
         */
        ModelFormat: "gguf" | "safetensors" | "kev_checkpoint" | "prepared";
        /**
         * ModelProfile
         * @description A saved profile, as stored: the spec plus server-owned
         *     identifiers and timestamps.
         */
        ModelProfile: {
            /**
             * Id
             * @description Server-assigned profile id, unique within the model.
             */
            id: string;
            /** Name */
            name: string;
            /** Default */
            default: boolean;
            /**
             * Authorsampling
             * @description Whether to use the model author's sampling for omitted
             *     values, as saved (`ModelProfileSpec.authorSampling`). Absent
             *     means true for stored profiles.
             * @default true
             */
            authorSampling: boolean | null;
            /** Maxtokens */
            maxTokens?: number | null;
            /** Temperature */
            temperature?: number | null;
            /** Topp */
            topP?: number | null;
            /** Topk */
            topK?: number | null;
            /** Minp */
            minP?: number | null;
            engine: components["schemas"]["EngineKind"];
            /** @description What to start the model as, as saved (`ModelProfileSpec.mode`). */
            mode?: components["schemas"]["ProfileMode"] | null;
            /** Flags */
            flags?: {
                [key: string]: unknown;
            } | null;
            /** Extraargs */
            extraArgs?: string[] | null;
            /** Env */
            env?: {
                [key: string]: string;
            } | null;
            /** Slots */
            slots?: {
                [key: string]: components["schemas"]["ImageSlotFiles1"];
            } | null;
            /** Loras */
            loras?: components["schemas"]["LoraStackEntry"][] | null;
            /** Adapters */
            adapters?: components["schemas"]["AdapterEntry"][] | null;
            /** Notes */
            notes?: string | null;
            /** @description The settings builder's record, when it wrote this profile. Kept by a replace that omits it. */
            builtBy?: components["schemas"]["ProfileBuiltBy"] | null;
            /** Createdat */
            createdAt?: string | null;
            /** Updatedat */
            updatedAt?: string | null;
        };
        /**
         * ModelProfileSpec
         * @description Declarative half of a profile — launch settings and generation
         *     defaults for one model. Used for create and replace bodies.
         *
         *     Launch field names match `RuntimeSpec`, on purpose:
         *     composing a profile into a runtime declaration is a copy, not a
         *     translation, which is what lets the launch flow live in the
         *     caller and keep this component free of engine knowledge.
         */
        ModelProfileSpec: {
            /**
             * Name
             * @description Operator-supplied label, unique per model — "long context",
             *     "cpu only", "gpu 1". Names rather than numbers because the
             *     reason a profile exists is the thing worth remembering about
             *     it.
             */
            name: string;
            /**
             * Default
             * @description The profile offered first when launching this model.
             *     Its maxTokens, temperature, topP, topK and minP also supply
             *     omitted generation parameters at the gateway, without
             *     restarting an existing runtime. Explicit request values
             *     always win.
             *     Setting it clears the flag on whichever profile held it; the
             *     first profile saved for a model gets it whether it asks or
             *     not.
             * @default false
             */
            default: boolean | null;
            /**
             * Authorsampling
             * @description Use the model author's sampling where this default profile
             *     and the request set none. Absent means true, including for
             *     stored profiles; no storage migration is needed. Author
             *     values also apply when the model has no profile. False skips
             *     author values, so the gateway uses its own defaults where
             *     the request and profile set none.
             * @default true
             */
            authorSampling: boolean | null;
            /**
             * Maxtokens
             * @description Maximum output tokens when the request omits a limit. Absent uses the gateway default.
             */
            maxTokens?: number | null;
            /**
             * Temperature
             * @description Sampling temperature when omitted by the caller. Zero is an explicit value.
             */
            temperature?: number | null;
            /**
             * Topp
             * @description Nucleus sampling cutoff when omitted by the caller. Absent uses enabled author values, then the gateway default.
             */
            topP?: number | null;
            /**
             * Topk
             * @description Sample from only the K most likely tokens when omitted by
             *     the caller; 0 disables the cut. Absent uses enabled author
             *     values, then the gateway default.
             */
            topK?: number | null;
            /**
             * Minp
             * @description Discard tokens less likely than this fraction of the most
             *     likely token when omitted by the caller. Absent uses enabled
             *     author values, then the gateway default.
             */
            minP?: number | null;
            /**
             * @description Which engine these flags are written for. Flags are not
             *     portable between engines, so a profile is only ever offered
             *     for the engine it names — and a model whose format no
             *     installed engine can load has nowhere to use one at all. The
             *     engine side of that answer is
             *     `EngineDescriptor.modelFormats` on the agent.
             */
            engine: components["schemas"]["EngineKind"];
            /**
             * @description What to start the model as: `auto` (absent means the same) lets
             *     the agent read the file's header, which
             *     `capabilities.embedding` and `capabilities.rerank` on the model
             *     predict; `chat`, `embedding` and `reranking` are the person's
             *     override for a file whose header misleads. Copied onto
             *     `RuntimeSpec.mode` verbatim, and spelled the same on purpose.
             *     Only a llama.cpp profile acts on the last two.
             */
            mode?: components["schemas"]["ProfileMode"] | null;
            /**
             * Flags
             * @description Curated engine flags, keyed by the field names in the
             *     adapter's `flagSchema` — context size, GPU layers, batch
             *     size, parallel slots. Copied onto `RuntimeSpec.flags`
             *     verbatim.
             *
             *     Strata's keys are `speedProjection` (`SpeedProjectionMode`),
             *     `gpus` (`StrataGpuSelection`) and `layerSplit`
             *     (`StrataLayerSplit`). Preparation uses the same choices in
             *     `PreparationIntent`, with defaults off, automatic single-card
             *     selection and auto boundaries. Omitted profile flags preserve
             *     the prepared configuration's values. The projection changes
             *     answers when on and is experimental. A saved profile is intent,
             *     not evidence of the applied launch.
             *
             *     **Stored, not validated.** The validator is the agent's
             *     adapter schema, at runtime-creation time. A profile is
             *     allowed to be wrong; the runtime that uses it is not, and
             *     that is where an unknown key becomes a 400. Validating in
             *     both places would mean two copies of engine knowledge and
             *     one of them going stale.
             */
            flags?: {
                [key: string]: unknown;
            } | null;
            /**
             * Extraargs
             * @description Verbatim extra arguments, for the long tail a curated
             *     surface always misses. A language model's LoRA adapters have
             *     their own field since row 61 (`adapters`).
             */
            extraArgs?: string[] | null;
            /**
             * Env
             * @description Extra environment for the engine process. This is where
             *     `CUDA_VISIBLE_DEVICES` goes, and therefore where the
             *     two-replicas-on-two-GPUs case comes from: the same profile
             *     twice with a different device pinned. It is also the
             *     strongest argument for profiles being plural.
             */
            env?: {
                [key: string]: string;
            } | null;
            /**
             * Slots
             * @description For an image model (row 67a): the file the person chose for each
             *     slot, over the automatic one (`ImageModelDetail.slots`). A slot
             *     not named keeps the automatic file. Several profiles of one
             *     model are several combinations ("FLUX klein + my VAE"). Copied
             *     onto `RuntimeSpec.slots` with the automatic files filled in.
             *     Stored, not validated: the engine checks a combination when it
             *     loads, and its refusal is shown.
             */
            slots?: {
                [key: string]: components["schemas"]["ImageSlotFiles1"];
            } | null;
            /**
             * Loras
             * @description For an image model (row 67a): the LoRAs applied to every image
             *     this profile makes, in order, each with its weight. Any length.
             *     Copied onto `RuntimeSpec.loras` verbatim.
             */
            loras?: components["schemas"]["LoraStackEntry"][] | null;
            /**
             * Adapters
             * @description For a language model on llama.cpp or vLLM (row 61): "Also load
             *     these adapters". Each is loaded beside the base and applied
             *     only to a request for `<alias>:<name>`. Copied onto
             *     `RuntimeSpec.adapters` verbatim.
             *
             *     Checked when saved, and refused naming the adapter and the
             *     model: an item that is not a `lora` with `lora.task` `text`;
             *     one whose base is known to be another model
             *     (`LoraDetail.baseModelIds`); the wrong format for the engine
             *     (llama.cpp loads a GGUF adapter, vLLM an adapter folder); an
             *     engine that loads no adapters; two with one name.
             */
            adapters?: components["schemas"]["AdapterEntry"][] | null;
            /**
             * Notes
             * @description Free text from the operator. Tuning a model is empirical and
             *     the reasoning evaporates — "OOMs above 24 layers on the
             *     3090" is worth more later than the flag value it explains.
             */
            notes?: string | null;
            /**
             * @description The settings builder's record, for a profile it wrote
             *     (`docs/design/profile-builder.md` §6). **The one field a
             *     replace does not replace by omission:** absent from a `PUT`
             *     body keeps the stored record, and only an explicit `null`
             *     clears it. It is a record of a past measurement rather than
             *     a setting, and every edit path that writes a whole profile
             *     would otherwise drop it on the first edit -- where the
             *     design says an edited profile's numbers are labelled, not
             *     deleted.
             */
            builtBy?: components["schemas"]["ProfileBuiltBy"] | null;
        };
        /**
         * ModelStatus
         * @description * `present` — found on disk and readable.
         *     * `missing` — not found by the last scan, but profiles are
         *       saved against it, so the entry survives. **Moving a model
         *       produces this**, plus a new entry at the new path: nothing
         *       guesses that a file which vanished from one root and appeared
         *       in another is the same file, because a wrong guess silently
         *       applies one model's tuning to another. The profiles stay here
         *       until the person moves them (`POST /v1/models/{id}/relocate`),
         *       which needs a `fingerprint` that proves the new file has the
         *       same contents, or an explicit confirmation when none was saved.
         *     * `unreadable` — the files are there and something about them
         *       did not work. `error` says what.
         * @enum {string}
         */
        ModelStatus: "present" | "missing" | "unreadable";
        /**
         * ModelTask
         * @description What a model does, for eligibility (row 67a). A model meets an
         *     engine's requirement only when the tasks agree, so vLLM does not
         *     claim a diffusion safetensors and llama.cpp does not claim a
         *     diffusion GGUF. Absent means `text`, on a model, a candidate and a
         *     requirement alike, so every model and engine from before row 67a
         *     keeps its answer. Room is left for `text_to_speech` and
         *     `speech_to_text` (row 67b).
         *
         *     * `text` — a language model: chat, completion, embeddings,
         *       reranking, decisions.
         *     * `image_generation` — a diffusion model that makes images from a
         *       prompt (and edits them, where its engine says so).
         * @enum {string}
         */
        ModelTask: "text" | "image_generation";
        /**
         * OllamaDetail
         * @description A model read from an Ollama store (CX9): which of Ollama's names
         *     point at this file. Present only for a model in a folder of kind
         *     `ollama`. Its `name` is the tag it was first listed under,
         *     while that tag exists. If it disappears, take the first remaining
         *     tag and log the change. Adding a tag never renames a model.
         *     `Runtime.modelAlias` is set to `name`, since the file's own name
         *     is a hash. Ollama manages the file: the library never writes or
         *     deletes it.
         */
        OllamaDetail: {
            /**
             * Tags
             * @description `model:tag` names, as `ollama list` shows them, sorted. Several
             *     tags can share one file. A model outside Ollama's own library
             *     keeps its namespace (`user/model:tag`); one from another
             *     registry keeps its host.
             */
            tags: string[];
            /**
             * Needsmigration
             * @description Its family is one Ollama rewrites for llama.cpp
             *     (`compatmigrate`) and this file is the older layout, so
             *     upstream llama.cpp may not load it until Ollama has updated
             *     it. Run is not refused for it.
             */
            needsMigration?: boolean | null;
        };
        /**
         * OllamaKept
         * @description Provenance stored against the kept file's path and reapplied on
         *     scans. The ordinary Library model keeps `servedName` as `name`
         *     and `Runtime.modelAlias`, even if Ollama removes every tag.
         *     The Library never opens a kept file for writing: a link shares
         *     Ollama's bytes. A node only holds a copy of this Library file.
         */
        OllamaKept: {
            /** Servedname */
            servedName: string;
            /** Tags */
            tags: string[];
            /**
             * Digest
             * @description Ollama's weights digest, used to verify copies and match a node's blob.
             */
            digest: string;
            /**
             * Store
             * @description Absolute path of the source Ollama store on its machine.
             */
            store: string;
            /**
             * Node
             * @description Source machine for a remote Keep; absent for the Library's own machine.
             */
            node?: string | null;
            /**
             * Keptat
             * Format: date-time
             */
            keptAt: string;
            method: components["schemas"]["Method"];
        };
        /**
         * Operation
         * @description HTTP view; the journal envelope has its own version and schema.
         */
        Operation: {
            /** Id */
            id: string;
            /** Node */
            node: string | null;
            intent: components["schemas"]["Intent"];
            model: components["schemas"]["LibraryModel"] | null;
            /**
             * Step
             * @enum {string}
             */
            step: "downloading" | "checking" | "awaiting-install" | "installing" | "preparing" | "settings" | "launching" | "loading" | "ready" | "skipped" | "failed" | "cancelled";
            /** Engine */
            engine?: string | null;
            /** Runtime */
            runtime?: string | null;
            /** Runtimestatus */
            runtimeStatus?: string | null;
            download?: components["schemas"]["Download"] | null;
            /** Install */
            install?: {
                [key: string]: unknown;
            } | null;
            preparation?: components["schemas"]["PreparationStatus"] | null;
            /** @description The model a preparation started from; `model` is then the prepared one. */
            preparedFrom?: components["schemas"]["LibraryModel"] | null;
            profile?: components["schemas"]["ModelProfile"] | null;
            /** Error */
            error?: string | null;
            /** Failedstep */
            failedStep?: string | null;
            /** Answer */
            answer?: ("install" | "skip") | null;
            /** Startedat */
            startedAt: number;
            /** Finishedat */
            finishedAt?: number | null;
            /** Loadingsince */
            loadingSince?: number | null;
            /**
             * Dismissed
             * @default false
             */
            dismissed: boolean;
        };
        /** OperationList */
        OperationList: {
            /** Operations */
            operations: components["schemas"]["Operation"][];
        };
        /**
         * PreparationIntent
         * @description Prepare the model for an engine before running it. Asked for,
         *     never implied: Run without it picks an engine that runs the model
         *     as it is. This is the source schema for the durable run protocol's
         *     PreparationIntent; regenerate openapi/run-operations.json from the
         *     Library after adopting this schema, rather than editing its copy.
         *     The Strata choices use the same keys as that engine's profile
         *     flags. Unsupported or ignored choices must name the observed
         *     cause; no requested value may be reported as applied by default.
         */
        PreparationIntent: {
            engine: components["schemas"]["EngineKind"];
            /**
             * Contextsize
             * @description The context to prepare for. Absent uses the engine's recommendation for the node.
             */
            contextSize?: number | null;
            /**
             * @description Image encoder placement. Off preserves text-only preparation.
             * @default off
             */
            vision: components["schemas"]["PreparationVisionMode"] | null;
            /**
             * @description Changes answers when on; experimental. Off preserves stock model behavior.
             * @default off
             */
            speedProjection: components["schemas"]["SpeedProjectionMode"] | null;
            /**
             * Gpus
             * @description Ordered card ordinals from this node's ComputeDevice inventory;
             *     the main card is first. The node validates each selected card
             *     against its current inventory and resolves process visibility at
             *     every preparation and launch. Two or more cards share the model.
             *     Omission in a preparation keeps the existing automatic single-card
             *     selection. Omission in a profile preserves the prepared selection.
             *     An empty list is not automatic selection.
             *     This inventory has kind and index, not row 43's stable UUIDs;
             *     ordinals are local to the selected node and must not be treated
             *     as stable identities or silently replaced by another card.
             */
            gpus?: components["schemas"]["StrataGpuSelectionItem"][] | null;
            /**
             * Layersplit
             * @description auto places layers using the selected cards' free memory and
             *     expert profile. An expert can give the first layer of each later
             *     card, as comma-separated rising integers: 16,32 for three cards.
             *     These are boundaries, not a count of layers per card. The node
             *     checks one boundary per card after the first, each at least 2,
             *     strictly rising and below the model's layer count. An explicit
             *     boundary requires several selected cards. With one card there
             *     is no layer split.
             * @default auto
             */
            layerSplit: string | null;
        };
        /**
         * PreparationStatus
         * @description Where a preparation is, as the engine's node reports it (LS5).
         */
        PreparationStatus: {
            /**
             * State
             * @enum {string}
             */
            state: "waiting" | "running" | "done" | "failed" | "cancelled";
            /**
             * Step
             * @description The recipe's own words for where it is.
             */
            step?: string | null;
            /**
             * Message
             * @description Its last line of output.
             */
            message?: string | null;
            /**
             * Byteswritten
             * @description What it has written beside the model so far.
             */
            bytesWritten?: number | null;
            /**
             * Bytesneeded
             * @description What it expects to write in all, when known.
             */
            bytesNeeded?: number | null;
            /**
             * Warnings
             * @description What the engine's own tools warned about.
             */
            warnings?: string[];
        };
        /**
         * PreparationVisionMode
         * @description Where to encode images during inference; off prepares text only.
         * @enum {string}
         */
        PreparationVisionMode: "off" | "cpu" | "gpu";
        /**
         * PreparedDetail
         * @description A prepared model's provenance, as its file
         *     (`PreparedProvenance`) says it, and what the library made of it.
         *     Present iff `format` is `prepared` and the file could be read.
         *
         *     The library does not read the engine's own files
         *     (experimental-engines.md: prepared files stay usable without the
         *     library parsing them). What it knows of a prepared model (LS7,
         *     B22 replaced: the Library imparts what is known and names what is
         *     not) is what the engine's adapter read off those files when it
         *     was prepared or added and the provenance file records (`title`,
         *     `contextLength`, `mode`, `files`), measured on this host; what it
         *     inherits from the model it was made from when the library lists
         *     that (`LibraryModel.architecture`, `parameters`, `sizeLabel`);
         *     and in `missing`, each fact it cannot give, with why. Fit is the
         *     engine's own (LS6). `LibraryModel.files` lists the provenance
         *     file (`index`), the entry file (`config`) and the files it
         *     records, and `LibraryModel.sizeBytes` is `diskBytes`.
         */
        PreparedDetail: {
            engine: components["schemas"]["EngineKind"];
            /**
             * Entry
             * @description The entry file as the provenance file writes it.
             */
            entry: string;
            /**
             * Entrypath
             * @description `entry` resolved against the folder holding the provenance
             *     file, on this library's host; the same as `entry` when that
             *     is absolute.
             */
            entryPath?: string | null;
            /**
             * Entryfound
             * @description Whether this library's host sees the entry file. A relative
             *     entry that is not there makes the model `unreadable`. An
             *     absolute entry not seen here is not an error: it is a path on
             *     the node that runs the model (an engine's prepared files
             *     belong on that node's own fast drive, which only its agent
             *     sees), and the agent checks it when the model starts, naming
             *     any missing file.
             */
            entryFound?: boolean | null;
            /**
             * Recipe
             * @description As `PreparedProvenance.recipe`; absent means prepared outside Eugene.
             */
            recipe?: string | null;
            /** Recipeversion */
            recipeVersion?: string | null;
            source?: components["schemas"]["PreparedSource"] | null;
            /**
             * Sourcemodelid
             * @description The library model it was prepared from, when `source.path`
             *     names one this library lists. Absent when it does not, or
             *     names none.
             */
            sourceModelId?: string | null;
            /** Preparedat */
            preparedAt?: string | null;
            /**
             * Title
             * @description From the provenance file (LS7).
             */
            title?: string | null;
            /**
             * Contextlength
             * @description The context it was prepared for, from the provenance file (LS7).
             */
            contextLength?: number | null;
            /**
             * Mode
             * @description How the engine runs it, in the engine's words, from the provenance file (LS7).
             */
            mode?: string | null;
            /**
             * Files
             * @description The files it is made of beside its source model, each measured
             *     on this host where the Library sees it (LS7).
             */
            files?: components["schemas"]["PreparedFile"][] | null;
            /**
             * Diskbytes
             * @description What its own files take on disk, the shared ones counted too,
             *     measured on this host (LS7). Absent when they are not on the
             *     Library's machine.
             */
            diskBytes?: number | null;
            /**
             * Missing
             * @description Each fact the Library could not give, and why (LS7, Troy: the
             *     Library imparts what is known, and names what is not).
             */
            missing?: components["schemas"]["PreparedFactMissing"][] | null;
        };
        /**
         * PreparedFactMissing
         * @description A fact about a prepared model the Library could not give, and why.
         */
        PreparedFactMissing: {
            /**
             * Fact
             * @description Which (`architecture`, `contextLength`, `diskBytes`, `source`, ...).
             */
            fact: string;
            /** Reason */
            reason: string;
        };
        /**
         * PreparedFile
         * @description One file a prepared model is made of (LS7).
         */
        PreparedFile: {
            /**
             * Path
             * @description Relative to the folder holding the provenance file, with `/`.
             */
            path: string;
            /** Sizebytes */
            sizeBytes?: number | null;
            /**
             * Shared
             * @description Used by other models the same engine prepared in this folder too
             *     (Strata's MTP helper): kept while any of them is.
             * @default false
             */
            shared: boolean | null;
        };
        /**
         * PreparedFileComplete
         * @description Every byte of the file has been sent: check it, then put it in place.
         */
        PreparedFileComplete: {
            /** Lease */
            lease: string;
            /**
             * Path
             * @description Where it goes, relative to the run's Library folder with `/` between folders: inside an engine's own folder at its top (`Strata-data/...`).
             */
            path: string;
            /** Sizebytes */
            sizeBytes: number;
            /** Sha256 */
            sha256: string;
        };
        /**
         * PreparedFileRequest
         * @description A file of the prepared model, which the library writes itself (LS10):
         *     the engine's node prepares it in a folder of its own and sends it.
         */
        PreparedFileRequest: {
            /** Lease */
            lease: string;
            /**
             * Path
             * @description Where it goes, relative to the run's Library folder with `/` between folders: inside an engine's own folder at its top (`Strata-data/...`).
             */
            path: string;
        };
        /**
         * PreparedFileState
         * @description What the library holds at one path of a preparation.
         */
        PreparedFileState: {
            /** Path */
            path: string;
            /**
             * Sizebytes
             * @description The whole file under its own name, when there is one.
             */
            sizeBytes?: number | null;
            /**
             * Sha256
             * @description Its SHA-256, in hex.
             */
            sha256?: string | null;
            /**
             * Receivedbytes
             * @description What has arrived of a send that is not complete yet.
             */
            receivedBytes: number;
        };
        /**
         * PreparedProvenance
         * @description The file `<name>.eugene-prepared.json` that makes an engine's
         *     prepared files a library model (`ModelFormat` `prepared`;
         *     library-sources-and-engines.md §4.5, Troy's L6). A plain JSON
         *     file in a Library folder, in the person's own layout like every
         *     other model file, and the prepared model's `LibraryModel.path`.
         *
         *     Written by the library's `POST /v1/models/prepared` when a person
         *     adopts a model prepared outside Eugene, and by a preparation job
         *     (LS5). Read by the library's scan, which lists a `prepared` model
         *     from it, and by the agent at every launch, which hands the engine
         *     its entry file. Nothing reads the engine's own files beyond what
         *     launching them needs: they stay usable without the library
         *     parsing them (experimental-engines.md).
         *
         *     A reader keeps and ignores fields it does not know, so a newer
         *     Eugene can add some; a `formatVersion` above the one it knows
         *     means the file was written by a newer Eugene, and the model is
         *     listed as unreadable rather than guessed at.
         */
        PreparedProvenance: {
            /**
             * Formatversion
             * @description The layout of this file. Absent means 1, the only one so far.
             */
            formatVersion?: number | null;
            /** @description The engine it was prepared for. Only that engine loads it. */
            engine: components["schemas"]["EngineKind"];
            /**
             * Entry
             * @description The engine's own entry file: for Strata, its JSON
             *     configuration, which names the pack, tokenizer and MTP files.
             *     Relative to the folder holding this file, or absolute. A
             *     relative entry travels with the folder (through a node's
             *     `pathMappings`, like any model path); an absolute one is a
             *     path on the node that runs the model, used as written,
             *     because an engine's prepared files belong on that node's own
             *     fast drive.
             */
            entry: string;
            /**
             * Recipe
             * @description The preparation that made it (`ModelPreparation.recipe`, e.g.
             *     `strata-prepare`). Absent: it was made outside Eugene and
             *     adopted as it is.
             */
            recipe?: string | null;
            /**
             * Recipeversion
             * @description The recipe's or engine's version that made it, e.g. Strata `v0.1.39`.
             */
            recipeVersion?: string | null;
            source?: components["schemas"]["PreparedSource"] | null;
            /**
             * Preparedat
             * @description When this file was written.
             */
            preparedAt?: string | null;
            /**
             * Title
             * @description What it is, in the engine's list's words when it came from the
             *     list (`SupportedModel.title`), e.g. `Qwen3.8-Flash-Next IQ2_XS`
             *     (LS7, B22 replaced).
             */
            title?: string | null;
            /**
             * Architecture
             * @description The architecture of the model it was made from, as the hub or
             *     the source file read it (`qwen4exp`): kept for when the source
             *     model is no longer in the Library.
             */
            architecture?: string | null;
            /**
             * Quantization
             * @description The engine's name for the size it was made from, e.g. `IQ2_XS`.
             */
            quantization?: string | null;
            /**
             * Contextlength
             * @description The context, in tokens, it was prepared for: an engine that fixes
             *     the context when it prepares (Strata's `--max-context`).
             */
            contextLength?: number | null;
            /**
             * Mode
             * @description How the engine runs it on the node that prepared it, in the
             *     engine's own words (Strata: *every expert in RAM*, *a RAM budget
             *     of its experts, the rest from the SSD*, *the low-RAM mode*).
             */
            mode?: string | null;
            /**
             * Files
             * @description Every file the model is made of beside its source model and
             *     this provenance file, the entry first, as the engine's adapter
             *     read them off its entry file: what is the model's own on disk.
             *     The source model's files are its own model's, not listed.
             */
            files?: components["schemas"]["PreparedFile"][] | null;
        } & {
            [key: string]: unknown;
        };
        /**
         * PreparedRequest
         * @description The engine's node has prepared the model: list it (LS5). The library
         *     writes the provenance file beside the entry, as *Add a prepared model*
         *     does, and the operation goes on with the prepared model.
         */
        PreparedRequest: {
            /** Lease */
            lease: string;
            /** Name */
            name: string;
            /** @description `entry` is the engine's entry file as this library spells it, inside a Library folder. */
            provenance: components["schemas"]["PreparedProvenance"];
        };
        /**
         * PreparedSource
         * @description What a prepared model was made from, as far as it is known. Every
         *     field is optional: a model adopted from outside Eugene may say
         *     nothing, and "not known" is shown as such.
         */
        PreparedSource: {
            /**
             * Path
             * @description The source model's `LibraryModel.path`, when it is a library
             *     model. The library links the two by it (`PreparedDetail.sourceModelId`).
             */
            path?: string | null;
            /**
             * Repoid
             * @description The hub repo it came from, e.g. `ISTA-DASLab/Qwen3.8-Flash-Next-GGUF`.
             */
            repoId?: string | null;
            /**
             * File
             * @description The repo-relative file, for a GGUF (its first shard when split).
             */
            file?: string | null;
            /**
             * Revision
             * @description The repo commit.
             */
            revision?: string | null;
        } & {
            [key: string]: unknown;
        };
        /**
         * ProfileBuiltAccuracy
         * @description The accuracy level the build was asked for; the agent's `ProfileBuildAccuracy`.
         * @enum {string}
         */
        ProfileBuiltAccuracy: "max" | "high" | "medium" | "low";
        /**
         * ProfileBuiltBy
         * @description What the settings builder set on a profile, and what it measured,
         *     on which machine. The UI compares `flags` with the profile's own
         *     flags to say which settings the builder set and whether any has
         *     been edited since; once one has, the measured numbers no longer
         *     describe the profile and are labelled so.
         */
        ProfileBuiltBy: {
            /**
             * Buildid
             * @description The agent's `ProfileBuild.id`.
             */
            buildId: string;
            /**
             * Node
             * @description The machine it was measured on.
             */
            node: string;
            accuracy: components["schemas"]["ProfileBuiltAccuracy"];
            /**
             * Builtat
             * Format: date-time
             */
            builtAt: string;
            /**
             * Engineversion
             * @description The llama.cpp build it was measured with.
             */
            engineVersion?: string | null;
            /**
             * Flags
             * @description The flags the builder set, as it set them: `contextSize`,
             *     `cacheType`, `flashAttention` when the cache is quantised,
             *     and `memoryMargin` when a margin was asked for. `gpuLayers`
             *     is never among them: placement is llama.cpp's at every launch.
             */
            flags: {
                [key: string]: unknown;
            };
            /**
             * Decodetokenspersecond
             * @description Measured decode speed with an empty context.
             */
            decodeTokensPerSecond?: number | null;
            /**
             * Deepdepth
             * @description The context depth of the second measurement (2,048 for every candidate).
             */
            deepDepth?: number | null;
            /** Deepdecodetokenspersecond */
            deepDecodeTokensPerSecond?: number | null;
            /**
             * Graphicsmemorybytes
             * @description Graphics memory used when the result was loaded to confirm it, where the machine can measure it.
             */
            graphicsMemoryBytes?: number | null;
            /**
             * Sametoptokenpercent
             * @description How often the chosen cache picks the same next token as the
             *     f16 cache on the evaluation text. Null when the f16 cache was
             *     chosen, since nothing that changes answers was set.
             */
            sameTopTokenPercent?: number | null;
            /** @description Which text the quality measurement used; null when none was made. */
            evaluationSource?: components["schemas"]["ProfileBuiltEvaluationSource"] | null;
        };
        /**
         * ProfileBuiltEvaluationSource
         * @description The agent's `EvaluationTextSource`. A custom text is identified by the build, never stored.
         * @enum {string}
         */
        ProfileBuiltEvaluationSource: "bundled" | "custom";
        /**
         * ProfileMode
         * @description What to start a model as: the agent's `RuntimeMode`, with the same
         *     four values and the same meanings, copied onto
         *     `RuntimeSpec.mode` like every other launch field. A profile that
         *     does not say is `auto`, which leaves
         *     the agent to read the file's header, which is what
         *     `ModelCapabilities.embedding` and `ModelCapabilities.rerank`
         *     predict; the other three are the person's override. This
         *     component never acts on it: it holds no engine knowledge.
         * @enum {string}
         */
        ProfileMode: "auto" | "chat" | "embedding" | "reranking";
        /** ProfileRequest */
        ProfileRequest: {
            /** Lease */
            lease: string;
            /** Engine */
            engine: string;
            /** Contextsize */
            contextSize?: number | null;
            /**
             * Flags
             * @description Engine-owned launch flags chosen by the assigned agent. When supplied, these replace the legacy contextSize suggestion. Existing profiles are preserved.
             */
            flags?: {
                [key: string]: unknown;
            } | null;
        };
        /**
         * RecommendedSampling
         * @description Sampling parameters the model's author put in the file
         *     (`general.sampling.*` in GGUF or `generation_config.json` for
         *     safetensors), applied by the gateway as defaults when neither
         *     the request nor the default profile sets a value. Author values
         *     also apply when the model has no profile. A default profile with
         *     `authorSampling: false` turns them off.
         *
         *     The Library only reports these values. The gateway owns and
         *     sends every sampling value, falling back to its own defaults
         *     when no request, profile or enabled author value exists. An
         *     inference driver never substitutes its own defaults. The author's
         *     repeat penalty is not applied.
         */
        RecommendedSampling: {
            /** Temperature */
            temperature?: number | null;
            /** Topk */
            topK?: number | null;
            /** Topp */
            topP?: number | null;
            /** Minp */
            minP?: number | null;
            source?: components["schemas"]["RecommendedSamplingSource"] | null;
        };
        /**
         * RecommendedSamplingSource
         * @description Where the author stated the sampling values: `general.sampling.*`
         *     in a GGUF file, or a safetensors model's `generation_config.json`.
         * @enum {string}
         */
        RecommendedSamplingSource: "gguf" | "generation_config";
        /**
         * SafetensorsDetail
         * @description Safetensors-specific metadata. Present iff `format` is
         *     `safetensors`. **No quant tier** — a safetensors model is
         *     sized, not tiered. The one exception to "no quant fields" is
         *     `mlxQuantization` below, which is a conversion marker rather
         *     than a tier: it says which loader the directory was prepared
         *     for, not how good the weights are.
         */
        SafetensorsDetail: {
            mlxQuantization?: components["schemas"]["MlxQuantization"] | null;
            /**
             * Dtype
             * @description Dominant tensor dtype as the header declares it, e.g.
             *     `"BF16"`, `"F16"`, `"F32"`. The nearest thing to a quant
             *     tier here, and it is a precision rather than a scheme.
             */
            dtype?: string | null;
            /**
             * Shardcount
             * @description Number of `model-0000N-of-0000M.safetensors` files. Unlike
             *     GGUF, all of them are loaded together and none is "the"
             *     file — the directory is the model.
             */
            shardCount?: number | null;
            /**
             * Repoid
             * @description HuggingFace repo this came from, e.g.
             *     `"sentence-transformers/all-MiniLM-L6-v2"`, when the layout
             *     says so (a `models--<org>--<name>` cache directory, or
             *     `config.json` naming it).
             */
            repoId?: string | null;
            /**
             * Revision
             * @description Snapshot revision, when the model sits in a HuggingFace
             *     cache. Those caches hold **one directory per revision**, so
             *     without this two snapshots of one model are two
             *     indistinguishable entries. The revision named by the
             *     cache's own `refs/main` is the current one; the others are
             *     reported as skipped older revisions rather than as models.
             */
            revision?: string | null;
            /**
             * Configpath
             * @description Absolute path to `config.json`, the file that made this a model.
             */
            configPath?: string | null;
            /**
             * @description Author sampling from `generation_config.json`, reported only
             *     when `do_sample` is true. Greedy decoding contributes no
             *     sampling defaults.
             */
            recommendedSampling?: components["schemas"]["RecommendedSampling"] | null;
        };
        /**
         * SpeedProjectionMode
         * @description Changes the model's answers when on; experimental and off by default.
         *     Strata's bundled refusal-direction projection reduces refusals and
         *     also changes ordinary predictions. Upstream measures a 0.2-0.4%
         *     cost per token on identical text, not a guaranteed speed-up.
         *     Preparation uses --experimental-speed-projection on|off. Launch
         *     applies the prepared control vector and reports the applied mode;
         *     a requested mode alone is not evidence that it took effect.
         * @enum {string}
         */
        SpeedProjectionMode: "off" | "on";
        /** StrataGpuSelectionItem */
        StrataGpuSelectionItem: number;
        /** ValidationError */
        ValidationError: {
            /** Location */
            loc: (string | number)[];
            /** Message */
            msg: string;
            /** Error Type */
            type: string;
            /** Input */
            input?: unknown;
            /** Context */
            ctx?: Record<string, never>;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    list_operations_v1_run_operations_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OperationList"];
                };
            };
        };
    };
    assigned_v1_run_operations_assigned_get: {
        parameters: {
            query?: {
                node?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OperationList"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_operation_v1_run_operations__id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Operation"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    submit_v1_run_operations__id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Intent"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Operation"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    dismiss_v1_run_operations__id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    answer_v1_run_operations__id__answer_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Answer"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Operation"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cancel_v1_run_operations__id__cancel_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Operation"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    claim_v1_run_operations__id__claim_post: {
        parameters: {
            query?: {
                node?: string | null;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClaimedOperation"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    checkpoint_v1_run_operations__id__checkpoint_post: {
        parameters: {
            query?: {
                node?: string | null;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Checkpoint"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Operation"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    profile_v1_run_operations__id__profile_post: {
        parameters: {
            query?: {
                node?: string | null;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProfileRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Operation"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    prepared_model_v1_run_operations__id__prepared_post: {
        parameters: {
            query?: {
                node?: string | null;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PreparedRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Operation"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    prepared_file_state_v1_run_operations__id__files_state_post: {
        parameters: {
            query?: {
                node?: string | null;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PreparedFileRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PreparedFileState"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    prepared_file_chunk_v1_run_operations__id__files_put: {
        parameters: {
            query: {
                path: string;
                offset: number;
                lease: string;
                node?: string | null;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/octet-stream": string;
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PreparedFileState"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    prepared_file_complete_v1_run_operations__id__files_complete_post: {
        parameters: {
            query?: {
                node?: string | null;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PreparedFileComplete"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PreparedFileState"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
}
