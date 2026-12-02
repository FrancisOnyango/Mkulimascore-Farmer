import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { PrimaryButton } from '@/components/PrimaryButton';
import { H2, Body, Caption } from '@/components/Typography';
import { Card } from '@/components/Card';
import { useAppData } from '@/context/AppDataContext';
import { FarmerAppService } from '@/application/FarmerAppService';
import { isDailySector } from '@/lib/onboarding/valueChains';
import { colors, radius, spacing } from '@/constants/theme';

const AREA_UNITS = ['acres', 'hectares'] as const;
type AreaUnit = typeof AREA_UNITS[number];

function parseNum(text: string): number | null {
  const n = parseFloat(text.replace(/,/g, ''));
  return isNaN(n) || n <= 0 ? null : n;
}

/** Expected harvest window in months per sector */
function harvestWindowMonths(sector: string): number | null {
  const s = sector.toLowerCase();
  if (s.includes('maize'))      return 4;
  if (s.includes('bean'))       return 3;
  if (s.includes('wheat'))      return 5;
  if (s.includes('rice'))       return 5;
  if (s.includes('potato'))     return 4;
  if (s.includes('sorghum'))    return 5;
  if (s.includes('millet'))     return 4;
  if (s.includes('tomato'))     return 3;
  if (s.includes('sunflower'))  return 4;
  if (s.includes('sugarcane'))  return 18;
  return null;
}

