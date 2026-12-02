import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Caption, H2 } from '@/components/Typography';
import { useAppData } from '@/context/AppDataContext';
import { colors, radius, spacing } from '@/constants/theme';
import { activitiesForSectors, ACCENT_COLORS, type ActivityType } from '@/lib/activities/activitySchema';

export default function AddHub() {
  const params = useLocalSearchParams<{ farmId?: string; enterpriseId?: string }>();
  const farmId = Array.isArray(params.farmId) ? params.farmId[0] : params.farmId;
  const enterpriseId = Array.isArray(params.enterpriseId) ? params.enterpriseId[0] : params.enterpriseId;

  const { enterprises, settings } = useAppData();
  const sw = settings.language === 'sw';

  const farmEnterprises = useMemo(() => {
    if (enterpriseId) return enterprises.filter((e) => e.id === enterpriseId);
    if (farmId) return enterprises.filter((e) => e.farmId === farmId);
    return enterprises;
  }, [enterprises, farmId, enterpriseId]);

  const sectors = useMemo(
    () => [...new Set(farmEnterprises.map((e) => e.sector))],
    [farmEnterprises]
  );

  const activities = useMemo(() => activitiesForSectors(sectors), [sectors]);

  function handlePress(activity: ActivityType) {
    const params: Record<string, string> = {};
    if (farmId) params.farmId = farmId;
    if (enterpriseId) params.enterpriseId = enterpriseId;
    if (activity.extraParams) Object.assign(params, activity.extraParams);
    router.push({ pathname: activity.route as never, params });
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Sheet handle */}
      <View style={styles.handle} />

      <Caption style={styles.eyebrow}>{sw ? 'Shamba langu' : 'My farm'}</Caption>
      <H2 style={styles.heading}>
        {sw ? 'Ulifanya nini shambani leo?' : 'What did you do on your farm?'}
      </H2>

      {/* Activity grid */}
      <View style={styles.grid}>
        {activities.map((activity) => {
          const ac = ACCENT_COLORS[activity.accent];
          return (
            <Pressable
              key={activity.id}
              onPress={() => handlePress(activity)}
              style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
              accessibilityRole="button"
              accessibilityLabel={sw ? activity.labelSw : activity.label}
            >
              <View style={[styles.iconWrap, { backgroundColor: ac.bg }]}>
                <Ionicons name={activity.icon} size={22} color={ac.icon} />
              </View>
              <Caption style={styles.tileLabel} numberOfLines={2}>
                {sw ? activity.labelSw : activity.label}
              </Caption>
            </Pressable>
          );
        })}
      </View>

      {/* Ask Mkulima alternative */}
      <Pressable
        onPress={() => router.push('/insights/ask')}
        style={styles.speakRow}
        accessibilityRole="button"
      >
        <View style={styles.speakIcon}>
          <Ionicons name="mic-outline" size={18} color={colors.brandDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Caption style={styles.speakLabel}>{sw ? 'Sema badala yake' : 'Speak instead'}</Caption>
          <Caption style={styles.speakDetail}>
            {sw ? 'Sema na Ask Mkulima — anaelewa Kiswahili na Kiingereza.' : 'Tell Ask Mkulima what happened — in Swahili or English.'}
          </Caption>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl * 2 },
  handle: {
    width: 42, height: 5, borderRadius: 3,
    backgroundColor: colors.line,
    alignSelf: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
  eyebrow: { color: colors.muted, fontWeight: '700', marginBottom: spacing.xs },
  heading: { marginBottom: spacing.xl },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  tile: {
    width: '30%',
    flexGrow: 1,
    minWidth: 90,
    maxWidth: 140,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.sm,
  },
  tilePressed: { opacity: 0.78 },
  iconWrap: {
    width: 52, height: 52, borderRadius: radius.lg,
    alignItems: 'center', justifyContent: 'center',
  },
  tileLabel: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 16,
  },

  speakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  speakIcon: {
    width: 40, height: 40, borderRadius: radius.md,
    backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  speakLabel: { color: colors.brandDark, fontWeight: '800', fontSize: 13 },
  speakDetail: { color: colors.muted, marginTop: 2, lineHeight: 16 },
});
