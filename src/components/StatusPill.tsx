import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Caption } from '@/components/Typography';
import { colors, radius } from '@/constants/theme';

type Tone = 'good' | 'attention' | 'neutral' | 'verified' | 'danger';

export function StatusPill({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const palette = {
    good:      { bg: colors.brandSoft,   fg: colors.brandDark,  border: colors.brand + '44' },
    verified:  { bg: colors.successSoft, fg: colors.success,    border: colors.success + '44' },
    attention: { bg: colors.warningSoft, fg: colors.warning,    border: colors.warning + '44' },
    neutral:   { bg: colors.surfaceAlt,  fg: colors.muted,      border: colors.line },
    danger:    { bg: colors.dangerSoft,  fg: colors.danger,     border: colors.danger + '44' }
  }[tone];

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[styles.pill, { backgroundColor: palette.bg, borderColor: palette.border }]}
    >
      <Caption style={[styles.text, { color: palette.fg }]}>{label}</Caption>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1
  },
  text: { fontSize: 11, fontWeight: '700', letterSpacing: 0.1 }
});
