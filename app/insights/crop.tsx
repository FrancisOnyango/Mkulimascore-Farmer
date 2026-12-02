import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { AskBar } from '@/components/AskBar';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { StatusPill } from '@/components/StatusPill';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { useAppData } from '@/context/AppDataContext';
import { colors, radius, spacing } from '@/constants/theme';
import { freshnessLabel } from '@/lib/utils/format';
import type { CropIndicator } from '@/domain/types';

export default function CropIntelligence() {
  const { farmId } = useLocalSearchParams<{ farmId?: string }>();
  const { cropIndicators, enterprises, farms, selectedFarmId } = useAppData();
  const [activeId, setActiveId] = useState<string | null>(null);

  const farm = farms.find((f) => f.id === (farmId ?? selectedFarmId)) ?? farms[0];
  const farmCrops = cropIndicators.filter((c) => c.farmId === farm?.id);
  const active = farmCrops.find((c) => c.id === activeId) ?? farmCrops[0];

  if (!farm) {
    return (
      <AppShell>
        <EmptyState title="No farm found" body="Register a farm to access crop intelligence." action="Go to Farms" onAction={() => router.push('/(tabs)/farm')} />
      </AppShell>
    );
  }

  if (!farmCrops.length) {
    return (
      <AppShell>
        <Eyebrow>Crop intelligence</Eyebrow>
        <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
        <EmptyState
          title="Crop monitoring not yet available"
          body="Map your farm boundary and register a crop enterprise to begin satellite-based monitoring. Observations become available once the farm is mapped."
          action={farm.mapped ? 'Ask Mkulima about crops' : 'Map this farm'}
          onAction={() =>
            farm.mapped
              ? router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm.id } })
              : router.push({ pathname: '/farm/map', params: { farmId: farm.id } })
          }
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Eyebrow>Crop intelligence</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
      <Caption style={{ marginTop: 4 }}>{farm.location}</Caption>

      <View style={{ marginTop: spacing.lg }}>
        <AskBar
          hint="How is my maize doing this week?"
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm.id } })}
        />
      </View>

      {farmCrops.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: spacing.lg }} contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.sm }}>
          {farmCrops.map((crop) => (
            <Pressable
              key={crop.id}
              onPress={() => setActiveId(crop.id)}
              style={[styles.cropTab, crop.id === active?.id && styles.cropTabActive]}
              accessibilityRole="button"
            >
              <Caption style={[styles.cropTabText, crop.id === active?.id && styles.cropTabTextActive]}>
                {crop.cropName ?? crop.stageLabel}
              </Caption>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {active ? <CropCard crop={active} farmId={farm.id} /> : null}
    </AppShell>
  );
}

function CropCard({ crop, farmId }: { crop: CropIndicator; farmId: string }) {
  const [showProvenance, setShowProvenance] = useState(false);

  const conditionTone: 'good' | 'attention' | 'neutral' =
    crop.conditionClass === 'stable' || crop.conditionClass === 'improving'
      ? 'good'
      : crop.conditionClass === 'stress_possible'
        ? 'attention'
        : crop.conditionClass === 'stress_likely'
          ? 'attention'
          : 'neutral';

  const conditionIcon: 'trending-up' | 'checkmark-circle-outline' | 'warning-outline' | 'help-circle-outline' =
    crop.conditionClass === 'improving'
      ? 'trending-up'
      : crop.conditionClass === 'stable'
        ? 'checkmark-circle-outline'
        : crop.conditionClass === 'unknown'
          ? 'help-circle-outline'
          : 'warning-outline';

  const timeline = crop.seasonTimeline ?? [];
  const maxValue = Math.max(...timeline.map((t) => Math.max(t.value, t.referenceValue ?? 0)), 0.1);

  // Health score for visual confidence bar
  const healthScore: number =
    crop.conditionClass === 'improving' ? 92
    : crop.conditionClass === 'stable' ? 76
    : crop.conditionClass === 'stress_possible' ? 42
    : crop.conditionClass === 'stress_likely' ? 18
    : 50;
  const healthColor =
    healthScore >= 70 ? colors.success
    : healthScore >= 45 ? colors.warning
    : colors.danger;

  return (
    <>
      <Card style={styles.statusCard}>
        <View style={styles.statusRow}>
          <View style={{ flex: 1 }}>
            <Caption>{crop.cropName ?? 'Crop'}</Caption>
            <H2 style={{ marginTop: spacing.xs }}>{crop.conditionLabel}</H2>
            <Caption style={{ marginTop: 4 }}>{crop.stageLabel}</Caption>
          </View>
          <View style={styles.statusIcon}>
            <Ionicons name={conditionIcon} size={36} color={conditionTone === 'good' ? colors.success : conditionTone === 'attention' ? colors.warning : colors.muted} />
          </View>
        </View>

        {/* Health confidence bar */}
        <View style={styles.healthBarWrap}>
          <View style={styles.healthBarTrack}>
            <View style={[styles.healthBarFill, { width: `${healthScore}%`, backgroundColor: healthColor }]} />
          </View>
          <Caption style={[styles.healthBarLabel, { color: healthColor }]}>{healthScore}%</Caption>
        </View>
        <Caption style={{ marginTop: 2 }}>Crop health signal strength</Caption>

        <View style={[styles.pills, { marginTop: spacing.sm }]}>
          <StatusPill label={crop.conditionLabel} tone={conditionTone} />
          <StatusPill label={crop.measurementType === 'SATELLITE_DERIVED' ? 'Satellite-derived' : 'Model estimate'} tone="neutral" />
          {crop.observationDate ? <StatusPill label={`Observed ${formatShortDate(crop.observationDate)}`} tone="neutral" /> : null}
        </View>
      </Card>

      {timeline.length ? (
        <Card style={{ marginTop: spacing.sm }}>
          <Caption>Season vegetation track</Caption>
          <Caption style={{ marginTop: 4, color: colors.muted }}>
            Relative vegetation signal — not an absolute measurement. {crop.cropName ?? 'This crop'} vs. reference season.
          </Caption>
          <VegetationChart timeline={timeline} maxValue={maxValue} />
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.brand }]} />
              <Caption>This season</Caption>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.line }]} />
              <Caption>Reference season</Caption>
            </View>
          </View>
        </Card>
      ) : null}

      <Card style={styles.actionCard}>
        <View style={styles.actionRow}>
          <Ionicons name="arrow-forward-circle" size={22} color={colors.brandDark} />
          <H3 style={{ flex: 1 }}>{crop.recommendedAction}</H3>
        </View>
        {crop.watchList.length ? (
          <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
            <Caption style={{ fontWeight: '800' }}>Watch list</Caption>
            {crop.watchList.map((item) => (
              <View key={item} style={styles.watchRow}>
                <Ionicons name="eye-outline" size={14} color={colors.warning} />
                <Caption style={styles.watchText}>{item}</Caption>
              </View>
            ))}
          </View>
        ) : null}
        <Pressable
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId } })}
          style={styles.askLink}
          accessibilityRole="button"
        >
          <Caption style={styles.askLinkText}>Ask Mkulima about this crop</Caption>
          <Ionicons name="chatbubble-outline" size={14} color={colors.brand} />
        </Pressable>
      </Card>

      <Pressable onPress={() => setShowProvenance((v) => !v)} style={styles.provenanceToggle} accessibilityRole="button">
        <Ionicons name="shield-checkmark-outline" size={14} color={colors.muted} />
        <Caption style={styles.provenanceToggleText}>{showProvenance ? 'Hide source details' : 'About this observation'}</Caption>
        <Ionicons name={showProvenance ? 'chevron-up' : 'chevron-down'} size={14} color={colors.muted} />
      </Pressable>

      {showProvenance ? (
        <Card style={styles.provenanceCard}>
          <Body style={styles.provenanceBody}>
            {crop.measurementType === 'SATELLITE_DERIVED'
              ? `Vegetation signal derived from ${sourceLabel(crop.source)} satellite imagery at ${crop.spatialResolutionM ?? '—'} m resolution. Observations require cloud-free conditions.`
              : 'This is a modelled estimate. Satellite imagery was not available for the observation period.'}
          </Body>
          {crop.cloudCoverage != null ? (
            <Caption style={{ marginTop: spacing.sm }}>Cloud coverage at observation: {crop.cloudCoverage}%</Caption>
          ) : null}
          <Caption style={{ marginTop: 4 }}>Updated: {freshnessLabel(crop.updatedAt)}</Caption>
          {crop.validUntil ? (
            <Caption style={{ marginTop: 4 }}>Valid until: {formatShortDate(crop.validUntil)}</Caption>
          ) : null}
          {crop.limitations.map((limitation) => (
            <View key={limitation} style={styles.limitationRow}>
              <View style={styles.limitationDot} />
              <Caption style={styles.limitationText}>{limitation}</Caption>
            </View>
          ))}
        </Card>
      ) : null}

      {/* EO → ground truth CTA for stressed crops */}
      {(crop.conditionClass === 'stress_possible' || crop.conditionClass === 'stress_likely') ? (
        <Pressable
          onPress={() => router.push({
            pathname: '/field-check',
            params: { farmId, cropId: crop.id, anomaly: crop.conditionClass }
          })}
          style={[styles.recordLink, styles.fieldCheckLink]}
          accessibilityRole="button"
          accessibilityLabel="Tell us what you see on your field"
        >
          <Ionicons name="eye-outline" size={18} color={colors.warning} />
          <Body style={[styles.recordLinkText, { color: colors.warning }]}>Tell us what you see on your field</Body>
        </Pressable>
      ) : null}

      <Pressable
        onPress={() => router.push('/add/production')}
        style={styles.recordLink}
        accessibilityRole="button"
      >
        <Ionicons name="add-circle-outline" size={18} color={colors.brandDark} />
        <Body style={styles.recordLinkText}>Record production or activity</Body>
      </Pressable>
    </>
  );
}

