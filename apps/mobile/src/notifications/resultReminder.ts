import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

import { requestNotificationPermission } from "@/notifications/register";
import { scheduleDailyReminder } from "@/notifications/scheduler";
import { loadNotificationSettings, saveNotificationSettings } from "@/storage/settings";

const PROMPT_KEY = "wortkniff:result-reminder-prompt:v1";

export async function prepareResultReminder(): Promise<boolean> {
  try {
    const [seen, settings, permission] = await Promise.all([
      AsyncStorage.getItem(PROMPT_KEY),
      loadNotificationSettings(),
      Notifications.getPermissionsAsync(),
    ]);
    if (seen || settings.enabled || permission.status === "denied" || (permission.status !== "granted" && !permission.canAskAgain)) return false;
    await AsyncStorage.setItem(PROMPT_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

export async function enableResultReminder(): Promise<boolean> {
  const granted = await requestNotificationPermission();
  if (!granted) return false;
  const settings = await loadNotificationSettings();
  await saveNotificationSettings({ ...settings, enabled: true });
  await scheduleDailyReminder().catch(() => {});
  return true;
}
