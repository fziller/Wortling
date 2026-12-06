import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({ getItem: vi.fn(), getAllKeys: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() }));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: storage }));

import { claimFirstInstallOnboarding } from "./storage";

beforeEach(() => {
  vi.resetAllMocks();
  storage.getItem.mockResolvedValue(null);
  storage.getAllKeys.mockResolvedValue([]);
  storage.setItem.mockResolvedValue(undefined);
});

describe("claimFirstInstallOnboarding", () => {
  it("claims a fresh onboarding only once", async () => {
    expect(await claimFirstInstallOnboarding(false)).toBe(true);
    storage.getItem.mockResolvedValue("1");
    expect(await claimFirstInstallOnboarding(false)).toBe(false);
  });

  it("does not claim an already completed onboarding", async () => {
    expect(await claimFirstInstallOnboarding(true)).toBe(false);
    expect(storage.setItem).toHaveBeenCalled();
  });

  it("does not risk a duplicate if storage fails", async () => {
    storage.setItem.mockRejectedValue(new Error("storage unavailable"));
    expect(await claimFirstInstallOnboarding(false)).toBe(false);
  });
});
