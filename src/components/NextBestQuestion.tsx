import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Caption, H3 } from '@/components/Typography';
import { colors, radius, spacing } from '@/constants/theme';
import type { Farm, Enterprise, EvidenceRecord } from '@/domain/types';

type Step = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  reason: string;
  cta: string;
  go: () => void;
};

function pickStep(
  farm: Farm | null,
  enterprises: Enterprise[],
  records: EvidenceRecord[],
  language: 'en' | 'sw',
): Step | null {
  const sw = language === 'sw';

  if (!farm) return null;

  if (!farm.latitude) {
    return {
      icon: 'location-outline',
      title: sw ? 'Weka shamba kwenye ramani' : 'Pin your farm on the map',
      reason: sw ? 'Hali ya hewa na bei ya karibu zinahitaji mahali pa shamba.' : 'Weather and nearby prices need a farm location.',
      cta: sw ? 'Weka sasa' : 'Pin now',
      go: () => router.push({ pathname: '/farm/map', params: { farmId: farm.id } }),
    };
  }

  if (!farm.mapped) {
    return {
      icon: 'scan-outline',
      title: sw ? 'Piga mipaka ya shamba' : 'Map the farm boundary',
      reason: sw ? 'Mipaka inasaidia kupima eneo na kufuatilia mazao.' : 'A boundary unlocks area measurement and crop monitoring.',
      cta: sw ? 'Piga sasa' : 'Map now',
      go: () => router.push({ pathname: '/farm/map', params: { farmId: farm.id } }),
    };
  }

  const farmEnterprises = enterprises.filter((e) => e.farmId === farm.id);
  if (farmEnterprises.length === 0) {
    return {
      icon: 'leaf-outline',
      title: sw ? 'Ongeza biashara ya kilimo' : 'Add what you grow or raise',
      reason: sw ? 'Aina ya mazao inasaidia kupata ushauri wa kilimo.' : 'Your crop or livestock type enables tailored agri intelligence.',
      cta: sw ? 'Ongeza' : 'Add enterprise',
      go: () => router.push({ pathname: '/enterprise', params: { farmId: farm.id } }),
    };
  }

  const farmRecords = records.filter((r) => !r.associatedFarmId || r.associatedFarmId === farm.id);
  const productionRecords = farmRecords.filter((r) =>
    /production|harvest|yield|sale|income/i.test(`${r.category} ${r.title}`)
  );
  if (productionRecords.length === 0) {
    return {
      icon: 'bar-chart-outline',
      title: sw ? 'Rekodi mavuno ya kwanza' : 'Record your first harvest',
      reason: sw ? 'Rekodi ya uzalishaji inaonyesha utendaji wa shamba lako.' : 'Production records let you track your farm performance over time.',
      cta: sw ? 'Rekodi' : 'Add production record',
      go: () => router.push({ pathname: '/add', params: { context: 'production', farmId: farm.id } }),
    };
  }

  const costRecords = farmRecords.filter((r) =>
    /cost|expense|input|fertilizer|seed|labour/i.test(`${r.category} ${r.title}`)
  );
  if (costRecords.length === 0) {
    return {
      icon: 'receipt-outline',
      title: sw ? 'Rekodi gharama ya kwanza' : 'Track your first cost',
      reason: sw ? 'Gharama pamoja na mauzo zinasaidia kuona faida yako halisi.' : 'Costs alongside sales give you a real picture of profitability.',
      cta: sw ? 'Ongeza gharama' : 'Add cost record',
      go: () => router.push({ pathname: '/add', params: { context: 'cost', farmId: farm.id } }),
    };
  }

  if (farmRecords.length < 4) {
    return {
      icon: 'journal-outline',
      title: sw ? 'Endelea kurekodi' : 'Keep building your farm book',
      reason: sw ? 'Rekodi zaidi zinaboresha ushauri na ukaguzi wa Passport.' : `${farmRecords.length} record${farmRecords.length === 1 ? '' : 's'} so far — more records strengthen your Passport.`,
      cta: sw ? 'Ongeza rekodi' : 'Add a record',
      go: () => router.push({ pathname: '/add', params: { farmId: farm.id } }),
    };
  }

  return null;
}

export function NextBestQuestion({
  farm,
  enterprises,
  records,
  language = 'en',
}: {
  farm: Farm | null;
  enterprises: Enterprise[];
  records: EvidenceRecord[];
  language?: 'en' | 'sw';
}) {
  const step = pickStep(farm, enterprises, records, language);
  if (!step) return null;

  return (
    <Pressable onPress={step.go} style={styles.card} accessibilityRole="button" accessibilityLabel={step.cta}>
      <View style={styles.iconWrap}>
        <Ionicons name={step.icon} size={20} color={colors.brand} />
      </View>
      <View style={styles.body}>
        <H3 style={styles.title}>{step.title}</H3>
        <Caption style={styles.reason}>{step.reason}</Caption>
      </View>
      <View style={styles.ctaWrap}>
        <Caption style={styles.ctaText}>{step.cta}</Caption>
        <Ionicons name="chevron-forward" size={14} color={colors.brand} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.brand + '30',
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 2 },
  title: { fontSize: 13, lineHeight: 18 },
  reason: { color: colors.muted, lineHeight: 16 },
  ctaWrap: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 0 },
  ctaText: { color: colors.brand, fontWeight: '800' },
});
