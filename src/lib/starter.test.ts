import { describe, expect, it } from "vitest";

import {
  contextLabel,
  downloadSize,
  fitLabel,
  hubOffline,
  licenceNote,
  orderedModels,
  rankedOn,
  recommendedModel,
  shortName,
  sourceLine,
  starterArchitectures,
} from "./starter";
import type { EngineDescriptor, Fit, StarterModel, StarterSet } from "./types";

function fit(verdict: Fit["verdict"], contextLength: number): Fit {
  return {
    verdict,
    requiredBytes: 1,
    weightsBytes: 1,
    kvCacheBytes: 1,
    overheadBytes: 1,
    contextLength,
    basis: "metadata",
  } as Fit;
}

function model(sizeClass: string, sizeBytes: number) {
  return {
    sizeClass,
    baseModel: `Vendor/Model-${sizeClass}`,
    repo: `pub/Model-${sizeClass}-GGUF`,
    file: "m.gguf",
    label: "Q4_K_M",
    sizeBytes,
    why: "most downloaded",
  };
}

const SET = {
  rankedAt: "2026-12-12T09:30:00Z",
  hub: "Hugging Face",
  hubReachable: true,
  source: "hub",
  models: [model("4B", 2e9), model("30B", 16e9), model("8B", 5e9)],
  recommended: { sizeClass: "30B", reason: "because" },
} as unknown as StarterSet;

describe("contextLabel", () => {
  it("writes powers of two the way people write them", () => {
    expect(contextLabel(32768)).toBe("32k");
    expect(contextLabel(262144)).toBe("256k");
    expect(contextLabel(4096)).toBe("4k");
  });

  it("keeps the digits of a number that is not a round multiple", () => {
    // 75,520 is what `maxContextLength` hands back, and it goes into a
    // profile's `-c`. A rounded `75k` would be a number nobody can type.
    expect(contextLabel(75520)).toBe("75,520");
    expect(contextLabel(512)).toBe("512");
  });
});

describe("fitLabel", () => {
  it("names the context the verdict depends on", () => {
    // §0: the badge read a bare `fits` while the context sat in a
    // tooltip, so the verdict looked like a property of the model rather
    // than of the model and a number the person can change.
    expect(fitLabel(fit("fits", 32768))).toBe("fits at 32k");
    expect(fitLabel({ ...fit("split", 131072), offload: "layers" })).toBe(
      "partial offload at 128k",
    );
    expect(fitLabel(fit("no", 8192))).toBe("too large at 8k");
  });

  it("names a split with its experts in RAM as that, never as a dense spill", () => {
    // A3c: the starter set recommends a 30B-A3B to an 8 GB card, and its
    // badge read "partial offload" -- the dense-spill wording.
    expect(fitLabel({ ...fit("split", 16384), offload: "experts" })).toBe("experts in RAM at 16k");
    // Not known is neither: a catalogue estimate before the file is read.
    expect(fitLabel(fit("split", 16384))).toBe("needs RAM too at 16k");
  });

  it("says unknown rather than inventing a verdict", () => {
    expect(fitLabel(null)).toBe("unknown");
    expect(fitLabel(undefined)).toBe("unknown");
  });
});

describe("rankedOn", () => {
  it("renders the date the hub's ranking was made", () => {
    expect(rankedOn(SET)).toContain("2026");
  });

  it("is null rather than Invalid Date for a broken or missing value", () => {
    expect(rankedOn({ ...SET, rankedAt: "not-a-date" } as StarterSet)).toBeNull();
    expect(rankedOn({ ...SET, rankedAt: undefined } as StarterSet)).toBeNull();
    expect(rankedOn(null)).toBeNull();
  });
});

