import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { AskBar } from '@/components/AskBar';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { StatusPill } from '@/components/StatusPill';
import { FarmerRow, FarmerSection } from '@/components/FarmerUX';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { useAppData } from '@/context/AppDataContext';
import { marketOpportunities } from '@/lib/markets/opportunity';
import { linkedMarkets, farmOrigin } from '@/lib/markets/linkage';
import { FarmerAppService } from '@/application/FarmerAppService';
import type { FarmerMarketNote } from '@/domain/types';
import { colors, radius, spacing } from '@/constants/theme';
import { freshnessLabel } from '@/lib/utils/format';

export default function MarketIntelligence() {
  const { farmId } = useLocalSearchParams<{ farmId?: string }>();
  const { markets, enterprises, farms, selectedFarmId } = useAppData();
  const [notes, setNotes] = useState<FarmerMarketNote[]>([]);
  const [priceInput, setPriceInput] = useState('');
  const [selectedMarketId, setSelectedMarketId] = useState<string | null>(null);

  const farm = farms.find((f) => f.id === (farmId ?? selectedFarmId)) ?? farms[0];
  const farmEnterprises = enterprises.filter((e) => !farm || e.farmId === farm.id);

  useEffect(() => {
    void FarmerAppService.listFarmerMarketNotes().then(setNotes);
  }, []);

  const opportunities = useMemo(
    () => marketOpportunities({ farm, enterprises: farmEnterprises, liveMarkets: markets, farmerNotes: notes, limit: 5 }),
    [farm, farmEnterprises, markets, notes]
  );

  const linkage = useMemo(
    () => linkedMarkets({ farm, enterprises: farmEnterprises, liveMarkets: markets, farmerNotes: notes }),
    [farm, farmEnterprises, markets, notes]
  );

  const enterpriseMarkets = useMemo(
    () => markets.filter((m) => farmEnterprises.some((e) => e.id === m.enterpriseId)),
    [markets, farmEnterprises]
  );

  if (!farm) {
    return (
      <AppShell>
        <EmptyState title="No farm found" body="Register a farm to access market intelligence." action="Go to Farms" onAction={() => router.push('/(tabs)/farm')} />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Eyebrow>Market intelligence</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
      <Caption style={{ marginTop: 4 }}>{farm.location}</Caption>

      <View style={{ marginTop: spacing.lg }}>
        <AskBar
          hint="Where should I sell near this farm?"
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm.id } })}
        />
      </View>

      {enterpriseMarkets.length ? (
        <View style={{ marginTop: spacing.lg }}>
          <Caption style={styles.sectionLabel}>Price context for your enterprises</Caption>
          {enterpriseMarkets.map((m) => {
            const enterprise = farmEnterprises.find((e) => e.id === m.enterpriseId);
            const trendUp = m.movementLabel.toLowerCase().includes('up');
            const trendDown = m.movementLabel.toLowerCase().includes('down');
            return (
              <Card key={m.id} style={{ marginTop: spacing.xs }}>
                <View style={styles.priceRow}>
                  <View style={{ flex: 1 }}>
                    <Body style={styles.priceCommodity}>{m.commodity}</Body>
                    <Caption>{enterprise?.sector ?? m.enterpriseName}</Caption>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Body style={styles.priceValue}>{m.observedPrice}</Body>
                    {m.localRange ? <Caption style={{ color: colors.muted }}>{m.localRange}</Caption> : null}
                  </View>
                </View>
                <View style={styles.movementRow}>
                  <Ionicons
                    name={trendUp ? 'trending-up' : trendDown ? 'trending-down' : 'remove'}
                    size={14}
                    color={trendUp ? colors.success : trendDown ? colors.danger : colors.muted}
                  />
                  <Caption style={{ color: trendUp ? colors.success : trendDown ? colors.danger : colors.muted }}>{m.movementLabel}</Caption>
                  {m.sourceLabel ? <Caption style={{ color: colors.faint }}>· {m.sourceLabel}</Caption> : null}
                </View>
                <Body style={{ marginTop: spacing.sm, color: colors.muted }}>{m.interpretation}</Body>
                {m.farmerRecordedPrice ? (
                  <Caption style={{ marginTop: spacing.xs, color: colors.brand }}>Your recorded price: {m.farmerRecordedPrice}</Caption>
                ) : null}
                <Caption style={{ marginTop: spacing.xs, color: colors.faint }}>{freshnessLabel(m.updatedAt)}</Caption>
              </Card>
            );
          })}
        </View>
      ) : null}

      {opportunities.length ? (
        <View style={{ marginTop: spacing.lg }}>
          <Caption style={styles.sectionLabel}>Nearby markets</Caption>
          {opportunities.map((opp) => (
            <Card key={opp.id} style={[styles.oppCard, opp.relevance >= 50 && { borderColor: colors.brand, borderWidth: 1 }]}>
              <View style={styles.oppRow}>
                <View style={{ flex: 1 }}>
                  <Body style={styles.oppName}>{opp.name}</Body>
                  <Caption>{opp.distanceLabel}{opp.town ? ` · ${opp.town}` : ''}</Caption>
                </View>
                {opp.relevance >= 50 ? <StatusPill label="Best match" tone="verified" /> : null}
              </View>
              {opp.priceLabel ? <Body style={{ marginTop: spacing.xs }}>{opp.priceLabel}</Body> : null}
              {opp.goods.length ? <Caption style={{ marginTop: spacing.xs, color: colors.muted }}>{opp.goods.slice(0, 3).join(' · ')}</Caption> : null}
              <Pressable
                onPress={() => router.push({ pathname: '/places/[id]', params: { id: opp.id, farmId: farm.id } })}
                style={styles.viewButton}
                accessibilityRole="button"
              >
                <Text style={styles.viewButtonText}>View details</Text>
              </Pressable>
            </Card>
          ))}
        </View>
      ) : (
        farm.latitude ? (
          <EmptyState title="No nearby market data" body="Market data loads from the nearest reference markets. Data availability varies by region." />
        ) : (
          <Card style={{ marginTop: spacing.lg }}>
            <H3>Mark a farm place first</H3>
            <Body style={{ marginTop: spacing.sm }}>Nearest markets appear after you save a GPS point for this farm.</Body>
            <Pressable onPress={() => router.push({ pathname: '/farm/map', params: { farmId: farm.id } })} style={styles.viewButton} accessibilityRole="button">
              <Text style={styles.viewButtonText}>Mark farm place</Text>
            </Pressable>
          </Card>
        )
      )}

      {/* ── Market discovery link ──────────────────────────────────────────── */}
      <Pressable
        style={styles.discoverCard}
        onPress={() => router.push('/markets' as never)}
        accessibilityRole="button"
      >
        <Ionicons name="storefront-outline" size={20} color={colors.earthMid} />
        <View style={{ flex: 1 }}>
          <Body style={styles.discoverTitle}>Find markets near your farm</Body>
          <Caption style={{ color: colors.muted }}>290 Kenya markets · WFP &amp; OSM registry</Caption>
        </View>
        <Ionicons name="chevron-forward" size={15} color={colors.muted} />
      </Pressable>

      <View style={{ marginTop: spacing.lg }}>
        <Caption style={styles.sectionLabel}>Record a price you saw</Caption>
        <Card>
          <Body>Prices you record help others in your area and strengthen your profile.</Body>
          <Pressable
            onPress={() => router.push({ pathname: '/add/record', params: { category: 'Market price' } } as never)}
            style={[styles.viewButton, { marginTop: spacing.md }]}
            accessibilityRole="button"
          >
            <Text style={styles.viewButtonText}>Record a market price</Text>
          </Pressable>
        </Card>
      </View>

      <Card style={styles.disclaimerCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="shield-checkmark-outline" size={14} color={colors.muted} />
          <Caption style={{ color: colors.muted, flex: 1 }}>
            Market prices are reference signals from nearby markets, not guaranteed prices. Confirm with your actual buyer before making decisions.
          </Caption>
        </View>
      </Card>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { textTransform: 'uppercase', letterSpacing: 0.6, fontSize: 10, fontWeight: '800', marginBottom: spacing.xs },
  priceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  priceCommodity: { fontWeight: '800', fontSize: 16 },
  priceValue: { fontWeight: '900', fontSize: 15, color: colors.ink },
  movementRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm },
  oppCard: { marginTop: spacing.xs },
  oppRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.xs },
  oppName: { fontWeight: '800', fontSize: 15 },
  viewButton: { marginTop: spacing.sm, minHeight: 40, borderRadius: radius.md, backgroundColor: colors.brandDark, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  viewButtonText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  disclaimerCard: { marginTop: spacing.xl, backgroundColor: colors.surfaceAlt },
  discoverCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.earthSoft, borderRadius: radius.lg, padding: spacing.lg, marginTop: spacing.lg },
  discoverTitle: { fontWeight: '700', color: colors.earth }
});