function VegetationChart({ timeline, maxValue }: { timeline: { week: string; value: number; referenceValue?: number | null }[]; maxValue: number }) {
  const height = 80;
  return (
    <View style={[styles.chart, { height }]}>
      {timeline.map((point, index) => {
        const barH = (point.value / maxValue) * (height - 24);
        const refH = point.referenceValue != null ? (point.referenceValue / maxValue) * (height - 24) : null;
        const isLast = index === timeline.length - 1;
        return (
          <View key={point.week} style={styles.chartColumn}>
            <View style={[styles.chartBars, { height: height - 20 }]}>
              {refH != null ? (
                <View style={[styles.refBar, { height: refH }]} />
              ) : null}
              <View style={[styles.valueBar, { height: barH, backgroundColor: isLast ? colors.brandDark : colors.brand }]} />
            </View>
            <Caption style={styles.chartLabel}>{point.week}</Caption>
          </View>
        );
      })}
    </View>
  );
}

function sourceLabel(source: CropIndicator['source']) {
  const map: Record<string, string> = {
    SENTINEL2: 'Sentinel-2',
    LANDSAT: 'Landsat',
    MODIS: 'MODIS',
    MODEL: 'model'
  };
  return map[source] ?? source;
}

function formatShortDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });
  } catch {
    return iso;
  }
}

