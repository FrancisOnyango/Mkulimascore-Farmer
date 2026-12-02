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
import { formatDate, freshnessLabel } from '@/lib/utils/format';

export default function LivestockIntelligence() {
  const { farmId } = useLocalSearchParams<{ farmId?: string }>();
  const { livestockIndicators, farms, selectedFarmId } = useAppData();
  const [showDetails, setShowDetails] = useState(false);

  const farm = farms.find((f) => f.id === (farmId ?? selectedFarmId)) ?? farms[0];
  const indicators = livestockIndicators.filter((item) => item.farmId === (farm?.id ?? ''));
  const indicator = indicators[0] ?? (livestockIndicators.length ? livestockIndicators[0] : undefined);

  if (!farm) {
    return (
      <AppShell>
        <EmptyState title="No farm found" body="Register a farm to access livestock intelligence." action="Go to Farms" onAction={() => router.push('/(tabs)/farm')} />
      </AppShell>
    );
  }

  if (!indicator) {
    return (
      <AppShell>
        <Eyebrow>Livestock intelligence</Eyebrow>
        <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
        <EmptyState
          title="No livestock profile yet"
          body="Add a livestock enterprise and production records to build a herd health overview."
          action="Add livestock enterprise"
          onAction={() => router.push({ pathname: '/add', params: { context: 'farm', farmId: farm.id } })}
        />
      </AppShell>
    );
  }

  const healthTone: 'good' | 'attention' | 'neutral' =
    indicator.healthClass === 'good' ? 'good' : indicator.healthClass === 'concern' ? 'attention' : 'neutral';

  const diseaseTone: 'good' | 'attention' | 'neutral' =
    indicator.diseaseRiskClass === 'low' ? 'good' : indicator.diseaseRiskClass === 'high' ? 'attention' : 'neutral';

  return (
    <AppShell>
      <Eyebrow>Livestock intelligence</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
      <Caption style={{ marginTop: 4 }}>{farm.location}</Caption>

      <View style={{ marginTop: spacing.lg }}>
        <AskBar
          hint="How is my dairy herd performing this season?"
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm.id } })}
        />
      </View>

      <View style={styles.sourceTag}>
        <Ionicons name="paw-outline" size={14} color={colors.muted} />
        <Caption style={styles.sourceTagMeta}>{indicator.species}</Caption>
        <Caption style={styles.sourceTagSep}>·</Caption>
        <Caption style={styles.sourceTagMeta}>{capitalize(indicator.measurementType)}</Caption>
        <Caption style={styles.sourceTagSep}>·</Caption>
        <Caption style={styles.sourceTagMeta}>{freshnessLabel(indicator.updatedAt)}</Caption>
      </View>

      <Card style={[styles.healthCard, { backgroundColor: indicator.healthClass === 'concern' ? colors.warm : indicator.healthClass === 'good' ? colors.brandSoft : colors.surfaceAlt }]}>
        <View style={styles.healthRow}>
          <Ionicons
            name={indicator.healthClass === 'good' ? 'checkmark-circle' : indicator.healthClass === 'concern' ? 'warning' : 'alert-circle-outline'}
            size={22}
            color={indicator.healthClass === 'good' ? colors.success : indicator.healthClass === 'concern' ? colors.danger : colors.warning}
          />
          <H3 style={{ flex: 1 }}>{indicator.healthLabel}</H3>
        </View>
        <View style={styles.pills}>
          <StatusPill label={`${indicator.herdSize ?? '—'} animals`} tone="neutral" />
          {indicator.lactatingCount != null ? <StatusPill label={`${indicator.lactatingCount} lactating`} tone="neutral" /> : null}
          <StatusPill label={indicator.healthClass === 'good' ? 'Healthy' : indicator.healthClass === 'watch' ? 'Watch' : 'Concern'} tone={healthTone} />
        </View>
      </Card>

      <View style={styles.metricsGrid}>
        {indicator.dailyYieldL != null ? (
          <Card style={styles.metricCard}>
            <Caption>Daily milk yield</Caption>
            <H2 style={styles.metricValue}>{indicator.dailyYieldL} L</H2>
            {indicator.yieldTrend ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons
                  name={indicator.yieldTrend === 'up' ? 'trending-up' : indicator.yieldTrend === 'down' ? 'trending-down' : 'remove'}
                  size={14}
                  color={indicator.yieldTrend === 'up' ? colors.success : indicator.yieldTrend === 'down' ? colors.danger : colors.muted}
                />
                <Caption style={{ color: indicator.yieldTrend === 'up' ? colors.success : indicator.yieldTrend === 'down' ? colors.danger : colors.muted }}>
                  {indicator.yieldTrend === 'up' ? 'Improving' : indicator.yieldTrend === 'down' ? 'Declining' : 'Stable'}
                </Caption>
              </View>
            ) : null}
          </Card>
        ) : null}
        {indicator.diseaseRiskClass ? (
          <Card style={styles.metricCard}>
            <Caption>Disease risk</Caption>
            <H2 style={[styles.metricValue, { fontSize: 18 }]}>{capitalize(indicator.diseaseRiskClass)}</H2>
            <StatusPill label={`${capitalize(indicator.diseaseRiskClass)} risk`} tone={diseaseTone} />
          </Card>
        ) : null}
      </View>

      <View style={styles.metricsGrid}>
        {indicator.bodyConditionScore != null ? (
          <Card style={styles.metricCard}>
            <Caption>Body condition</Caption>
            <H2 style={styles.metricValue}>{indicator.bodyConditionScore.toFixed(1)}<Caption style={{ fontSize: 14 }}>/5</Caption></H2>
            <Caption style={{ marginTop: 4 }}>{indicator.bodyConditionClass ? capitalize(indicator.bodyConditionClass) : ''}</Caption>
          </Card>
        ) : null}
        {indicator.feedAdequacy ? (
          <Card style={styles.metricCard}>
            <Caption>Feed adequacy</Caption>
            <H2 style={[styles.metricValue, { fontSize: 18 }]}>{capitalize(indicator.feedAdequacy)}</H2>
            <StatusPill label={capitalize(indicator.feedAdequacy)} tone={indicator.feedAdequacy === 'adequate' ? 'good' : indicator.feedAdequacy === 'insufficient' ? 'attention' : 'neutral'} />
          </Card>
        ) : null}
      </View>

      {indicator.reproductionStatus ? (
        <Card style={{ marginTop: spacing.sm }}>
          <Caption>Reproduction</Caption>
          <Body style={{ marginTop: spacing.xs, fontWeight: '700' }}>{indicator.reproductionStatus}</Body>
          {indicator.nextEventLabel && indicator.nextEventDate ? (
            <Caption style={{ marginTop: spacing.xs }}>{indicator.nextEventLabel}: {formatDate(indicator.nextEventDate)}</Caption>
          ) : null}
        </Card>
      ) : null}

      {indicator.diseaseRiskNotes?.length ? (
        <Card style={{ marginTop: spacing.sm }}>
          <H3>Disease risk notes</H3>
          {indicator.diseaseRiskNotes.map((note) => (
            <View key={note} style={styles.noteRow}>
              <View style={styles.noteDot} />
              <Body style={{ flex: 1 }}>{note}</Body>
            </View>
          ))}
        </Card>
      ) : null}

      <Card style={[styles.actionCard, { borderColor: colors.brand }]}>
        <H3>Recommended action</H3>
        <Body style={{ marginTop: spacing.sm }}>{indicator.recommendedAction}</Body>
        {indicator.watchList.map((item) => (
          <View key={item} style={styles.noteRow}>
            <Ionicons name="eye-outline" size={14} color={colors.muted} style={{ marginTop: 3 }} />
            <Caption style={{ flex: 1, color: colors.muted }}>{item}</Caption>
          </View>
        ))}
      </Card>

      <Pressable onPress={() => setShowDetails((v) => !v)} style={styles.detailsToggle} accessibilityRole="button">
        <Body style={styles.detailsToggleText}>{showDetails ? 'Hide provenance' : 'About this estimate'}</Body>
        <Ionicons name={showDetails ? 'chevron-up' : 'chevron-down'} size={16} color={colors.brand} />
      </Pressable>

      {showDetails ? (
        <Card style={styles.provenanceCard}>
          <View style={styles.provenanceHeader}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.muted} />
            <H3 style={{ color: colors.muted }}>Data source</H3>
          </View>
          <Body style={{ color: colors.muted, marginBottom: spacing.sm }}>
            {indicator.source === 'FARMER_REPORTED'
              ? 'This indicator is based on farmer-reported observations and production records. It has not been reviewed by a veterinarian.'
              : indicator.source === 'VETERINARY_RECORD'
                ? 'Based on a veterinary examination record.'
                : 'Modelled estimate from production data.'}
          </Body>
          {indicator.limitations.map((limitation) => (
            <View key={limitation} style={styles.limitationRow}>
              <View style={styles.limitationDot} />
              <Caption style={styles.limitationText}>{limitation}</Caption>
            </View>
          ))}
          <Caption style={{ marginTop: spacing.md }}>Confidence: {capitalize(indicator.confidence)}</Caption>
          {indicator.observedAt ? <Caption style={{ marginTop: 4 }}>Observed: {formatDate(indicator.observedAt)}</Caption> : null}
        </Card>
      ) : null}

      <Card style={{ marginTop: spacing.md }}>
        <H3>Add a veterinary record</H3>
        <Body style={{ marginTop: spacing.sm }}>Upload a vet report or treatment record to strengthen this profile.</Body>
        <Pressable
          onPress={() => router.push({ pathname: '/add/record', params: { category: 'Veterinary' } } as never)}
          style={styles.addButton}
          accessibilityRole="button"
        >
          <Body style={styles.addButtonText}>Upload veterinary record</Body>
        </Pressable>
      </Card>
    </AppShell>
  );
}

