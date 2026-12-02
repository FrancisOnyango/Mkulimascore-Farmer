/**
 * EO anomaly → farmer ground-truth loop (Stage 8)
 *
 * Triggered when satellite detects crop stress. Asks the farmer what they
 * are seeing, then saves an ObservationSubmission linked to the anomaly.
 */
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/Card';
import { PrimaryButton } from '@/components/PrimaryButton';
import { H2, H3, Body, Caption } from '@/components/Typography';
import { FarmerAppService } from '@/application/FarmerAppService';
import { useAppData } from '@/context/AppDataContext';
import { colors, radius, shadow, spacing } from '@/constants/theme';

type Anomaly = 'stress_possible' | 'stress_likely';
type Scope = 'all' | 'most' | 'patches' | 'few' | 'unsure';

const SYMPTOM_SETS: Record<Anomaly, string[]> = {
  stress_possible: [
    'Wilting',
    'Yellow leaves',
    'Drought stress',
    'Poor germination',
    'Discoloration',
    'No visible problem',
  ],
  stress_likely: [
    'Wilting',
    'Yellow leaves',
    'Drought stress',
    'Stunted growth',
    'Pest damage',
    'Mould or rot',
    'Flooding',
    'No visible problem',
  ],
};

const SYMPTOM_SETS_SW: Record<Anomaly, string[]> = {
  stress_possible: [
    'Kunyauka',
    'Majani ya njano',
    'Msongo wa ukame',
    'Kuota vibaya',
    'Mabadiliko ya rangi',
    'Sioni tatizo lolote',
  ],
  stress_likely: [
    'Kunyauka',
    'Majani ya njano',
    'Msongo wa ukame',
    'Ukuaji mbaya',
    'Uharibifu wa wadudu',
    'Ukungu au kuoza',
    'Mafuriko',
    'Sioni tatizo lolote',
  ],
};

const SCOPE_OPTIONS: Array<{ key: Scope; en: string; sw: string }> = [
  { key: 'all',     en: 'All my crop',       sw: 'Mazao yote' },
  { key: 'most',    en: 'More than half',     sw: 'Zaidi ya nusu' },
  { key: 'patches', en: 'Some patches',       sw: 'Baadhi ya maeneo' },
  { key: 'few',     en: 'Just a few plants',  sw: 'Mimea michache tu' },
  { key: 'unsure',  en: 'Not sure',           sw: 'Sijui' },
];

function anomalyLabel(anomaly: Anomaly, sw: boolean): { title: string; body: string } {
  if (anomaly === 'stress_likely') return {
    title: sw ? 'Msongo mkubwa uligunduliwa' : 'Significant stress detected',
    body: sw
      ? 'Setilaiti inagundua mabadiliko makubwa ya mimea kwenye shamba lako. Hii inaweza kuonyesha ukame, wadudu, au magonjwa.'
      : 'Satellite imagery shows significant vegetation changes on your farm. This may indicate drought, pests, or disease.',
  };
  return {
    title: sw ? 'Msongo mdogo uligunduliwa' : 'Early crop stress detected',
    body: sw
      ? 'Uchunguzi wa setilaiti unaonyesha mabadiliko madogo ya rangi kwenye shamba lako. Angalia hali ya mazao kwa karibu.'
      : 'Satellite imagery shows minor spectral changes on your farm. Monitor your crop condition closely.',
  };
}

function formatShortDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });
  } catch {
    return iso;
  }
}