const styles = StyleSheet.create({
  cropTab: {
    minHeight: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    justifyContent: 'center'
  },
  cropTabActive: { backgroundColor: colors.brandDark, borderColor: colors.brandDark },
  cropTabText: { color: colors.muted, fontWeight: '800', fontSize: 13 },
  cropTabTextActive: { color: '#fff' },
  statusCard: { marginTop: spacing.lg },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  statusIcon: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  healthBarWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  healthBarTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' },
  healthBarFill: { height: '100%', borderRadius: 4 },
  healthBarLabel: { fontSize: 12, fontWeight: '900', minWidth: 36, textAlign: 'right' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, marginTop: spacing.lg, paddingHorizontal: spacing.xs },
  chartColumn: { flex: 1, alignItems: 'center', gap: 4 },
  chartBars: { width: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2 },
  refBar: { flex: 1, backgroundColor: colors.line, borderRadius: 3, minHeight: 2 },
  valueBar: { flex: 1, borderRadius: 3, minHeight: 2 },
  chartLabel: { fontSize: 10, color: colors.muted, textAlign: 'center' },
  legendRow: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  actionCard: { marginTop: spacing.sm, borderColor: colors.brand, borderWidth: 1 },
  actionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  watchRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  watchText: { flex: 1, color: colors.text },
  askLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.lg, alignSelf: 'flex-start' },
  askLinkText: { color: colors.brand, fontWeight: '800', fontSize: 13 },
  provenanceToggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.lg, alignSelf: 'flex-start' },
  provenanceToggleText: { color: colors.muted, fontWeight: '700', fontSize: 13 },
  provenanceCard: { marginTop: spacing.sm, backgroundColor: colors.surfaceAlt },
  provenanceBody: { color: colors.muted },
  limitationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.sm },
  limitationDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.faint, marginTop: 7, flexShrink: 0 },
  limitationText: { flex: 1, color: colors.muted },
  recordLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.brandDark, paddingHorizontal: spacing.lg, alignSelf: 'flex-start' },
  fieldCheckLink: { borderColor: colors.warning },
  recordLinkText: { color: colors.brandDark, fontWeight: '800', fontSize: 14 }
});
