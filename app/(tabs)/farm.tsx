import React, { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { VerificationState } from '@/domain/types';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, H1, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { StatusPill } from '@/components/StatusPill';
import { SectionHeader } from '@/components/SectionHeader';
import { EmptyState } from '@/components/EmptyState';
import { AskBar } from '@/components/AskBar';
import { FarmCard } from '@/components/FarmCard';
import { NearbyPlaces } from '@/components/NearbyPlaces';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useAppData } from '@/context/AppDataContext';
import { FarmerAppService } from '@/application/FarmerAppService';
import { formatFarmArea } from '@/lib/utils/format';
import { listFarmerPlaces } from '@/db/database';
import type { AgriculturalPlace, PlaceFilter } from '@/domain/places';
import { buildFarmTwin } from '@/lib/intelligence/twin';
import { inferFarmCycle } from '@/lib/intelligence/cycle';
import { pickContextualQuestion } from '@/lib/intelligence/contextualQuestions';
import { listNearbyPlaces } from '@/lib/places/nearby';
import { NextBestQuestion } from '@/components/NextBestQuestion';
import { EoReadinessCard } from '@/components/EoReadinessCard';
import { PassportCard } from '@/components/PassportCard';
import { ContextualQuestionCard } from '@/components/ContextualQuestionCard';
import { colors, radius, shadow, spacing } from '@/constants/theme';
import { getSectorMeta } from '@/lib/sectors';

const EXPOSURE_OPTIONS = [
  { key: 'nearWaterway' as const, label: 'Near a river, stream or drain' },
  { key: 'poorDrainage' as const, label: 'Poor drainage / waterlogging' },
  { key: 'steepSlope' as const, label: 'Steep slope or landslide risk' },
  { key: 'singleAccessRoad' as const, label: 'Single access road' },
  { key: 'fragileStorage' as const, label: 'Fragile storage or roof' }
];

