import { Image, StyleSheet, Text, View, type TextProps } from "react-native";
import { tokens } from "@/design/tokens";

export function VideoText({ style, children, ...props }: TextProps) {
  return (
    <View style={styles.wrap}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image source={require("../../assets/background/text-shade.png")} resizeMode="stretch" style={styles.shade} />
      </View>
      <Text {...props} style={[style, styles.text]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: "center", maxWidth: "100%", paddingHorizontal: tokens.space.lg, paddingVertical: tokens.space.xs },
  shade: { width: "100%", height: "100%", opacity: 0.8 },
  text: { color: tokens.surface.raised, textShadowColor: tokens.color.shadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
});
