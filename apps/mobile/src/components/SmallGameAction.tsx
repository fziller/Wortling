import { Pressable, StyleSheet, Text } from "react-native";

import { tokens } from "@/design/tokens";

type SmallGameActionProps = {
  disabled?: boolean;
  label: string;
  onPress: () => void;
  size?: "default" | "large";
  variant?: "secondary" | "tertiary" | "reveal";
};

export function SmallGameAction({ disabled = false, label, onPress, size = "default", variant = "secondary" }: SmallGameActionProps) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, styles[variant], size === "large" && styles.largeButton, disabled && styles.disabled]}>
      <Text style={[styles.text, styles[`${variant}Text`], size === "large" && styles.largeText, disabled && styles.disabledText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 30,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: tokens.radius.action,
    borderWidth: 1,
  },
  largeButton: { minHeight: 44, paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm },
  secondary: {
    borderColor: tokens.border.strong,
    backgroundColor: tokens.surface.videoControl,
  },
  tertiary: {
    borderColor: tokens.border.control,
    backgroundColor: tokens.surface.videoControl,
  },
  reveal: {
    borderColor: tokens.border.strong,
    backgroundColor: tokens.surface.videoControl,
  },
  disabled: {
    backgroundColor: tokens.surface.videoDisabled,
    borderColor: tokens.border.subtle,
  },
  text: {
    fontSize: 12,
    fontFamily: tokens.font.ui.semibold,
  },
  largeText: { fontSize: 16 },
  secondaryText: { color: tokens.color.primaryDark },
  tertiaryText: { color: tokens.color.muted },
  revealText: { color: tokens.color.primaryDark },
  disabledText: { color: tokens.state.disabledText },
});
