import { afterEach, describe, expect, it, vi } from "vitest";

async function config(platform: string, isDevice: boolean | undefined, apiKey: string) {
  vi.resetModules();
  vi.stubEnv("EXPO_PUBLIC_POSTHOG_API_KEY", apiKey);
  vi.doMock("expo-device", () => ({ isDevice }));
  vi.doMock("react-native", () => ({ Platform: { OS: platform } }));
  vi.doMock("posthog-react-native", () => ({ PostHogProvider: () => null }));
  return (await import("./posthog")).posthogConfig;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("PostHog device filtering", () => {
  it("disables the SDK on iOS simulators and Android emulators", async () => {
    expect((await config("ios", false, "key")).options.disabled).toBe(true);
    expect((await config("android", false, "key")).options.disabled).toBe(true);
    expect((await config("ios", undefined, "key")).options.disabled).toBe(true);
  });

  it("keeps physical devices and web enabled when a key exists", async () => {
    expect((await config("ios", true, "key")).options.disabled).toBe(false);
    expect((await config("android", true, "key")).options.disabled).toBe(false);
    expect((await config("web", false, "key")).options.disabled).toBe(false);
    expect((await config("ios", true, "")).options.disabled).toBe(true);
  });
});
