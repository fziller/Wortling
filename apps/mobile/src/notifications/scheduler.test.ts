import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  permission: vi.fn(),
  scheduled: vi.fn(),
  settings: vi.fn(),
  list: vi.fn(),
  cancel: vi.fn(),
  progress: vi.fn(),
  summary: vi.fn(),
}));

vi.mock("expo-notifications", () => ({
  getPermissionsAsync: mocks.permission,
  getAllScheduledNotificationsAsync: mocks.list,
  cancelScheduledNotificationAsync: mocks.cancel,
  scheduleNotificationAsync: mocks.scheduled,
  SchedulableTriggerInputTypes: { DATE: "date" },
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("@/config/runtime", () => ({ isDebugBuild: false }));
vi.mock("@/storage/settings", () => ({ loadNotificationSettings: mocks.settings }));
vi.mock("@/dailyKniffe", () => ({ generateDailyKniffe: () => [{ gameId: "a" }, { gameId: "b" }, { gameId: "c" }], getDailyKniffeSummary: mocks.summary, isDailyKniffCompleted: (progress: { status?: string } | undefined) => progress?.status === "won" }));
vi.mock("@/games/registry", () => ({ gameRegistry: {}, games: [] }));
vi.mock("@/storage/progress", () => ({ loadProgressForGames: mocks.progress }));

import { scheduleDailyReminder, scheduleHintWalletFullReminder } from "./scheduler";

describe("notification scheduling without permission", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.permission.mockResolvedValue({ status: "undetermined" });
    mocks.settings.mockResolvedValue({ enabled: true, hintWalletEnabled: true, hour: 18, minute: 0 });
    mocks.list.mockResolvedValue([]);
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

describe("daily reminders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 15, 12));
    mocks.settings.mockResolvedValue({ enabled: true, unfinishedEnabled: true, hour: 18, minute: 0 });
    mocks.permission.mockResolvedValue({ status: "granted" });
    mocks.list.mockResolvedValue([{ identifier: "wortkniff-unfinished-reminder:old" }]);
    mocks.cancel.mockResolvedValue(undefined);
    mocks.scheduled.mockResolvedValue(undefined);
    mocks.progress.mockResolvedValue({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("cancels stale reminders and does not schedule today's reminders when all kniffe are won", async () => {
    mocks.summary.mockReturnValue({ total: 3, completed: 3 });
    await scheduleDailyReminder();
    expect(mocks.cancel).toHaveBeenCalledWith("wortkniff-unfinished-reminder:old");
    expect(mocks.progress).toHaveBeenCalledWith(["a", "b", "c"], expect.any(String), "daily");
    expect(mocks.scheduled).not.toHaveBeenCalled();
  });

  it("schedules the evening reminder when some kniffe remain open", async () => {
    mocks.summary.mockReturnValue({ total: 3, completed: 2 });
    await scheduleDailyReminder();
    expect(mocks.scheduled).toHaveBeenCalledWith(expect.objectContaining({
      identifier: expect.stringContaining("wortkniff-unfinished-reminder:"),
      content: expect.objectContaining({ title: "Noch 1 Tageskniff offen" }),
    }));
  });

  it("serializes overlapping rebuilds", async () => {
    mocks.summary.mockReturnValue({ total: 3, completed: 3 });
    let release!: () => void;
    mocks.list.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve([]); }));
    const first = scheduleDailyReminder();
    await vi.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(1), { interval: 1 });
    const second = scheduleDailyReminder();
    await Promise.resolve();
    expect(mocks.list).toHaveBeenCalledTimes(1);
    release();
    await Promise.all([first, second]);
    expect(mocks.list).toHaveBeenCalledTimes(2);
  });
});
