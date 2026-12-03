import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Body, Caption, H3 } from '@/components/Typography';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FarmerAppService } from '@/application/FarmerAppService';
import { getSectorMeta } from '@/lib/sectors';
import { colors, radius, shadow, spacing } from '@/constants/theme';
import type { Enterprise, EnterpriseSummary } from '@/domain/types';

function formatKes(amount: number): string {
  if (amount >= 1_000_000) return `KSh ${(amount / 1_000_000).toFixed(1)} M`;
  if (amount >= 1_000) return `KSh ${Math.round(amount / 1_000)} K`;
  return `KSh ${Math.round(amount).toLocaleString()}`;
}

function MetricTile({
  label,
  value,
  icon,
  iconColor,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
}) {
  return (
    <View style={styles.tile}>
      <View style={[styles.tileIcon, { backgroundColor: `${iconColor}20` }]}>
        <Ionicons name={icon} size={16} color={iconColor} />
      </View>
      <Caption style={styles.tileLabel}>{label}</Caption>
      <Body style={styles.tileValue}>{value}</Body>
    </View>
  );
}

export function EnterpriseSummaryCard({
  enterprise,
  onRecord,
}: {
  enterprise: Enterprise;
  onRecord?: () => void;
}) {
  const [summary, setSummary] = useState<EnterpriseSummary | null>(null);

  useEffect(() => {
    FarmerAppService.getEnterpriseSummary(enterprise.id, 30)
      .then(setSummary)
      .catch(() => { /* silent */ });
  }, [enterprise.id]);

  const surplus = summary ? summary.salesTotal - summary.costsTotal : 0;
  const hasData = summary ? summary.recordCount > 0 : false;
  const isDairy = enterprise.sector === 'Dairy';
  const meta = getSectorMeta(enterprise.sector);

  return (
    <View style={styles.card}>
      {/* ── Hero photo header ────────────────────────────────────────────────── */}
      <View style={styles.hero}>
        <Image
          source={{ uri: meta.imageUri }}
          style={styles.heroImage}
          resizeMode="cover"
        />
        {/* Dark gradient overlay */}
        <View style={styles.heroOverlay} />
        {/* Content on top of image */}
        <View style={styles.heroContent}>
          <View style={[styles.sectorBadge, { backgroundColor: `${meta.color}22`, borderColor: `${meta.color}44` }]}>
            <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={11} color={meta.color} />
            <Caption style={[styles.sectorBadgeText, { color: meta.color }]}>{enterprise.sector}</Caption>
          </View>
          <H3 style={styles.heroTitle} numberOfLines={2}>{enterprise.name}</H3>
          {enterprise.summary ? (
            <Caption style={styles.heroSub} numberOfLines={1}>{enterprise.summary}</Caption>
          ) : null}
        </View>
        {/* Stats chart icon top-right */}
        <View style={styles.heroIcon}>
          <Ionicons name="stats-chart-outline" size={16} color="rgba(255,255,255,0.60)" />
        </View>
      </View>

      {/* ── Metric tiles ─────────────────────────────────────────────────────── */}
      <View style={styles.body}>
        {hasData && summary ? (
          <>
            <View style={styles.tiles}>
              {summary.productionTotal > 0 ? (
                <MetricTile
                  label={isDairy ? 'Milk recorded' : 'Production'}
                  value={`${summary.productionTotal.toLocaleString()} ${summary.productionUnit}`}
                  icon={isDairy ? 'water-outline' : 'basket-outline'}
                  iconColor={colors.info}
                />
              ) : null}
              {summary.salesTotal > 0 ? (
                <MetricTile
                  label="Sales"
                  value={formatKes(summary.salesTotal)}
                  icon="cash-outline"
                  iconColor={colors.success}
                />
              ) : null}
              {summary.costsTotal > 0 ? (
                <MetricTile
                  label="Costs"
                  value={formatKes(summary.costsTotal)}
                  icon="receipt-outline"
                  iconColor={colors.warning}
                />
              ) : null}
              {summary.salesTotal > 0 && summary.costsTotal > 0 ? (
                <MetricTile
                  label="Surplus"
                  value={formatKes(surplus)}
                  icon={surplus >= 0 ? 'trending-up-outline' : 'trending-down-outline'}
                  iconColor={surplus >= 0 ? colors.success : colors.danger}
                />
              ) : null}
            </View>
            <Caption style={styles.caveat}>
              Recorded surplus excludes costs not yet entered and does not establish accounting profit.
            </Caption>
          </>
        ) : (
          <Body style={styles.empty}>
            No records yet this month. Recording production, sales and costs here builds your farm business profile.
          </Body>
        )}

        <View style={styles.recordBtn}>
          <PrimaryButton
            label="Record an activity"
            variant="secondary"
            onPress={onRecord ?? (() => router.push({ pathname: '/add', params: { enterpriseId: enterprise.id, farmId: enterprise.farmId, context: 'enterprise' } }))}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
    ...shadow.card,
  },

  // Hero
  hero: {
    height: 180,
    position: 'relative',
    overflow: 'hidden',
  },
  heroImage: {
    ...StyleSheet.absoluteFill,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8,12,4,0.60)',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  heroContent: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.xl + 24,
    bottom: spacing.lg,
    gap: 6,
  },
  heroIcon: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
  },
  sectorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  sectorBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    lineHeight: 24,
  },
  heroSub: {
    color: 'rgba(255,255,255,0.60)',
    fontSize: 12,
  },

  // Body
  body: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flex: 1,
    minWidth: 130,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: spacing.md,
    gap: 4,
  },
  tileIcon: { width: 30, height: 30, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  tileLabel: { color: 'rgba(255,255,255,0.45)', fontSize: 11, fontWeight: '700' },
  tileValue: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },

  empty: { color: 'rgba(255,255,255,0.50)', fontSize: 14, lineHeight: 21 },
  caveat: { color: 'rgba(255,255,255,0.30)', fontSize: 11, fontStyle: 'italic' },
  recordBtn: { marginTop: spacing.xs },
});
