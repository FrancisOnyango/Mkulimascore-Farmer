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

export default function SoilIntelligence() {
  const { farmId } = useLocalSearchParams<{ farmId?: string }>();
  const { soilProfiles, farms, selectedFarmId } = useAppData();
  const [showDetails, setShowDetails] = useState(false);

  const farm = farms.find((f) => f.id === (farmId ?? selectedFarmId)) ?? farms[0];
  const profile = soilProfiles.find((p) => p.farmId === farm?.id) ?? soilProfiles[0];

  if (!farm) {
    return (
      <AppShell>
        <EmptyState title="No farm found" body="Register a farm to access soil intelligence." action="Go to Farms" onAction={() => router.push('/(tabs)/farm')} />
      </AppShell>
    );
  }

  if (!profile) {
    return (
      <AppShell>
        <Eyebrow>Soil intelligence</Eyebrow>
        <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
        <EmptyState
          title="Soil profile not yet available"
          body="Map your farm boundary to request a modelled soil profile. Upload a laboratory soil test to unlock higher confidence estimates."
          action={farm.mapped ? 'Ask Mkulima about soil' : 'Map this farm'}
          onAction={() =>
            farm.mapped
              ? router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm.id } })
              : router.push({ pathname: '/farm/map', params: { farmId: farm.id } })
          }
        />
      </AppShell>
    );
  }

  const isLabTested = profile.measurementType === 'LABORATORY_TEST';
  const phTone: 'attention' | 'good' | 'neutral' =
    profile.phClass === 'strongly_acidic' || profile.phClass === 'moderately_alkaline'
      ? 'attention'
      : profile.phClass === 'neutral' || profile.phClass === 'slightly_acidic'
        ? 'good'
        : 'neutral';

  return (
    <AppShell>
      <Eyebrow>Soil intelligence</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
      <Caption style={{ marginTop: 4 }}>{farm.location}</Caption>

      <View style={{ marginTop: spacing.lg }}>
        <AskBar
          hint="What can I do about soil acidity on this farm?"
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm.id } })}
        />
      </View>

      <View style={styles.sourceTag}>
        <Ionicons name={isLabTested ? 'checkmark-circle' : 'information-circle-outline'} size={14} color={isLabTested ? colors.success : colors.info} />
        <Caption style={[styles.sourceTagText, { color: isLabTested ? colors.success : colors.info }]}>
          {isLabTested ? 'Laboratory measurement' : 'Modelled estimate'}
        </Caption>
        <Caption style={styles.sourceTagSep}>·</Caption>
        <Caption style={styles.sourceTagMeta}>{profile.source === 'SOILGRIDS' ? 'SoilGrids' : profile.source}</Caption>
        {profile.spatialResolutionM ? (
          <>
            <Caption style={styles.sourceTagSep}>·</Caption>
            <Caption style={styles.sourceTagMeta}>{profile.spatialResolutionM} m</Caption>
          </>
        ) : null}
        <Caption style={styles.sourceTagSep}>·</Caption>
        <Caption style={styles.sourceTagMeta}>{freshnessLabel(profile.generatedAt)}</Caption>
      </View>

      {profile.advisorySummary ? (
        <Card style={styles.advisoryCard}>
          <View style={styles.advisoryRow}>
            <Ionicons name="leaf-outline" size={20} color={colors.success} />
            <H3 style={{ flex: 1 }}>{profile.advisorySummary}</H3>
          </View>
          {profile.advisoryAction ? (
            <Body style={styles.advisoryAction}>{profile.advisoryAction}</Body>
          ) : null}
        </Card>
      ) : null}

      {/* pH gauge — full-width before the grid */}
      {profile.estimatedPh != null ? (
        <Card style={[styles.phGaugeCard]}>
          <Caption>Estimated soil pH</Caption>
          <PhGauge ph={profile.estimatedPh} />
          <View style={{ marginTop: spacing.sm }}>
            <StatusPill label={phClassLabel(profile.phClass)} tone={phTone} />
          </View>
        </Card>
      ) : null}

      <View style={styles.metricsGrid}>
        {profile.estimatedPh != null ? (
          <Card style={styles.metricCard}>
            <Caption>pH</Caption>
            <H2 style={styles.metricValue}>{profile.estimatedPh.toFixed(1)}</H2>
          </Card>
        ) : null}
        {profile.estimatedTexture ? (
          <Card style={styles.metricCard}>
            <Caption>Estimated texture</Caption>
            <H2 style={styles.metricValue}>{profile.estimatedTexture}</H2>
            <Caption style={{ marginTop: 4 }}>{textureNote(profile.textureClass)}</Caption>
          </Card>
        ) : null}
      </View>

      <View style={styles.metricsGrid}>
        {profile.estimatedOrganicCarbonPct != null ? (
          <Card style={styles.metricCard}>
            <Caption>Organic carbon</Caption>
            <H2 style={styles.metricValue}>{profile.estimatedOrganicCarbonPct.toFixed(1)}%</H2>
            <Caption style={{ marginTop: 4 }}>{carbonNote(profile.estimatedOrganicCarbonPct)}</Caption>
          </Card>
        ) : null}
        {profile.drainageClass ? (
          <Card style={styles.metricCard}>
            <Caption>Drainage</Caption>
            <H2 style={styles.metricValue}>{capitalize(profile.drainageClass)}</H2>
            <Caption style={{ marginTop: 4 }}>{drainageNote(profile.drainageClass)}</Caption>
          </Card>
        ) : null}
      </View>

      <Pressable onPress={() => setShowDetails((v) => !v)} style={styles.detailsToggle} accessibilityRole="button">
        <Body style={styles.detailsToggleText}>{showDetails ? 'Hide full profile' : 'View full profile'}</Body>
        <Ionicons name={showDetails ? 'chevron-up' : 'chevron-down'} size={16} color={colors.brand} />
      </Pressable>

      {showDetails ? (
        <Card style={{ marginTop: spacing.sm }}>
          {profile.estimatedNitrogenPct != null ? (
            <DetailRow label="Estimated total nitrogen" value={`${profile.estimatedNitrogenPct.toFixed(2)}%`} />
          ) : null}
          {profile.estimatedBulkDensityGcm3 != null ? (
            <DetailRow label="Estimated bulk density" value={`${profile.estimatedBulkDensityGcm3.toFixed(2)} g/cm³`} />
          ) : null}
          {profile.depthCm != null ? (
            <DetailRow label="Estimated soil depth" value={`${profile.depthCm} cm`} />
          ) : null}
          {profile.slopeClass ? (
            <DetailRow label="Slope" value={capitalize(profile.slopeClass)} />
          ) : null}
          {profile.erosionRisk ? (
            <DetailRow label="Erosion risk" value={capitalize(profile.erosionRisk)} last />
          ) : null}
        </Card>
      ) : null}

      <Card style={styles.provenanceCard}>
        <View style={styles.provenanceHeader}>
          <Ionicons name="shield-checkmark-outline" size={16} color={colors.muted} />
          <H3 style={styles.provenanceTitle}>About this estimate</H3>
        </View>
        <Body style={styles.provenanceBody}>
          {isLabTested
            ? `These values are from a laboratory soil test dated ${profile.labTestDate ? formatDate(profile.labTestDate) : 'on record'}. Laboratory measurements are more reliable than model estimates.`
            : 'These are modelled estimates from SoilGrids (ISRIC). They are derived from global soil models and remote sensing data, not from a measurement taken on this farm.'}
        </Body>
        {profile.limitations.map((limitation) => (
          <View key={limitation} style={styles.limitationRow}>
            <View style={styles.limitationDot} />
            <Caption style={styles.limitationText}>{limitation}</Caption>
          </View>
        ))}
        {profile.datasetVersion ? (
          <Caption style={{ marginTop: spacing.md }}>Dataset: {profile.datasetVersion}</Caption>
        ) : null}
        {profile.confidence ? (
          <Caption style={{ marginTop: 4 }}>Confidence: {capitalize(profile.confidence)}</Caption>
        ) : null}
      </Card>

      {!isLabTested ? (
        <Card style={styles.labCard}>
          <H3>Improve this estimate</H3>
          <Body style={{ marginTop: spacing.sm }}>Upload a laboratory soil test to replace modelled values with direct measurements.</Body>
          <Pressable
            onPress={() => router.push({ pathname: '/add/record', params: { category: 'Soil test' } } as never)}
            style={styles.labButton}
            accessibilityRole="button"
          >
            <Body style={styles.labButtonText}>Upload soil test result</Body>
          </Pressable>
        </Card>
      ) : null}
    </AppShell>
  );
}

