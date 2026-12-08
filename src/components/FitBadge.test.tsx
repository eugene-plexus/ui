import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { fitLabel } from "@/lib/starter";
import type { Fit } from "@/lib/types";

import { FitBadge } from "./FitBadge";

afterEach(cleanup);

// Row 67a: an image model's fit has no context and no KV cache.
const IMAGE_FIT: Fit = {
  verdict: "fits",
  model: "image",
  requiredBytes: 6_000_000_000,
  weightsBytes: 3_500_000_000,
  kvCacheBytes: 0,
  overheadBytes: 2_500_000_000,
  basis: "estimate",
  notes: [],
};

it("says an image fit without a context and without a KV cache", () => {
  render(<FitBadge fit={IMAGE_FIT} withContext />);
  const badge = screen.getByTestId("fit-badge");
  expect(badge).toHaveTextContent(/^fits/);
  expect(badge).not.toHaveTextContent(" at ");
  fireEvent.click(badge);
  expect(screen.getByText("model files, VAE and text encoders")).toBeInTheDocument();
  expect(screen.queryByText(/KV cache/)).toBeNull();
  expect(screen.getByText(/The memory an image takes is estimated/)).toBeInTheDocument();
  expect(fitLabel(IMAGE_FIT)).toBe("fits");
});
