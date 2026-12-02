import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, H2, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { Input } from '@/components/Input';
import { DateField, occurredAtFromField } from '@/components/DateField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useAppData } from '@/context/AppDataContext';
import { FarmerAppService } from '@/application/FarmerAppService';
import { useFormDraft } from '@/hooks/useFormDraft';
import { type DayChoice } from '@/lib/forms/dates';
import { colors, radius, spacing } from '@/constants/theme';

const AREA_UNITS = ['acres', 'hectares'] as const;
type AreaUnit = typeof AREA_UNITS[number];

export default function AddPlanting() {
  const { enterprises, farms, refresh } = useAppData();
  const params = useLocalSearchParams<{ enterpriseId?: string; farmId?: string }>();
  const reqEntId = Array.isArray(params.enterpriseId) ? params.enterpriseId[0] : params.enterpriseId;
  const reqFarmId = Array.isArray(params.farmId) ? params.farmId[0] : params.farmId;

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

  const [draft, setDraft, clearDraft] = useFormDraft(`planting:${enterprise?.id ?? 'new'}`, {
    area: '',
    areaUnit: 'acres' as AreaUnit,
    variety: '',
    day: 'today' as DayChoice,
    customDate: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!enterprise || !farm) return setError('No enterprise is set up yet. Add one first.');
    const area = draft.area.trim() ? Number(draft.area) : null;
    if (area !== null && (!Number.isFinite(area) || area <= 0)) {
      return setError('Enter a valid area greater than zero, or leave it blank.');
    }
    setError(null);
    setSaving(true);
    try {
      await FarmerAppService.submitPlanting({
        enterpriseId: enterprise.id,
        farmId: farm.id,
        area: area ?? null,
        areaUnit: draft.areaUnit,
        variety: draft.variety.trim() || null,
        occurredAt: occurredAtFromField(draft.day ?? 'today', draft.customDate ?? ''),
        note: 'Added by you',
      });
      await clearDraft();
      await refresh();
      Alert.alert('Planting saved', 'Saved on this phone. Will sync when you are online.');
      router.back();
    } catch {
      setError('Could not save this record. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <H2>Record planting</H2>
      <Body style={styles.lead}>A short note is enough. It becomes a confirmed event once a partner verifies it.</Body>

      <Card style={{ marginTop: spacing.xl }}>
        <Caption>Enterprise</Caption>
        <H3 style={{ marginTop: 4 }}>{enterprise?.name ?? 'No enterprise yet'}</H3>
        <Caption style={{ marginTop: spacing.xs }}>
          {enterprise ? `${enterprise.sector} · Added by you until confirmed` : 'Add an enterprise before recording planting.'}
        </Caption>

        {/* Area row */}
        <View style={styles.areaRow}>
          <View style={{ flex: 1 }}>
            <Input
              label="Area planted, optional"
              value={draft.area}
              onChangeText={(area) => setDraft((d) => ({ ...d, area }))}
              keyboardType="decimal-pad"
              placeholder="2"
              hint="Leave blank if you are not sure."
            />
          </View>
          <View style={styles.unitPicker}>
            {AREA_UNITS.map((u) => (
              <Pressable
                key={u}
                onPress={() => setDraft((d) => ({ ...d, areaUnit: u }))}
                style={[styles.unitBtn, draft.areaUnit === u && styles.unitBtnOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: draft.areaUnit === u }}
              >
                <Caption style={[styles.unitBtnText, draft.areaUnit === u && styles.unitBtnTextOn]}>{u}</Caption>
              </Pressable>
            ))}
          </View>
        </View>

        <Input
          label="Variety or seed type, optional"
          value={draft.variety}
          onChangeText={(variety) => setDraft((d) => ({ ...d, variety }))}
          autoCapitalize="words"
          placeholder="e.g. H614D or local seed"
          hint="Leave blank if you do not know."
        />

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
          label={saving ? 'Saving...' : 'Save planting'}
          disabled={saving || !enterprise}
          onPress={save}
        />
      </View>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  lead: { color: colors.muted, marginTop: spacing.sm },
  areaRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  unitPicker: { gap: spacing.xs, paddingBottom: spacing.lg },
  unitBtn: {
    minWidth: 70, minHeight: 36, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  unitBtnOn: { backgroundColor: colors.brandDark, borderColor: colors.brandDark },
  unitBtnText: { color: colors.ink, fontWeight: '700', fontSize: 12 },
  unitBtnTextOn: { color: '#fff' },
  error: { marginTop: spacing.md, color: colors.danger, fontWeight: '700' },
});
