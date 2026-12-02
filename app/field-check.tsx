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
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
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
  const enSymptoms = SYMPTOM_SETS[anomaly]; // always save English values

  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [scope, setScope] = useState<Scope | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleSymptom(sym: string, enSym: string) {
    setSelectedSymptoms((prev) => {
      const hasEn = prev.includes(enSym);
      return hasEn ? prev.filter((s) => s !== enSym) : [...prev, enSym];
    });
  }

  function isSelected(enSym: string) {
    return selectedSymptoms.includes(enSym);
  }

  const canSave = selectedSymptoms.length > 0 && scope !== null;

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
  const isUrgent = anomaly === 'stress_likely';

  return (
    <View style={styles.root}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel={sw ? 'Rudi' : 'Back'}>
          <Ionicons name="chevron-back" size={22} color={colors.brandDark} />
        </Pressable>
        <Text style={styles.topBarTitle}>
          {sw ? 'Angalia shamba lako' : 'Field check'}
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Anomaly context card */}
        <View style={[styles.anomalyCard, isUrgent && styles.anomalyCardUrgent]}>
          <View style={styles.anomalyTop}>
            <View style={[styles.anomalyIconWrap, { backgroundColor: isUrgent ? '#FFF1EE' : '#FEF8EC' }]}>
              <Ionicons
                name={isUrgent ? 'warning' : 'scan-outline'}
                size={22}
                color={isUrgent ? colors.danger : colors.warning}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.anomalyBadge}>
                {sw ? 'Uchunguzi wa setilaiti' : 'Satellite observation'}
              </Text>
              <Text style={[styles.anomalyTitle, isUrgent && { color: colors.danger }]}>
                {anomalyTitle}
              </Text>
            </View>
          </View>
          <Text style={styles.anomalyBody}>{anomalyBody}</Text>
          {farm ? (
            <View style={styles.contextChip}>
              <Ionicons name="leaf-outline" size={13} color={colors.brandDark} />
              <Text style={styles.contextChipText}>
                {farm.name}{crop?.cropName ? ` · ${crop.cropName}` : ''}
                {crop?.observationDate ? ` · ${formatShortDate(crop.observationDate)}` : ''}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Why we ask */}
        <View style={styles.whyRow}>
          <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.brand} style={{ marginTop: 1 }} />
          <Text style={styles.whyText}>
            {sw
              ? 'Nini unachokiona shambani husaidia kuthibitisha ishara ya setilaiti. Jibu lako linaboresha usahihi kwa wakulima wote.'
              : 'What you see on the ground helps confirm the satellite signal. Your answer improves accuracy for all farmers.'}
          </Text>
        </View>

        {/* Section 1 — Symptoms */}
        <Text style={styles.sectionTitle}>
          {sw ? 'Unaona nini shambani?' : 'What are you seeing on your farm?'}
        </Text>
        <Text style={styles.sectionSub}>
          {sw ? 'Chagua chaguo moja au zaidi' : 'Select one or more'}
        </Text>
        <View style={styles.chipGrid}>
          {symptoms.map((sym, i) => {
            const enSym = enSymptoms[i] ?? sym;
            const on = isSelected(enSym);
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
                <Text style={[styles.chipText, on && styles.chipTextActive]}>{sym}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Section 2 — Scope (shown after at least one symptom selected) */}
        {selectedSymptoms.length > 0 && !selectedSymptoms.includes('No visible problem') ? (
          <>
            <Text style={[styles.sectionTitle, { marginTop: spacing.xl }]}>
              {sw ? 'Tatizo limeenea kiasi gani?' : 'How widespread is it?'}
            </Text>
            <View style={styles.scopeList}>
              {SCOPE_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.key}
                  onPress={() => setScope(opt.key)}
                  style={[styles.scopeRow, scope === opt.key && styles.scopeRowActive]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: scope === opt.key }}
                  accessibilityLabel={sw ? opt.sw : opt.en}
                >
                  <Text style={[styles.scopeText, scope === opt.key && styles.scopeTextActive]}>
                    {sw ? opt.sw : opt.en}
                  </Text>
                  {scope === opt.key ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.brand} />
                  ) : (
                    <View style={styles.scopeCircle} />
                  )}
                </Pressable>
              ))}
            </View>
          </>
        ) : selectedSymptoms.includes('No visible problem') ? (
          <View style={styles.noIssueNote}>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            <Text style={styles.noIssueText}>
              {sw
                ? 'Asante. Kuripoti "hakuna tatizo" ni ushahidi muhimu sawa na kuripoti tatizo.'
                : 'Thank you. Reporting "no visible problem" is valuable ground truth — it helps calibrate the satellite model.'}
            </Text>
          </View>
        ) : null}

        {error ? (
          <Text style={styles.errorText} accessibilityRole="alert">{error}</Text>
        ) : null}

        {saved ? (
          <View style={styles.savedRow}>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            <Text style={styles.savedText}>{sw ? 'Imehifadhiwa!' : 'Saved!'}</Text>
          </View>
        ) : null}

        {/* Save button */}
        {(selectedSymptoms.length > 0) ? (
          <Pressable
            style={[
              styles.saveBtn,
              (!canSave && !selectedSymptoms.includes('No visible problem')) && styles.saveBtnDisabled,
              saving && styles.saveBtnDisabled,
            ]}
            onPress={() => { void handleSave(); }}
            disabled={saving || saved || (!canSave && !selectedSymptoms.includes('No visible problem'))}
            accessibilityRole="button"
            accessibilityLabel={sw ? 'Wasilisha' : 'Submit observation'}
          >
            <Text style={styles.saveBtnText}>
              {saving
                ? (sw ? 'Inahifadhi...' : 'Saving...')
                : saved
                ? (sw ? 'Imehifadhiwa' : 'Saved')
                : (sw ? 'Wasilisha uchunguzi' : 'Submit observation')}
            </Text>
          </Pressable>
        ) : null}

        {/* Provenance note */}
        <View style={styles.provenanceRow}>
          <Ionicons name="shield-checkmark-outline" size={13} color={colors.muted} style={{ marginTop: 1 }} />
          <Text style={styles.provenanceText}>
            {sw
              ? 'Majibu yako yamehifadhiwa kama "mkulima alitoa". Hayataonyeshwa kwa taasisi bila idhini yako.'
              : 'Your answer is saved as "farmer-reported" evidence. It is not shared with institutions without your consent.'}
          </Text>
        </View>

        {/* Ask Mkulima for more help */}
        <Pressable
          style={styles.askLink}
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm?.id } })}
          accessibilityRole="button"
        >
          <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.brand} />
          <Text style={styles.askLinkText}>
            {sw ? 'Uliza Mkulima kuhusu hili' : 'Ask Mkulima for more guidance'}
          </Text>
          <Ionicons name="arrow-forward" size={14} color={colors.brand} />
        </Pressable>

      </ScrollView>
    </View>
  );
}

function formatShortDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });
  } catch {
    return iso;
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },

  topBar: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg, paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    backgroundColor: colors.surface,
  },
  backBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  topBarTitle: {
    flex: 1, textAlign: 'center',
    color: colors.ink, fontSize: 16, fontWeight: '800',
  },

  scroll: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 3 },

  anomalyCard: {
    backgroundColor: '#FEF8EC',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.warning + '44',
    padding: spacing.lg,
    marginBottom: spacing.lg,
    ...shadow.card,
  },
  anomalyCardUrgent: {
    backgroundColor: '#FFF1EE',
    borderColor: colors.danger + '44',
  },
  anomalyTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: spacing.sm },
  anomalyIconWrap: {
    width: 44, height: 44, borderRadius: radius.lg,
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  anomalyBadge: { fontSize: 11, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  anomalyTitle: { fontSize: 15, fontWeight: '800', color: colors.warning, marginTop: 2 },
  anomalyBody: { fontSize: 14, lineHeight: 21, color: colors.text, marginBottom: spacing.md },
  contextChip: {
    flexDirection: 'row', alignItems: 'center',
    gap: 5, alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md, paddingVertical: 5,
    borderWidth: 1, borderColor: colors.line,
  },
  contextChipText: { color: colors.brandDark, fontSize: 12, fontWeight: '700' },

  whyRow: {
    flexDirection: 'row', gap: spacing.sm,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.lg, padding: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.brand + '22',
  },
  whyText: { flex: 1, fontSize: 13, color: colors.brandDark, lineHeight: 19 },

  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, marginBottom: spacing.xs },
  sectionSub: { fontSize: 13, color: colors.muted, marginBottom: spacing.md },

  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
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

  scopeList: {
    borderRadius: radius.xl, borderWidth: 1,
    borderColor: colors.line, overflow: 'hidden',
    ...shadow.card,
  },
  scopeRow: {
    flexDirection: 'row', alignItems: 'center',
    padding: spacing.md, backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  scopeRowActive: { backgroundColor: colors.brandSoft },
  scopeText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  scopeTextActive: { color: colors.brand, fontWeight: '800' },
  scopeCircle: {
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 2, borderColor: colors.line,
  },

  noIssueNote: {
    flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start',
    backgroundColor: '#E5F3EB',
    borderRadius: radius.lg, padding: spacing.md,
    marginTop: spacing.lg,
    borderWidth: 1, borderColor: colors.success + '33',
  },
  noIssueText: { flex: 1, fontSize: 13, color: '#1B5E20', lineHeight: 19 },

  errorText: { color: colors.danger, fontSize: 13, textAlign: 'center', marginTop: spacing.md },
  savedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, marginVertical: spacing.sm },
  savedText: { color: colors.success, fontSize: 14, fontWeight: '700' },

  saveBtn: {
    marginTop: spacing.xl,
    backgroundColor: colors.brand,
    borderRadius: radius.pill,
    paddingVertical: 16,
    alignItems: 'center',
  },
  saveBtnDisabled: { opacity: 0.4 },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  provenanceRow: {
    flexDirection: 'row', gap: spacing.sm,
    marginTop: spacing.xl, backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg, padding: spacing.md,
    borderWidth: 1, borderColor: colors.line,
  },
  provenanceText: { flex: 1, fontSize: 12, color: colors.muted, lineHeight: 18 },

  askLink: {
    flexDirection: 'row', alignItems: 'center',
    gap: spacing.sm, marginTop: spacing.lg,
    alignSelf: 'flex-start',
  },
  askLinkText: { color: colors.brand, fontWeight: '800', fontSize: 13 },
});