function addMonths(dateStr: string, months: number): string {
  const d = new Date(dateStr);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export default function RecordPlanting() {
  const params = useLocalSearchParams<{ enterpriseId?: string }>();
  const { enterprises, farms, settings, refresh } = useAppData();
  const sw = settings.language === 'sw';

  const enterpriseId = Array.isArray(params.enterpriseId) ? params.enterpriseId[0] : params.enterpriseId;

  const enterprise = useMemo(() => {
    if (enterpriseId) return enterprises.find((e) => e.id === enterpriseId) ?? null;
    return enterprises.find((e) => !isDailySector(e.sector)) ?? null;
  }, [enterprises, enterpriseId]);

  const farm = useMemo(() => {
    return farms.find((f) => f.id === enterprise?.farmId) ?? farms[0] ?? null;
  }, [farms, enterprise]);

  const [areaText, setAreaText]       = useState('');
  const [areaUnit, setAreaUnit]       = useState<AreaUnit>('acres');
  const [variety, setVariety]         = useState('');
  const [dateText, setDateText]       = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving]           = useState(false);
  const [saved, setSaved]             = useState(false);
  const [error, setError]             = useState<string | null>(null);

  const area = parseNum(areaText);
  const windowMonths = enterprise ? harvestWindowMonths(enterprise.sector) : null;

  const expectedHarvest = useMemo(() => {
    if (!dateText || !windowMonths) return null;
    try { return addMonths(dateText, windowMonths); } catch { return null; }
  }, [dateText, windowMonths]);

  const canSave = !saving && !saved && !!enterprise && !!farm;

  async function handleSave() {
    if (!enterprise || !farm || !canSave) return;
    setSaving(true);
    setError(null);
    try {
      await FarmerAppService.submitPlanting({
        enterpriseId: enterprise.id,
        farmId: farm.id,
        area: area ?? null,
        areaUnit,
        variety: variety.trim() || null,
        occurredAt: dateText ? new Date(dateText).toISOString() : new Date().toISOString(),
        note: expectedHarvest
          ? (sw ? `Upandaji ulirekodiwa. Mavuno yanatarajiwa ${expectedHarvest}` : `Planting recorded. Expected harvest ~${expectedHarvest}`)
          : (sw ? 'Upandaji ulirekodiwa na mkulima' : 'Planting recorded by farmer'),
      });
      await refresh();
      setSaved(true);
      setTimeout(() => router.back(), 1400);
    } catch {
      setError(sw ? 'Hitilafu imetokea. Jaribu tena.' : 'Something went wrong. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  if (!enterprise) {
    return (
      <AppShell>
        <View style={styles.empty}>
          <Ionicons name="leaf-outline" size={40} color={colors.muted} />
          <Body style={styles.emptyText}>
            {sw
              ? 'Hakuna biashara ya mazao. Ongeza biashara ya mazao kwanza.'
              : 'No crop enterprise found. Add a crop enterprise first.'}
          </Body>
          <Pressable onPress={() => router.back()} style={styles.emptyBack}>
            <Caption style={styles.emptyBackText}>{sw ? 'Rudi' : 'Go back'}</Caption>
          </Pressable>
        </View>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
        >
          {/* Header */}
          <View style={styles.header}>
            <Pressable
              onPress={() => router.back()}
              style={styles.backBtn}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Rudi' : 'Back'}
            >
              <Ionicons name="chevron-back" size={20} color={colors.brand} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <H2>{sw ? 'Rekodi upandaji' : 'Record planting'}</H2>
              <Caption style={{ marginTop: 2 }}>{enterprise.name}</Caption>
            </View>
          </View>

          <Card style={styles.card}>
            {/* Planting date */}
            <Caption style={styles.fieldLabel}>
              {sw ? 'Tarehe ya kupanda' : 'Planting date'}
            </Caption>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, styles.inputMain]}
                value={dateText}
                onChangeText={setDateText}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.muted}
                keyboardType="numbers-and-punctuation"
                accessibilityLabel={sw ? 'Tarehe ya kupanda' : 'Planting date'}
                returnKeyType="next"
              />
            </View>

            <View style={styles.divider} />

            {/* Area planted */}
            <Caption style={styles.fieldLabel}>
              {sw ? 'Eneo lililopandwa' : 'Area planted'}
            </Caption>
            <Caption style={{ marginBottom: spacing.sm }}>
              {sw ? 'Acha wazi kama hujui' : 'Leave blank if unknown'}
            </Caption>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, styles.inputMain]}
                value={areaText}
                onChangeText={setAreaText}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.muted}
                accessibilityLabel={sw ? 'Ukubwa wa eneo' : 'Area size'}
                returnKeyType="next"
              />
              <View style={styles.unitToggle}>
                {AREA_UNITS.map((u) => (
                  <Pressable
                    key={u}
                    onPress={() => setAreaUnit(u)}
                    style={[styles.unitBtn, areaUnit === u && styles.unitBtnActive]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: areaUnit === u }}
                  >
                    <Caption style={[styles.unitBtnText, areaUnit === u && styles.unitBtnTextActive]}>{u}</Caption>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.divider} />

            {/* Seed variety */}
            <Caption style={styles.fieldLabel}>
              {sw ? 'Aina ya mbegu' : 'Seed variety'}
            </Caption>
            <Caption style={{ marginBottom: spacing.sm }}>
              {sw ? 'Mfano: H614D, DK8031, DUMA43' : 'e.g. H614D, DK8031, DUMA43'}
            </Caption>
            <TextInput
              style={[styles.input, { marginBottom: 0 }]}
              value={variety}
              onChangeText={setVariety}
              placeholder={sw ? 'Jina lililoko kwenye mfuko wa mbegu' : 'Name on the seed bag'}
              placeholderTextColor={colors.muted}
              autoCapitalize="words"
              accessibilityLabel={sw ? 'Aina ya mbegu' : 'Seed variety'}
              returnKeyType="done"
            />
          </Card>

          {/* Live context card — expected harvest window */}
          {(area !== null || expectedHarvest) ? (
            <Card style={styles.kpiCard}>
              <Caption style={styles.kpiTitle}>
                {sw ? 'Muhtasari wa upandaji' : 'Planting summary'}
              </Caption>
              <View style={styles.kpiGrid}>
                {area !== null ? (
                  <View style={styles.kpiItem}>
                    <H2 style={styles.kpiValue}>{area.toLocaleString('en-KE')}</H2>
                    <Caption style={styles.kpiLabel}>{sw ? `${areaUnit} zilizopandwa` : `${areaUnit} planted`}</Caption>
                  </View>
                ) : null}
                {expectedHarvest ? (
                  <View style={styles.kpiItem}>
                    <H2 style={styles.kpiValue}>{expectedHarvest}</H2>
                    <Caption style={styles.kpiLabel}>{sw ? 'Mavuno yanatarajiwa' : 'Est. harvest date'}</Caption>
                  </View>
                ) : null}
                {windowMonths ? (
                  <View style={styles.kpiItem}>
                    <H2 style={styles.kpiValue}>{windowMonths}</H2>
                    <Caption style={styles.kpiLabel}>{sw ? 'Miezi hadi mavuno' : 'Months to harvest'}</Caption>
                  </View>
                ) : null}
              </View>
              <Caption style={styles.kpiNote}>
                {sw
                  ? 'Tarehe ya mavuno inayotarajiwa ni makadirio tu kulingana na zao. Itategemea hali ya hewa na usimamizi wa shamba.'
                  : 'Expected harvest date is an estimate based on crop type. Actual timing depends on weather and farm management.'}
              </Caption>
            </Card>
          ) : null}

          {error ? (
            <Caption style={styles.errorText} accessibilityRole="alert">{error}</Caption>
          ) : null}

          {saved ? (
            <View style={styles.savedRow}>
              <Ionicons name="checkmark-circle" size={18} color={colors.success} />
              <Caption style={styles.savedText}>
                {sw ? 'Imehifadhiwa!' : 'Saved!'}
              </Caption>
            </View>
          ) : null}

          <View style={styles.saveBtn}>
            <PrimaryButton
              label={
                saving ? (sw ? 'Inahifadhi...' : 'Saving...')
                : saved ? (sw ? 'Imehifadhiwa' : 'Saved')
                : (sw ? 'Hifadhi upandaji' : 'Save planting')
              }
              onPress={() => { void handleSave(); }}
              disabled={!canSave || saved}
            />
          </View>

          <Caption style={styles.footNote}>
            {sw
              ? 'Rekodi hii ina hadhi ya "mkulima alitoa". Itabaki hadi ithibitishwe zaidi.'
              : 'This record carries "farmer-reported" status. It remains provisional until further corroborated.'}
          </Caption>
        </ScrollView>
      </KeyboardAvoidingView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing.xxl * 2 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.lg,
    marginTop: spacing.sm,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.brandSoft,
    alignItems: 'center', justifyContent: 'center',
    marginTop: 2,
  },
  card: { marginBottom: spacing.md },
  fieldLabel: {
    fontSize: 14, fontWeight: '600',
    color: colors.ink, marginBottom: 2,
  },
  inputRow: {
    flexDirection: 'row', alignItems: 'center',
    gap: spacing.sm, marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: 'rgba(14,59,34,0.15)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
    fontSize: 16, fontWeight: '600',
    color: colors.ink,
  },
  inputMain: { flex: 1 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(14,59,34,0.1)',
    marginVertical: spacing.md,
  },
  unitToggle: { flexDirection: 'row', gap: 4 },
  unitBtn: {
    paddingHorizontal: spacing.sm, paddingVertical: 8,
    borderRadius: radius.pill, borderWidth: 1.5,
    borderColor: 'rgba(14,59,34,0.15)', backgroundColor: colors.surface,
  },
  unitBtnActive: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  unitBtnText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  unitBtnTextActive: { color: colors.brand },

  kpiCard: { marginBottom: spacing.md, backgroundColor: '#F4F7EE' },
  kpiTitle: {
    fontSize: 12, fontWeight: '700', color: colors.muted,
    textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: spacing.md,
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  kpiItem: { minWidth: 80 },
  kpiValue: { fontSize: 20, fontWeight: '800', color: colors.ink },
  kpiLabel: { marginTop: 2 },
  kpiNote: { marginTop: spacing.md, fontStyle: 'italic' },

  saveBtn: { marginTop: spacing.md },
  footNote: { textAlign: 'center', marginTop: spacing.md, paddingHorizontal: spacing.lg, fontStyle: 'italic' },
  errorText: { color: colors.danger, fontSize: 13, textAlign: 'center', marginBottom: spacing.sm },
  savedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, marginBottom: spacing.sm },
  savedText: { color: colors.success, fontSize: 14, fontWeight: '700' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  emptyText: { textAlign: 'center', color: colors.muted },
  emptyBack: { marginTop: spacing.sm },
  emptyBackText: { color: colors.brand, fontWeight: '700' },
});
