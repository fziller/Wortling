import { readFileSync } from "node:fs";

const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const descriptions = {
  commands: "List project commands and their descriptions",
  start: "Start the Expo development server",
  ios: "Clean prebuild and run iOS",
  android: "Clean prebuild and run Android",
  "ios:dev": "Clean prebuild and run the iOS development variant",
  "android:dev": "Clean prebuild and run the Android development variant",
  "ios:quick": "Prebuild and run iOS without cleaning",
  "android:quick": "Prebuild and run Android on an ARM64 device",
  "android:quick:emu": "Prebuild and run Android on an x86_64 emulator",
  "ios:quick:dev": "Prebuild and run the iOS development variant without cleaning",
  "android:quick:dev": "Prebuild and run the Android development variant on an ARM64 device",
  "android:quick:dev:emu": "Prebuild and run the Android development variant on an x86_64 emulator",
  "ios:device": "Run the iOS development variant",
  "android:device": "Run the Android development variant on a selected device",
  "ios:prod": "Clean prebuild and run the iOS production variant",
  "android:prod": "Clean prebuild and run the Android production variant",
  "content:generate:quick": "Regenerate content if its inputs changed",
  web: "Start the Expo web app",
  "web:prototype": "Start the web prototype on port 8082",
  "words:import": "Import validation words for lengths 4 through 12",
  "words:review:generate": "Generate word-review data",
  "words:review:decide": "Record a word-review decision",
  "words:validate": "Validate curated target words",
  "words:import:bio": "Import biological terms",
  "words:stats": "Generate word-list statistics",
  "analytics:check": "Validate the analytics event catalog",
  "content:generate": "Regenerate all game content and validate target words",
  "kreuzwort:generate": "Generate Kreuzwort content",
  "anagramm:generate": "Generate Anagramm content",
  "wortleiter:generate": "Import and generate Wortleiter content",
  "wortschmelze:generate": "Generate Wortschmelze puzzles",
  "wabenwort:generate": "Generate Wabenwort puzzles",
  "wortkasten:generate": "Generate Wortkasten puzzles",
  "silbenmix:generate": "Generate Silbenmix puzzles",
  test: "Run the test suite",
  typecheck: "Check TypeScript types",
  "build:prod:ios": "Build iOS production locally",
  "build:prod:android": "Build Android production locally",
  "build:local:android": "Build the Android preview APK locally",
  "build:local:android:dev": "Build the Android development APK locally",
  "sentry:upload": "Upload source maps from dist to Sentry",
  "eas:build": "Build production for iOS and Android on EAS",
  "eas:build:dev": "Build development for iOS and Android on EAS",
  "eas:build:preview": "Build the Android preview APK locally",
  "eas:build:preview:android": "Build the Android preview APK locally",
  "expo:update": "Run EAS Update with supplied arguments",
  "expo:update:preview": "Publish an OTA update to the preview channel",
  "expo:update:production": "Publish an OTA update to the production channel",
  "eas:submit": "Submit production builds for iOS and Android",
  "eas:doctor": "Run EAS diagnostics",
  "version:bump": "Increment the app version",
  "version:set": "Set the app version",
};

for (let length = 4; length <= 12; length++) {
  descriptions[`words:import:${length}`] = `Import ${length}-letter validation words`;
}

const missing = Object.keys(scripts).filter((name) => !descriptions[name]);
if (missing.length) {
  console.error(`Missing command descriptions: ${missing.join(", ")}`);
  process.exitCode = 1;
}

const width = Math.max(...Object.keys(scripts).map((name) => name.length));
for (const name of Object.keys(scripts)) {
  console.log(`yarn ${name.padEnd(width)}  ${descriptions[name] ?? "(description missing)"}`);
}
