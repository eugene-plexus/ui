import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { ImagePartsFacts, ImagePartsFields, type LoraEntry, savedSlot } from "./ImageParts";
import type { LibraryModel } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  api: { get: vi.fn(async () => ({ models: [] })) },
}));

afterEach(cleanup);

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
        id: "text_encoder",
        kind: "text_encoder",
        required: true,
        source: "none",
        need: "a text encoder",
      },
    ],
    missing: ["text_encoder"],
  },
};

function part(id: string, role: "vae" | "text_encoder", slot?: string): LibraryModel {
  return {
    id,
    path: `/models/parts/${id}.safetensors`,
    format: "safetensors",
    name: id,
    status: "present",
    kind: "component",
    component: { role, slot },
  };
}

function lora(id: string, baseFamily: string): LibraryModel {
  return {
    id,
    path: `/models/loras/${id}.safetensors`,
    format: "safetensors",
    name: id,
    status: "present",
    kind: "lora",
    lora: { baseFamily },
  };
}

const LIBRARY = [
  part("t5xxl_fp16", "text_encoder", "t5xxl"),
  part("better-ae", "vae"),
  lora("style", "flux"),
  lora("sdxl-detail", "sdxl"),
];

function Harness({
  onState,
  initialLoras = [],
}: {
  onState: (slots: Record<string, string>, loras: LoraEntry[]) => void;
  initialLoras?: LoraEntry[];
}) {
  const [slots, setSlots] = useState<Record<string, string>>({});
  const [loras, setLoras] = useState<LoraEntry[]>(initialLoras);
  onState(slots, loras);
  return (
    <ImagePartsFields
      model={FLUX}
      slots={slots}
      onSlots={setSlots}
      loras={loras}
      onLoras={setLoras}
      library={LIBRARY}
    />
  );
}

it("saves a missing text encoder under the encoder's own slot, and offers only parts of that role", () => {
  let seen: Record<string, string> = {};
  render(<Harness onState={(s) => (seen = s)} />);
  const encoder = screen.getByTestId("slot-text_encoder") as HTMLSelectElement;
  expect(Array.from(encoder.options, (o) => o.textContent)).toEqual([
    "automatic: none found",
    "t5xxl_fp16",
  ]);
  fireEvent.change(encoder, { target: { value: "/models/parts/t5xxl_fp16.safetensors" } });
  expect(seen).toEqual({ t5xxl: "/models/parts/t5xxl_fp16.safetensors" });
  // The placeholder row shows the pick it was saved as.
  expect((screen.getByTestId("slot-text_encoder") as HTMLSelectElement).value).toBe(
    "/models/parts/t5xxl_fp16.safetensors",
  );
  // The automatic VAE is the default; a pick replaces it, and clearing returns to it.
  const vae = screen.getByTestId("slot-vae") as HTMLSelectElement;
  expect(vae.options[0]!.textContent).toBe("automatic: ae.safetensors");
  fireEvent.change(vae, { target: { value: "/models/parts/better-ae.safetensors" } });
  expect(seen.vae).toBe("/models/parts/better-ae.safetensors");
  fireEvent.change(vae, { target: { value: "" } });
  expect(seen).not.toHaveProperty("vae");
});

it("adds, weighs, reorders and removes LoRAs, warning about another family without refusing", () => {
  let stack: LoraEntry[] = [];
  render(<Harness onState={(_, l) => (stack = l)} />);
  const choose = screen.getByLabelText("LoRA to add");
  fireEvent.change(choose, { target: { value: "/models/loras/style.safetensors" } });
  fireEvent.click(screen.getByRole("button", { name: "add LoRA" }));
  fireEvent.change(choose, { target: { value: "/models/loras/sdxl-detail.safetensors" } });
  fireEvent.click(screen.getByRole("button", { name: "add LoRA" }));
  expect(stack).toEqual([
    { path: "/models/loras/style.safetensors", weight: 1 },
    { path: "/models/loras/sdxl-detail.safetensors", weight: 1 },
  ]);
  expect(screen.getByTestId("lora-warning")).toHaveTextContent("made for sdxl; this model is flux");
  fireEvent.change(screen.getByLabelText("Weight of sdxl-detail"), { target: { value: "0.4" } });
  fireEvent.click(screen.getByRole("button", { name: "Move sdxl-detail up" }));
  expect(stack).toEqual([
    { path: "/models/loras/sdxl-detail.safetensors", weight: 0.4 },
    { path: "/models/loras/style.safetensors", weight: 1 },
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Remove style" }));
  expect(stack).toEqual([{ path: "/models/loras/sdxl-detail.safetensors", weight: 0.4 }]);
});

it("says which parts a model has, where each came from, and what is missing", () => {
  render(<ImagePartsFacts model={FLUX} />);
  expect(screen.getByTestId("image-slot-vae")).toHaveTextContent(
    "VAE: ae.safetensors (found beside it)",
  );
  expect(screen.getByTestId("image-slot-text_encoder")).toHaveTextContent(
    "text encoder: missing — a text encoder",
  );
  expect(screen.getByTestId("image-missing")).toHaveTextContent(
    "Pick the missing text encoder in a settings profile",
  );
});

it("saves an encoder whose file does not say its slot as llm", () => {
  expect(savedSlot("text_encoder", part("qwen3-4b", "text_encoder"))).toBe("llm");
  expect(savedSlot("vae", part("ae", "vae"))).toBe("vae");
});

it("never offers a language model's adapter to an image model's stack (row 61)", () => {
  const text: LibraryModel = {
    id: "moe",
    path: "/models/loras/moe_shakespeare15M.gguf",
    format: "gguf",
    name: "moe_shakespeare15M",
    status: "present",
    kind: "lora",
    lora: { task: "text", baseModelIds: ["base1"] },
  };
  render(
    <ImagePartsFields
      model={FLUX}
      slots={{}}
      onSlots={() => {}}
      loras={[]}
      onLoras={() => {}}
      library={[...LIBRARY, text]}
    />,
  );
  const choose = screen.getByLabelText("LoRA to add") as HTMLSelectElement;
  expect(Array.from(choose.options, (o) => o.textContent)).not.toContain("moe_shakespeare15M");
});

it("says a language model's adapter is used from a language model's profile", () => {
  render(
    <ImagePartsFacts
      model={{
        id: "moe",
        path: "/models/loras/moe_shakespeare15M.gguf",
        format: "gguf",
        name: "moe_shakespeare15M",
        status: "present",
        kind: "lora",
        lora: { task: "text", rank: 64, baseModelIds: [] },
      }}
    />,
  );
  expect(screen.getByTestId("lora-facts")).toHaveTextContent(
    "Language model adapter, rank 64. Its base model is not in your Library.",
  );
});