const PH_SEGMENTS = [
  { min: 4,   max: 5,   color: '#D94A3C', label: 'Strongly acidic' },
  { min: 5,   max: 5.5, color: '#E8732A', label: 'Moderately acidic' },
  { min: 5.5, max: 6.5, color: '#F0B429', label: 'Slightly acidic' },
  { min: 6.5, max: 7.5, color: '#3D9B6E', label: 'Neutral' },
  { min: 7.5, max: 8.5, color: '#F0B429', label: 'Slightly alkaline' },
  { min: 8.5, max: 9,   color: '#D94A3C', label: 'Strongly alkaline' }
] as const;

function PhGauge({ ph }: { ph: number }) {
  const activeIdx = PH_SEGMENTS.findIndex((s) => ph >= s.min && ph < s.max);
  const effectiveIdx = activeIdx === -1 ? (ph < 4 ? 0 : PH_SEGMENTS.length - 1) : activeIdx;

  return (
    <View style={gaugeStyles.wrap}>
      <H2 style={gaugeStyles.phReadout}>{ph.toFixed(1)}</H2>
      <View style={gaugeStyles.track}>
        {PH_SEGMENTS.map((seg, i) => {
          const active = i === effectiveIdx;
          const flex = seg.max - seg.min;
          return (
            <View
              key={i}
              style={[
                gaugeStyles.segment,
                { flex, backgroundColor: seg.color, opacity: active ? 1 : 0.28 }
              ]}
            >
              {active ? <View style={gaugeStyles.activeMarker} /> : null}
            </View>
          );
        })}
      </View>
      <View style={gaugeStyles.scaleRow}>
        <Caption style={gaugeStyles.scaleLabel}>4 Acidic</Caption>
        <View style={{ flex: 1 }} />
        <Caption style={gaugeStyles.scaleLabel}>7 Neutral</Caption>
        <View style={{ flex: 1 }} />
        <Caption style={gaugeStyles.scaleLabel}>9 Alkaline</Caption>
      </View>
    </View>
  );
}

function DetailRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.detailRow, !last && styles.detailRowBorder]}>
      <Caption style={{ flex: 1 }}>{label}</Caption>
      <Body style={styles.detailValue}>{value}</Body>
    </View>
  );
}

function phClassLabel(cls?: string | null) {
  if (!cls) return 'Unknown';
  const map: Record<string, string> = {
    strongly_acidic: 'Strongly acidic',
    moderately_acidic: 'Moderately acidic',
    slightly_acidic: 'Slightly acidic',
    neutral: 'Neutral',
    slightly_alkaline: 'Slightly alkaline',
    moderately_alkaline: 'Moderately alkaline'
  };
  return map[cls] ?? capitalize(cls);
}

function textureNote(cls?: string | null) {
  if (!cls) return '';
  const map: Record<string, string> = {
    sandy: 'Low water retention',
    sandy_loam: 'Moderate drainage',
    loam: 'Good for most crops',
    silt_loam: 'Good water retention',
    clay_loam: 'Good retention, some drainage risk',
    clay: 'High retention, may waterlog'
  };
  return map[cls] ?? '';
}

function carbonNote(pct: number) {
  if (pct >= 2.0) return 'Adequate organic matter';
  if (pct >= 1.0) return 'Low — consider organic inputs';
  return 'Very low — priority for improvement';
}

function drainageNote(cls: string) {
  const map: Record<string, string> = {
    poor: 'Risk of waterlogging',
    moderate: 'Generally suitable',
    good: 'Well drained',
    excessive: 'May dry quickly'
  };
  return map[cls] ?? '';
}

function capitalize(str: string) {
  return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, ' ');
}

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-KE', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return iso;
  }
}

const gaugeStyles = StyleSheet.create({
  wrap: { marginTop: spacing.md },
  phReadout: { color: colors.ink, fontSize: 28, fontWeight: '900', letterSpacing: -0.5, marginBottom: spacing.sm },
  track: { height: 16, borderRadius: 8, flexDirection: 'row', overflow: 'hidden', gap: 2 },
  segment: { justifyContent: 'center', alignItems: 'center' },
  activeMarker: { width: 3, height: 10, backgroundColor: 'rgba(255,255,255,0.90)', borderRadius: 2 },
  scaleRow: { flexDirection: 'row', marginTop: 4 },
  scaleLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' }
});

const styles = StyleSheet.create({
  sourceTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: spacing.lg,
    flexWrap: 'wrap'
  },
  sourceTagText: { fontSize: 12, fontWeight: '800' },
  sourceTagSep: { color: colors.faint, fontSize: 12 },
  sourceTagMeta: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  phGaugeCard: { marginTop: spacing.lg },
  advisoryCard: {
    marginTop: spacing.sm,
    backgroundColor: colors.infoSoft,
    borderColor: colors.info
  },
  advisoryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  advisoryAction: { marginTop: spacing.sm, color: colors.text },
  metricsGrid: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  metricCard: { flex: 1 },
  metricValue: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '900',
    color: colors.ink,
    marginTop: spacing.sm,
    marginBottom: spacing.xs
  },
  detailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.lg,
    alignSelf: 'flex-start'
  },
  detailsToggleText: { color: colors.brand, fontWeight: '800', fontSize: 14 },
  detailRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, gap: spacing.sm },
  detailRowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  detailValue: { fontWeight: '800', color: colors.ink },
  provenanceCard: { marginTop: spacing.xl, backgroundColor: colors.surfaceAlt },
  provenanceHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  provenanceTitle: { color: colors.muted },
  provenanceBody: { color: colors.muted, marginBottom: spacing.sm },
  limitationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.sm },
  limitationDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.faint, marginTop: 7, flexShrink: 0 },
  limitationText: { flex: 1, color: colors.muted },
  labCard: { marginTop: spacing.md, borderColor: colors.brand, borderWidth: 1 },
  labButton: {
    marginTop: spacing.lg,
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.brandDark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg
  },
  labButtonText: { color: '#fff', fontWeight: '800', fontSize: 15 }
});
