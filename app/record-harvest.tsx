import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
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
import { formatKes } from '@/lib/utils/format';
import { productionMetricFor, productionUnitFor, isDailySector } from '@/lib/onboarding/valueChains';
import { colors, radius, spacing } from '@/constants/theme';

type PaymentStatus = 'received' | 'pending' | 'unsure';

const PAYMENT_OPTIONS: Array<{ key: PaymentStatus; label: string; labelSw: string }> = [
  { key: 'received',  label: 'Yes, received',    labelSw: 'Ndiyo, nimepolewa' },
  { key: 'pending',   label: 'No, comes later',  labelSw: 'Hapana, bado sijapewa' },
  { key: 'unsure',    label: 'Not sure',          labelSw: 'Sijui' },
];

function parseNum(text: string): number {
  const n = parseFloat(text.replace(/,/g, ''));
  return isNaN(n) || n < 0 ? 0 : n;
}

export default function RecordHarvest() {
  const params = useLocalSearchParams<{ enterpriseId?: string }>();
  const { enterprises, settings, refresh } = useAppData();
  const sw = settings.language === 'sw';

  const enterpriseId = Array.isArray(params.enterpriseId) ? params.enterpriseId[0] : params.enterpriseId;
  const enterprise = useMemo(() => {
    if (enterpriseId) return enterprises.find((e) => e.id === enterpriseId) ?? null;
    // Fall back to first seasonal crop enterprise
    return enterprises.find((e) => !isDailySector(e.sector)) ?? null;
  }, [enterprises, enterpriseId]);

  const unit = enterprise ? productionUnitFor(enterprise.sector) : 'bags';
  const metric = enterprise ? productionMetricFor(enterprise.sector) : 'production';

  // Try to get planted area from enterprise attributes
  const plantedArea = useMemo(() => {
    if (!enterprise) return null;
    const attr = enterprise.attributes?.['planted_area'];
    if (attr) {
      const n = parseFloat(attr);
      return isNaN(n) || n <= 0 ? null : n;
    }
    // Try extracting from summary "2 acres planted"
    const m = enterprise.summary?.match(/(\d+(?:\.\d+)?)\s*acres?\s*planted/i);
    return m ? parseFloat(m[1] ?? '0') : null;
  }, [enterprise]);

  const areaUnit = enterprise?.attributes?.['area_unit'] ?? 'acres';

  const [harvestedText, setHarvestedText] = useState('');
  const [soldText, setSoldText] = useState('');
  const [priceText, setPriceText] = useState('');
  const [payment, setPayment] = useState<PaymentStatus>('pending');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const harvested = parseNum(harvestedText);
  const sold = parseNum(soldText);
  const price = parseNum(priceText);

  const effectiveSold = Math.min(sold, harvested);
  const unsold = Math.max(0, harvested - effectiveSold);
  const salesValue = effectiveSold * price;
  const hasSale = effectiveSold > 0 && price > 0;
  const yieldPerAcre = plantedArea && plantedArea > 0 && harvested > 0
    ? harvested / plantedArea
    : null;

  const canSave = harvested > 0 && !saving;

  async function handleSave() {
    if (!enterprise || !canSave) return;
    setSaving(true);
    setError(null);
    try {
      const now = new Date().toISOString();
      await FarmerAppService.submitProduction({
        enterpriseId: enterprise.id,
        metric,
        quantity: harvested,
        unit,
        occurredAt: now,
        note: plantedArea
          ? `Harvest. Planted area: ${plantedArea} ${areaUnit}`
          : 'Harvest season closed',
      });

      if (hasSale) {
        const paymentNote = payment === 'received'
          ? (sw ? 'Malipo yamepokelewa' : 'Payment received')
          : payment === 'pending'
          ? (sw ? 'Malipo yanatarajiwa' : 'Payment expected later')
          : (sw ? 'Hali ya malipo haijulikani' : 'Payment status unclear');
        await FarmerAppService.submitSale({
          enterpriseId: enterprise.id,
          amount: salesValue,
          currency: 'KES',
          quantity: effectiveSold,
          unit,
          occurredAt: now,
          note: paymentNote,
        });
      }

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
            <Text style={styles.emptyBackText}>{sw ? 'Rudi' : 'Go back'}</Text>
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
              <H2>{sw ? 'Rekodi mavuno' : 'Record harvest'}</H2>
              <Caption style={{ marginTop: 2 }}>
                {enterprise.name}
                {plantedArea ? ` · ${plantedArea} ${areaUnit}` : ''}
              </Caption>
            </View>
          </View>

          <Card style={styles.card}>
            {/* Harvested */}
            <Text style={styles.fieldLabel}>
              {sw ? `Mavuno yote (${unit})` : `Total harvested (${unit})`}
            </Text>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, styles.inputMain]}
                value={harvestedText}
                onChangeText={setHarvestedText}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.muted}
                accessibilityLabel={sw ? `${unit} zilizovunwa` : `${unit} harvested`}
                returnKeyType="next"
              />
              <Text style={styles.inputUnit}>{unit}</Text>
            </View>

            <View style={styles.divider} />

            {/* Sold */}
            <Text style={styles.fieldLabel}>
              {sw ? `Kilichouzwa kutoka mavuno (${unit})` : `Sold from harvest (${unit})`}
            </Text>
            <Caption style={{ marginBottom: spacing.sm }}>
              {sw ? 'Acha wazi kama hukukuza' : 'Leave blank if nothing sold yet'}
            </Caption>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, styles.inputMain]}
                value={soldText}
                onChangeText={setSoldText}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.muted}
                accessibilityLabel={sw ? `${unit} zilizouz wa` : `${unit} sold`}
                returnKeyType="next"
              />
              <Text style={styles.inputUnit}>{unit}</Text>
            </View>

            {/* Price — only shown when sold > 0 */}
            {sold > 0 ? (
              <>
                <View style={styles.divider} />
                <Text style={styles.fieldLabel}>
                  {sw ? `Bei kwa ${unit} kimoja (KSh)` : `Selling price per ${unit} (KSh)`}
                </Text>
                <View style={styles.inputRow}>
                  <Text style={styles.inputPrefix}>KSh</Text>
                  <TextInput
                    style={[styles.input, styles.inputWithPrefix]}
                    value={priceText}
                    onChangeText={setPriceText}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={colors.muted}
                    accessibilityLabel={sw ? `Bei kwa ${unit}` : `Price per ${unit}`}
                    returnKeyType="done"
                  />
                </View>

                <View style={styles.divider} />
                <Text style={styles.fieldLabel}>
                  {sw ? 'Je, umelipwa?' : 'Have you received payment?'}
                </Text>
                <View style={styles.paymentRow}>
                  {PAYMENT_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt.key}
                      onPress={() => setPayment(opt.key)}
                      style={[styles.paymentChip, payment === opt.key && styles.paymentChipActive]}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: payment === opt.key }}
                      accessibilityLabel={sw ? opt.labelSw : opt.label}
                    >
                      <Text style={[styles.paymentChipText, payment === opt.key && styles.paymentChipTextActive]}>
                        {sw ? opt.labelSw : opt.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </Card>

          {/* Live KPI summary */}
          {harvested > 0 ? (
            <Card style={styles.kpiCard}>
              <Text style={styles.kpiTitle}>
                {sw ? 'Muhtasari wa mavuno' : 'Harvest summary'}
              </Text>
              <View style={styles.kpiGrid}>
                <View style={styles.kpiItem}>
                  <Text style={styles.kpiValue}>{harvested.toLocaleString('en-KE')}</Text>
                  <Caption style={styles.kpiLabel}>{sw ? `${unit} zilizovunwa` : `${unit} harvested`}</Caption>
                </View>
                {yieldPerAcre !== null ? (
                  <View style={styles.kpiItem}>
                    <Text style={styles.kpiValue}>{yieldPerAcre.toFixed(1)}</Text>
                    <Caption style={styles.kpiLabel}>{sw ? `${unit}/${areaUnit}` : `${unit}/${areaUnit} yield`}</Caption>
                  </View>
                ) : null}
                {hasSale ? (
                  <View style={styles.kpiItem}>
                    <Text style={styles.kpiValue}>{formatKes(salesValue)}</Text>
                    <Caption style={styles.kpiLabel}>{sw ? 'Thamani ya mauzo' : 'Sales value'}</Caption>
                  </View>
                ) : null}
                <View style={styles.kpiItem}>
                  <Text style={[styles.kpiValue, unsold > 0 ? { color: colors.warning } : {}]}>
                    {unsold.toLocaleString('en-KE')}
                  </Text>
                  <Caption style={styles.kpiLabel}>{sw ? `${unit} zimebaki` : `${unit} remaining`}</Caption>
                </View>
              </View>
              {hasSale && payment === 'received' ? (
                <View style={styles.surplusRow}>
                  <Ionicons name="checkmark-circle" size={15} color={colors.success} />
                  <Text style={styles.surplusText}>
                    {sw
                      ? `${formatKes(salesValue)} imepokelewa mara moja`
                      : `${formatKes(salesValue)} payment confirmed`}
                  </Text>
                </View>
              ) : null}
              <Caption style={styles.kpiNote}>
                {sw
                  ? 'Uzalishaji na mauzo zimehifadhiwa kama matukio tofauti. Faida ya msimu inahitaji rekodi za gharama.'
                  : 'Production and sale events are saved separately. Season surplus requires cost records.'}
              </Caption>
            </Card>
          ) : null}

          {error ? (
            <Text style={styles.errorText} accessibilityRole="alert">{error}</Text>
          ) : null}

          {saved ? (
            <View style={styles.savedRow}>
              <Ionicons name="checkmark-circle" size={18} color={colors.success} />
              <Text style={styles.savedText}>
                {sw ? 'Imehifadhiwa!' : 'Saved!'}
              </Text>
            </View>
          ) : null}

          <View style={styles.saveBtn}>
            <PrimaryButton
              label={
                saving ? (sw ? 'Inahifadhi...' : 'Saving...')
                : saved ? (sw ? 'Imehifadhiwa' : 'Saved')
                : (sw ? 'Hifadhi mavuno' : 'Save harvest')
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
    borderColor: 'rgba(46,53,97,0.15)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
    fontSize: 22, fontWeight: '700',
    color: colors.ink, minWidth: 100,
  },
  inputMain: { flex: 1 },
  inputWithPrefix: { flex: 1 },
  inputPrefix: { fontSize: 15, fontWeight: '600', color: colors.muted, minWidth: 40 },
  inputUnit: { fontSize: 16, fontWeight: '700', color: colors.muted },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(46,53,97,0.1)',
    marginVertical: spacing.md,
  },
  paymentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  paymentChip: {
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderRadius: radius.pill, borderWidth: 1.5,
    borderColor: 'rgba(46,53,97,0.15)', backgroundColor: colors.surface,
  },
  paymentChipActive: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  paymentChipText: { fontSize: 13, fontWeight: '600', color: colors.muted },
  paymentChipTextActive: { color: colors.brand },

  kpiCard: { marginBottom: spacing.md, backgroundColor: '#F4F7EE' },
  kpiTitle: {
    fontSize: 12, fontWeight: '700', color: colors.muted,
    textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: spacing.md,
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  kpiItem: { minWidth: 80 },
  kpiValue: { fontSize: 20, fontWeight: '800', color: colors.ink },
  kpiLabel: { marginTop: 2 },
  surplusRow: {
    flexDirection: 'row', alignItems: 'center',
    gap: spacing.xs, marginTop: spacing.md,
  },
  surplusText: { color: colors.success, fontSize: 13, fontWeight: '700' },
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
