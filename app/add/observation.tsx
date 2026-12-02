import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, H2, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { DateField, occurredAtFromField } from '@/components/DateField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useAppData } from '@/context/AppDataContext';
import { FarmerAppService } from '@/application/FarmerAppService';
import { useFormDraft } from '@/hooks/useFormDraft';
import { type DayChoice } from '@/lib/forms/dates';
import { colors, radius, spacing } from '@/constants/theme';
import type { ObservationSubmission } from '@/domain/types';

type ObsKind = ObservationSubmission['kind'];

const CROP_SYMPTOMS = [
  'Yellow leaves',
  'Wilting',
  'Pest damage',
  'Drought stress',
  'Flooding',
  'Stunted growth',
  'Discoloration',
  'Mould or rot',
  'Other',
];

const LIVESTOCK_SYMPTOMS = [
  'Animal not eating',
  'Unusual behaviour',
  'Milk drop',
  'Wound or injury',
  'Swelling',
  'Diarrhoea',
  'Vaccinated',
  'Dipped / treated',
  'Animal died',
  'Other',
];

export default function AddObservation() {
  const { enterprises, farms, refresh } = useAppData();
  const params = useLocalSearchParams<{ enterpriseId?: string; farmId?: string; kind?: string }>();
  const reqEntId = Array.isArray(params.enterpriseId) ? params.enterpriseId[0] : params.enterpriseId;
  const reqFarmId = Array.isArray(params.farmId) ? params.farmId[0] : params.farmId;
  const rawKind = Array.isArray(params.kind) ? params.kind[0] : params.kind;
  const kind: ObsKind = rawKind === 'livestock' ? 'livestock_event' : 'crop_problem';

  const enterprise = useMemo(() => {
    return enterprises.find((e) => e.id === reqEntId)
      ?? enterprises.find((e) => e.farmId === reqFarmId && e.primary)
      ?? enterprises.find((e) => e.farmId === reqFarmId)
      ?? enterprises.find((e) => e.primary)
      ?? enterprises[0];
  }, [enterprises, reqEntId, reqFarmId]);

  const farm = useMemo(() => {
    return farms.find((f) => f.id === (enterprise?.farmId ?? reqFarmId)) ?? farms[0];
  }, [farms, enterprise, reqFarmId]);

  const symptoms = kind === 'livestock_event' ? LIVESTOCK_SYMPTOMS : CROP_SYMPTOMS;

  const [draft, setDraft, clearDraft] = useFormDraft(`observation:${farm?.id ?? 'new'}:${kind}`, {
    selected: [] as string[],
    day: 'today' as DayChoice,
    customDate: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleSymptom(sym: string) {
    setDraft((d) => ({
      ...d,
      selected: d.selected.includes(sym)
        ? d.selected.filter((s) => s !== sym)
        : [...d.selected, sym],
    }));
  }

  async function save() {
    if (!farm) return setError('No farm is set up. Add a farm first.');
    if (draft.selected.length === 0) return setError('Select at least one observation.');
    setError(null);
    setSaving(true);
    try {
      await FarmerAppService.submitObservation({
        farmId: farm.id,
        enterpriseId: enterprise?.id ?? null,
        kind,
        symptoms: draft.selected,
        occurredAt: occurredAtFromField(draft.day ?? 'today', draft.customDate ?? ''),
        note: 'Added by you',
      });
      await clearDraft();
      await refresh();
      Alert.alert('Observation saved', 'Saved on this phone. Will sync when you are online.');
      router.back();
    } catch {
      setError('Could not save this observation. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const isLivestock = kind === 'livestock_event';

  return (
    <AppShell>
      <H2>{isLivestock ? 'Livestock activity' : 'Crop problem'}</H2>
      <Body style={styles.lead}>
        {isLivestock
          ? 'Record what you observed or did with your animals.'
          : 'Record what you saw on your farm. A short note helps track trends.'}
      </Body>

      <Card style={{ marginTop: spacing.xl }}>
        {enterprise ? (
          <>
            <Caption>Enterprise</Caption>
            <H3 style={{ marginTop: 4 }}>{enterprise.name}</H3>
            <Caption style={{ marginTop: spacing.xs }}>{enterprise.sector}</Caption>
          </>
        ) : farm ? (
          <>
            <Caption>Farm</Caption>
            <H3 style={{ marginTop: 4 }}>{farm.name}</H3>
          </>
        ) : null}

        <Caption style={styles.sectionLabel}>
          {isLivestock ? 'What happened?' : 'What did you see?'}
        </Caption>
        <View style={styles.chips}>
          {symptoms.map((sym) => {
            const on = draft.selected.includes(sym);
            return (
              <Pressable
                key={sym}
                onPress={() => toggleSymptom(sym)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={[styles.chip, on && styles.chipOn]}
              >
                {on ? <Ionicons name="checkmark" size={12} color="#fff" style={{ marginRight: 4 }} /> : null}
                <Caption style={[styles.chipText, on && styles.chipTextOn]}>{sym}</Caption>
              </Pressable>
            );
          })}
        </View>

        <DateField
          choice={draft.day ?? 'today'}
          custom={draft.customDate ?? ''}
          onChoice={(day) => setDraft((d) => ({ ...d, day }))}
          onCustom={(customDate) => setDraft((d) => ({ ...d, customDate }))}
        />

        {error ? <Caption accessibilityRole="alert" style={styles.error}>{error}</Caption> : null}
      </Card>

      <View style={{ marginTop: spacing.xl }}>
        <PrimaryButton
          label={saving ? 'Saving...' : 'Save observation'}
          disabled={saving || !farm || draft.selected.length === 0}
          onPress={save}
        />
      </View>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  lead: { color: colors.muted, marginTop: spacing.sm },
  sectionLabel: { marginTop: spacing.xl, marginBottom: spacing.sm, color: colors.ink, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row', alignItems: 'center',
    minHeight: 40, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  chipOn: { backgroundColor: colors.brandDark, borderColor: colors.brandDark },
  chipText: { color: colors.ink, fontWeight: '700', fontSize: 13 },
  chipTextOn: { color: '#fff' },
  error: { marginTop: spacing.md, color: colors.danger, fontWeight: '700' },
});
