import type { ExpoConfig } from "@expo/config-types";

type Variant = "development" | "preview" | "production";

const variant = (process.env.APP_VARIANT ?? "production") as Variant;

const bundleIdentifier = (): string => {
  if (variant === "development") return "com.existuus.wortling.dev";
  if (variant === "preview") return "com.existuus.wortling.preview";
  return "com.existuus.wortling";
};

const appName = (): string => {
  if (variant === "development") return "Wortkniff Dev";
  if (variant === "preview") return "Wortkniff Preview";
  return "Wortkniff";
};

export default ({ config }: { config: ExpoConfig }): ExpoConfig => ({
  ...config,
  name: appName(),
  experiments: process.env.WORTKNIFF_WEB_PROTOTYPE === "1"
    ? { ...config.experiments, typedRoutes: false }
    : config.experiments,
  extra: {
    ...config.extra,
    appVariant: variant,
    ...(process.env.WORTKNIFF_WEB_PROTOTYPE === "1" ? { router: { root: "web-prototype/app" } } : {}),
  },
  plugins: [...(config.plugins ?? []), "expo-sqlite", "./plugins/withGradleCache.js"],
  ios: {
    ...config.ios,
    bundleIdentifier: bundleIdentifier(),
  },
  android: {
    ...config.android,
    package: bundleIdentifier(),
    ...(variant === "preview" ? {
      icon: "./assets/preview-icon.png",
      adaptiveIcon: {
        ...config.android?.adaptiveIcon,
        foregroundImage: "./assets/preview-adaptive-foreground.png",
      },
    } : {}),
  },
});
