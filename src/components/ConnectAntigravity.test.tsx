/**
 * The Antigravity plugin download (row 79): the zip the person gets holds the
 * key they chose and Antigravity's own spelling, `serverUrl`.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SERVER_NAME } from "@/lib/antigravityPlugin";
import { unzip } from "@/lib/zip";

import { ConnectAntigravity } from "./ConnectAntigravity";

afterEach(() => vi.restoreAllMocks());

/** Catch the Blob handed to the download link, and its file name. */
function catchDownload(): { blob: () => Blob; name: () => string } {
  let blob: Blob | null = null;
  let name = "";
  if (!("createObjectURL" in URL)) {
    Object.assign(URL, { createObjectURL: () => "", revokeObjectURL: () => {} });
  }
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => {
    blob = b as Blob;
    return "blob:test";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    name = this.download;
  });
  return { blob: () => blob!, name: () => name };
}

async function configIn(blob: Blob) {
  const bytes = new Uint8Array(
    await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(blob);
    }),
  );
  const files = unzip(bytes);
  return JSON.parse(files.find((f) => f.path === "mcp_config.json")!.text).mcpServers[SERVER_NAME];
}

describe("the Antigravity plugin download", () => {
  it("puts the key the person pasted into the plugin, with serverUrl", async () => {
    const caught = catchDownload();
    render(<ConnectAntigravity baseUrl="http://192.168.1.20:8080/v1" freshKey={null} />);
    expect(screen.getByTestId("antigravity-download")).toBeDisabled();
    expect(screen.getByTestId("antigravity-missing")).toHaveTextContent(/Make a key/);

    fireEvent.change(screen.getByTestId("antigravity-key"), {
      target: { value: "  pasted-EXAMPLE-key  " },
    });
    fireEvent.click(screen.getByTestId("antigravity-download"));

    expect(caught.name()).toBe("eugene-plexus-antigravity-plugin.zip");
    const entry = await configIn(caught.blob());
    expect(entry.serverUrl).toBe("http://192.168.1.20:8080/mcp");
    expect(entry.headers.Authorization).toBe("Bearer pasted-EXAMPLE-key");
    expect(entry).not.toHaveProperty("httpUrl");
    expect(entry).not.toHaveProperty("url");
  });

  it("starts from the key just made", async () => {
    const caught = catchDownload();
    render(<ConnectAntigravity baseUrl="http://192.168.1.20:8080/v1" freshKey="fresh-EXAMPLE" />);
    fireEvent.click(screen.getByTestId("antigravity-download"));
    expect((await configIn(caught.blob())).headers.Authorization).toBe("Bearer fresh-EXAMPLE");
  });

  it("keeps a key the person typed when a new key is made", () => {
    const { rerender } = render(
      <ConnectAntigravity baseUrl="http://192.168.1.20:8080/v1" freshKey={null} />,
    );
    fireEvent.change(screen.getByTestId("antigravity-key"), {
      target: { value: "typed-EXAMPLE" },
    });
    rerender(<ConnectAntigravity baseUrl="http://192.168.1.20:8080/v1" freshKey="fresh-EXAMPLE" />);
    expect(screen.getByTestId("antigravity-key")).toHaveValue("typed-EXAMPLE");
  });

  it("takes a key made after the card opened, when none was typed", () => {
    const { rerender } = render(
      <ConnectAntigravity baseUrl="http://192.168.1.20:8080/v1" freshKey={null} />,
    );
    rerender(<ConnectAntigravity baseUrl="http://192.168.1.20:8080/v1" freshKey="fresh-EXAMPLE" />);
    expect(screen.getByTestId("antigravity-key")).toHaveValue("fresh-EXAMPLE");
  });

  it("says why it cannot make one without an address", () => {
    render(<ConnectAntigravity baseUrl="" freshKey="fresh-EXAMPLE" />);
    expect(screen.getByTestId("antigravity-download")).toBeDisabled();
    expect(screen.getByTestId("antigravity-missing")).toHaveTextContent(/address is not known/);
  });
});
