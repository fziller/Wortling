import { describe, expect, it } from "vitest";
import packageJson from "../../package.json";

describe("web prototype isolation", () => {
  it("uses a different Metro port from native development", () => {
    expect(packageJson.scripts["web:prototype"]).toContain("--port 8082");
    expect(packageJson.scripts.ios).not.toContain("--port 8082");
    expect(packageJson.scripts.android).not.toContain("--port 8082");
  });
});
