import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Body, Caption, H3 } from '@/components/Typography';
import { colors, radius, spacing } from '@/constants/theme';
import type { ExtractedEvidence } from '@/domain/types';

type Props = {
  evidence: ExtractedEvidence;
  farmId?: string;
  language?: 'en' | 'sw';
  onConfirm: () => Promise<void>;
  onDismiss: () => void;
};

type EvidenceRow = { label: string; value: string };

function formatEvidenceDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

function evidenceRows(e: ExtractedEvidence, sw: boolean): EvidenceRow[] {
  const rows: EvidenceRow[] = [];
  if (e.crop) rows.push({ label: sw ? 'Zao' : 'Crop', value: e.crop });
  if (e.variety) rows.push({ label: sw ? 'Aina' : 'Variety', value: e.variety });
  if (e.symptom) rows.push({ label: sw ? 'Dalili' : 'Symptom', value: e.symptom });
  if (e.pest) rows.push({ label: sw ? 'Wadudu' : 'Pest', value: e.pest });
  if (e.disease) rows.push({ label: sw ? 'Ugonjwa' : 'Disease', value: e.disease });
  if (e.quantity && e.unit) rows.push({ label: sw ? 'Kiasi' : 'Quantity', value: `${e.quantity} ${e.unit}` });
  else if (e.quantity) rows.push({ label: sw ? 'Kiasi' : 'Quantity', value: e.quantity });
  if (e.amount && e.amountCurrency) rows.push({ label: sw ? 'Kiasi (pesa)' : 'Amount', value: `${e.amountCurrency} ${Number(e.amount).toLocaleString()}` });
  else if (e.amount) rows.push({ label: sw ? 'Kiasi (pesa)' : 'Amount', value: e.amount });
  if (e.vendor) rows.push({ label: sw ? 'Mnunuzi' : 'Buyer/Vendor', value: e.vendor });
  if (e.date) rows.push({ label: sw ? 'Tarehe' : 'Date', value: formatEvidenceDate(e.date) });
  if (e.season) rows.push({ label: sw ? 'Msimu' : 'Season', value: e.season });
  if (e.location) rows.push({ label: sw ? 'Mahali' : 'Location', value: e.location });
  return rows;
}

function categoryIcon(cat: ExtractedEvidence['category']): React.ComponentProps<typeof Ionicons>['name'] {
  switch (cat) {
    case 'pest_disease': return 'bug-outline';
    case 'production': return 'bar-chart-outline';
    case 'cost': return 'receipt-outline';
    case 'activity': return 'calendar-outline';
    case 'sale': return 'cash-outline';
    case 'planting': return 'leaf-outline';
    case 'harvest': return 'basket-outline';
    default: return 'document-text-outline';
  }
}

function categoryLabel(cat: ExtractedEvidence['category'], sw: boolean): string {
  switch (cat) {
    case 'pest_disease': return sw ? 'Wadudu / Ugonjwa' : 'Pest / Disease';
    case 'production': return sw ? 'Uzalishaji' : 'Production';
    case 'cost': return sw ? 'Gharama' : 'Cost';
    case 'activity': return sw ? 'Shughuli' : 'Activity';
    case 'sale': return sw ? 'Mauzo' : 'Sale';
    case 'planting': return sw ? 'Kupanda' : 'Planting';
    case 'harvest': return sw ? 'Mavuno' : 'Harvest';
    default: return sw ? 'Uchunguzi' : 'Observation';
  }
}

export function EvidenceConfirmCard({ evidence, language = 'en', onConfirm, onDismiss }: Props) {
  const sw = language === 'sw';
  const [saving, setSaving] = useState(false);
  const rows = evidenceRows(evidence, sw);

  async function handleConfirm() {
    setSaving(true);
    try {
      await onConfirm();
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name={categoryIcon(evidence.category)} size={16} color={colors.brand} />
          <Caption style={styles.catLabel}>{categoryLabel(evidence.category, sw)}</Caption>
          <View style={[styles.confPill, { backgroundColor: evidence.confidence === 'high' ? colors.successSoft : colors.warningSoft }]}>
            <Caption style={{ color: evidence.confidence === 'high' ? colors.success : colors.warning, fontWeight: '800' }}>
              {evidence.confidence === 'high' ? (sw ? 'Uhakika mkubwa' : 'High confidence') : sw ? 'Angalia' : 'Review'}
            </Caption>
          </View>
        </View>
        <Pressable onPress={onDismiss} accessibilityRole="button" style={styles.dismiss}>
          <Ionicons name="close" size={16} color={colors.muted} />
        </Pressable>
      </View>

      <H3 style={styles.title}>{sw ? 'Rekodi ilionekana' : 'Evidence found in conversation'}</H3>
      <Body style={styles.suggestedTitle}>{evidence.suggestedTitle}</Body>

      {rows.length > 0 && (
        <View style={styles.rows}>
          {rows.map((row) => (
            <View key={row.label} style={styles.row}>
              <Caption style={styles.rowLabel}>{row.label}</Caption>
              <Body style={styles.rowValue}>{row.value}</Body>
            </View>
          ))}
        </View>
      )}

      {evidence.suggestedDescription ? (
        <Caption style={styles.desc}>{evidence.suggestedDescription}</Caption>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          onPress={() => void handleConfirm()}
          disabled={saving}
          style={[styles.confirmBtn, saving && styles.disabled]}
          accessibilityRole="button"
        >
          {saving
            ? <ActivityIndicator color="#fff" size="small" />
            : <Caption style={styles.confirmText}>{sw ? 'Hifadhi rekodi hii' : 'Save this record'}</Caption>
          }
        </Pressable>
        <Pressable onPress={onDismiss} style={styles.skipBtn} accessibilityRole="button">
          <Caption style={styles.skipText}>{sw ? 'Sio sasa' : 'Not now'}</Caption>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.brand + '30',
    backgroundColor: colors.brandSoft,
    padding: spacing.md,
    gap: spacing.sm,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  catLabel: { color: colors.brandDark, fontWeight: '800' },
  confPill: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  dismiss: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  title: { fontSize: 13, color: colors.muted },
  suggestedTitle: { fontWeight: '800', color: colors.ink },
  rows: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  rowLabel: { width: 72, color: colors.muted, flexShrink: 0 },
  rowValue: { flex: 1, fontWeight: '700', fontSize: 13 },
  desc: { color: colors.muted, lineHeight: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  confirmBtn: {
    minHeight: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.brandDark,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: { color: '#fff', fontWeight: '800' },
  skipBtn: {
    minHeight: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: { color: colors.muted, fontWeight: '800' },
  disabled: { opacity: 0.5 },
});
