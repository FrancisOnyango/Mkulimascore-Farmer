import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, H1, H3 } from '@/components/Typography';
import { EmptyState } from '@/components/EmptyState';
import { FarmerRow, FarmerSection } from '@/components/FarmerUX';
import { useAppData } from '@/context/AppDataContext';
import { activityTypes } from '@/lib/enterprises/nextAction';
import { inferFarmCycle } from '@/lib/intelligence/cycle';
import { colors, radius, shadow, spacing } from '@/constants/theme';
import { formatDate } from '@/lib/utils/format';

export default function Activity() {
  const { activity, enterprises, farms, outbox, selectedFarmId, setSelectedFarmId } = useAppData();
  const farm = farms.find((item) => item.id === selectedFarmId) ?? farms[0];
  const farmEnterprises = farm ? enterprises.filter((item) => item.farmId === farm.id) : enterprises;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = farmEnterprises.find((item) => item.id === selectedId)
    ?? farmEnterprises.find((item) => item.primary)
    ?? farmEnterprises[0]
    ?? enterprises[0];
  const cycle = useMemo(() => inferFarmCycle(selected ? [selected] : farmEnterprises, activity), [activity, farmEnterprises, selected]);
  const types = useMemo(() => activityTypes(selected?.sector, cycle.stage), [cycle.stage, selected]);
  const unsynced = outbox.filter((item) => item.state !== 'SYNCED').length;

  const addRoute = { pathname: '/add' as const, params: { context: 'enterprise', enterpriseId: selected?.id, farmId: selected?.farmId ?? farm?.id } };

  return (
    <AppShell scroll={false} ask={{ screen: 'records', farmId: selected?.farmId ?? farm?.id }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <H1>Farm diary</H1>
            <Caption style={{ marginTop: 4 }}>{cycle.diaryHint}</Caption>
          </View>
        </View>

        <View style={styles.context}>
          <Caption style={styles.contextKicker}>Recording for</Caption>
          <H3 style={styles.contextTitle}>{farm?.name ?? 'Your farm'}</H3>
          <Caption style={styles.contextBody}>
            {[selected?.sector ?? selected?.name, cycle.label !== 'Not set yet' ? cycle.label : null].filter(Boolean).join(' · ') || 'Choose an enterprise before you save'}
          </Caption>
        </View>

        {farms.length > 1 ? (
          <View style={styles.chips}>
            {farms.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => {
                  setSelectedFarmId(item.id);
                  setSelectedId(null);
                }}
                style={[styles.chip, item.id === farm?.id && styles.chipOn]}
              >
                <Caption style={[styles.chipText, item.id === farm?.id && styles.chipTextOn]}>{item.name}</Caption>
              </Pressable>
            ))}
          </View>
        ) : null}

        {farmEnterprises.length > 1 ? (
          <View style={styles.chips}>
            {farmEnterprises.map((enterprise) => (
              <Pressable
                key={enterprise.id}
                onPress={() => setSelectedId(enterprise.id)}
                style={[styles.chip, enterprise.id === selected?.id && styles.chipOn]}
              >
                <Caption style={[styles.chipText, enterprise.id === selected?.id && styles.chipTextOn]}>{enterprise.sector}</Caption>
              </Pressable>
            ))}
          </View>
        ) : null}

        <Caption style={styles.typesLabel}>What happened?</Caption>
        <View style={styles.types}>
          {types.map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => router.push({ pathname: item.route as never, params: { enterpriseId: selected?.id, farmId: selected?.farmId ?? farm?.id } })}
              style={styles.type}
            >
              <Caption style={styles.typeText}>{item.label}</Caption>
            </Pressable>
          ))}
        </View>

        {unsynced > 0 ? (
          <Pressable onPress={() => router.push('/sync' as never)} style={styles.syncRow} accessibilityRole="button">
            <Ionicons name="cloud-upload-outline" size={14} color={colors.warning} />
            <Caption style={styles.syncText}>{unsynced} record{unsynced === 1 ? '' : 's'} waiting to sync · Saved on this phone</Caption>
          </Pressable>
        ) : null}

        <FarmerSection title="Recent" action="All" onAction={() => router.push('/records')}>
          {activity.length ? activity.map((item, index) => (
            <FarmerRow
              key={item.id}
              value={item.title}
              label={formatDate(item.occurredAt)}
              detail={item.detail}
              last={index === activity.length - 1}
            />
          )) : (
            <EmptyState
              title="Nothing yet"
              body="Add milk, harvest, eggs or a sale for the enterprise selected above."
              action="Add"
              onAction={() => router.push(addRoute)}
            />
          )}
        </FarmerSection>
      </ScrollView>

      {/* Floating Action Button */}
      <View style={styles.fab} pointerEvents="box-none">
        <Pressable
          style={styles.fabBtn}
          onPress={() => router.push(addRoute)}
          accessibilityRole="button"
          accessibilityLabel="Record something"
        >
          <Ionicons name="add" size={22} color="#fff" />
          <Body style={styles.fabText}>Record something</Body>
        </Pressable>
      </View>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 120 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  context: {
    backgroundColor: colors.midnight,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    ...shadow.lift
  },
  contextKicker: { color: '#95A3EC', fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  contextTitle: { color: '#fff', marginTop: 4 },
  contextBody: { color: '#DADAF0', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: { minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surfaceGlass, justifyContent: 'center', paddingHorizontal: spacing.md },
  chipOn: { backgroundColor: colors.brandDark, borderColor: colors.brandDark },
  chipText: { color: colors.ink, fontWeight: '800' },
  chipTextOn: { color: '#fff' },
  typesLabel: { color: colors.muted, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing.sm },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  type: { minHeight: 44, borderRadius: radius.md, backgroundColor: colors.brandSoft, borderWidth: 1.5, borderColor: colors.brand + '55', paddingHorizontal: spacing.md, justifyContent: 'center', ...shadow.card },
  typeText: { color: colors.brandDark, fontWeight: '800' },
  syncRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.sm },
  syncText: { color: colors.warmInk, fontWeight: '700' },
  fab: {
    position: 'absolute',
    bottom: spacing.xl,
    left: spacing.xl,
    right: spacing.xl,
    zIndex: 20,
  },
  fabBtn: {
    backgroundColor: colors.brand,
    borderRadius: radius.pill,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    ...shadow.lift,
  },
  fabText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
