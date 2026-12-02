import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { AskBar } from '@/components/AskBar';
import { InsightCard } from '@/components/InsightCard';
import { Caption, H1, H3 } from '@/components/Typography';
import { useAppData } from '@/context/AppDataContext';
import { colors, radius, shadow, spacing } from '@/constants/theme';

type InsightSection = {
  title: string;
  detail: string;
  route: string;
  icon: keyof typeof Ionicons.glyphMap;
  badge?: string;
  badgeTone?: 'good' | 'watch' | 'concern' | 'neutral';
};

export default function Insights() {
  const { farms, insights, soilProfiles, cropIndicators, livestockIndicators, waterIndicators, selectedFarmId, setSelectedFarmId } = useAppData();
  const selectedFarm = farms.find((farm) => farm.id === selectedFarmId) ?? farms[0];

  const soilProfile = soilProfiles.find((p) => p.farmId === selectedFarm?.id) ?? soilProfiles[0];
  const cropCount = cropIndicators.filter((c) => c.farmId === selectedFarm?.id).length;
  const livestock = livestockIndicators.find((l) => l.farmId === selectedFarm?.id) ?? livestockIndicators[0];
  const water = waterIndicators.find((w) => w.farmId === selectedFarm?.id) ?? waterIndicators[0];

  const sections: InsightSection[] = [
    { title: 'For my farm', detail: 'Health, season and the living farm profile', route: '/(tabs)/farm', icon: 'map-outline' },
    { title: 'Weather & early warning', detail: 'Forecast, preparedness watches and seasonal outlook', route: '/insights/weather', icon: 'partly-sunny-outline' },
    {
      title: 'Soil intelligence',
      detail: soilProfile
        ? soilProfile.measurementType === 'LABORATORY_TEST'
          ? `Lab test · pH ${soilProfile.estimatedPh?.toFixed(1) ?? '—'} · ${soilProfile.estimatedTexture ?? '—'}`
          : `Modelled estimate · pH ${soilProfile.estimatedPh?.toFixed(1) ?? '—'} · ${soilProfile.estimatedTexture ?? '—'}`
        : 'Soil profile — available after farm mapping',
      route: selectedFarm ? `/insights/soil?farmId=${selectedFarm.id}` : '/insights/soil',
      icon: 'layers-outline',
      badge: soilProfile ? (soilProfile.measurementType === 'LABORATORY_TEST' ? 'Lab' : 'Est') : undefined,
      badgeTone: soilProfile ? (soilProfile.measurementType === 'LABORATORY_TEST' ? 'good' : 'neutral') : undefined
    },
    {
      title: 'Crop monitoring',
      detail: cropCount
        ? `${cropCount} enterprise${cropCount !== 1 ? 's' : ''} · satellite-derived vegetation track`
        : 'Crop condition and satellite vegetation track',
      route: selectedFarm ? `/insights/crop?farmId=${selectedFarm.id}` : '/insights/crop',
      icon: 'leaf-outline',
      badge: cropCount ? String(cropCount) : undefined,
      badgeTone: cropCount ? 'neutral' : undefined
    },
    {
      title: 'Livestock intelligence',
      detail: livestock
        ? `${livestock.species} · ${livestock.healthLabel}`
        : 'Herd health, disease risk and reproduction overview',
      route: selectedFarm ? `/insights/livestock?farmId=${selectedFarm.id}` : '/insights/livestock',
      icon: 'paw-outline',
      badge: livestock ? (livestock.healthClass === 'good' ? 'Good' : livestock.healthClass === 'watch' ? 'Watch' : livestock.healthClass === 'concern' ? 'Concern' : undefined) : undefined,
      badgeTone: livestock ? (livestock.healthClass === 'good' ? 'good' : livestock.healthClass === 'watch' ? 'watch' : livestock.healthClass === 'concern' ? 'concern' : undefined) : undefined
    },
    {
      title: 'Water & irrigation',
      detail: water
        ? water.availabilityLabel
        : 'Soil moisture, rainfall deficit and irrigation need',
      route: selectedFarm ? `/insights/water?farmId=${selectedFarm.id}` : '/insights/water',
      icon: 'water-outline',
      badge: water ? (water.availabilityClass === 'adequate' ? 'OK' : water.availabilityClass === 'marginal' ? 'Low' : water.availabilityClass === 'scarce' ? 'Scarce' : undefined) : undefined,
      badgeTone: water ? (water.availabilityClass === 'adequate' ? 'good' : water.availabilityClass === 'marginal' ? 'watch' : water.availabilityClass === 'scarce' ? 'concern' : undefined) : undefined
    },
    { title: 'Markets', detail: 'Nearby options, price context and buyer intelligence', route: '/insights/markets', icon: 'storefront-outline' },
    { title: 'Financial opportunities', detail: 'Loans, insurance and grants matched to your farm', route: '/financing', icon: 'cash-outline' },
    { title: 'My profile', detail: 'What can strengthen the Passport', route: '/passport', icon: 'person-outline' }
  ];

  return (
    <AppShell ask={{ screen: 'insights' }}>
      <View style={styles.hero}>
        <Caption style={styles.heroKicker}>Intelligence layer</Caption>
        <H1 style={styles.heroTitle}>Insights</H1>
        <Caption style={styles.heroCopy}>Soil, crops, livestock, water, weather, markets — from your farm, not a generic dashboard.</Caption>
      </View>
      <View style={{ marginTop: spacing.lg }}>
        <AskBar hint="Why are my maize leaves turning yellow?" onPress={() => router.push({ pathname: '/ask', params: { screen: 'insights' } })} />
      </View>

      {insights.length > 0 ? (
        <View style={styles.intelligenceSection}>
          <Caption style={styles.sectionLabel}>Mkulima intelligence</Caption>
          {insights.map((insight) => (
            <InsightCard key={insight.id} insight={insight} />
          ))}
        </View>
      ) : null}

      {farms.length > 1 ? (
        <View style={styles.switcher}>
          {farms.map((farm) => (
            <Pressable
              key={farm.id}
              onPress={() => setSelectedFarmId(farm.id)}
              style={[styles.farmChip, farm.id === selectedFarm?.id && styles.farmChipActive]}
            >
              <Caption style={[styles.farmChipText, farm.id === selectedFarm?.id && styles.farmChipTextActive]}>{farm.name}</Caption>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={{ gap: spacing.sm, marginTop: spacing.xl }}>
        {sections.map((section) => (
          <Pressable key={section.title} onPress={() => router.push(section.route as never)} style={styles.row} accessibilityRole="button">
            <View style={styles.rowIcon}>
              <Ionicons name={section.icon} size={20} color={colors.brand} />
            </View>
            <View style={{ flex: 1 }}>
              <H3>{section.title}</H3>
              <Caption style={{ marginTop: 4 }}>{section.detail}</Caption>
            </View>
            {section.badge ? (
              <View style={[styles.badge, section.badgeTone === 'good' && styles.badgeGood, section.badgeTone === 'watch' && styles.badgeWatch, section.badgeTone === 'concern' && styles.badgeConcern]}>
                <Caption style={[styles.badgeText, section.badgeTone === 'good' && styles.badgeTextGood, section.badgeTone === 'watch' && styles.badgeTextWatch, section.badgeTone === 'concern' && styles.badgeTextConcern]}>{section.badge}</Caption>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </Pressable>
        ))}
      </View>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.midnight, borderRadius: radius.xl, padding: spacing.lg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', ...shadow.lift },
  heroKicker: { color: '#95A3EC', fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: spacing.xs },
  heroTitle: { color: '#fff' },
  heroCopy: { color: '#DADAF0', marginTop: spacing.sm },
  switcher: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  farmChip: { minHeight: 38, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surfaceGlass, justifyContent: 'center', paddingHorizontal: spacing.md },
  farmChipActive: { backgroundColor: colors.brandDark, borderColor: colors.brandDark },
  farmChipText: { color: colors.muted, fontWeight: '800', fontSize: 12 },
  farmChipTextActive: { color: '#fff' },
  intelligenceSection: { gap: spacing.sm, marginTop: spacing.xl },
  sectionLabel: { textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: '700', marginBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surfaceGlass, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: spacing.lg, ...shadow.card },
  rowIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.brandMist, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  badge: { minWidth: 28, height: 22, borderRadius: 11, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeGood: { backgroundColor: colors.success },
  badgeWatch: { backgroundColor: colors.warning },
  badgeConcern: { backgroundColor: colors.danger },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  badgeTextGood: { color: '#fff' },
  badgeTextWatch: { color: '#fff' },
  badgeTextConcern: { color: '#fff' }
});
