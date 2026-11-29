import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({ getItem: vi.fn(), setItem: vi.fn() }));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: storage }));

import { loadBackgroundSetting, saveBackgroundSetting } from "./settings";

describe("background setting", () => {
  beforeEach(() => vi.resetAllMocks());

  it("defaults to nature for missing, invalid, or unreadable settings", async () => {
    storage.getItem.mockResolvedValueOnce(null).mockResolvedValueOnce("unknown").mockRejectedValueOnce(new Error("offline"));
    await expect(loadBackgroundSetting()).resolves.toBe("nature");
    await expect(loadBackgroundSetting()).resolves.toBe("nature");
    await expect(loadBackgroundSetting()).resolves.toBe("nature");
  });

  it("stores and restores the selected mode", async () => {
    await saveBackgroundSetting("classic");
    expect(storage.setItem).toHaveBeenCalledWith("wortkniff:settings:background", "classic");
    storage.getItem.mockResolvedValueOnce("classic").mockResolvedValueOnce("static");
    await expect(loadBackgroundSetting()).resolves.toBe("classic");
    await expect(loadBackgroundSetting()).resolves.toBe("static");
  });
});
