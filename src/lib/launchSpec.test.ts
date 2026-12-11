/**
 * The spec Run and the profile editor both compose, as data.
 */

import { describe, expect, it } from "vitest";

import { composeSpec, contextPrefill, defaultProfileSpec, runtimeName } from "./launchSpec";
import type { LibraryModel, ModelProfile } from "./types";

const MODEL: LibraryModel = {
  id: "m1",
  path: "D:\\models\\unsloth\\Qwen3-14B-GGUF\\Qwen3-14B-UD-Q6_K_XL.gguf",
  format: "gguf",
  name: "Qwen3-14B-UD-Q6_K_XL",
  status: "present",
  contextLength: 40960,
};

const DEFAULT: ModelProfile = {
  authorSampling: true,
  id: "p1",
  name: "default",
  default: true,
  engine: "llama_cpp",
  flags: { contextSize: 32768 },
};

describe("composeSpec", () => {
  it("copies the profile onto the runtime field for field, autoStart on", () => {
    expect(composeSpec(MODEL, DEFAULT)).toEqual({
      name: "qwen3-14b-ud-q6-k-xl",
      engine: "llama_cpp",
      modelPath: MODEL.path,
      flags: { contextSize: 32768 },
      extraArgs: undefined,
      env: undefined,
      autoStart: true,
      profile: { id: "p1", name: "default" },
    });
  });

  it("records the profile whole, where the runtime's own name cuts it short", () => {
    const long: ModelProfile = {
      ...DEFAULT,
      id: "p7",
      name: "Built for Amish_Station",
      default: false,
    };
    const huihui: LibraryModel = { ...MODEL, name: "Huihui-Qwen3.8-27B-abliterated-Q6_K_L" };
    const spec = composeSpec(huihui, long);
    expect(spec.name).toBe("huihui-qwen3-8-27b-abliterated-q6-k-l-built-for-amish-statio");
    expect(spec.profile).toEqual({ id: "p7", name: "Built for Amish_Station" });
  });

  it("copies a profile's mode (MR3), so what a person chose is what starts", () => {
    for (const mode of ["chat", "embedding", "reranking"] as const) {
      expect(composeSpec(MODEL, { ...DEFAULT, mode }).mode).toBe(mode);
    }
  });

  it("sends no mode for Auto or for a profile older than modes: absent already means Auto", () => {
    expect(composeSpec(MODEL, DEFAULT)).not.toHaveProperty("mode", expect.anything());
    expect(composeSpec(MODEL, { ...DEFAULT, mode: "auto" }).mode).toBeUndefined();
  });

  it("sends autoStart false for Skip, and nothing else changes", () => {
    const spec = composeSpec(MODEL, DEFAULT, { autoStart: false });
    expect(spec.autoStart).toBe(false);
    expect(spec.name).toBe("qwen3-14b-ud-q6-k-xl");
  });

  it("never sets host or port: the agent owns both", () => {
    const spec = composeSpec(MODEL, DEFAULT) as Record<string, unknown>;
    expect("host" in spec).toBe(false);
    expect("port" in spec).toBe(false);
  });
});

describe("runtimeName", () => {
  it("is the model's slug for the default profile and gains the profile's name otherwise", () => {
    expect(runtimeName(MODEL, { name: "default", default: true })).toBe("qwen3-14b-ud-q6-k-xl");
    expect(runtimeName(MODEL, { name: "long context", default: false })).toBe(
      "qwen3-14b-ud-q6-k-xl-long-context",
    );
  });
});

describe("defaultProfileSpec", () => {
  it("is named default, marked default, and carries only the context that fits", () => {
    expect(defaultProfileSpec("llama_cpp", 75_520)).toEqual({
      name: "default",
      engine: "llama_cpp",
      default: true,
      authorSampling: true,
      flags: { contextSize: 75_520 },
      extraArgs: [],
      env: {},
    });
  });

  it("leaves the context to the engine when nothing fits better", () => {
    expect(defaultProfileSpec("llama_cpp", null).flags).toEqual({});
  });
});

describe("contextPrefill", () => {
  it("is the agent's number when it is below the model's own context", () => {
    expect(contextPrefill(75_520, 262_144)).toBe(75_520);
  });
  it("is null when the model's own context already fits, or nobody said", () => {
    expect(contextPrefill(262_144, 262_144)).toBeNull();
    expect(contextPrefill(300_000, 262_144)).toBeNull();
    expect(contextPrefill(null, 262_144)).toBeNull();
    expect(contextPrefill(undefined, 262_144)).toBeNull();
    expect(contextPrefill(0, 262_144)).toBeNull();
  });
  it("is the agent's number when the model did not say how long its context is", () => {
    expect(contextPrefill(16_384, null)).toBe(16_384);
  });
});

describe("an image model's parts and LoRAs (row 67a)", () => {
  const FLUX: LibraryModel = {
    id: "f1",
    path: "/models/flux/flux1-dev-Q4_K_S.gguf",
    format: "gguf",
    name: "flux1-dev-Q4_K_S",
    status: "present",
    kind: "model",
    task: "image_generation",
    image: {
      layout: "diffusion",
      family: "flux",
      slots: [
        {
          id: "vae",
          kind: "vae",
          required: true,
          path: "/models/flux/ae.safetensors",
          source: "same_folder",
        },
        {
          id: "clip_l",
          kind: "text_encoder",
          required: true,
          path: "/models/flux/clip_l.safetensors",
          source: "same_folder",
        },
        {
          id: "t5xxl",
          kind: "text_encoder",
          required: true,
          source: "none",
          need: "a T5-XXL text encoder",
        },
      ],
      missing: ["text_encoder"],
    },
  };
  const PROFILE: ModelProfile = {
    authorSampling: true,
    id: "p2",
    name: "default",
    default: true,
    engine: "sd_cpp",
    flags: {},
    slots: {
      t5xxl: "/models/enc/t5xxl_fp16.safetensors",
      vae: "/models/vae/better-ae.safetensors",
    },
    loras: [
      { path: "/models/loras/style.safetensors", weight: 0.8 },
      { path: "/models/loras/detail.safetensors", weight: 0.4 },
    ],
  };

  it("sends the Library's automatic parts, the profile's picks over them, and the stack in order", () => {
    const spec = composeSpec(FLUX, PROFILE);
    expect(spec.slots).toEqual({
      vae: "/models/vae/better-ae.safetensors",
      clip_l: "/models/flux/clip_l.safetensors",
      t5xxl: "/models/enc/t5xxl_fp16.safetensors",
    });
    expect(spec.loras).toEqual(PROFILE.loras);
  });

  it("sends neither for a language model", () => {
    const spec = composeSpec(MODEL, DEFAULT);
    expect(spec).not.toHaveProperty("slots");
    expect(spec).not.toHaveProperty("loras");
  });
});

describe("a language model's adapters (row 61)", () => {
  it("copies the profile's adapters onto the runtime, so Launch and Run declare them alike", () => {
    const adapters = [
      { name: "shakespeare", path: "/models/loras/moe_shakespeare15M.gguf", rank: 64 },
    ];
    const spec = composeSpec(MODEL, { ...DEFAULT, adapters });
    expect(spec.adapters).toEqual(adapters);
    expect(spec.adapters).not.toBe(adapters);
  });

  it("sends no adapters when the profile holds none", () => {
    expect(composeSpec(MODEL, DEFAULT)).not.toHaveProperty("adapters");
    expect(composeSpec(MODEL, { ...DEFAULT, adapters: [] })).not.toHaveProperty("adapters");
  });
});
