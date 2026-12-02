import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Body } from '@/components/Typography';
import { colors, radius, spacing } from '@/constants/theme';

export function PrimaryButton({ label, onPress, disabled = false, variant = 'primary' }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const background =
    variant === 'primary' ? colors.brandDark
    : variant === 'danger' ? colors.claySoft
    : 'transparent';

  const foreground =
    variant === 'primary' ? '#fff'
    : variant === 'danger' ? colors.danger
    : colors.brandDark;

  const borderColor =
    variant === 'secondary' ? colors.brandDark
    : variant === 'danger' ? colors.clay
    : background;

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, borderColor },
        disabled && styles.disabled,
        pressed && styles.pressed
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Body maxFontSizeMultiplier={1.2} style={[styles.label, { color: foreground }]}>{label}</Body>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    borderWidth: 1.5,
  },
  label: { fontSize: 15, fontWeight: '800', letterSpacing: 0.1 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] }
});