describe("sourceLine", () => {
  it("names the hub and the date the downloads were counted", () => {
    // Row 80: the picks are the hub's most downloaded, not a list we keep.
    const line = sourceLine(SET);
    expect(line).toMatch(/^Most downloaded on Hugging Face, as of .*2026\.$/);
  });

  it("names an operator's own list as theirs, with no hub date", () => {
    const own = { ...SET, source: "configured", rankedAt: undefined, hub: undefined };
    expect(sourceLine(own as StarterSet)).toBe(
      "Your own list, from the Library's Starter model list.",
    );
  });

  it("says nothing when there is no set or no date", () => {
    expect(sourceLine(null)).toBeNull();
    expect(sourceLine({ ...SET, rankedAt: undefined } as StarterSet)).toBeNull();
  });
});

describe("hubOffline", () => {
  it("is true only when the hub answer says the hub could not be reached", () => {
    expect(hubOffline({ ...SET, hubReachable: false } as StarterSet)).toBe(true);
    expect(hubOffline(SET)).toBe(false);
    // An operator's list never asks the hub, so it is never offline.
    expect(hubOffline({ ...SET, source: "configured", hubReachable: false } as StarterSet)).toBe(
      false,
    );
    expect(hubOffline(null)).toBe(false);
  });
});

describe("licenceNote", () => {
  it("marks a licence outside the common open ones and hides nothing", () => {
    // S80-C3: no licence filter; the mark is the whole treatment.
    const m = SET.models[0] as StarterModel;
    expect(licenceNote({ ...m, openLicense: false })).toBe(
      "read the licence before commercial use",
    );
    expect(licenceNote({ ...m, openLicense: true })).toBeNull();
    expect(licenceNote({ ...m, openLicense: undefined })).toBeNull();
  });
});

describe("starterArchitectures", () => {
  it("is the llama.cpp engine's gguf architectures, once each, sorted", () => {
    const engines = [
      {
        engine: "vllm",
        accepts: [{ format: "safetensors", architectures: ["Gemma3ForCausalLM"] }],
      },
      {
        engine: "llama_cpp",
        accepts: [
          { format: "gguf", architectures: ["qwen3", "llama"] },
          { format: "gguf", architectures: ["llama", "gemma4"] },
        ],
      },
    ] as unknown as EngineDescriptor[];
    expect(starterArchitectures(engines)).toEqual(["gemma4", "llama", "qwen3"]);
  });

  it("is null when there is no llama.cpp list to send", () => {
    expect(starterArchitectures(null)).toBeNull();
    expect(starterArchitectures([])).toBeNull();
    expect(
      starterArchitectures([{ engine: "llama_cpp", accepts: [] }] as unknown as EngineDescriptor[]),
    ).toBeNull();
  });
});

describe("recommendedModel", () => {
  it("resolves the recommendation against the list", () => {
    expect(recommendedModel(SET)?.sizeClass).toBe("30B");
  });

  it("is null when nothing fits, which is a recommendation with no class", () => {
    const nothing = { ...SET, recommended: { reason: "none of these fits" } } as StarterSet;
    expect(recommendedModel(nothing)).toBeNull();
  });

  it("is null for an empty set", () => {
    expect(recommendedModel(null)).toBeNull();
    expect(
      recommendedModel({ ...SET, models: [], recommended: undefined } as StarterSet),
    ).toBeNull();
  });
});

describe("orderedModels", () => {
  it("is largest first, which is how someone scans for the biggest they can run", () => {
    expect(orderedModels(SET).map((m) => m.sizeClass)).toEqual(["30B", "8B", "4B"]);
  });

  it("does not mutate the set it was given", () => {
    const before = SET.models.map((m) => m.sizeClass);
    orderedModels(SET);
    expect(SET.models.map((m) => m.sizeClass)).toEqual(before);
  });
});

describe("shortName", () => {
  it("drops the publisher, which is not what a person recognises", () => {
    expect(shortName("Qwen/Qwen3.5-4B")).toBe("Qwen3.5-4B");
    expect(shortName("no-slash")).toBe("no-slash");
  });
});

describe("downloadSize", () => {
  it("is decimal, because that is what the progress bar will count", () => {
    expect(downloadSize(2_740_937_888)).toBe("2.7 GB");
    expect(downloadSize(16_464_440_224)).toBe("16 GB");
  });
});
