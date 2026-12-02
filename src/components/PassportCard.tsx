import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Body, Caption, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { colors, radius, spacing } from '@/constants/theme';
import {
  buildPassportProfile,
  dimensionTierColor,
  type DimensionTier,
  type PassportDimension,
} from '@/lib/intelligence/passport';
import type { ConsentGrant, Enterprise, EvidenceRecord, Farm, Passport } from '@/domain/types';

type DimKey = 'completeness' | 'reliability' | 'geometry' | 'freshness' | 'verification';

const DIM_ORDER: { key: DimKey; label: string }[] = [
  { key: 'completeness', label: 'Completeness' },
  { key: 'reliability', label: 'Reliability' },
  { key: 'geometry', label: 'Geometry' },
  { key: 'freshness', label: 'Freshness' },
  { key: 'verification', label: 'Verification' },
];

function dimColor(tier: DimensionTier): string {
  return dimensionTierColor(tier, { success: colors.success, warning: colors.warning, muted: colors.faint });
}

function DimRow({
  label,
  dimension,
  showNote,
}: {
  label: string;
  dimension: PassportDimension;
  showNote: boolean;
}) {
  const color = dimColor(dimension.tier);
  const fillPct = `${dimension.score}%` as `${number}%`;
  return (
    <View style={styles.dimRow}>
      <View style={styles.dimMeta}>
        <Caption style={styles.dimName}>{label}</Caption>
        {showNote ? (
          <Caption style={[styles.dimNote, { color: colors.muted }]}>{dimension.note}</Caption>
        ) : null}
      </View>
      <View style={styles.dimRight}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: fillPct, backgroundColor: color }]} />
        </View>
        <Caption style={[styles.tierLabel, { color }]}>{dimension.label}</Caption>
      </View>
    </View>
  );
}

export function PassportCard({
  farm,
  enterprises,
  records,
  consents,
  passport,
}: {
  farm: Farm | undefined;
  enterprises: Enterprise[];
  records: EvidenceRecord[];
  consents: ConsentGrant[];
  passport: Passport | null;
}) {
  const [expanded, setExpanded] = useState(false);

  const profile = buildPassportProfile(farm, enterprises, records, consents, passport);
  const headerColor = dimColor(profile.overall);

  return (
    <Card style={styles.card}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        style={styles.header}
        accessibilityRole="button"
        accessibilityLabel={expanded ? 'Collapse Farm Passport' : 'Expand Farm Passport details'}
      >
        <View style={styles.headerLeft}>
          <Ionicons name="ribbon-outline" size={16} color={headerColor} />
          <H3 style={[styles.headerTitle, { color: headerColor }]}>Farm Passport</H3>
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
      </Pressable>

      <View style={styles.dims}>
        {DIM_ORDER.map(({ key, label }) => (
          <DimRow key={key} label={label} dimension={profile[key]} showNote={expanded} />
        ))}
      </View>

      <View style={[styles.footer, { borderTopColor: colors.line }]}>
        <Caption style={styles.footerText}>{profile.overallNote}</Caption>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerTitle: { fontSize: 14 },

  dims: { gap: 10 },
  dimRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  dimMeta: { flex: 1, gap: 2 },
  dimName: { color: colors.text, fontWeight: '600' },
  dimNote: { lineHeight: 16, fontSize: 11 },

  dimRight: {
    alignItems: 'flex-end',
    gap: 4,
    minWidth: 120,
  },
  track: {
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
    width: 100,
  },
  fill: {
    height: 4,
    borderRadius: radius.pill,
  },
  tierLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },

  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
  },
  footerText: { color: colors.muted, lineHeight: 16 },
});
