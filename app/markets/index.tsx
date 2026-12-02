import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { H2, Body, Caption } from '@/components/Typography';
import { useAppData } from '@/context/AppDataContext';
import { colors, layout, radius, shadow, spacing } from '@/constants/theme';
import { farmOrigin } from '@/lib/markets/linkage';
import { nearestRegistryMarkets } from '@/lib/markets/marketRegistryKE';
import { NAIROBI_RETAIL_PRICES, NAIROBI_MAIZE_MEAL_KES_PER_KG } from '@/lib/markets/priceReference';

// ── Commodity filter chips ───────────────────────────────────────────────────

type Commodity = { key: string; labelEn: string; labelSw: string; icon: keyof typeof Ionicons.glyphMap };

const COMMODITIES: Commodity[] = [
  { key: 'all',      labelEn: 'All markets',  labelSw: 'Masoko yote',    icon: 'apps-outline' },
  { key: 'Maize',    labelEn: 'Maize',        labelSw: 'Mahindi',        icon: 'leaf-outline' },
  { key: 'Beans',    labelEn: 'Beans',        labelSw: 'Maharagwe',      icon: 'ellipse-outline' },
  { key: 'Tea',      labelEn: 'Tea',          labelSw: 'Chai',           icon: 'cafe-outline' },
  { key: 'Dairy',    labelEn: 'Dairy',        labelSw: 'Maziwa',         icon: 'water-outline' },
  { key: 'Tomatoes', labelEn: 'Tomatoes',     labelSw: 'Nyanya',         icon: 'nutrition-outline' },
  { key: 'Avocado',  labelEn: 'Avocado',      labelSw: 'Avokado',        icon: 'egg-outline' },
];

// ── Source badge config ──────────────────────────────────────────────────────

function sourceBadge(source: 'WFP' | 'OSM' | 'CURATED', hasPriceData: boolean, sw: boolean) {
  if (hasPriceData) return { label: sw ? 'Bei inapatikana' : 'Price data', bg: colors.earthSoft, text: colors.earth };
  if (source === 'OSM') return { label: 'OSM', bg: colors.infoSoft, text: colors.info };
  return { label: sw ? 'Iliyoorodheshwa' : 'Listed', bg: colors.surfaceAlt, text: colors.muted };
}

// ── Screen ───────────────────────────────────────────────────────────────────

