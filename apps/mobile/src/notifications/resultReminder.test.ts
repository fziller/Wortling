import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getItem: vi.fn(), setItem: vi.fn(), permission: vi.fn(), request: vi.fn(),
  loadSettings: vi.fn(), saveSettings: vi.fn(), schedule: vi.fn(),
}));

vi.mock("@react-native-async-storage/async-storage", () => ({ default: { getItem: mocks.getItem, setItem: mocks.setItem } }));
vi.mock("expo-notifications", () => ({ getPermissionsAsync: mocks.permission }));
vi.mock("@/notifications/register", () => ({ requestNotificationPermission: mocks.request }));
vi.mock("@/notifications/scheduler", () => ({ scheduleDailyReminder: mocks.schedule }));
vi.mock("@/storage/settings", () => ({ loadNotificationSettings: mocks.loadSettings, saveNotificationSettings: mocks.saveSettings }));

import { enableResultReminder, prepareResultReminder } from "./resultReminder";

describe("result reminder", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getItem.mockResolvedValue(null);
    mocks.setItem.mockResolvedValue(undefined);
    mocks.permission.mockResolvedValue({ status: "undetermined", canAskAgain: true });
    mocks.loadSettings.mockResolvedValue({ enabled: false, hour: 18, minute: 0, hintWalletEnabled: true, unfinishedEnabled: true });
    mocks.saveSettings.mockResolvedValue(undefined);
    mocks.schedule.mockResolvedValue(undefined);
  });

  it("offers only once without requesting permission", async () => {
    expect(await prepareResultReminder()).toBe(true);
    expect(mocks.setItem).toHaveBeenCalledOnce();
    expect(mocks.request).not.toHaveBeenCalled();
    mocks.getItem.mockResolvedValue("1");
    expect(await prepareResultReminder()).toBe(false);
  });

  it("skips enabled reminders and denied permissions", async () => {
    mocks.permission.mockResolvedValue({ status: "denied", canAskAgain: true });
    expect(await prepareResultReminder()).toBe(false);
    mocks.permission.mockResolvedValue({ status: "granted", canAskAgain: true });
    mocks.loadSettings.mockResolvedValue({ enabled: true });
    expect(await prepareResultReminder()).toBe(false);
  });

  it("preserves settings and schedules only after permission is granted", async () => {
    mocks.request.mockResolvedValue(false);
    expect(await enableResultReminder()).toBe(false);
    expect(mocks.saveSettings).not.toHaveBeenCalled();
    mocks.request.mockResolvedValue(true);
    expect(await enableResultReminder()).toBe(true);
    expect(mocks.saveSettings).toHaveBeenCalledWith({ enabled: true, hour: 18, minute: 0, hintWalletEnabled: true, unfinishedEnabled: true });
    expect(mocks.schedule).toHaveBeenCalledOnce();
  });

  it("does not interrupt the result when storage is unavailable", async () => {
    mocks.getItem.mockRejectedValue(new Error("storage unavailable"));
    expect(await prepareResultReminder()).toBe(false);
  });
});
