import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";

import {
  type AdapterEntry,
  AdapterFields,
  adapterChoices,
  adapterName,
  adaptersOf,
} from "./LanguageAdapters";
import type { LibraryModel } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  api: { get: vi.fn(async () => ({ models: [] })) },
}));

afterEach(cleanup);

const BASE: LibraryModel = {
  id: "base1",
  path: "/models/stories/stories15M_MOE-F16.gguf",
  format: "gguf",
  name: "stories15M_MOE-F16",
  status: "present",
  kind: "model",
  task: "text",
};

function adapter(
  id: string,
  format: "gguf" | "safetensors",
  baseModelIds: string[] | undefined,
  task: "text" | "image_generation" = "text",
): LibraryModel {
  return {
    id,
    path: format === "gguf" ? `/models/loras/${id}.gguf` : `/models/loras/${id}`,
    format,
    name: id,
    status: "present",
    kind: "lora",
    lora: { task, baseModelIds, rank: 64 },
  };
}

const LIBRARY = [
  adapter("moe_shakespeare15M", "gguf", ["base1"]),
  adapter("unplaced", "gguf", []),
  adapter("other-base", "gguf", ["base2"]),
  adapter("folder-adapter", "safetensors", ["base1"]),
  adapter("flux-style", "safetensors", undefined, "image_generation"),
];

it("names an adapter after its file, in the characters a model id allows, never twice", () => {
  expect(adapterName("/models/loras/moe_shakespeare15M.gguf", [])).toBe("moe_shakespeare15M");
  expect(adapterName("D:\\loras\\my adapter (v2).gguf", [])).toBe("my-adapter-v2");
  expect(adapterName("/models/loras/sql-lora", [])).toBe("sql-lora");
  expect(adapterName("/models/loras/sql-lora", ["sql-lora"])).toBe("sql-lora-2");
  expect(adapterName("/models/loras/_.gguf", [])).toBe("adapter");
  expect(adapterName(`/x/${"a".repeat(80)}.gguf`, []).length).toBeLessThanOrEqual(64);
});

it("offers only text adapters in the engine's format that are not known to fit another model", () => {
  const gguf = adapterChoices(BASE, "llama_cpp", LIBRARY);
  expect(gguf.map((c) => [c.item.id, c.matched])).toEqual([
    ["moe_shakespeare15M", true],
    ["unplaced", false],
  ]);
  const folders = adapterChoices(BASE, "vllm", LIBRARY);
  expect(folders.map((c) => c.item.id)).toEqual(["folder-adapter"]);
  // An engine that loads no adapters is offered none.
  expect(adapterChoices(BASE, "sd_cpp", LIBRARY)).toEqual([]);
});

it("lists a model's adapters for its Library row: those whose base is this model", () => {
  expect(adaptersOf(BASE, LIBRARY).map((a) => a.id)).toEqual([
    "moe_shakespeare15M",
    "folder-adapter",
  ]);
});

function Harness({ onState }: { onState: (adapters: AdapterEntry[]) => void }) {
  const [adapters, setAdapters] = useState<AdapterEntry[]>([]);
  onState(adapters);
  return (
    <AdapterFields
      model={BASE}
      engine="llama_cpp"
      adapters={adapters}
      onAdapters={setAdapters}
      library={LIBRARY}
    />
  );
}

it("adds, renames and removes adapters, and says the base of an unplaced one is not in the Library", () => {
  let seen: AdapterEntry[] = [];
  render(<Harness onState={(a) => (seen = a)} />);
  const choose = screen.getByLabelText("Adapter to add") as HTMLSelectElement;
  expect(Array.from(choose.options, (o) => o.textContent)).toEqual([
    "choose an adapter",
    "moe_shakespeare15M",
    "unplaced (base not in your Library)",
  ]);
  fireEvent.change(choose, { target: { value: "/models/loras/moe_shakespeare15M.gguf" } });
  fireEvent.click(screen.getByRole("button", { name: "add adapter" }));
  expect(seen).toEqual([
    { name: "moe_shakespeare15M", path: "/models/loras/moe_shakespeare15M.gguf", rank: 64 },
  ]);
  fireEvent.change(screen.getByLabelText("Name of moe_shakespeare15M.gguf"), {
    target: { value: "shakespeare" },
  });
  expect(seen[0]!.name).toBe("shakespeare");
  expect(screen.getByTestId("adapter-row")).toHaveTextContent(":shakespeare");
  fireEvent.click(screen.getByRole("button", { name: "Remove shakespeare" }));
  expect(seen).toEqual([]);
});

it("says a name a model id cannot carry is wrong, before the Library refuses it", () => {
  render(<Harness onState={() => {}} />);
  const choose = screen.getByLabelText("Adapter to add");
  fireEvent.change(choose, { target: { value: "/models/loras/unplaced.gguf" } });
  fireEvent.click(screen.getByRole("button", { name: "add adapter" }));
  fireEvent.change(screen.getByLabelText("Name of unplaced.gguf"), {
    target: { value: "a:b" },
  });
  expect(screen.getByTestId("adapter-name-problem")).toHaveTextContent(
    "letters, digits, dot, dash and underscore",
  );
});
