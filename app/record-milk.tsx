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
import { formatKes } from '@/lib/utils/format';
import { colors, radius, spacing } from '@/constants/theme';
import { randomUUID } from 'expo-crypto';

type PaymentStatus = 'received' | 'pending' | 'unsure';

const PAYMENT_OPTIONS: Array<{ key: PaymentStatus; label: string; labelSw: string }> = [
  { key: 'received', label: 'Yes, received', labelSw: 'Ndiyo, nimepolewa' },
  { key: 'pending',  label: 'No, comes later', labelSw: 'Hapana, bado sijapewa' },
  { key: 'unsure',   label: 'Not sure', labelSw: 'Sijui' },
];

function parseNum(text: string): number {
  const n = parseFloat(text.replace(/,/g, ''));
  return isNaN(n) || n < 0 ? 0 : n;
}

export default function RecordMilk() {
  const params = useLocalSearchParams<{ enterpriseId?: string }>();
  const { enterprises, settings, refresh } = useAppData();
  const sw = settings.language === 'sw';

  const enterpriseId = Array.isArray(params.enterpriseId) ? params.enterpriseId[0] : params.enterpriseId;
  const enterprise = useMemo(() => {
    if (enterpriseId) return enterprises.find((e) => e.id === enterpriseId) ?? null;
    return enterprises.find((e) => e.sector === 'Dairy') ?? null;
  }, [enterprises, enterpriseId]);

  const lactatingCount = useMemo(() => {
    if (!enterprise) return null;
    const attr = enterprise.attributes?.['lactating_count'];
    if (attr) {
      const n = parseInt(attr, 10);
      return isNaN(n) ? null : n;
    }
    // Fall back to summary string "12 cattle - 7 lactating"
    const m = enterprise.summary.match(/(\d+)\s+lactating/i);
    return m ? parseInt(m[1] ?? '0', 10) : null;
  }, [enterprise]);

  const [producedText, setProducedText] = useState('');
  const [soldText, setSoldText] = useState('');
  const [priceText, setPriceText] = useState('');
  const [payment, setPayment] = useState<PaymentStatus>('pending');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const produced = parseNum(producedText);
  const sold = parseNum(soldText);
  const price = parseNum(priceText);

  const effectiveSold = Math.min(sold, produced);
  const unsold = Math.max(0, produced - effectiveSold);
  const salesValue = effectiveSold * price;
  const perCow = lactatingCount && lactatingCount > 0 && produced > 0
    ? produced / lactatingCount
    : null;

  const hasSale = effectiveSold > 0 && price > 0;
  const canSave = produced > 0 && !saving;

  async function handleSave() {
    if (!enterprise || !canSave) return;
    setSaving(true);
    setError(null);
    try {
      const now = new Date().toISOString();
      await FarmerAppService.submitProduction({
        enterpriseId: enterprise.id,
        metric: 'RAW_MILK',
        quantity: produced,
        unit: 'LITRE',
        occurredAt: now,
        note: lactatingCount ? `Lactating cows: ${lactatingCount}` : undefined,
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
          unit: 'LITRE',
          occurredAt: now,
          note: paymentNote,
        });
      }

      await refresh();
      setSaved(true);
      setTimeout(() => router.back(), 1200);
    } catch (e) {
      setError(sw ? 'Hitilafu imetokea. Jaribu tena.' : 'Something went wrong. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  if (!enterprise) {
    return (
      <AppShell>
        <View style={styles.empty}>
          <Ionicons name="alert-circle-outline" size={40} color={colors.muted} />
          <Body style={styles.emptyText}>
            {sw
              ? 'Haukupata biashara ya maziwa. Ongeza biashara ya ng\'ombe kwanza.'
              : 'No dairy enterprise found. Add a dairy enterprise first.'}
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
              <H2>{sw ? 'Rekodi maziwa ya leo' : "Today's milk"}</H2>
              <Caption style={{ marginTop: 2 }}>
                {enterprise.name}{lactatingCount ? ` · ${lactatingCount} ${sw ? 'ng\'ombe wanaokama' : 'milking cows'}` : ''}
              </Caption>
            </View>
          </View>

          {/* Form */}
          <Card style={styles.card}>
            {/* Total produced */}
            <View style={styles.fieldRow}>
              <View style={{ flex: 1 }}>
                <Caption style={styles.fieldLabel}>
                  {sw ? 'Maziwa yaliyokamwa leo (Lita)' : 'Milk produced today (Litres)'}
                </Caption>
              </View>
            </View>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, styles.inputMain]}
                value={producedText}
                onChangeText={setProducedText}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.muted}
                accessibilityLabel={sw ? 'Lita zilizokamwa' : 'Litres produced'}
                returnKeyType="next"
              />
              <Caption style={styles.inputUnit}>L</Caption>
            </View>

            <View style={styles.divider} />

            {/* Sold */}
            <View style={styles.fieldRow}>
              <View style={{ flex: 1 }}>
                <Caption style={styles.fieldLabel}>
                  {sw ? 'Kilichouzwa (Lita)' : 'Sold from today\'s production (Litres)'}
                </Caption>
                <Caption style={{ marginTop: 2 }}>
                  {sw ? 'Acha wazi kama hukukuza leo' : 'Leave blank if nothing sold today'}
                </Caption>
              </View>
            </View>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, styles.inputMain]}
                value={soldText}
                onChangeText={setSoldText}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.muted}
                accessibilityLabel={sw ? 'Lita zilizouz wa' : 'Litres sold'}
                returnKeyType="next"
              />
              <Caption style={styles.inputUnit}>L</Caption>
            </View>

            {/* Price — only shown when sold > 0 */}
            {sold > 0 ? (
              <>
                <View style={styles.divider} />
                <View style={styles.fieldRow}>
                  <Caption style={styles.fieldLabel}>
                    {sw ? 'Bei kwa lita (KSh)' : 'Selling price per litre (KSh)'}
                  </Caption>
                </View>
                <View style={styles.inputRow}>
                  <Caption style={styles.inputPrefix}>KSh</Caption>
                  <TextInput
                    style={[styles.input, styles.inputWithPrefix]}
                    value={priceText}
                    onChangeText={setPriceText}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={colors.muted}
                    accessibilityLabel={sw ? 'Bei kwa lita' : 'Price per litre'}
                    returnKeyType="done"
                  />
                </View>

                {/* Payment status */}
                <View style={styles.divider} />
                <Caption style={styles.fieldLabel}>
                  {sw ? 'Je, umelipwa?' : 'Have you received payment?'}
                </Caption>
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
                      <Caption style={[styles.paymentChipText, payment === opt.key && styles.paymentChipTextActive]}>
                        {sw ? opt.labelSw : opt.label}
                      </Caption>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </Card>

          {/* Live KPI summary */}
          {produced > 0 ? (
            <Card style={styles.kpiCard}>
              <Caption style={styles.kpiTitle}>
                {sw ? 'Muhtasari wa leo' : 'Today\'s summary'}
              </Caption>
              <View style={styles.kpiGrid}>
                {hasSale ? (
                  <View style={styles.kpiItem}>
                    <H2 style={styles.kpiValue}>{formatKes(salesValue)}</H2>
                    <Caption style={styles.kpiLabel}>{sw ? 'Mauzo' : 'Sales value'}</Caption>
                  </View>
                ) : null}
                <View style={styles.kpiItem}>
                  <H2 style={styles.kpiValue}>{unsold.toLocaleString('en-KE')} L</H2>
                  <Caption style={styles.kpiLabel}>{sw ? 'Haikuuzwa' : 'Not sold'}</Caption>
                </View>
                {hasSale && payment === 'received' ? (
                  <View style={styles.kpiItem}>
                    <H2 style={[styles.kpiValue, { color: colors.success }]}>{formatKes(salesValue)}</H2>
                    <Caption style={styles.kpiLabel}>{sw ? 'Pesa iliyopokelewa' : 'Payment received'}</Caption>
                  </View>
                ) : hasSale ? (
                  <View style={styles.kpiItem}>
                    <H2 style={[styles.kpiValue, { color: colors.muted }]}>{formatKes(0)}</H2>
                    <Caption style={styles.kpiLabel}>{sw ? 'Pesa iliyopokelewa' : 'Payment received'}</Caption>
                  </View>
                ) : null}
                {perCow !== null ? (
                  <View style={styles.kpiItem}>
                    <H2 style={styles.kpiValue}>{perCow.toFixed(1)} L</H2>
                    <Caption style={styles.kpiLabel}>{sw ? 'Kwa ng\'ombe' : 'Per cow'}</Caption>
                  </View>
                ) : null}
              </View>
              <Caption style={styles.kpiNote}>
                {sw
                  ? 'Rekodi za uzalishaji na mauzo zimehifadhiwa kama matukio tofauti.'
                  : 'Production and sale records are saved as separate events.'}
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
                : (sw ? 'Hifadhi rekodi' : 'Save record')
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
  scroll: {
    paddingBottom: spacing.xxl * 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.lg,
    marginTop: spacing.sm,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  card: {
    marginBottom: spacing.md,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.xs,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: 'rgba(46,53,97,0.15)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    minWidth: 100,
  },
  inputMain: {
    flex: 1,
  },
  inputWithPrefix: {
    flex: 1,
  },
  inputPrefix: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.muted,
    minWidth: 40,
  },
  inputUnit: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.muted,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(46,53,97,0.1)',
    marginVertical: spacing.md,
  },
  paymentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  paymentChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: 'rgba(46,53,97,0.15)',
    backgroundColor: colors.surface,
  },
  paymentChipActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  paymentChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  paymentChipTextActive: {
    color: colors.brand,
  },
  kpiCard: {
    marginBottom: spacing.md,
    backgroundColor: '#F0F2FD',
  },
  kpiTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: spacing.md,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  kpiItem: {
    minWidth: 80,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.ink,
  },
  kpiLabel: {
    marginTop: 2,
  },
  kpiNote: {
    marginTop: spacing.md,
    fontStyle: 'italic',
  },
  saveBtn: {
    marginTop: spacing.md,
  },
  footNote: {
    textAlign: 'center',
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    fontStyle: 'italic',
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  savedText: {
    color: colors.success,
    fontSize: 14,
    fontWeight: '700',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  emptyText: {
    textAlign: 'center',
    color: colors.muted,
  },
  emptyBack: {
    marginTop: spacing.sm,
  },
  emptyBackText: {
    color: colors.brand,
    fontWeight: '700',
  },
});