export default function FieldCheckScreen() {
  const params = useLocalSearchParams<{ farmId?: string; cropId?: string; anomaly?: string }>();
  const { farms, enterprises, cropIndicators, settings, refresh } = useAppData();
  const sw = settings.language === 'sw';

  const farmId = Array.isArray(params.farmId) ? params.farmId[0] : params.farmId;
  const cropId = Array.isArray(params.cropId) ? params.cropId[0] : params.cropId;
  const rawAnomaly = Array.isArray(params.anomaly) ? params.anomaly[0] : params.anomaly;
  const anomaly: Anomaly = rawAnomaly === 'stress_likely' ? 'stress_likely' : 'stress_possible';

  const farm = useMemo(
    () => farms.find((f) => f.id === farmId) ?? farms[0],
    [farms, farmId]
  );
  const crop = useMemo(
    () => cropIndicators.find((c) => c.id === cropId) ?? cropIndicators.find((c) => c.farmId === farm?.id),
    [cropIndicators, cropId, farm]
  );
  const enterprise = useMemo(
    () => enterprises.find((e) => e.farmId === farm?.id && !['Dairy', 'Poultry', 'Livestock', 'Beef'].includes(e.sector)),
    [enterprises, farm]
  );

  const symptoms = sw ? SYMPTOM_SETS_SW[anomaly] : SYMPTOM_SETS[anomaly];
  const enSymptoms = SYMPTOM_SETS[anomaly];

  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [scope, setScope] = useState<Scope | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleSymptom(_sym: string, enSym: string) {
    setSelectedSymptoms((prev) => {
      const hasEn = prev.includes(enSym);
      return hasEn ? prev.filter((s) => s !== enSym) : [...prev, enSym];
    });
  }

  const noVisibleProblem = selectedSymptoms.includes('No visible problem');
  const canSave = (selectedSymptoms.length > 0 && (noVisibleProblem || scope !== null));
  const isUrgent = anomaly === 'stress_likely';

  async function handleSave() {
    if (!farm || !canSave) return;
    setSaving(true);
    setError(null);
    try {
      const scopeLabel = SCOPE_OPTIONS.find((o) => o.key === scope)?.en ?? '';
      const note = `EO anomaly: ${anomaly}. Scope: ${scopeLabel}. Farmer ground truth.`;
      await FarmerAppService.submitObservation({
        farmId: farm.id,
        enterpriseId: enterprise?.id ?? null,
        kind: 'crop_problem',
        symptoms: selectedSymptoms,
        occurredAt: new Date().toISOString(),
        note,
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

  const { title: anomalyTitle, body: anomalyBody } = anomalyLabel(anomaly, sw);

  return (
    <AppShell scroll={false}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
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
            <H2>{sw ? 'Angalia shamba lako' : 'Field check'}</H2>
            {farm ? (
              <Caption style={{ marginTop: 2 }}>{farm.name}</Caption>
            ) : null}
          </View>
        </View>

        {/* Anomaly context card */}
        <Card style={[
          styles.anomalyCard,
          isUrgent ? styles.anomalyCardUrgent : styles.anomalyCardCaution,
        ]}>
          <View style={styles.anomalyTop}>
            <View style={[
              styles.anomalyIconWrap,
              { backgroundColor: isUrgent ? colors.dangerSoft : colors.warningSoft },
            ]}>
              <Ionicons
                name={isUrgent ? 'warning' : 'scan-outline'}
                size={22}
                color={isUrgent ? colors.danger : colors.warning}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Caption>{sw ? 'Uchunguzi wa setilaiti' : 'Satellite observation'}</Caption>
              <H3 style={[
                styles.anomalyTitle,
                { color: isUrgent ? colors.danger : colors.warning },
              ]}>
                {anomalyTitle}
              </H3>
            </View>
          </View>
          <Body style={styles.anomalyBody}>{anomalyBody}</Body>
          {farm ? (
            <View style={styles.contextChip}>
              <Ionicons name="leaf-outline" size={13} color={colors.brandDark} />
              <Caption style={styles.contextChipText}>
                {farm.name}{crop?.cropName ? ` · ${crop.cropName}` : ''}
                {crop?.observationDate ? ` · ${formatShortDate(crop.observationDate)}` : ''}
              </Caption>
            </View>
          ) : null}
        </Card>

        {/* Why we ask */}
        <View style={styles.whyRow}>
          <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.brand} style={{ marginTop: 1 }} />
          <Caption style={styles.whyText}>
            {sw
              ? 'Nini unachokiona shambani husaidia kuthibitisha ishara ya setilaiti. Jibu lako linaboresha usahihi kwa wakulima wote.'
              : 'What you see on the ground helps confirm the satellite signal. Your answer improves accuracy for all farmers.'}
          </Caption>
        </View>

        {/* Section 1 — Symptoms */}
        <H3 style={styles.sectionTitle}>
          {sw ? 'Unaona nini shambani?' : 'What are you seeing on your farm?'}
        </H3>
        <Caption style={styles.sectionSub}>
          {sw ? 'Chagua chaguo moja au zaidi' : 'Select one or more'}
        </Caption>
        <View style={styles.chipGrid}>
          {symptoms.map((sym, i) => {
            const enSym = enSymptoms[i] ?? sym;
            const on = selectedSymptoms.includes(enSym);
            return (
              <Pressable
                key={enSym}
                onPress={() => toggleSymptom(sym, enSym)}
                style={[styles.chip, on && styles.chipActive]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={sym}
              >
                {on ? <Ionicons name="checkmark" size={13} color="#fff" /> : null}
                <Caption style={[styles.chipText, on && styles.chipTextActive]}>{sym}</Caption>
              </Pressable>
            );
          })}
        </View>

        {/* Section 2 — Scope */}
        {selectedSymptoms.length > 0 && !noVisibleProblem ? (
          <>
            <H3 style={[styles.sectionTitle, { marginTop: spacing.xl }]}>
              {sw ? 'Tatizo limeenea kiasi gani?' : 'How widespread is it?'}
            </H3>
            <Card style={styles.scopeCard}>
              {SCOPE_OPTIONS.map((opt, idx) => (
                <Pressable
                  key={opt.key}
                  onPress={() => setScope(opt.key)}
                  style={[
                    styles.scopeRow,
                    scope === opt.key && styles.scopeRowActive,
                    idx < SCOPE_OPTIONS.length - 1 && styles.scopeRowBorder,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: scope === opt.key }}
                  accessibilityLabel={sw ? opt.sw : opt.en}
                >
                  <Body style={[styles.scopeText, scope === opt.key && styles.scopeTextActive]}>
                    {sw ? opt.sw : opt.en}
                  </Body>
                  {scope === opt.key ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.brand} />
                  ) : (
                    <View style={styles.scopeCircle} />
                  )}
                </Pressable>
              ))}
            </Card>
          </>
        ) : noVisibleProblem ? (
          <Card style={styles.noIssueCard}>
            <View style={styles.noIssueRow}>
              <Ionicons name="checkmark-circle" size={18} color={colors.success} />
              <Caption style={styles.noIssueText}>
                {sw
                  ? 'Asante. Kuripoti "hakuna tatizo" ni ushahidi muhimu sawa na kuripoti tatizo.'
                  : 'Thank you. Reporting "no visible problem" is valuable ground truth — it helps calibrate the satellite model.'}
              </Caption>
            </View>
          </Card>
        ) : null}

        {/* Error */}
        {error ? (
          <Caption style={styles.errorText} accessibilityRole="alert">{error}</Caption>
        ) : null}

        {/* Saved confirmation */}
        {saved ? (
          <View style={styles.savedRow}>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            <Caption style={styles.savedText}>{sw ? 'Imehifadhiwa!' : 'Saved!'}</Caption>
          </View>
        ) : null}

        {/* Submit */}
        {selectedSymptoms.length > 0 ? (
          <View style={styles.submitWrap}>
            <PrimaryButton
              label={saving
                ? (sw ? 'Inahifadhi...' : 'Saving...')
                : saved
                ? (sw ? 'Imehifadhiwa' : 'Saved')
                : (sw ? 'Wasilisha uchunguzi' : 'Submit observation')}
              onPress={() => { void handleSave(); }}
              disabled={saving || saved || !canSave}
            />
          </View>
        ) : null}

        {/* Provenance */}
        <View style={styles.provenanceRow}>
          <Ionicons name="shield-checkmark-outline" size={13} color={colors.muted} style={{ marginTop: 1 }} />
          <Caption style={styles.provenanceText}>
            {sw
              ? 'Majibu yako yamehifadhiwa kama "mkulima alitoa". Hayataonyeshwa kwa taasisi bila idhini yako.'
              : 'Your answer is saved as "farmer-reported" evidence. It is not shared with institutions without your consent.'}
          </Caption>
        </View>

        {/* Ask Mkulima */}
        <Pressable
          style={styles.askLink}
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm?.id } })}
          accessibilityRole="button"
          accessibilityLabel={sw ? 'Uliza Mkulima' : 'Ask Mkulima for guidance'}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.brand} />
          <Caption style={styles.askLinkText}>
            {sw ? 'Uliza Mkulima kuhusu hili' : 'Ask Mkulima for more guidance'}
          </Caption>
          <Ionicons name="chevron-forward" size={14} color={colors.brand} />
        </Pressable>
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl * 2 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
  },
  backBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },

  anomalyCard: { marginBottom: spacing.md, padding: spacing.lg },
  anomalyCardCaution: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning + '44',
  },
  anomalyCardUrgent: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger + '44',
  },
  anomalyTop: {
    flexDirection: 'row', alignItems: 'flex-start',
    gap: spacing.md, marginBottom: spacing.sm,
  },
  anomalyIconWrap: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  anomalyTitle: { fontSize: 15, fontWeight: '800', marginTop: 2 },
  anomalyBody: { marginBottom: spacing.md },
  contextChip: {
    flexDirection: 'row', alignItems: 'center',
    gap: 5, alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md, paddingVertical: 5,
    borderWidth: 1, borderColor: colors.line,
  },
  contextChipText: { color: colors.brandDark, fontSize: 12, fontWeight: '700' },

  whyRow: {
    flexDirection: 'row', gap: spacing.sm,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.lg, padding: spacing.md,
    marginBottom: spacing.xl,
    borderWidth: 1, borderColor: colors.brand + '22',
  },
  whyText: { flex: 1, color: colors.brandDark, lineHeight: 19 },

  sectionTitle: { marginBottom: spacing.xs },
  sectionSub: { marginBottom: spacing.md },

  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: spacing.md, paddingVertical: 10,
    borderRadius: radius.pill,
    borderWidth: 1.5, borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.brandDark, borderColor: colors.brandDark },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  chipTextActive: { color: '#fff' },

  scopeCard: { padding: 0, overflow: 'hidden' },
  scopeRow: {
    flexDirection: 'row', alignItems: 'center',
    padding: spacing.md, backgroundColor: colors.surface,
  },
  scopeRowActive: { backgroundColor: colors.brandSoft },
  scopeRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  scopeText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  scopeTextActive: { color: colors.brand, fontWeight: '800' },
  scopeCircle: {
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 2, borderColor: colors.line,
  },

  noIssueCard: { backgroundColor: colors.successSoft, borderColor: colors.success + '33' },
  noIssueRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  noIssueText: { flex: 1, color: '#1B5E20', lineHeight: 19 },

  errorText: { color: colors.danger, fontSize: 13, textAlign: 'center', marginVertical: spacing.md },
  savedRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: spacing.xs,
    marginVertical: spacing.sm,
  },
  savedText: { color: colors.success, fontSize: 14, fontWeight: '700' },

  submitWrap: { marginTop: spacing.xl, marginBottom: spacing.sm },

  provenanceRow: {
    flexDirection: 'row', gap: spacing.sm,
    marginTop: spacing.lg,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg, padding: spacing.md,
    borderWidth: 1, borderColor: colors.line,
  },
  provenanceText: { flex: 1, lineHeight: 18 },

  askLink: {
    flexDirection: 'row', alignItems: 'center',
    gap: spacing.sm, marginTop: spacing.lg,
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
  },
  askLinkText: { color: colors.brand, fontWeight: '800', fontSize: 13 },
});
