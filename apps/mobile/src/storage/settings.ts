import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "wortkniff:settings:notifications";
const BETA_GAMES_KEY = "wortkniff:settings:betaGames";
const BACKGROUND_KEY = "wortkniff:settings:background";

export type BackgroundSetting = "nature" | "classic" | "static";

export async function loadBackgroundSetting(): Promise<BackgroundSetting> {
  try {
    const value = await AsyncStorage.getItem(BACKGROUND_KEY);
    return value === "classic" || value === "static" ? value : "nature";
  } catch {
    return "nature";
  }
}

export async function saveBackgroundSetting(value: BackgroundSetting): Promise<void> {
  await AsyncStorage.setItem(BACKGROUND_KEY, value);
}

export async function loadBetaGamesEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(BETA_GAMES_KEY)) === "true";
  } catch {
    return false;
  }
}

export async function saveBetaGamesEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(BETA_GAMES_KEY, String(enabled));
}

export type NotificationSettings = {
  enabled: boolean;
  hour: number;
  hintWalletEnabled: boolean;
  minute: number;
  unfinishedEnabled: boolean;
};

const DEFAULTS: NotificationSettings = {
  enabled: false,
  hour: 18,
  hintWalletEnabled: true,
  minute: 0,
  unfinishedEnabled: true,
};

export async function loadNotificationSettings(): Promise<NotificationSettings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

export async function saveNotificationSettings(settings: NotificationSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Settings are nice-to-have; gameplay should not crash if storage is unavailable.
  }
}