export default function MarketDiscovery() {
  const { farms, enterprises, settings, selectedFarmId } = useAppData();
  const sw = settings.language === 'sw';

  const farm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const origin = farm ? farmOrigin(farm) : null;
  const farmEnterprises = enterprises.filter((e) => !farm || e.farmId === farm.id);
  const primaryCommodity = farmEnterprises[0]?.sector ?? null;

  const [activeCommodity, setActiveCommodity] = useState<string>('all');
  const [showPriceOnly, setShowPriceOnly] = useState(false);

  const nearbyMarkets = useMemo(() => {
    if (!origin) return [];
    return nearestRegistryMarkets(
      { latitude: origin.latitude, longitude: origin.longitude },
      40,
      showPriceOnly ? { onlyWithPriceData: true } : undefined
    );
  }, [origin?.latitude, origin?.longitude, showPriceOnly]);

  // Filter by commodity (registry doesn't have commodity data — use county + WFP context as proxy)
  const filteredMarkets = useMemo(() => {
    if (activeCommodity === 'all') return nearbyMarkets;
    // Filter to markets in counties known for this commodity
    const commodityCounties: Record<string, string[]> = {
      Maize:    ['Uasin Gishu', 'Trans Nzoia', 'Nakuru', 'Bungoma', 'Kisumu', 'Siaya', 'Kakamega', 'Nandi'],
      Beans:    ['Meru', 'Embu', 'Nyeri', 'Muranga', 'Kiambu', 'Kisii'],
      Tea:      ['Nyeri', 'Muranga', 'Kiambu', 'Kericho', 'Nyamira', 'Bomet', 'Meru', 'Embu'],
      Dairy:    ['Kiambu', 'Nakuru', 'Nyeri', 'Meru', 'Muranga', 'Nyandarua'],
      Tomatoes: ['Kirinyaga', 'Meru', 'Narok', 'Kajiado', 'Makueni'],
      Avocado:  ['Muranga', 'Kiambu', 'Meru', 'Kisii', 'Nyamira', 'Embu'],
    };
    const counties = commodityCounties[activeCommodity] ?? [];
    const inCounty = nearbyMarkets.filter((m) => counties.some((c) => m.county.toLowerCase().includes(c.toLowerCase())));
    return inCounty.length > 0 ? inCounty : nearbyMarkets.slice(0, 10);
  }, [nearbyMarkets, activeCommodity]);

  const nairobiBenchmark = NAIROBI_RETAIL_PRICES.find((p) => p.product === 'Maize Meal');

  return (
    <AppShell ask={{ screen: 'markets', farmId: farm?.id }}>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <H2 style={styles.headerTitle}>{sw ? 'Pata Soko' : 'Find Markets'}</H2>
          <Caption style={styles.headerSub}>
            {origin
              ? (sw ? 'Masoko karibu na shamba lako' : 'Markets near your farm')
              : (sw ? 'Weka eneo la shamba ili kupata masoko' : 'Set your farm location to find nearby markets')}
          </Caption>
        </View>
        {origin ? (
          <View style={styles.originPill}>
            <Ionicons name="location-outline" size={12} color={colors.earth} />
            <Caption style={styles.originPillText}>{farm?.name ?? (sw ? 'Shamba' : 'Farm')}</Caption>
          </View>
        ) : null}
      </View>

      {/* ── No location fallback ────────────────────────────────────────────── */}
      {!origin ? (
        <Pressable style={styles.noLocationCard} onPress={() => router.push('/farm' as never)} accessibilityRole="button">
          <View style={styles.noLocationIcon}>
            <Ionicons name="map-outline" size={28} color={colors.earthMid} />
          </View>
          <Body style={styles.noLocationTitle}>
            {sw ? 'Weka eneo la shamba' : 'Mark your farm location'}
          </Body>
          <Caption style={styles.noLocationBody}>
            {sw
              ? 'Tutakuonyesha masoko yanayokuzunguka ili upate bei bora.'
              : 'We\'ll show you the nearest markets so you can compare prices.'}
          </Caption>
          <View style={styles.noLocationBtn}>
            <Body style={styles.noLocationBtnText}>{sw ? 'Nenda Shamba' : 'Go to My Farm'}</Body>
            <Ionicons name="chevron-forward" size={14} color={colors.earthMid} />
          </View>
        </Pressable>
      ) : null}

      {origin ? (
        <>
          {/* ── Commodity filter chips ──────────────────────────────────────── */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterScroll}
            contentContainerStyle={styles.filterContent}
          >
            {COMMODITIES.map((c) => {
              const active = activeCommodity === c.key;
              return (
                <Pressable
                  key={c.key}
                  onPress={() => setActiveCommodity(c.key)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Ionicons
                    name={c.icon}
                    size={13}
                    color={active ? colors.earthMid : colors.muted}
                    style={{ marginRight: 5 }}
                  />
                  <Caption style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {sw ? c.labelSw : c.labelEn}
                  </Caption>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* ── Price-data filter toggle ────────────────────────────────────── */}
          <Pressable
            onPress={() => setShowPriceOnly(!showPriceOnly)}
            style={styles.priceToggle}
            accessibilityRole="switch"
            accessibilityState={{ checked: showPriceOnly }}
          >
            <View style={[styles.priceToggleTrack, showPriceOnly && styles.priceToggleTrackOn]}>
              <View style={[styles.priceToggleThumb, showPriceOnly && styles.priceToggleThumbOn]} />
            </View>
            <Caption style={styles.priceToggleLabel}>
              {sw ? 'Masoko yenye bei tu' : 'Only markets with price data'}
            </Caption>
          </Pressable>

          {/* ── Summary count ───────────────────────────────────────────────── */}
          <View style={styles.countRow}>
            <Caption style={styles.countText}>
              {filteredMarkets.length}{' '}
              {sw ? 'masoko yamepatikana' : 'markets found'}
              {activeCommodity !== 'all' ? ` · ${activeCommodity}` : ''}
            </Caption>
            {primaryCommodity ? (
              <View style={styles.yourCropPill}>
                <Caption style={styles.yourCropText}>
                  {sw ? 'Mazao yako:' : 'Your crop:'} {primaryCommodity}
                </Caption>
              </View>
            ) : null}
          </View>

          {/* ── Market list ─────────────────────────────────────────────────── */}
          {filteredMarkets.slice(0, 25).map((market, index) => {
            const badge = sourceBadge(market.source, market.hasPriceData, sw);
            const isLast = index === Math.min(filteredMarkets.length, 25) - 1;
            return (
              <View key={market.id} style={[styles.marketCard, isLast && styles.marketCardLast]}>
                {/* Distance badge */}
                <View style={styles.marketDist}>
                  <Caption style={styles.marketDistNum}>{market.distanceLabel}</Caption>
                </View>

                {/* Main info */}
                <View style={styles.marketBody}>
                  <Body style={styles.marketName} numberOfLines={1}>{market.name}</Body>
                  <View style={styles.marketMeta}>
                    <Ionicons name="location-outline" size={11} color={colors.muted} />
                    <Caption style={styles.marketCounty}>{market.county}</Caption>
                    {market.hasPriceData ? (
                      <View style={[styles.sourceBadge, { backgroundColor: badge.bg }]}>
                        <Ionicons name="trending-up-outline" size={9} color={badge.text} />
                        <Caption style={[styles.sourceBadgeText, { color: badge.text }]}>{badge.label}</Caption>
                      </View>
                    ) : (
                      <View style={[styles.sourceBadge, { backgroundColor: badge.bg }]}>
                        <Caption style={[styles.sourceBadgeText, { color: badge.text }]}>{badge.label}</Caption>
                      </View>
                    )}
                  </View>
                </View>

                {/* WFP ID or navigate hint */}
                {market.wfpId ? (
                  <Caption style={styles.wfpId}>WFP·{market.wfpId}</Caption>
                ) : (
                  <Ionicons name="chevron-forward" size={14} color={colors.line} />
                )}
              </View>
            );
          })}

          {filteredMarkets.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="storefront-outline" size={36} color={colors.line} />
              <Body style={styles.emptyTitle}>
                {sw ? 'Hakuna masoko yaliyopatikana' : 'No markets found'}
              </Body>
              <Caption style={styles.emptyBody}>
                {sw ? 'Jaribu kuondoa vichujio.' : 'Try removing the filters.'}
              </Caption>
            </View>
          ) : null}

          {/* ── Nairobi price benchmark ─────────────────────────────────────── */}
          <View style={styles.benchmarkCard}>
            <View style={styles.benchmarkHeader}>
              <Ionicons name="stats-chart-outline" size={14} color={colors.harvest} />
              <Caption style={styles.benchmarkTitle}>
                {sw ? 'Kiwango cha bei · Nairobi' : 'Price benchmark · Nairobi'}
              </Caption>
              <Caption style={styles.benchmarkDate}>Sep 2026</Caption>
            </View>
            <View style={styles.benchmarkGrid}>
              {NAIROBI_RETAIL_PRICES.filter((p) => ['Maize Meal', "Cow's Milk (Fresh, Pasteurized)", 'Refined Vegetable Oil'].includes(p.product)).map((p) => (
                <View key={p.product} style={styles.benchmarkItem}>
                  <Body style={styles.benchmarkValue}>KES {p.priceKes}</Body>
                  <Caption style={styles.benchmarkLabel}>
                    {p.product === 'Maize Meal' ? (sw ? 'Uji 2kg' : 'Maize 2kg') :
                     p.product === "Cow's Milk (Fresh, Pasteurized)" ? (sw ? 'Maziwa 500ml' : 'Milk 500ml') :
                     sw ? 'Mafuta 1L' : 'Veg Oil 1L'}
                  </Caption>
                </View>
              ))}
              <View style={styles.benchmarkItem}>
                <Body style={styles.benchmarkValue}>KES {NAIROBI_MAIZE_MEAL_KES_PER_KG}</Body>
                <Caption style={styles.benchmarkLabel}>{sw ? 'Mahindi/kg' : 'Maize/kg'}</Caption>
              </View>
            </View>
            <Caption style={styles.benchmarkNote}>
              {sw ? 'Bei ya rejareja Nairobi (FEWS NET) · si bei ya shamba' : 'Nairobi retail prices (FEWS NET) · not farm-gate'}
            </Caption>
          </View>

          {/* ── Registry stats ──────────────────────────────────────────────── */}
          <View style={styles.statsRow}>
            <Ionicons name="information-circle-outline" size={12} color={colors.faint} />
            <Caption style={styles.statsText}>
              {sw
                ? `Rejista ya masoko: masoko ${filteredMarkets.length} ya karibu nawe · chanzo: WFP, OSM`
                : `Registry: ${filteredMarkets.length} markets shown · sources: WFP, OSM`}
            </Caption>
          </View>

          {/* ── Attribution ─────────────────────────────────────────────────── */}
          <View style={styles.attribution}>
            <Caption style={styles.attributionText}>
              WFP markets: CC BY 3.0 IGO (data.humdata.org/dataset/wfp-food-prices-for-kenya){'\n'}
              OSM sites: © OpenStreetMap contributors (ODbL-1.0){'\n'}
              {sw ? 'Msimamo wa eneo si hakika ya uendeshaji.' : 'A listed market is not a verified operating site.'}
            </Caption>
          </View>
        </>
      ) : null}
    </AppShell>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingBottom: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    marginBottom: spacing.lg
  },
  headerLeft: { flex: 1 },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.4
  },
  headerSub: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 3,
    lineHeight: 18
  },
  originPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.earthSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
    marginLeft: spacing.md
  },
  originPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.earth
  },

  // No location
  noLocationCard: {
    backgroundColor: colors.earthSoft,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    marginBottom: spacing.lg
  },
  noLocationIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(44,107,74,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md
  },
  noLocationTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.earth,
    marginBottom: spacing.sm,
    textAlign: 'center'
  },
  noLocationBody: {
    fontSize: 13,
    color: colors.earthMid,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: spacing.lg
  },
  noLocationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  noLocationBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.earthMid
  },

  // Filters
  filterScroll: { marginBottom: spacing.md },
  filterContent: {
    gap: spacing.sm,
    paddingRight: spacing.lg
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.line
  },
  filterChipActive: {
    backgroundColor: colors.earthSoft,
    borderColor: colors.earthMid
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted
  },
  filterChipTextActive: {
    color: colors.earthMid,
    fontWeight: '700'
  },

  // Price toggle
  priceToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md
  },
  priceToggleTrack: {
    width: 36,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.line,
    justifyContent: 'center',
    paddingHorizontal: 2
  },
  priceToggleTrackOn: {
    backgroundColor: colors.earthMid
  },
  priceToggleThumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.surface
  },
  priceToggleThumbOn: {
    alignSelf: 'flex-end'
  },
  priceToggleLabel: {
    fontSize: 13,
    color: colors.muted
  },

  // Count row
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md
  },
  countText: {
    fontSize: 12,
    color: colors.faint
  },
  yourCropPill: {
    backgroundColor: colors.harvestSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3
  },
  yourCropText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.harvest
  },

  // Market cards
  marketCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    gap: spacing.md
  },
  marketCardLast: {
    borderBottomWidth: 0,
    marginBottom: spacing.lg
  },
  marketDist: {
    width: 52,
    alignItems: 'center'
  },
  marketDistNum: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brand,
    textAlign: 'center'
  },
  marketBody: { flex: 1 },
  marketName: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 3
  },
  marketMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexWrap: 'wrap'
  },
  marketCounty: {
    fontSize: 12,
    color: colors.muted,
    marginRight: 4
  },
  sourceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill
  },
  sourceBadgeText: {
    fontSize: 10,
    fontWeight: '600'
  },
  wfpId: {
    fontSize: 10,
    color: colors.faint,
    fontVariant: ['tabular-nums']
  },

  // Empty state
  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.muted,
    marginTop: spacing.md
  },
  emptyBody: {
    fontSize: 13,
    color: colors.faint,
    marginTop: 4
  },

  // Nairobi benchmark card
  benchmarkCard: {
    backgroundColor: colors.harvestSoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg
  },
  benchmarkHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.md
  },
  benchmarkTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.harvest,
    flex: 1
  },
  benchmarkDate: {
    fontSize: 10,
    color: colors.warmInk
  },
  benchmarkGrid: {
    flexDirection: 'row',
    gap: spacing.md,
    flexWrap: 'wrap',
    marginBottom: spacing.sm
  },
  benchmarkItem: {
    minWidth: 70
  },
  benchmarkValue: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.harvest
  },
  benchmarkLabel: {
    fontSize: 11,
    color: colors.warmInk,
    marginTop: 1
  },
  benchmarkNote: {
    fontSize: 10,
    color: colors.warmInk,
    lineHeight: 15
  },

  // Footer rows
  statsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    marginBottom: spacing.md
  },
  statsText: {
    fontSize: 11,
    color: colors.faint,
    flex: 1,
    lineHeight: 16
  },
  attribution: {
    marginBottom: spacing.xl
  },
  attributionText: {
    fontSize: 10,
    color: colors.faint,
    lineHeight: 16
  }
});
