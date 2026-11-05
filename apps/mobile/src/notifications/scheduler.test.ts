import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  permission: vi.fn(),
  scheduled: vi.fn(),
  settings: vi.fn(),
}));

vi.mock("expo-notifications", () => ({
  getPermissionsAsync: mocks.permission,
  getAllScheduledNotificationsAsync: vi.fn().mockResolvedValue([]),
  scheduleNotificationAsync: mocks.scheduled,
  SchedulableTriggerInputTypes: { DATE: "date" },
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("@/config/runtime", () => ({ isDebugBuild: false }));
vi.mock("@/storage/settings", () => ({ loadNotificationSettings: mocks.settings }));
vi.mock("@/dailyKniffe", () => ({ generateDailyKniffe: vi.fn(), getDailyKniffeSummary: vi.fn(), isDailyKniffCompleted: vi.fn() }));
vi.mock("@/games/registry", () => ({ gameRegistry: {}, games: [] }));
vi.mock("@/storage/progress", () => ({ loadProgressForGames: vi.fn() }));

import { scheduleDailyReminder, scheduleHintWalletFullReminder } from "./scheduler";

describe("notification scheduling without permission", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.permission.mockResolvedValue({ status: "undetermined" });
    mocks.settings.mockResolvedValue({ enabled: true, hintWalletEnabled: true, hour: 18, minute: 0 });
  });

  it("does not schedule reminders before permission is granted", async () => {
    await scheduleDailyReminder();
    await scheduleHintWalletFullReminder(Date.now() + 60_000);

    expect(mocks.permission).toHaveBeenCalledTimes(2);
    expect(mocks.scheduled).not.toHaveBeenCalled();
  });

  it("continues scheduling hint reminders when permission is granted", async () => {
    mocks.permission.mockResolvedValue({ status: "granted" });
    await scheduleHintWalletFullReminder(Date.now() + 60_000);

    expect(mocks.scheduled).toHaveBeenCalledOnce();
  });
});