export default function Farms() {
  const { farms, enterprises, records, selectedFarmId, setSelectedFarmId, weather, climate, consents, passport, activity, markets, ready, refresh, settings } = useAppData();
  const [placeFilter, setPlaceFilter] = useState<PlaceFilter | null>(null);
  const [farmerPlaces, setFarmerPlaces] = useState<AgriculturalPlace[]>([]);
  const [exposureDraft, setExposureDraft] = useState<Record<string, boolean>>({});
  const [savingExposure, setSavingExposure] = useState(false);
  const [dismissedQuestions, setDismissedQuestions] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!ready) return;
    void listFarmerPlaces().then(setFarmerPlaces);
  }, [ready]);
  const primaryFarm = farms.find((farm) => farm.id === selectedFarmId) ?? farms[0];
  useEffect(() => {
    setExposureDraft({
      nearWaterway: Boolean(primaryFarm?.exposure?.nearWaterway),
      poorDrainage: Boolean(primaryFarm?.exposure?.poorDrainage),
      steepSlope: Boolean(primaryFarm?.exposure?.steepSlope),
      singleAccessRoad: Boolean(primaryFarm?.exposure?.singleAccessRoad),
      fragileStorage: Boolean(primaryFarm?.exposure?.fragileStorage)
    });
  }, [primaryFarm?.id, primaryFarm?.exposure?.notedAt]);
  const farmEnterprises = enterprises.filter((enterprise) => enterprise.farmId === primaryFarm?.id);
  const farmRecords = records.filter((record) => !record.associatedFarmId || record.associatedFarmId === primaryFarm?.id);
  const verifiedRecords = farmRecords.filter((record) => record.status === 'verified').length;
  const twin = primaryFarm
    ? buildFarmTwin({
      passport,
      farm: primaryFarm,
      farms,
      enterprises: farmEnterprises,
      records: farmRecords,
      consents,
      weather: weather.find((item) => item.farmId === primaryFarm.id),
      climate,
      markets,
      activity
    })
    : null;
  const nearbyPlaces = useMemo(
    () => listNearbyPlaces({
      farm: primaryFarm,
      enterprises: farmEnterprises,
      liveMarkets: markets,
      extras: farmerPlaces,
      filter: placeFilter,
      limit: 8
    }),
    [farmEnterprises, farmerPlaces, markets, placeFilter, primaryFarm]
  );

  const farmCycle = useMemo(
    () => inferFarmCycle(farmEnterprises, activity),
    [farmEnterprises, activity]
  );

  const contextualQuestion = useMemo(
    () => primaryFarm
      ? pickContextualQuestion(primaryFarm, farmEnterprises, farmRecords, climate, farmCycle, dismissedQuestions)
      : null,
    [primaryFarm, farmEnterprises, farmRecords, climate, farmCycle, dismissedQuestions]
  );

  async function handleQuestionAnswer(attributeKey: string, value: string, enterpriseId?: string) {
    if (!enterpriseId) return;
    await FarmerAppService.saveEnterpriseAttributes(
      enterpriseId,
      { ...(farmEnterprises.find((e) => e.id === enterpriseId)?.attributes ?? {}), [attributeKey]: value }
    );
    await refresh();
  }

  async function saveExposure() {
    if (!primaryFarm) return;
    setSavingExposure(true);
    try {
      await FarmerAppService.saveFarmExposure(primaryFarm.id, {
        nearWaterway: Boolean(exposureDraft.nearWaterway),
        poorDrainage: Boolean(exposureDraft.poorDrainage),
        steepSlope: Boolean(exposureDraft.steepSlope),
        singleAccessRoad: Boolean(exposureDraft.singleAccessRoad),
        fragileStorage: Boolean(exposureDraft.fragileStorage)
      });
      await refresh();
    } finally {
      setSavingExposure(false);
    }
  }

  return (
    <AppShell ask={{ screen: 'farm', farmId: primaryFarm?.id }}>
      <H1>Farm</H1>
      <View style={styles.titleRow}>
        <Body style={styles.lead}>Your farms, enterprises and land — kept as your record.</Body>
        <Pressable accessibilityRole="button" accessibilityLabel="Add a farm update" onPress={() => router.push({ pathname: '/add', params: { context: 'farm', farmId: primaryFarm?.id } })} style={styles.addButton}>
          <Ionicons name="add" size={24} color="#fff" />
        </Pressable>
      </View>
      <View style={{ marginTop: spacing.lg }}>
        <AskBar
          hint="What crop should I plant next season?"
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm', farmId: primaryFarm?.id ?? '' } })}
        />
      </View>

      {markets.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: spacing.sm, marginBottom: spacing.xs }}
          contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}
        >
          {markets.map((m) => (
            <Pressable
              key={m.id}
              style={farmStyles.priceChip}
              onPress={() => router.push({ pathname: '/ask', params: { screen: 'markets' } })}
              accessibilityRole="button"
              accessibilityLabel={`${m.commodity} ${m.observedPrice}`}
            >
              <Caption style={farmStyles.priceCommodity} numberOfLines={1}>{m.commodity}</Caption>
              <Body style={farmStyles.priceValue}>{m.observedPrice}</Body>
              <Caption style={farmStyles.priceMovement}>{m.movementLabel}</Caption>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {primaryFarm ? (
        <View style={{ marginTop: spacing.md }}>
          <NextBestQuestion
            farm={primaryFarm}
            enterprises={farmEnterprises}
            records={farmRecords}
            language={settings.language}
          />
        </View>
      ) : null}

      {contextualQuestion ? (
        <View style={{ marginTop: spacing.md }}>
          <ContextualQuestionCard
            question={contextualQuestion}
            onAnswer={handleQuestionAnswer}
            onDismiss={() => setDismissedQuestions((prev) => new Set([...prev, contextualQuestion.id]))}
          />
        </View>
      ) : null}

      <View style={styles.switcher}>
        {farms.map((farm) => (
          <Pressable
            key={farm.id}
            accessibilityRole="button"
            accessibilityState={{ selected: farm.id === primaryFarm?.id }}
            accessibilityLabel={`Select ${farm.name}`}
            onPress={() => setSelectedFarmId(farm.id)}
            style={[styles.farmChip, farm.id === primaryFarm?.id && styles.farmChipActive]}
          >
            <Caption style={[styles.farmChipText, farm.id === primaryFarm?.id && styles.farmChipTextActive]}>{farm.name}</Caption>
          </Pressable>
        ))}
      </View>

      {primaryFarm ? (
        <View style={{ marginTop: spacing.xl }}>
          <FarmCard
            farm={primaryFarm}
            enterprises={farmEnterprises}
            seasonLabel={twin ? twin.cycle.label : undefined}
            onPress={() => router.push(
              primaryFarm.mapped || primaryFarm.latitude != null
                ? (`/farm/${primaryFarm.id}` as never)
                : ({ pathname: '/farm/map', params: { farmId: primaryFarm.id } } as never)
            )}
          />
          {primaryFarm.boundary && primaryFarm.boundary.length >= 3 ? (
            <View style={{ marginTop: spacing.md }}>
              <EoReadinessCard farm={primaryFarm} compact />
            </View>
          ) : null}
        </View>
      ) : null}

      {primaryFarm ? (
        <>
          <PassportCard
            farm={primaryFarm}
            enterprises={farmEnterprises}
            records={farmRecords}
            consents={consents}
            passport={passport}
          />

          <Card style={styles.exposureCard}>
            <Caption>Early-warning exposure</Caption>
            <H3 style={{ marginTop: spacing.xs }}>What can raise risk here?</H3>
            <Body style={{ marginTop: spacing.sm, color: colors.muted }}>
              Used only to sharpen preparedness watches — not an official flood or drought map. Added by you until verified.
            </Body>
            <View style={styles.exposureList}>
              {EXPOSURE_OPTIONS.map((option) => {
                const on = Boolean(exposureDraft[option.key]);
                return (
                  <Pressable
                    key={option.key}
                    onPress={() => setExposureDraft((prev) => ({ ...prev, [option.key]: !on }))}
                    style={[styles.exposureRow, on && styles.exposureRowOn]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                  >
                    <Caption style={[styles.exposureCheck, on && styles.exposureCheckOn]}>{on ? '✓' : ''}</Caption>
                    <Body style={[styles.exposureLabel, on && styles.exposureLabelOn]}>{option.label}</Body>
                  </Pressable>
                );
              })}
            </View>
            <PrimaryButton
              label={savingExposure ? 'Saving...' : 'Save exposure'}
              disabled={savingExposure}
              onPress={() => void saveExposure()}
            />
            {primaryFarm.exposure?.notedAt ? (
              <Caption style={{ marginTop: spacing.sm }}>Last updated {new Date(primaryFarm.exposure.notedAt).toLocaleDateString('en-KE')}</Caption>
            ) : null}
          </Card>

          <Card style={styles.overviewCard}>
            <Caption>Farm overview</Caption>
            <View style={styles.metrics}>
              <Metric label="Area" value={`${primaryFarm.measuredArea ?? (primaryFarm.reportedArea || '—')} ${primaryFarm.areaUnit}`} />
              <Metric label="Enterprises" value={`${farmEnterprises.length}`} />
              <Metric label="Verified" value={`${verifiedRecords}`} />
            </View>
          </Card>

          <VerificationCard
            farmId={primaryFarm.id}
            state={primaryFarm.verification}
            mapped={primaryFarm.latitude != null}
            hasMeasuredArea={primaryFarm.measuredArea != null}
            hasReportedArea={primaryFarm.reportedArea > 0}
            hasEnterprises={farmEnterprises.length > 0}
            sw={settings.language === 'sw'}
          />

          {primaryFarm.latitude != null && primaryFarm.longitude != null ? (
            <>
              <SectionHeader title="Near your farm" action="View all" onAction={() => router.push({ pathname: '/places', params: { farmId: primaryFarm.id } })} />
              <Caption style={{ marginBottom: spacing.sm }}>Useful for this farm — not only the nearest pin.</Caption>
              <NearbyPlaces
                places={nearbyPlaces}
                filter={placeFilter}
                onFilter={setPlaceFilter}
                farmId={primaryFarm.id}
                compact
              />
            </>
          ) : null}
        </>
      ) : null}

      <SectionHeader title="Farms" />
      <View style={{ gap: spacing.md }}>
        {farms.length === 0 ? <EmptyState title="No farm yet" body="Add a place name or use your location. You do not need to draw a boundary yet." action="Add activity" onAction={() => router.push({ pathname: '/add', params: { context: 'farm' } })} /> :
          farms.map((farm) => (
            <Card key={farm.id} onPress={() => router.push(`/farm/${farm.id}`)} style={styles.farmCard}>
              <View style={styles.farmRail} />
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <H3>{farm.name}</H3>
                  <Caption>{farm.location}</Caption>
                </View>
                <StatusPill label={farm.mapped ? 'Mapped' : 'Boundary later'} tone={farm.mapped ? 'verified' : 'neutral'} />
              </View>
              <View style={styles.metrics}>
              <Metric label="Area" value={formatFarmArea(farm)} />
              <Metric label="Boundary" value={farm.mapped ? 'Farmer mapped' : 'Not mapped yet'} />
              </View>
              <Caption style={{ marginTop: spacing.lg }}>{farm.enterprises.join(' / ')}</Caption>
            </Card>
          ))}
      </View>

      <SectionHeader title="Enterprises" />
      <View style={{ gap: spacing.md }}>
        {(farmEnterprises.length ? farmEnterprises : enterprises).length ? (farmEnterprises.length ? farmEnterprises : enterprises).map((enterprise) => {
          const meta = getSectorMeta(enterprise.sector);
          return (
            <Pressable
              key={enterprise.id}
              onPress={() => router.push(`/enterprise/${enterprise.id}`)}
              style={eStyles.card}
              accessibilityRole="button"
              accessibilityLabel={enterprise.name}
            >
              {/* Hero photo */}
              <View style={eStyles.heroWrap}>
                <Image source={{ uri: meta.imageUri }} style={eStyles.heroImg} resizeMode="cover" />
                <View style={eStyles.heroOverlay} />
                <View style={[eStyles.sectorBadge, { backgroundColor: `${meta.color}22`, borderColor: `${meta.color}44` }]}>
                  <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={11} color={meta.color} />
                  <Caption style={[eStyles.sectorBadgeText, { color: meta.color }]}>{enterprise.sector}</Caption>
                </View>
                {enterprise.primary ? (
                  <View style={eStyles.primaryBadge}>
                    <Caption style={eStyles.primaryBadgeText}>Primary</Caption>
                  </View>
                ) : null}
              </View>
              {/* Body */}
              <View style={eStyles.body}>
                <H3 style={eStyles.name}>{enterprise.name}</H3>
                {enterprise.summary ? <Body style={eStyles.summary} numberOfLines={2}>{enterprise.summary}</Body> : null}
                {enterprise.productionValue ? (
                  <View style={eStyles.metricRow}>
                    <Caption style={eStyles.metricLabel}>{enterprise.productionMetric}</Caption>
                    <Body style={eStyles.metricValue}>{enterprise.productionValue}</Body>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        }) : <EmptyState title="Nothing growing yet" body="Add dairy, maize, tea, poultry or any other farm work." action="Add" onAction={() => router.push({ pathname: '/add', params: { context: 'enterprise', farmId: primaryFarm?.id } })} />}
      </View>
    </AppShell>
  );
}

// ── Verification card (compact, embedded in My Farm tab) ─────────────────────

function verificationSummary(
  state: VerificationState,
  mapped: boolean,
  hasMeasuredArea: boolean,
  hasReportedArea: boolean,
  hasEnterprises: boolean,
  sw: boolean
): { badge: string; tone: string; note: string; confirmedCount: number; totalCount: number } {
  const attrs = [
    true,          // phone always confirmed
    mapped,        // location
    hasMeasuredArea || hasReportedArea, // size
    hasEnterprises // crops
  ];
  const confirmedCount = attrs.filter(Boolean).length;
  const totalCount = attrs.length;

  let badge: string;
  let tone: string;
  if (state === 'verified') { badge = sw ? 'Imethibitishwa' : 'Verified'; tone = 'success'; }
  else if (state === 'supported') { badge = sw ? 'Imethibitishwa kwa sehemu' : 'Corroborated'; tone = 'info'; }
  else if (state === 'needs_review') { badge = sw ? 'Inahitaji ukaguzi' : 'Needs review'; tone = 'warning'; }
  else { badge = sw ? 'Inasubiri' : 'Pending'; tone = 'muted'; }

  const note = sw
    ? `Sifa ${confirmedCount} kati ya ${totalCount} zimethibitishwa`
    : `${confirmedCount} of ${totalCount} attributes confirmed`;
  return { badge, tone, note, confirmedCount, totalCount };
}

function VerificationCard({
  farmId, state, mapped, hasMeasuredArea, hasReportedArea, hasEnterprises, sw
}: {
  farmId: string;
  state: VerificationState;
  mapped: boolean;
  hasMeasuredArea: boolean;
  hasReportedArea: boolean;
  hasEnterprises: boolean;
  sw: boolean;
}) {
  const { badge, tone, note, confirmedCount, totalCount } = verificationSummary(
    state, mapped, hasMeasuredArea, hasReportedArea, hasEnterprises, sw
  );
  const toneColors = {
    success: { bg: '#E6F4EE', text: colors.success },
    info:    { bg: colors.infoSoft, text: colors.info },
    warning: { bg: colors.warningSoft, text: colors.warning },
    muted:   { bg: colors.accentSoft, text: colors.brand }
  } as const;
  const tc = toneColors[tone as keyof typeof toneColors] ?? toneColors.muted;

  const attrDots = [
    { key: 'phone', done: true },
    { key: 'location', done: mapped },
    { key: 'size', done: hasMeasuredArea || hasReportedArea },
    { key: 'crops', done: hasEnterprises }
  ];

  return (
    <Pressable
      style={verifyStyles.card}
      onPress={() => router.push({ pathname: '/farm/verify', params: { farmId } } as never)}
      accessibilityRole="button"
      accessibilityLabel={sw ? 'Angalia uthibitisho wa shamba' : 'View farm verification status'}
    >
      <View style={verifyStyles.row}>
        <View style={{ flex: 1 }}>
          <Caption>{sw ? 'Uthibitisho wa shamba' : 'Farm verification'}</Caption>
          <View style={verifyStyles.badgeRow}>
            <View style={[verifyStyles.badge, { backgroundColor: tc.bg }]}>
              <Caption style={[verifyStyles.badgeText, { color: tc.text }]}>{badge}</Caption>
            </View>
          </View>
          <Caption style={verifyStyles.note}>{note}</Caption>
        </View>
        <View style={verifyStyles.dots}>
          {attrDots.map((dot) => (
            <View
              key={dot.key}
              style={[verifyStyles.dot, dot.done ? verifyStyles.dotDone : verifyStyles.dotPending]}
            />
          ))}
          <Ionicons name="chevron-forward" size={16} color={colors.muted} style={{ marginLeft: 2 }} />
        </View>
      </View>
      <View style={verifyStyles.progressBar}>
        <View style={[verifyStyles.progressFill, { width: `${(confirmedCount / totalCount) * 100}%` }]} />
      </View>
    </Pressable>
  );
}

const verifyStyles = StyleSheet.create({
  card: {
    marginTop: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    paddingBottom: 0,
    ...shadow.card
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingBottom: spacing.md },
  badgeRow: { flexDirection: 'row', marginTop: 6, marginBottom: 4 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '800' },
  note: { color: colors.muted, fontSize: 12 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotDone: { backgroundColor: colors.success },
  dotPending: { backgroundColor: colors.line },
  progressBar: {
    height: 3,
    backgroundColor: colors.line,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    overflow: 'hidden',
    marginHorizontal: -spacing.md
  },
  progressFill: { height: '100%', backgroundColor: colors.brand }
});

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metricBox}>
      <Caption>{label}</Caption>
      <Body style={styles.value}>{value}</Body>
    </View>
  );
}
const styles = StyleSheet.create({
  lead: { color: colors.muted, marginTop: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  addButton: { width: 44, height: 44, borderRadius: radius.lg, backgroundColor: colors.midnight, alignItems: 'center', justifyContent: 'center', ...shadow.card },
  switcher: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  farmChip: { minHeight: 38, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surfaceGlass, justifyContent: 'center', paddingHorizontal: spacing.md },
  farmChipActive: { backgroundColor: colors.brandDark, borderColor: colors.brandDark },
  farmChipText: { color: colors.muted, fontWeight: '800', fontSize: 12 },
  farmChipTextActive: { color: '#fff' },
  exposureCard: { marginTop: spacing.md, backgroundColor: colors.infoSoft, borderColor: '#C7DDFC' },
  exposureList: { marginTop: spacing.lg, marginBottom: spacing.md, gap: spacing.sm },
  exposureRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surfaceGlass, paddingHorizontal: spacing.md },
  exposureRowOn: { borderColor: colors.brand, backgroundColor: colors.accentSoft },
  exposureCheck: { width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: colors.line, textAlign: 'center', lineHeight: 20, color: colors.brandDark, fontWeight: '800' },
  exposureCheckOn: { backgroundColor: colors.brandDark, borderColor: colors.brandDark, color: '#fff' },
  exposureLabel: { flex: 1, color: colors.text, fontWeight: '700', fontSize: 14 },
  exposureLabelOn: { color: colors.ink },
  overviewCard: { marginTop: spacing.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, alignItems: 'flex-start' },
  farmCard: { overflow: 'hidden' },
  farmRail: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: colors.info },
  metrics: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xl },
  metricBox: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, padding: spacing.md, borderWidth: 1, borderColor: 'rgba(46,53,97,0.08)' },
  value: { fontWeight: '800', marginTop: 3 },
  rule: { height: 1, backgroundColor: colors.line, marginVertical: spacing.lg }
});

const eStyles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
    ...shadow.card,
  },
  heroWrap: { height: 130, position: 'relative', overflow: 'hidden' },
  heroImg: { ...StyleSheet.absoluteFill },
  heroOverlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,12,4,0.55)' },
  sectorBadge: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  sectorBadgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  primaryBadge: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    backgroundColor: 'rgba(163,217,74,0.25)',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(163,217,74,0.40)',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  primaryBadgeText: { color: '#A3D94A', fontSize: 11, fontWeight: '800' },
  body: { padding: spacing.md, gap: spacing.xs },
  name: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  summary: { color: 'rgba(255,255,255,0.55)', fontSize: 13, lineHeight: 19 },
  metricRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  metricLabel: { color: 'rgba(255,255,255,0.40)', fontSize: 11, fontWeight: '700' },
  metricValue: { color: '#A3D94A', fontSize: 13, fontWeight: '800' },
});

const farmStyles = StyleSheet.create({
  priceChip: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    minWidth: 88,
    ...shadow.card,
  },
  priceCommodity: { color: colors.muted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  priceValue: { color: colors.ink, fontSize: 14, fontWeight: '800', marginTop: 2 },
  priceMovement: { color: colors.muted, fontSize: 10, fontWeight: '600', marginTop: 1 },
});