function capitalize(str: string) {
  return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, ' ');
}

const styles = StyleSheet.create({
  sourceTag: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.lg, flexWrap: 'wrap' },
  sourceTagMeta: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  sourceTagSep: { color: colors.faint, fontSize: 12 },
  healthCard: { marginTop: spacing.lg, borderRadius: radius.lg, padding: spacing.lg },
  healthRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.md },
  metricsGrid: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  metricCard: { flex: 1 },
  metricValue: { fontSize: 26, lineHeight: 32, fontWeight: '900', color: colors.ink, marginTop: spacing.sm, marginBottom: spacing.xs },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.sm },
  noteDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warning, marginTop: 7, flexShrink: 0 },
  actionCard: { marginTop: spacing.md, borderWidth: 1 },
  detailsToggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.lg, alignSelf: 'flex-start' },
  detailsToggleText: { color: colors.brand, fontWeight: '800', fontSize: 14 },
  provenanceCard: { marginTop: spacing.sm, backgroundColor: colors.surfaceAlt },
  provenanceHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  limitationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.sm },
  limitationDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.faint, marginTop: 7, flexShrink: 0 },
  limitationText: { flex: 1, color: colors.muted },
  addButton: { marginTop: spacing.lg, minHeight: 48, borderRadius: radius.md, backgroundColor: colors.brandDark, alignItems: 'center', justifyContent: 'center' },
  addButtonText: { color: '#fff', fontWeight: '800', fontSize: 15 }
});
