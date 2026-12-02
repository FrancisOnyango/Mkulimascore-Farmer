import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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

export default function WaterIntelligence() {
  const { farmId } = useLocalSearchParams<{ farmId?: string }>();
  const { waterIndicators, farms, selectedFarmId } = useAppData();
  const [showProvenance, setShowProvenance] = useState(false);

  const farm = farms.find((f) => f.id === (farmId ?? selectedFarmId)) ?? farms[0];
  const indicator = waterIndicators.find((w) => w.farmId === farm?.id) ?? waterIndicators[0];

  if (!farm) {
    return (
      <AppShell>
        <EmptyState title="No farm found" body="Register a farm to access water intelligence." action="Go to Farms" onAction={() => router.push('/(tabs)/farm')} />
      </AppShell>
    );
  }

  if (!indicator) {
    return (
      <AppShell>
        <Eyebrow>Water & irrigation</Eyebrow>
        <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
        <EmptyState
          title="Water profile not yet available"
          body="Map your farm boundary to request a water availability estimate from rainfall reanalysis data."
          action={farm.mapped ? 'Ask Mkulima about water' : 'Map this farm'}
          onAction={() =>
            farm.mapped
              ? router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm.id } })
              : router.push({ pathname: '/farm/map', params: { farmId: farm.id } })
          }
        />
      </AppShell>
    );
  }

  const availTone: 'good' | 'attention' | 'neutral' =
    indicator.availabilityClass === 'adequate' ? 'good' : indicator.availabilityClass === 'scarce' ? 'attention' : 'neutral';

  const irrigTone: 'good' | 'attention' | 'neutral' =
    indicator.irrigationNeedClass === 'none' ? 'good' : indicator.irrigationNeedClass === 'required' ? 'attention' : 'neutral';

  return (
    <AppShell>
      <Eyebrow>Water & irrigation</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
      <Caption style={{ marginTop: 4 }}>{farm.location}</Caption>

      <View style={{ marginTop: spacing.lg }}>
        <AskBar
          hint="Does my farm need irrigation now?"
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm.id } })}
        />
      </View>

      <View style={styles.sourceTag}>
        <Ionicons name="information-circle-outline" size={14} color={colors.info} />
        <Caption style={[styles.sourceTagText, { color: colors.info }]}>Modelled estimate</Caption>
        <Caption style={styles.sourceTagSep}>·</Caption>
        <Caption style={styles.sourceTagMeta}>{indicator.source}</Caption>
        {indicator.spatialResolutionM ? (
          <>
            <Caption style={styles.sourceTagSep}>·</Caption>
            <Caption style={styles.sourceTagMeta}>{(indicator.spatialResolutionM / 1000).toFixed(0)} km</Caption>
          </>
        ) : null}
        <Caption style={styles.sourceTagSep}>·</Caption>
        <Caption style={styles.sourceTagMeta}>{freshnessLabel(indicator.updatedAt)}</Caption>
      </View>

      <Card style={[styles.statusCard, { backgroundColor: indicator.availabilityClass === 'scarce' ? colors.warm : indicator.availabilityClass === 'adequate' ? colors.brandSoft : colors.surfaceAlt }]}>
        <View style={styles.statusRow}>
          <Ionicons
            name={indicator.availabilityClass === 'adequate' ? 'water' : indicator.availabilityClass === 'scarce' ? 'warning' : 'water-outline'}
            size={22}
            color={indicator.availabilityClass === 'adequate' ? colors.info : indicator.availabilityClass === 'scarce' ? colors.danger : colors.warning}
          />
          <H3 style={{ flex: 1 }}>{indicator.availabilityLabel}</H3>
        </View>
        <StatusPill label={capitalize(indicator.availabilityClass)} tone={availTone} />
      </Card>

      <View style={styles.metricsGrid}>
        {indicator.soilMoisturePct != null ? (
          <Card style={styles.metricCard}>
            <Caption>Soil moisture</Caption>
            <H2 style={styles.metricValue}>{indicator.soilMoisturePct}%</H2>
            <Caption style={{ marginTop: 4 }}>{indicator.soilMoistureClass ? capitalize(indicator.soilMoistureClass) : ''}</Caption>
          </Card>
        ) : null}
        {indicator.rainfallDeficitMm != null ? (
          <Card style={styles.metricCard}>
            <Caption>Rainfall deficit</Caption>
            <H2 style={styles.metricValue}>{indicator.rainfallDeficitMm}<Caption style={{ fontSize: 14 }}>mm</Caption></H2>
            <Caption style={{ marginTop: 4 }}>Last {indicator.rainfallDeficitPeriodDays ?? 30} days</Caption>
          </Card>
        ) : null}
      </View>

      {indicator.irrigationNeedClass ? (
        <Card style={{ marginTop: spacing.sm }}>
          <View style={styles.statusRow}>
            <Caption style={{ flex: 1 }}>Irrigation need</Caption>
            <StatusPill label={capitalize(indicator.irrigationNeedClass)} tone={irrigTone} />
          </View>
          {indicator.irrigationNeedLabel ? (
            <Body style={{ marginTop: spacing.sm }}>{indicator.irrigationNeedLabel}</Body>
          ) : null}
        </Card>
      ) : null}

      {indicator.primaryWaterSource ? (
        <Card style={{ marginTop: spacing.sm }}>
          <Caption>Primary water source</Caption>
          <Body style={{ marginTop: spacing.xs, fontWeight: '700' }}>{indicator.primaryWaterSource}</Body>
          {indicator.sourceReliabilityClass ? (
            <Caption style={{ marginTop: spacing.xs, color: indicator.sourceReliabilityClass === 'unreliable' ? colors.danger : colors.muted }}>
              {indicator.sourceReliabilityClass === 'reliable' ? 'Reliable year-round' : indicator.sourceReliabilityClass === 'seasonal' ? 'Seasonal availability' : 'Unreliable — plan ahead'}
            </Caption>
          ) : null}
        </Card>
      ) : null}

      <Card style={[styles.actionCard, { borderColor: colors.info }]}>
        <H3>Recommended action</H3>
        <Body style={{ marginTop: spacing.sm }}>{indicator.recommendedAction}</Body>
        {indicator.watchList.map((item) => (
          <View key={item} style={styles.watchRow}>
            <Ionicons name="eye-outline" size={14} color={colors.muted} style={{ marginTop: 3 }} />
            <Caption style={{ flex: 1, color: colors.muted }}>{item}</Caption>
          </View>
        ))}
      </Card>

      <Pressable onPress={() => setShowProvenance((v) => !v)} style={styles.provenanceToggle} accessibilityRole="button">
        <Body style={styles.provenanceToggleText}>{showProvenance ? 'Hide provenance' : 'About this estimate'}</Body>
        <Ionicons name={showProvenance ? 'chevron-up' : 'chevron-down'} size={16} color={colors.brand} />
      </Pressable>

      {showProvenance ? (
        <Card style={styles.provenanceCard}>
          <View style={styles.provenanceHeader}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.muted} />
            <H3 style={{ color: colors.muted }}>Data source</H3>
          </View>
          <Body style={{ color: colors.muted, marginBottom: spacing.sm }}>
            Estimates are from {indicator.source} atmospheric reanalysis data, not from a physical sensor at this farm.
          </Body>
          {indicator.limitations.map((limitation) => (
            <View key={limitation} style={styles.limitationRow}>
              <View style={styles.limitationDot} />
              <Caption style={styles.limitationText}>{limitation}</Caption>
            </View>
          ))}
          <Caption style={{ marginTop: spacing.md }}>Confidence: {capitalize(indicator.confidence)}</Caption>
        </Card>
      ) : null}
    </AppShell>
  );
}

function capitalize(str: string) {
  return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, ' ');
}

const styles = StyleSheet.create({
  sourceTag: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.lg, flexWrap: 'wrap' },
  sourceTagText: { fontSize: 12, fontWeight: '800' },
  sourceTagMeta: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  sourceTagSep: { color: colors.faint, fontSize: 12 },
  statusCard: { marginTop: spacing.lg, borderRadius: radius.lg, padding: spacing.lg },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  metricsGrid: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  metricCard: { flex: 1 },
  metricValue: { fontSize: 26, lineHeight: 32, fontWeight: '900', color: colors.ink, marginTop: spacing.sm, marginBottom: spacing.xs },
  actionCard: { marginTop: spacing.md, borderWidth: 1 },
  watchRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.sm },
  provenanceToggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.lg, alignSelf: 'flex-start' },
  provenanceToggleText: { color: colors.brand, fontWeight: '800', fontSize: 14 },
  provenanceCard: { marginTop: spacing.sm, backgroundColor: colors.surfaceAlt },
  provenanceHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  limitationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.sm },
  limitationDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.faint, marginTop: 7, flexShrink: 0 },
  limitationText: { flex: 1, color: colors.muted }
});
