import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Body, Caption, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { colors, radius, spacing } from '@/constants/theme';
import {
  computeEoReadiness,
  tierColor,
  tierLabel,
  EO_VARIABLE_LABELS,
  type EoReadinessMatrix,
  type EoTier,
  type EoVariable,
} from '@/lib/geo/eoReadiness';
import type { Farm } from '@/domain/types';

const EO_VARIABLE_ORDER: EoVariable[] = [
  'weather_local',
  'rainfall_historical',
  'soil_properties',
  'terrain',
  'ndvi_time_series',
  'crop_stress',
  'crop_classification',
  'yield_prediction',
];

function TierPill({ tier }: { tier: EoTier }) {
  const color = tierColor(tier, colors);
  return (
    <View style={[styles.pill, { backgroundColor: `${color}20` }]}>
      <Caption style={{ color, fontWeight: '800', fontSize: 10 }}>{tierLabel(tier)}</Caption>
    </View>
  );
}

function summaryLine(matrix: EoReadinessMatrix): string {
  if (!matrix.hasPolygon) {
    return 'Only a point location — weather intelligence available. Boundary needed for crop monitoring.';
  }
  const pix = matrix.pixels10m;
  const area = matrix.areaM2;
  const areaAc = area != null ? (area / 4046.86).toFixed(2) : null;
  const pixLine = pix != null ? `~${pix} pixel-equivalents at 10 m` : '';
  const areaLine = areaAc != null ? `${areaAc} ac` : '';
  if (!pix || pix < 4) {
    return `${areaLine ? areaLine + ' — ' : ''}${pixLine}. Farm is too small or boundary too approximate for plot-level EO analysis.`;
  }
  if (pix < 10) {
    return `${areaLine ? areaLine + ' — ' : ''}${pixLine}. Limited interior pixels; weather and terrain are reliable, NDVI has some edge uncertainty.`;
  }
  return `${areaLine ? areaLine + ' — ' : ''}${pixLine}. Good spatial coverage for vegetation monitoring and crop-stage intelligence.`;
}

export function EoReadinessCard({
  farm,
  matrix: matrixProp,
  compact = false,
}: {
  farm: Farm;
  matrix?: EoReadinessMatrix;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  const matrix: EoReadinessMatrix = matrixProp ?? computeEoReadiness(
    farm.boundary,
    farm.lastAccuracyM ?? null,
    (farm.boundarySource as EoReadinessMatrix['source']) ?? (farm.boundary?.length ? 'DRAWN' : 'POINT'),
  );

  const ndviTier = matrix.variables.ndvi_time_series;
  const summaryColor = tierColor(ndviTier, colors);

  if (compact) {
    return (
      <Pressable onPress={() => setExpanded((v) => !v)} style={styles.compactRow} accessibilityRole="button">
        <Ionicons name="satellite-outline" size={14} color={summaryColor} />
        <Caption style={{ color: summaryColor, fontWeight: '800', flex: 1 }}>
          EO: {tierLabel(ndviTier)}
          {matrix.pixels10m != null ? ` · ~${matrix.pixels10m} px` : ''}
        </Caption>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={12} color={colors.muted} />
      </Pressable>
    );
  }

  return (
    <Card style={styles.card}>
      <Pressable onPress={() => setExpanded((v) => !v)} style={styles.header} accessibilityRole="button">
        <View style={styles.headerLeft}>
          <Ionicons name="satellite-outline" size={16} color={colors.brand} />
          <H3 style={styles.headerTitle}>Earth Observation readiness</H3>
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
      </Pressable>

      <Body style={styles.summary}>{summaryLine(matrix)}</Body>

      {/* Spatial stats row */}
      {matrix.hasPolygon && (
        <View style={styles.stats}>
          {matrix.areaM2 != null && (
            <StatChip label="Area" value={`${(matrix.areaM2 / 4046.86).toFixed(2)} ac`} />
          )}
          {matrix.pixels10m != null && (
            <StatChip label="10 m pixels" value={`~${matrix.pixels10m}`} />
          )}
          {matrix.pixels20m != null && (
            <StatChip label="20 m pixels" value={`~${matrix.pixels20m}`} />
          )}
          {matrix.bufferM > 0 && (
            <StatChip label="Buffer" value={`${matrix.bufferM} m`} />
          )}
        </View>
      )}

      {/* Variable matrix — always show first 4, rest on expand */}
      <View style={styles.matrix}>
        {EO_VARIABLE_ORDER.slice(0, 4).map((v) => (
          <MatrixRow key={v} variable={v} tier={matrix.variables[v]} />
        ))}
        {expanded && EO_VARIABLE_ORDER.slice(4).map((v) => (
          <MatrixRow key={v} variable={v} tier={matrix.variables[v]} />
        ))}
      </View>

      <Pressable onPress={() => setExpanded((v) => !v)} style={styles.toggle} accessibilityRole="button">
        <Caption style={styles.toggleText}>
          {expanded ? 'Show less' : `Show all ${EO_VARIABLE_ORDER.length} variables`}
        </Caption>
      </Pressable>

      {!matrix.hasPolygon && (
        <Caption style={styles.footNote}>
          Map the farm boundary to unlock vegetation monitoring, crop classification and terrain analysis.
        </Caption>
      )}
      {matrix.hasPolygon && (
        <Caption style={styles.footNote}>
          Pixel estimates are illustrative — actual usable pixels depend on cloud cover, sensor alignment and boundary accuracy.
        </Caption>
      )}
    </Card>
  );
}

function MatrixRow({ variable, tier }: { variable: EoVariable; tier: EoTier }) {
  return (
    <View style={styles.matrixRow}>
      <Body style={styles.matrixLabel} numberOfLines={1}>{EO_VARIABLE_LABELS[variable]}</Body>
      <TierPill tier={tier} />
    </View>
  );
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statChip}>
      <Caption style={styles.statLabel}>{label}</Caption>
      <Body style={styles.statValue}>{value}</Body>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  headerTitle: { fontSize: 14 },
  summary: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statChip: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  statLabel: { color: colors.muted, fontSize: 10 },
  statValue: { fontWeight: '800', fontSize: 13 },
  matrix: { gap: spacing.xs },
  matrixRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  matrixLabel: { flex: 1, fontSize: 13, color: colors.text },
  pill: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3, flexShrink: 0 },
  toggle: { alignSelf: 'flex-start' },
  toggleText: { color: colors.brand, fontWeight: '800' },
  footNote: { color: colors.faint, lineHeight: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: spacing.sm },
  compactRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: 2 },
});
