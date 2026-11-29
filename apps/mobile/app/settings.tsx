import { getBuildLabel } from "@/config/buildInfo";
import { isDebugBuild } from "@/config/runtime";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import { usePostHog } from "posthog-react-native";
import { useEffect, useMemo, useState } from "react";
import { Alert, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { AppCard } from "@/components/AppCard";
import { APP_HEADER_BACKGROUND, PageHeader } from "@/components/AppHeader";
import { captureEvent } from "@/analytics/events";
import { Screen } from "@/components/Screen";
import { getBerlinDateKey } from "@/daily/date";
import { createDailyKniffeSeed, generateDailyKniffe } from "@/dailyKniffe";
import { tokens } from "@/design/tokens";
import { gameRegistry, games } from "@/games/registry";
import { clearDailyKniffeSeedOverride, loadDailyKniffeSeedOverride, saveDailyKniffeSeedOverride } from "@/storage/dailyKniffeDev";
import { loadBackgroundSetting, loadBetaGamesEnabled, loadNotificationSettings, saveBackgroundSetting, saveBetaGamesEnabled, saveNotificationSettings, type BackgroundSetting, NotificationSettings } from "@/storage/settings";
import { getBucketBooleans, getPreset, loadWordBucketSettings, saveWordBucketSettings, type WordBucketPreset, type WordBucketSettings } from "@/storage/wordBuckets";
import { requestNotificationPermission } from "@/notifications/register";
import { presentDevNotification, scheduleDailyReminder, scheduleHintWalletFullReminder } from "@/notifications/scheduler";
import { currentNews } from "@/news/current";
import { resetNews } from "@/news/storage";
import { resetOnboarding } from "@/onboarding/storage";
import { HINT_MAX_BALANCE, HINT_STORAGE_VERSION, type HintWallet } from "@/hints/types";
import { loadHintWallet, saveHintWallet } from "@/hints/storage";
import { DEBUG_HINT_INTERVALS, loadDebugHintRegenerationMs, saveDebugHintRegenerationMs } from "@/hints/debugSettings";
import { fullHintsAt } from "@/hints/wallet";
import { openStoreReviewPage } from "@/review/storeReview";

const DWDS_URL = "https://www.dwds.de/lemma/list";
const CC_BY_SA_URL = "https://creativecommons.org/licenses/by-sa/4.0/";

export default function SettingsScreen() {
  const router = useRouter();
  const posthog = usePostHog();
  const [settings, setSettings] = useState<NotificationSettings>({
    enabled: false,
    hour: 18,
    hintWalletEnabled: true,
    minute: 0,
    unfinishedEnabled: true,
  });
  const [notificationsGranted, setNotificationsGranted] = useState(false);
  const [betaGamesEnabled, setBetaGamesEnabled] = useState(false);
  const [betaGamesLoaded, setBetaGamesLoaded] = useState(false);
  const [background, setBackground] = useState<BackgroundSetting | null>(null);
  const [bucketSettings, setBucketSettings] = useState<WordBucketSettings>({ erweitert: false, hart: false });
  const [dailyKniffeSeedOverride, setDailyKniffeSeedOverride] = useState<number | undefined>();
  const [hintWallet, setHintWallet] = useState<HintWallet | null>(null);
  const [debugHintRegenerationMs, setDebugHintRegenerationMs] = useState(30 * 60 * 1000);
  const [devStatus, setDevStatus] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const dateKey = getBerlinDateKey();
  const productionSeed = createDailyKniffeSeed(dateKey);
  const generatedKniffe = useMemo(() => isDebugBuild ? generateDailyKniffe({
    dateKey,
    devConfig: { seedOverride: dailyKniffeSeedOverride },
    games,
  }) : [], [dailyKniffeSeedOverride, dateKey]);

  useEffect(() => {
    captureEvent(posthog, "screen_viewed", { screen: "settings", params: { dateKey } });
    Promise.all([loadNotificationSettings(), Notifications.getPermissionsAsync()])
      .then(([stored, permission]) => {
        setSettings(stored);
        setNotificationsGranted(permission.status === "granted");
      })
      .catch(() => {});
    loadWordBucketSettings().then(setBucketSettings);
    loadBackgroundSetting().then(setBackground);
    loadBetaGamesEnabled().then((enabled) => {
      setBetaGamesEnabled(enabled);
      setBetaGamesLoaded(true);
    });
    if (isDebugBuild) {
      loadDailyKniffeSeedOverride().then(setDailyKniffeSeedOverride);
      loadHintWallet().then(setHintWallet);
      loadDebugHintRegenerationMs().then(setDebugHintRegenerationMs);
    }
  }, [dateKey, posthog]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        Notifications.getPermissionsAsync().then((permission) => setNotificationsGranted(permission.status === "granted")).catch(() => {});
      }
    });
    return () => subscription.remove();
  }, []);

  async function updateAndReschedule(next: NotificationSettings) {
    setSettings(next);
    await saveNotificationSettings(next);
    await scheduleDailyReminder();
  }

  async function toggleEnabled() {
    if (!settings.enabled || !notificationsGranted) {
      const granted = await requestNotificationPermission();
      captureEvent(posthog, "notification_permission_result", { granted, source: "settings" });
      if (!granted) {
        Alert.alert("Benachrichtigungen deaktiviert", "Erlaube Benachrichtigungen in den Systemeinstellungen, um Erinnerungen zu erhalten.", [
          { text: "Abbrechen", style: "cancel" },
          { text: "Einstellungen öffnen", onPress: () => { void Linking.openSettings().catch(() => {}); } },
        ]);
        return;
      }
      setNotificationsGranted(true);
    }
    const enabled = !settings.enabled || !notificationsGranted;
    await updateAndReschedule({ ...settings, enabled });
    captureEvent(posthog, "settings_changed", { key: "daily_reminder", value: String(enabled) });
  }

  async function toggleUnfinishedEnabled() {
    const unfinishedEnabled = !settings.unfinishedEnabled;
    await updateAndReschedule({ ...settings, unfinishedEnabled });
    captureEvent(posthog, "settings_changed", { key: "unfinished_reminder", value: String(unfinishedEnabled) });
  }

  async function toggleHintWalletEnabled() {
    if (!settings.hintWalletEnabled || !notificationsGranted) {
      const granted = await requestNotificationPermission();
      captureEvent(posthog, "notification_permission_result", { granted, source: "settings" });
      if (!granted) {
        Alert.alert("Benachrichtigungen deaktiviert", "Erlaube Benachrichtigungen in den Systemeinstellungen, um Erinnerungen zu erhalten.", [
          { text: "Abbrechen", style: "cancel" },
          { text: "Einstellungen öffnen", onPress: () => { void Linking.openSettings().catch(() => {}); } },
        ]);
        return;
      }
      setNotificationsGranted(true);
    }
    const hintWalletEnabled = !settings.hintWalletEnabled || !notificationsGranted;
    await updateAndReschedule({ ...settings, hintWalletEnabled });
    const wallet = await loadHintWallet();
    await scheduleHintWalletFullReminder(hintWalletEnabled ? fullHintsAt(wallet, Date.now(), debugHintRegenerationMs) : null);
    captureEvent(posthog, "settings_changed", { key: "hint_wallet_reminder", value: String(hintWalletEnabled) });
  }

  async function selectPreset(preset: WordBucketPreset) {
    if (preset === getPreset(bucketSettings)) return;
    const next = getBucketBooleans(preset);
    setBucketSettings(next);
    await saveWordBucketSettings(next);
    captureEvent(posthog, "settings_changed", { key: "word_bucket", value: preset });
  }

  async function selectBackground(value: BackgroundSetting) {
    if (value === background) return;
    try {
      await saveBackgroundSetting(value);
      setBackground(value);
      captureEvent(posthog, "settings_changed", { key: "game_background", value });
    } catch {
      Alert.alert("Einstellung nicht gespeichert", "Bitte versuche es erneut.");
    }
  }

  async function toggleBetaGames() {
    const enabled = !betaGamesEnabled;
    try {
      await saveBetaGamesEnabled(enabled);
      setBetaGamesEnabled(enabled);
      captureEvent(posthog, "settings_changed", { key: "beta_games", value: String(enabled) });
    } catch {
      Alert.alert("Einstellung nicht gespeichert", "Bitte versuche es erneut.");
    }
  }

  function adjustHour(delta: number) {
    const next = { ...settings, hour: (settings.hour + delta + 24) % 24 };
    updateAndReschedule(next);
    captureEvent(posthog, "settings_changed", { key: "daily_reminder_time", value: `${String(next.hour).padStart(2, "0")}:${String(next.minute).padStart(2, "0")}` });
  }

  function adjustMinute(delta: number) {
    const next = { ...settings, minute: (settings.minute + delta + 60) % 60 };
    updateAndReschedule(next);
    captureEvent(posthog, "settings_changed", { key: "daily_reminder_time", value: `${String(next.hour).padStart(2, "0")}:${String(next.minute).padStart(2, "0")}` });
  }

  async function createNewDailyKniffeSeed() {
    const nextSeed = Math.floor(Math.random() * 1_000_000_000);
    setDailyKniffeSeedOverride(nextSeed);
    await saveDailyKniffeSeedOverride(nextSeed);
  }

  async function resetDailyKniffeSeed() {
    setDailyKniffeSeedOverride(undefined);
    await clearDailyKniffeSeedOverride();
  }

  async function resetOnboardingDev() {
    await resetOnboarding();
    setDevStatus("Onboarding wird beim nächsten Home-Besuch wieder angezeigt.");
    captureEvent(posthog, "onboarding_completed", { dateKey, action: "reset" });
  }

  async function testNotification(kind: "daily" | "unfinished" | "hint_wallet_full") {
    const granted = await requestNotificationPermission();
    captureEvent(posthog, "notification_permission_result", { granted, source: "dev" });
    if (!granted) {
      setDevStatus("Notification-Berechtigung fehlt.");
      return;
    }

    await presentDevNotification(kind);
    setDevStatus(`Notification ausgelöst: ${kind}`);
    captureEvent(posthog, "notification_tested", { kind });
  }

  async function setDebugHintRegeneration(value: number) {
    await saveDebugHintRegenerationMs(value);
    setDebugHintRegenerationMs(value);
    const wallet = await loadHintWallet();
    const next = { ...wallet, nextRegenerationAt: wallet.balance >= HINT_MAX_BALANCE ? null : Date.now() + value };
    await saveHintWallet(next);
    setHintWallet(next);
    await scheduleHintWalletFullReminder(fullHintsAt(next, Date.now(), value));
    setDevStatus(`Hinweis-Regeneration: ${formatDebugInterval(value)}.`);
  }

  async function resetNewsDev() {
    if (!currentNews) {
      setDevStatus("Keine News konfiguriert.");
      return;
    }

    await resetNews();
    setDevStatus(`News wird beim nächsten Home-Besuch angezeigt: ${currentNews.id}`);
  }

  async function setDevHintBalance(balance: number) {
    const next = {
      version: HINT_STORAGE_VERSION,
      balance,
      nextRegenerationAt: balance >= HINT_MAX_BALANCE ? null : Date.now() + debugHintRegenerationMs,
      winsSinceLastHint: 0,
      totalEarned: balance,
      totalSpent: 0,
    };

    setHintWallet(next);
    await saveHintWallet(next);
    await scheduleHintWalletFullReminder(fullHintsAt(next, Date.now(), debugHintRegenerationMs));
    setDevStatus(`Hinweise gesetzt: ${balance}/${HINT_MAX_BALANCE}`);
  }

  async function rateApp() {
    const result = await openStoreReviewPage();
    if (result === "opened") {
      setReviewStatus("Bewertungsseite geöffnet.");
      captureEvent(posthog, "store_review_store_opened", { source: "settings" });
    } else {
      setReviewStatus("Bewertungsseite konnte gerade nicht geöffnet werden.");
      captureEvent(posthog, "store_review_store_unavailable", { source: "settings" });
    }
  }

  async function openExternalUrl(url: string) {
    try {
      await Linking.openURL(url);
    } catch {
      // External links are optional and must not break Settings offline.
    }
  }

  const timeLabel = `${String(settings.hour).padStart(2, "0")}:${String(settings.minute).padStart(2, "0")}`;

  return (
    <Screen header={<PageHeader onBack={() => router.back()} title="Einstellungen" />} headerBackgroundColor={APP_HEADER_BACKGROUND}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Animated.View layout={LinearTransition.duration(200)} entering={FadeInDown.delay(80).duration(tokens.motion.normal)}>
          <AppCard>
            <Text style={styles.cardTitle}>Erinnerung</Text>
            <Text style={styles.body}>
              Bestimme, wann Wortkniff dich erinnern darf.
            </Text>
            <View style={styles.toggleRow}>
              <Text style={styles.toggleLabel}>Tägliche Erinnerung</Text>
              <AnimatedSwitch label="Tägliche Erinnerung" checked={settings.enabled && notificationsGranted} onPress={toggleEnabled} />
            </View>
            {settings.enabled && notificationsGranted ? (
              <Animated.View entering={FadeInDown.duration(200)} exiting={FadeOut.duration(180)} style={styles.timeRow}>
                <Text style={styles.timeLabel}>Uhrzeit</Text>
                <Text style={styles.timeValue}>{timeLabel}</Text>
                <View style={styles.timeStepperGrid}>
                  <View style={styles.timeStepper}>
                    <Text style={styles.stepperLabel}>Stunden</Text>
                    <View style={styles.stepperButtons}>
                      <Pressable accessibilityLabel="Eine Stunde früher" accessibilityRole="button" onPress={() => adjustHour(-1)} style={styles.timeButton}>
                        <Text style={styles.timeButtonText}>-</Text>
                      </Pressable>
                      <Pressable accessibilityLabel="Eine Stunde später" accessibilityRole="button" onPress={() => adjustHour(1)} style={styles.timeButton}>
                        <Text style={styles.timeButtonText}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                  <View style={styles.timeStepper}>
                    <Text style={styles.stepperLabel}>Minuten</Text>
                    <View style={styles.stepperButtons}>
                      <Pressable accessibilityLabel="Fünf Minuten früher" accessibilityRole="button" onPress={() => adjustMinute(-5)} style={styles.timeButton}>
                        <Text style={styles.timeButtonText}>-</Text>
                      </Pressable>
                      <Pressable accessibilityLabel="Fünf Minuten später" accessibilityRole="button" onPress={() => adjustMinute(5)} style={styles.timeButton}>
                        <Text style={styles.timeButtonText}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
                <View style={styles.toggleRow}>
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <Text style={styles.toggleLabel}>Abend-Erinnerung</Text>
                    <Text style={styles.bucketDesc}>Nur wenn du heute angefangen hast und noch Tageskniffe offen sind. Kommt um 20:30.</Text>
                  </View>
                  <AnimatedSwitch label="Abend-Erinnerung" checked={settings.unfinishedEnabled} onPress={toggleUnfinishedEnabled} />
                </View>
              </Animated.View>
            ) : null}
            <View style={styles.toggleRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.toggleLabel}>Hinweise wieder voll</Text>
                <Text style={styles.bucketDesc}>Erinnert dich, sobald alle drei Hinweise wieder verfügbar sind.</Text>
              </View>
              <AnimatedSwitch label="Hinweise wieder voll" checked={settings.hintWalletEnabled && notificationsGranted} onPress={toggleHintWalletEnabled} />
            </View>
          </AppCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).duration(tokens.motion.normal)}>
          <AppCard>
            <Text style={styles.cardTitle}>Spielhintergrund</Text>
            <Text style={styles.body}>Wähle, was hinter deinen Spielen zu sehen ist.</Text>
            {background ? <View accessibilityRole="radiogroup" style={styles.presetList}>
              <PresetRow title="Naturvideos" description="Neue Aufnahmen aus der Natur." selected={background === "nature"} onPress={() => selectBackground("nature")} />
              <PresetRow title="Klassische Videos" description="Die bisherigen Hintergründe." selected={background === "classic"} onPress={() => selectBackground("classic")} />
              <PresetRow title="Ohne Video" description="Ein unbewegter Hintergrund." selected={background === "static"} onPress={() => selectBackground("static")} />
            </View> : null}
            <Text style={styles.versionText}>Die Auswahl gilt beim nächsten Öffnen eines Spiels.</Text>
          </AppCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).duration(tokens.motion.normal)}>
          <AppCard>
            <Text style={styles.cardTitle}>Wortschatz</Text>
            <Text style={styles.body}>Wähle die Wortformen für freie Runden unterstützter Spiele. Tageskniffe bleiben für alle gleich.</Text>
            <View accessibilityRole="radiogroup" style={styles.presetList}>
              <PresetRow title="Klassisch" description="Bekannte Grundformen, zum Beispiel Hund und sagen." selected={getPreset(bucketSettings) === "klassisch"} onPress={() => selectPreset("klassisch")} />
              <PresetRow title="Erweitert" description="Zusätzlich Plurale und gebeugte Verben, zum Beispiel Hunde und sagte." selected={getPreset(bucketSettings) === "erweitert"} onPress={() => selectPreset("erweitert")} />
              <PresetRow title="Hart" description="Zusätzlich schwierigere Wortformen, zum Beispiel gesagt und sähe." selected={getPreset(bucketSettings) === "hart"} onPress={() => selectPreset("hart")} />
            </View>
            <Text style={styles.versionText}>Änderungen gelten ab der nächsten freien Runde.</Text>
          </AppCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(130).duration(tokens.motion.normal)}>
          <AppCard>
            <Text style={styles.cardTitle}>Beta-Spiele</Text>
            <View style={styles.toggleRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.toggleLabel}>Beta-Spiele anzeigen</Text>
                <Text style={styles.bucketDesc}>Zeigt Wortsuche und Mini-Kreuzwort auf der Startseite. Die Spiele sind noch in Entwicklung.</Text>
              </View>
              <AnimatedSwitch label="Beta-Spiele anzeigen" checked={betaGamesEnabled} onPress={toggleBetaGames} disabled={!betaGamesLoaded} />
            </View>
          </AppCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(130).duration(tokens.motion.normal)}>
          <AppCard>
            <View style={styles.cardTitleRow}>
              <Text style={styles.cardTitle}>Wort-Pakete</Text>
              <View style={styles.premiumBadge}><Text style={styles.premiumBadgeText}>Bald</Text></View>
            </View>
            <Text style={styles.versionText}>Themenpakete mit zusätzlichen Lösungswörtern sind geplant.</Text>
          </AppCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(140).duration(tokens.motion.normal)}>
          <AppCard>
            <Text style={styles.cardTitle}>Über Wortkniff</Text>
            <Text style={styles.body}>
              Deutsche Worträtsel für jeden Tag – auch offline.
            </Text>
            <Text style={styles.versionText}>
              {getBuildLabel()}
            </Text>
            <Pressable accessibilityRole="button" onPress={rateApp} style={styles.reviewButton}>
              <Text style={styles.reviewButtonText}>App bewerten</Text>
            </Pressable>
            {reviewStatus ? <Text style={styles.versionText}>{reviewStatus}</Text> : null}
          </AppCard>
        </Animated.View>

        {isDebugBuild ? (
          <Animated.View entering={FadeInDown.delay(170).duration(tokens.motion.normal)}>
            <AppCard>
              <Text style={styles.cardTitle}>DEV Menü</Text>
              <Text style={styles.body}>
                {dailyKniffeSeedOverride === undefined ? "Production-Auswahl aktiv." : "DEV Daily Override aktiv."}
              </Text>
              <Text style={styles.versionText}>Datum: {dateKey}</Text>
              <Text style={styles.versionText}>Quest Seed: {dailyKniffeSeedOverride ?? productionSeed}</Text>
                <Text style={styles.versionText}>Hinweise: {hintWallet?.balance ?? 0}/{HINT_MAX_BALANCE}</Text>
              <View style={styles.devGenerated}>
                <Text style={styles.stepperLabel}>Generated</Text>
                {generatedKniffe.map((kniff) => (
                  <Text key={kniff.id} style={styles.devGameText}>• {gameRegistry[kniff.gameId]?.title ?? kniff.gameId}</Text>
                ))}
              </View>
              <View style={styles.devActions}>
                <Pressable accessibilityRole="button" onPress={createNewDailyKniffeSeed} style={styles.devButton}>
                  <Text style={styles.devButtonText}>🎲 Neuer Seed</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={resetDailyKniffeSeed} style={styles.devButtonSecondary}>
                  <Text style={styles.devButtonSecondaryText}>Seed Override zurücksetzen</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={resetOnboardingDev} style={styles.devButtonSecondary}>
                  <Text style={styles.devButtonSecondaryText}>Onboarding neu triggern</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={resetNewsDev} style={styles.devButtonSecondary}>
                  <Text style={styles.devButtonSecondaryText}>News neu triggern</Text>
                </Pressable>
                <View style={styles.devHintRow}>
                  {Array.from({ length: HINT_MAX_BALANCE + 1 }).map((_, value) => (
                    <Pressable accessibilityRole="button" key={value} onPress={() => setDevHintBalance(value)} style={styles.devHintButton}>
                      <Text style={styles.devButtonSecondaryText}>Hinweise {value}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.stepperLabel}>Hinweis-Regeneration</Text>
                <View style={styles.devHintRow}>
                  {DEBUG_HINT_INTERVALS.map((value) => (
                    <Pressable accessibilityRole="button" key={value} onPress={() => setDebugHintRegeneration(value)} style={[styles.devHintButton, debugHintRegenerationMs === value && styles.devHintButtonActive]}>
                      <Text style={styles.devButtonSecondaryText}>{formatDebugInterval(value)}</Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable accessibilityRole="button" onPress={() => testNotification("daily")} style={styles.devButtonSecondary}>
                  <Text style={styles.devButtonSecondaryText}>Notification testen: Daily</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => testNotification("unfinished")} style={styles.devButtonSecondary}>
                  <Text style={styles.devButtonSecondaryText}>Notification testen: Offen</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => testNotification("hint_wallet_full")} style={styles.devButtonSecondary}>
                  <Text style={styles.devButtonSecondaryText}>Notification testen: Hinweise voll</Text>
                </Pressable>
                {devStatus ? <Text style={styles.versionText}>{devStatus}</Text> : null}
              </View>
            </AppCard>
          </Animated.View>
        ) : null}

        <Animated.View entering={FadeInDown.delay(200).duration(tokens.motion.normal)}>
          <AppCard>
            <Text style={styles.cardTitle}>Wortdaten</Text>
            <Text style={styles.body}>
              Die Wortliste wird lokal mit der App ausgeliefert. Grundlage sind die DWDS-Lemmadatenbank von DWDS -
              Digitales Wörterbuch der deutschen Sprache, veröffentlicht von der Berlin-Brandenburgischen Akademie
              der Wissenschaften, sowie das German POS Dictionary von LanguageTool.
            </Text>
            <Text style={styles.body}>
              Die Wortlisten werden für die Spiele aufbereitet. Zielwörter werden zusätzlich manuell kuratiert.
            </Text>
            <Text style={styles.body}>
              Mini-Kreuzwort: Wortdaten von OpenThesaurus-Mitwirkenden, wordfreq (Robyn Speer) und raetsel-zum-ausdrucken.de, bearbeitet unter CC BY-SA 4.0.
            </Text>
            <Text style={styles.body}>
              Neue Mini-Kreuzworträtsel verwenden eigene Hinweise zu Wortkniff-Zielwörtern. Ältere begonnene Rätsel können Fakten aus Wikidata (CC0) enthalten.
            </Text>
            <Pressable accessibilityRole="link" onPress={() => void openExternalUrl("https://www.wikidata.org/wiki/Wikidata:Licensing")} style={styles.linkButton}>
              <Text style={styles.linkText}>Wikidata: Lizenz</Text>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => void openExternalUrl("https://raetsel-zum-ausdrucken.de/daten/")} style={styles.linkButton}>
              <Text style={styles.linkText}>Mini-Kreuzwort: Daten und Quellen</Text>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(DWDS_URL)} style={styles.linkButton}>
              <Text style={styles.linkText}>DWDS-Lemmadatenbank</Text>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(CC_BY_SA_URL)} style={styles.linkButton}>
              <Text style={styles.linkText}>Lizenz: CC BY-SA 4.0</Text>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => void openExternalUrl("https://github.com/languagetool-org/german-pos-dict")} style={styles.linkButton}>
              <Text style={styles.linkText}>German POS Dictionary</Text>
            </Pressable>
          </AppCard>
        </Animated.View>
      </ScrollView>
    </Screen>
  );
}

