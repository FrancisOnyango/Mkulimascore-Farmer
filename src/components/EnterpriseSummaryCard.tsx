import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Body, Caption, H3 } from '@/components/Typography';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FarmerAppService } from '@/application/FarmerAppService';
import { colors, radius, spacing } from '@/constants/theme';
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
      <View style={[styles.tileIcon, { backgroundColor: `${iconColor}18` }]}>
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
      .catch(() => { /* silent — card just stays empty */ });
  }, [enterprise.id]);

  const surplus = summary ? summary.salesTotal - summary.costsTotal : 0;
  const hasData = summary ? summary.recordCount > 0 : false;
  const isDairy = enterprise.sector === 'Dairy';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Caption style={styles.period}>Last 30 days · {enterprise.sector}</Caption>
          <H3 style={styles.title}>{enterprise.name}</H3>
        </View>
        <Ionicons name="stats-chart-outline" size={18} color={colors.muted} />
      </View>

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
                label="Recorded surplus"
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
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  period: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  title: { color: colors.ink, fontSize: 15, marginTop: 2 },

  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flex: 1, minWidth: 130,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 4,
  },
  tileIcon: { width: 30, height: 30, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  tileLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  tileValue: { color: colors.ink, fontWeight: '800', fontSize: 15 },

  empty: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  caveat: { color: colors.muted, fontSize: 11, fontStyle: 'italic' },
  recordBtn: { marginTop: spacing.xs },
});
