import { describe, expect, it } from "vitest";

import {
  PLUGIN_NAME,
  SERVER_NAME,
  antigravityMcpConfig,
  KEY_VARIABLE,
  claudeCodeMcpCommand,
  geminiCliMcpConfig,
  mcpAddress,
  pluginFiles,
  pluginZip,
} from "./antigravityPlugin";
import { crc32, unzip } from "./zip";

const KEY = "ep-EXAMPLE-NOT-A-REAL-KEY";
const ADDRESS = "http://192.168.1.20:8080/mcp";

describe("mcpAddress", () => {
  it("puts /mcp beside /v1, not under it", () => {
    expect(mcpAddress("http://192.168.1.20:8080/v1")).toBe(ADDRESS);
    expect(mcpAddress("http://192.168.1.20:8080/v1/")).toBe(ADDRESS);
    expect(mcpAddress("http://192.168.1.20:8080/v1beta")).toBe(ADDRESS);
    expect(mcpAddress("https://gw.example/eugene/v1")).toBe("https://gw.example/eugene/mcp");
  });
});

describe("each client's own spelling", () => {
  it("gives Antigravity serverUrl and the Authorization header", () => {
    const entry = JSON.parse(antigravityMcpConfig(ADDRESS, KEY)).mcpServers[SERVER_NAME];
    expect(entry).toEqual({ serverUrl: ADDRESS, headers: { Authorization: `Bearer ${KEY}` } });
  });

  it("gives Gemini CLI httpUrl, with the key read from a variable", () => {
    const entry = JSON.parse(geminiCliMcpConfig(ADDRESS)).mcpServers[SERVER_NAME];
    expect(entry).toEqual({
      httpUrl: ADDRESS,
      headers: { Authorization: "Bearer ${" + KEY_VARIABLE + "}" },
    });
  });

  it("writes Claude Code's command with the variable, never the key", () => {
    const command = claudeCodeMcpCommand(ADDRESS);
    expect(command.startsWith("claude mcp add-json --scope user eugene-plexus '")).toBe(true);
    const json = JSON.parse(command.slice(command.indexOf("'") + 1, -1));
    expect(json).toEqual({
      type: "http",
      url: ADDRESS,
      headers: { Authorization: "Bearer ${" + KEY_VARIABLE + "}" },
    });
  });
});

describe("the plugin bundle", () => {
  it("holds plugin.json, mcp_config.json and one skill, in Antigravity's layout", () => {
    const names = pluginFiles(ADDRESS, KEY).map((f) => f.path);
    expect(names.sort()).toEqual(
      ["mcp_config.json", "plugin.json", `skills/${PLUGIN_NAME}/SKILL.md`].sort(),
    );
  });

  it("carries the chosen key and serverUrl, never url or httpUrl", () => {
    const files = unzip(pluginZip(ADDRESS, KEY));
    const config = files.find((f) => f.path === "mcp_config.json")!.text;
    const entry = JSON.parse(config).mcpServers[SERVER_NAME];
    expect(entry.serverUrl).toBe(ADDRESS);
    expect(entry.headers.Authorization).toBe(`Bearer ${KEY}`);
    // Antigravity ignores httpUrl, and a url beside serverUrl is a second
    // answer to one question.
    expect(entry).not.toHaveProperty("httpUrl");
    expect(entry).not.toHaveProperty("url");
    const manifest = JSON.parse(files.find((f) => f.path === "plugin.json")!.text);
    expect(manifest.name).toBe(PLUGIN_NAME);
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("puts the key in the config only, not in the skill", () => {
    const files = unzip(pluginZip(ADDRESS, KEY));
    const skill = files.find((f) => f.path.endsWith("SKILL.md"))!.text;
    expect(skill).toMatch(/^---\nname: /);
    expect(skill).toContain("list_models");
    expect(skill).toContain("ask_model");
    expect(skill).not.toContain(KEY);
  });
});

describe("the zip writer", () => {
  it("computes the standard CRC-32", () => {
    // The check value every CRC-32 implementation publishes.
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("writes a local header per file and one end record", () => {
    const bytes = pluginZip(ADDRESS, KEY);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const end = bytes.byteLength - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(3);
  });
});