function formatDebugInterval(value: number): string {
  return value < 60_000 ? `${Math.round(value / 1_000)} Sek.` : `${Math.round(value / 60_000)} Min.`;
}

function AnimatedSwitch({ label, checked, onPress, disabled }: { label: string; checked: boolean; onPress?: () => void; disabled?: boolean }) {
  const progress = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(checked ? 1 : 0, { duration: tokens.motion.quick });
  }, [checked, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [tokens.color.line, tokens.color.primary]),
  }));

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * 22 }],
  }));

  if (disabled) {
    return (
      <Animated.View style={[styles.toggle, trackStyle, styles.toggleDisabled]}>
        <Animated.View style={[styles.toggleKnob, knobStyle]} />
      </Animated.View>
    );
  }

  return (
    <Pressable accessibilityLabel={label} accessibilityRole="switch" accessibilityState={{ checked }} hitSlop={8} onPress={onPress} disabled={disabled}>
      <Animated.View style={[styles.toggle, trackStyle]}>
        <Animated.View style={[styles.toggleKnob, knobStyle]} />
      </Animated.View>
    </Pressable>
  );
}

function PresetRow({ title, description, selected, onPress }: { title: string; description: string; selected: boolean; onPress: () => void }) {
  const progress = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    progress.value = withTiming(selected ? 1 : 0, { duration: 200 });
  }, [selected, progress]);
  const indicatorStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [tokens.surface.card, tokens.color.primary]),
    borderColor: interpolateColor(progress.value, [0, 1], [tokens.color.line, tokens.color.primary]),
  }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress} style={styles.presetRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleLabel}>{title}</Text>
        <Text style={styles.bucketDesc}>{description}</Text>
      </View>
      <Animated.View style={[styles.presetIndicator, indicatorStyle]}>
        <Animated.Text style={[styles.presetCheck, checkStyle]}>✓</Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: {
    gap: tokens.space.lg,
    paddingTop: tokens.space.lg,
    paddingBottom: tokens.space.xl
  },
  cardTitle: {
    color: tokens.color.ink,
    fontSize: 19,
    fontFamily: tokens.font.ui.semibold,
    marginBottom: tokens.space.sm
  },
  body: {
    color: tokens.color.muted,
    fontFamily: tokens.font.ui.regular,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: tokens.space.md
  },
  versionText: {
    color: tokens.color.muted,
    fontSize: tokens.type.small,
    fontFamily: tokens.font.ui.medium,
  },
  linkButton: {
    alignSelf: "flex-start",
    paddingVertical: tokens.space.xs
  },
  linkText: {
    color: tokens.color.primaryDark,
    fontSize: tokens.typography.uiControl.fontSize,
    fontFamily: tokens.font.ui.semibold,
  },
  reviewButton: {
    alignSelf: "flex-start",
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    marginTop: tokens.space.md,
    paddingHorizontal: tokens.space.md,
    borderRadius: tokens.radius.action,
    backgroundColor: tokens.color.primary,
  },
  reviewButtonText: {
    color: "white",
    ...tokens.typography.uiControl,
    fontFamily: tokens.font.ui.semibold,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: tokens.space.md
  },
  presetList: {
    gap: tokens.space.sm,
    marginBottom: tokens.space.md,
  },
  presetRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space.md,
    paddingVertical: tokens.space.xs,
  },
  presetIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  presetCheck: { color: "white", fontFamily: tokens.font.ui.semibold, fontSize: 15 },
  toggleLabel: {
    color: tokens.color.ink,
    fontSize: tokens.typography.uiControl.fontSize,
    fontFamily: tokens.font.ui.semibold,
  },
  toggle: {
    width: 52,
    height: 30,
    borderRadius: 15,
    backgroundColor: tokens.color.line,
    justifyContent: "center",
    paddingHorizontal: 3,
    overflow: "hidden"
  },
  toggleOn: {
    backgroundColor: tokens.color.primary
  },
  toggleKnob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "white"
  },
  toggleKnobOn: {
    // kept for backward compat, animation now uses translateX
  },
  toggleDisabled: {
    opacity: 0.6
  },
  alwaysActiveBadge: {
    alignItems: "center",
    borderColor: tokens.border.strong,
    borderRadius: tokens.radius.badge,
    borderWidth: 1,
    paddingHorizontal: tokens.space.sm,
    paddingVertical: 5,
    backgroundColor: tokens.surface.chip,
  },
  alwaysActiveText: {
    color: tokens.color.primaryDark,
    fontFamily: tokens.font.ui.semibold,
    fontSize: tokens.type.small,
  },
  bucketDesc: {
    color: tokens.color.muted,
    fontFamily: tokens.font.ui.regular,
    fontSize: tokens.type.small,
    lineHeight: 16,
    marginTop: 2
  },
  timeRow: {
    gap: tokens.space.sm
  },
  timeLabel: {
    color: tokens.color.muted,
    fontSize: tokens.type.small,
    fontFamily: tokens.font.ui.medium,
  },
  timeValue: {
    color: tokens.color.ink,
    fontSize: 28,
    fontFamily: tokens.font.ui.semibold,
    letterSpacing: -1.5
  },
  timeStepperGrid: {
    flexDirection: "row",
    gap: tokens.space.md
  },
  timeStepper: {
    flex: 1,
    gap: tokens.space.xs
  },
  stepperLabel: {
    color: tokens.color.muted,
    fontSize: tokens.type.small,
    fontFamily: tokens.font.ui.medium,
  },
  stepperButtons: {
    flexDirection: "row",
    gap: tokens.space.sm
  },
  timeButton: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radius.action,
    backgroundColor: tokens.surface.control,
    borderWidth: 1,
    borderColor: tokens.border.control
  },
  timeButtonText: {
    color: tokens.color.ink,
    fontSize: 20,
    fontFamily: tokens.font.ui.semibold,
  },
  devGenerated: {
    gap: tokens.space.xs,
    marginTop: tokens.space.md,
    marginBottom: tokens.space.md
  },
  devGameText: {
    color: tokens.color.ink,
    fontSize: tokens.type.body,
    fontFamily: tokens.font.ui.semibold,
  },
  devActions: {
    gap: tokens.space.sm
  },
  devHintRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: tokens.space.xs,
  },
  devHintButton: {
    flexGrow: 1,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: tokens.space.sm,
    borderRadius: tokens.radius.action,
    borderWidth: 1,
    borderColor: tokens.border.control,
    backgroundColor: tokens.surface.control,
  },
  devHintButtonActive: { borderColor: tokens.color.primary, backgroundColor: tokens.color.primaryLight },
  devButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.color.primary
  },
  devButtonText: {
    color: "white",
    fontSize: tokens.type.body,
    fontFamily: tokens.font.ui.semibold,
  },
  devButtonSecondary: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: tokens.border.control,
    backgroundColor: tokens.surface.control
  },
  devButtonSecondaryText: {
    color: tokens.color.ink,
    fontSize: tokens.type.body,
    fontFamily: tokens.font.ui.semibold,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: tokens.space.sm
  },
  premiumBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: tokens.radius.badge,
    backgroundColor: tokens.color.primary
  },
  premiumBadgeText: {
    color: "white",
    fontSize: tokens.type.small,
    fontFamily: tokens.font.ui.semibold,
    letterSpacing: 0.6,
    textTransform: "uppercase"
  },
  premiumLocked: {
    gap: tokens.space.sm,
    padding: tokens.space.md,
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.surface.control,
  },
  premiumLockedText: {
    color: tokens.color.ink,
    fontSize: tokens.type.body,
    fontFamily: tokens.font.ui.regular,
    lineHeight: 20
  },
  premiumButton: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.color.primary,
    paddingHorizontal: tokens.space.md
  },
  premiumButtonText: {
    color: "white",
    fontSize: tokens.type.body,
    fontFamily: tokens.font.ui.semibold,
  },
  frequencyRow: {
    gap: tokens.space.xs,
    marginBottom: tokens.space.md
  },
  frequencyButtons: {
    flexDirection: "row",
    gap: tokens.space.sm,
    marginTop: tokens.space.xs
  },
  frequencyButton: {
    flex: 1,
    gap: 2,
    paddingVertical: tokens.space.sm,
    paddingHorizontal: tokens.space.md,
    borderRadius: tokens.radius.action,
    borderWidth: 1,
    borderColor: tokens.border.control,
    backgroundColor: tokens.surface.control,
    alignItems: "center"
  },
  frequencyButtonActive: {
    borderColor: tokens.color.primary,
    backgroundColor: tokens.color.primaryLight
  },
  frequencyButtonText: {
    color: tokens.color.ink,
    fontSize: tokens.type.body,
    fontFamily: tokens.font.ui.semibold,
  },
  frequencyButtonTextActive: {
    color: tokens.color.primaryDark
  },
  packGrid: {
    gap: tokens.space.sm,
  },
  packPreview: {
    gap: 3,
    padding: tokens.space.md,
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.surface.control,
  },
  packPreviewHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: tokens.space.sm,
  },
  packPreviewTitle: {
    color: tokens.color.ink,
    fontSize: tokens.type.body,
    fontFamily: tokens.font.ui.semibold,
  },
  packPreviewBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: tokens.radius.badge,
    backgroundColor: tokens.color.primaryLight,
    color: tokens.color.primaryDark,
    fontSize: 11,
    fontFamily: tokens.font.ui.medium,
  }
});
