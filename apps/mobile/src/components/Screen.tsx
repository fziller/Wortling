import { tokens } from "@/design/tokens";
import { LinearGradient } from "expo-linear-gradient";
import { VideoView, useVideoPlayer } from "expo-video";
import { PropsWithChildren, ReactNode, useEffect, useMemo } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const gameBackgroundVideos = [
  require("../../assets/background/wortkniff-bergsee-hochformat-loop.mp4"),
  require("../../assets/background/wortkniff-bergsee-loop.mp4"),
  require("../../assets/background/wortkniff-fenster-loop.mp4"),
  require("../../assets/background/wortkniff-lavendel-loop.mp4"),
  require("../../assets/background/wortkniff-loop-stabilisiert-16519540.mp4"),
  require("../../assets/background/wortkniff-schilf-loop.mp4"),
  require("../../assets/background/wortkniff-sonnenuntergang-loop.mp4"),
  require("../../assets/background/wortkniff-wald-loop.mp4"),
  require("../../assets/background/wortkniff-wolken-statisch-loop.mp4"),
];

const useStaticGameBackground = process.env.EXPO_PUBLIC_STORE_SCREENSHOTS === "1";

type ScreenProps = PropsWithChildren<{
  header?: ReactNode;
  headerBackgroundColor?: string;
  videoBackground?: boolean;
  dimVideoBackground?: boolean;
}>;

export function Screen({ children, header, headerBackgroundColor, videoBackground = false, dimVideoBackground = false }: ScreenProps) {
  if (!header) {
    return (
      <SafeAreaView style={styles.safeArea}>
        {videoBackground ? <GameBackground dimmed={dimVideoBackground} /> : null}
        <View style={styles.content}>{children}</View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.safeArea}>
      {videoBackground ? <GameBackground dimmed={dimVideoBackground} /> : null}
      <SafeAreaView
        edges={["top", "left", "right"]}
        style={[
          styles.headerSafeArea,
          videoBackground && styles.videoHeaderSafeArea,
          headerBackgroundColor ? { backgroundColor: headerBackgroundColor } : null,
        ]}
      >
        {header}
      </SafeAreaView>
      <SafeAreaView edges={["left", "right", "bottom"]} style={styles.contentSafeArea}>
        <View style={styles.content}>{children}</View>
      </SafeAreaView>
    </View>
  );
}

function GameBackground({ dimmed }: { dimmed: boolean }) {
  return (
    <>
      <StaticGameBackground />
      {useStaticGameBackground ? null : <BackgroundVideo />}
      {dimmed ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tokens.surface.videoOverlay }]} /> : null}
    </>
  );
}

function StaticGameBackground() {
  return (
    <LinearGradient
      colors={[tokens.color.primaryLight, tokens.color.paper, tokens.surface.subdued]}
      locations={[0, 0.48, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={StyleSheet.absoluteFill}
    >
      <View style={[styles.backgroundBlob, styles.backgroundBlobPrimary]} />
      <View style={[styles.backgroundBlob, styles.backgroundBlobSecondary]} />
    </LinearGradient>
  );
}

function BackgroundVideo() {
  const source = useMemo(
    () =>
      gameBackgroundVideos[
        Math.floor(Math.random() * gameBackgroundVideos.length)
      ],
    [],
  );
  const player = useVideoPlayer(source, (player) => {
    player.loop = true;
    player.muted = true;
    player.play();
  });

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") player.play();
    });

    return () => subscription.remove();
  }, [player]);

  return (
    <VideoView
      contentFit="cover"
      nativeControls={false}
      player={player}
      style={StyleSheet.absoluteFill}
    />
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.color.paper,
    overflow: "hidden",
  },
  headerSafeArea: {
    zIndex: 1,
    backgroundColor: tokens.color.paper,
  },
  videoHeaderSafeArea: {
    backgroundColor: tokens.surface.control,
  },
  contentSafeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: tokens.space.md,
    paddingBottom: 8,
    gap: tokens.space.lg,
  },
  backgroundBlob: {
    position: "absolute",
    borderRadius: 999,
    opacity: 1,
  },
  backgroundBlobPrimary: {
    top: -90,
    left: -70,
    width: 230,
    height: 230,
    backgroundColor: tokens.decoration.warmBlob,
  },
  backgroundBlobSecondary: {
    right: -80,
    bottom: 170,
    width: 220,
    height: 220,
    backgroundColor: tokens.decoration.creamBlob,
  },
});
