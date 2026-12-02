import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { FarmerAppService, type FarmVisitReason, type FarmVisitTimePreference } from '@/application/FarmerAppService';
import { useAppData } from '@/context/AppDataContext';
import { colors, radius, shadow, spacing } from '@/constants/theme';

type Step = 'form' | 'confirmed';

const REASONS: Array<{
  key: FarmVisitReason;
  label: string;
  labelSw: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
}> = [
  { key: 'confirm_info', label: 'Confirm my farm information', labelSw: 'Thibitisha maelezo ya shamba', icon: 'checkmark-circle-outline' },
  { key: 'help_mapping', label: 'Help mapping my farm', labelSw: 'Nisaidie kupanga ramani ya shamba', icon: 'map-outline' },
  { key: 'correct_info', label: 'Correct existing information', labelSw: 'Sahihisha maelezo yaliyopo', icon: 'create-outline' },
];

const TIME_PREFS: Array<{
  key: FarmVisitTimePreference;
  label: string;
  labelSw: string;
}> = [
  { key: 'morning',   label: 'Morning',   labelSw: 'Asubuhi' },
  { key: 'afternoon', label: 'Afternoon', labelSw: 'Mchana' },
  { key: 'any',       label: 'Any time',  labelSw: 'Wakati wowote' },
];

function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function formatDisplay(date: Date, sw: boolean): string {
  return date.toLocaleDateString(sw ? 'sw-KE' : 'en-KE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function toIsoDate(date: Date): string {
  return date.toISOString().split('T')[0] ?? date.toISOString().substring(0, 10);
}

export default function RequestVisitScreen() {
  const { farmId } = useLocalSearchParams<{ farmId?: string }>();
  const { farms, settings, refresh } = useAppData();
  const sw = settings.language === 'sw';

  const farm = useMemo(() => {
    if (farmId) return farms.find((f) => f.id === farmId) ?? farms[0];
    return farms[0];
  }, [farms, farmId]);

  // Min date = tomorrow
  const tomorrow = addDays(new Date(), 1);
  const [selectedReason, setSelectedReason] = useState<FarmVisitReason>('confirm_info');
  const [selectedDate, setSelectedDate] = useState<Date>(addDays(new Date(), 7));
  const [timePreference, setTimePreference] = useState<FarmVisitTimePreference>('morning');

  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<Step>('form');
  const [error, setError] = useState<string | null>(null);

  const minDate = tomorrow;
  const maxDate = addDays(new Date(), 60);

  function shiftDate(n: number) {
    const next = addDays(selectedDate, n);
    if (next < minDate || next > maxDate) return;
    setSelectedDate(next);
  }

  async function handleSubmit() {
    if (!farm) return;
    setSubmitting(true);
    setError(null);
    try {
      await FarmerAppService.requestFarmVisit(
        farm.id,
        selectedReason,
        toIsoDate(selectedDate),
        timePreference
      );
      await refresh();
      setStep('confirmed');
    } catch {
      setError(sw ? 'Hitilafu imetokea. Jaribu tena.' : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!farm) {
    return (
      <View style={styles.root}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button">
            <Ionicons name="chevron-back" size={22} color={colors.brandDark} />
          </Pressable>
          <Text style={styles.topBarTitle}>{sw ? 'Omba ziara ya shamba' : 'Request a farm visit'}</Text>
          <View style={{ width: 44 }} />
        </View>
        <View style={styles.empty}>
          <Text style={styles.emptyText}>
            {sw ? 'Hakuna shamba lililochaguliwa.' : 'No farm found. Add a farm first.'}
          </Text>
        </View>
      </View>
    );
  }

  if (step === 'confirmed') {
    const reasonObj = REASONS.find((r) => r.key === selectedReason);
    const timeObj = TIME_PREFS.find((t) => t.key === timePreference);
    return (
      <View style={styles.root}>
        <View style={styles.topBar}>
          <View style={{ width: 44 }} />
          <Text style={styles.topBarTitle}>{sw ? 'Omba ziara ya shamba' : 'Request a farm visit'}</Text>
          <View style={{ width: 44 }} />
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark-circle" size={56} color={colors.success} />
          </View>
          <Text style={styles.successTitle}>
            {sw ? 'Ombi limewasilishwa' : 'Visit request sent'}
          </Text>
          <Text style={styles.successBody}>
            {sw
              ? 'Kituo cha Uthibitisho kitaangalia upatikanaji wa afisa kabla ya kuthibitisha ziara. Tutakujulisha ukweli.'
              : 'The Verification Centre checks officer availability before confirming a visit. We will let you know.'}
          </Text>

          <View style={styles.confirmCard}>
            <View style={styles.confirmRow}>
              <Ionicons name="location-outline" size={16} color={colors.muted} />
              <Text style={styles.confirmLabel}>{sw ? 'Shamba' : 'Farm'}</Text>
              <Text style={styles.confirmValue}>{farm.name}</Text>
            </View>
            <View style={[styles.confirmRow, styles.confirmBorder]}>
              <Ionicons name="help-circle-outline" size={16} color={colors.muted} />
              <Text style={styles.confirmLabel}>{sw ? 'Sababu' : 'Reason'}</Text>
              <Text style={styles.confirmValue}>{reasonObj ? (sw ? reasonObj.labelSw : reasonObj.label) : ''}</Text>
            </View>
            <View style={[styles.confirmRow, styles.confirmBorder]}>
              <Ionicons name="calendar-outline" size={16} color={colors.muted} />
              <Text style={styles.confirmLabel}>{sw ? 'Tarehe' : 'Preferred date'}</Text>
              <Text style={styles.confirmValue}>{formatDisplay(selectedDate, sw)}</Text>
            </View>
            <View style={[styles.confirmRow, styles.confirmBorder]}>
              <Ionicons name="time-outline" size={16} color={colors.muted} />
              <Text style={styles.confirmLabel}>{sw ? 'Wakati' : 'Time'}</Text>
              <Text style={styles.confirmValue}>{timeObj ? (sw ? timeObj.labelSw : timeObj.label) : ''}</Text>
            </View>
          </View>

          <Pressable style={styles.doneBtn} onPress={() => router.back()} accessibilityRole="button">
            <Text style={styles.doneBtnText}>{sw ? 'Rudi' : 'Done'}</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel={sw ? 'Rudi' : 'Go back'}>
          <Ionicons name="chevron-back" size={22} color={colors.brandDark} />
        </Pressable>
        <Text style={styles.topBarTitle}>{sw ? 'Omba ziara ya shamba' : 'Request a farm visit'}</Text>
        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Farm chip */}
          <View style={styles.farmChip}>
            <Ionicons name="leaf-outline" size={15} color={colors.brandDark} />
            <Text style={styles.farmChipText}>{farm.name}</Text>
            {farm.location ? <Text style={styles.farmChipSub}>· {farm.location}</Text> : null}
          </View>

          {/* Reason */}
          <Text style={styles.sectionTitle}>
            {sw ? 'Sababu ya ziara' : 'Reason for visit'}
          </Text>
          <View style={styles.reasonList}>
            {REASONS.map((r) => (
              <Pressable
                key={r.key}
                style={[styles.reasonRow, selectedReason === r.key && styles.reasonRowActive]}
                onPress={() => setSelectedReason(r.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selectedReason === r.key }}
                accessibilityLabel={sw ? r.labelSw : r.label}
              >
                <View style={[styles.reasonIconWrap, selectedReason === r.key && styles.reasonIconActive]}>
                  <Ionicons name={r.icon} size={18} color={selectedReason === r.key ? colors.brand : colors.muted} />
                </View>
                <Text style={[styles.reasonLabel, selectedReason === r.key && styles.reasonLabelActive]}>
                  {sw ? r.labelSw : r.label}
                </Text>
                {selectedReason === r.key ? (
                  <Ionicons name="checkmark-circle" size={20} color={colors.brand} />
                ) : (
                  <View style={styles.radioCircle} />
                )}
              </Pressable>
            ))}
          </View>

          {/* Date */}
          <Text style={styles.sectionTitle}>
            {sw ? 'Tarehe unayopendelea' : 'Preferred date'}
          </Text>
          <View style={styles.datePicker}>
            <Pressable
              style={[styles.dateArrow, selectedDate <= minDate && styles.dateArrowDisabled]}
              onPress={() => shiftDate(-1)}
              disabled={selectedDate <= minDate}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Siku iliyopita' : 'Previous day'}
            >
              <Ionicons name="chevron-back" size={22} color={selectedDate <= minDate ? colors.line : colors.brandDark} />
            </Pressable>
            <View style={styles.dateDisplay}>
              <Text style={styles.dateText}>{formatDisplay(selectedDate, sw)}</Text>
            </View>
            <Pressable
              style={[styles.dateArrow, selectedDate >= maxDate && styles.dateArrowDisabled]}
              onPress={() => shiftDate(1)}
              disabled={selectedDate >= maxDate}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Siku inayofuata' : 'Next day'}
            >
              <Ionicons name="chevron-forward" size={22} color={selectedDate >= maxDate ? colors.line : colors.brandDark} />
            </Pressable>
          </View>

          {/* Time preference */}
          <Text style={styles.sectionTitle}>
            {sw ? 'Wakati unaofaa' : 'Preferred time'}
          </Text>
          <View style={styles.chipRow}>
            {TIME_PREFS.map((t) => (
              <Pressable
                key={t.key}
                style={[styles.chip, timePreference === t.key && styles.chipActive]}
                onPress={() => setTimePreference(t.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: timePreference === t.key }}
                accessibilityLabel={sw ? t.labelSw : t.label}
              >
                <Text style={[styles.chipText, timePreference === t.key && styles.chipTextActive]}>
                  {sw ? t.labelSw : t.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Info note */}
          <View style={styles.infoRow}>
            <Ionicons name="information-circle-outline" size={15} color={colors.muted} style={{ marginTop: 1 }} />
            <Text style={styles.infoText}>
              {sw
                ? 'Kituo cha Uthibitisho kitaangalia upatikanaji wa afisa kabla ya kuthibitisha tarehe yoyote ya ziara.'
                : 'The Verification Centre checks officer availability before confirming any visit date.'}
            </Text>
          </View>

          {error ? (
            <Text style={styles.errorText} accessibilityRole="alert">{error}</Text>
          ) : null}

          <Pressable
            style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
            onPress={() => { void handleSubmit(); }}
            disabled={submitting}
            accessibilityRole="button"
            accessibilityLabel={sw ? 'Wasilisha ombi' : 'Send request'}
          >
            <Text style={styles.submitBtnText}>
              {submitting
                ? (sw ? 'Inawasilisha...' : 'Sending...')
                : (sw ? 'Wasilisha ombi' : 'Send request')}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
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

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyText: { color: colors.muted, textAlign: 'center', fontSize: 15 },

  farmChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignSelf: 'flex-start',
    marginBottom: spacing.xl,
  },
  farmChipText: { color: colors.brandDark, fontSize: 14, fontWeight: '700' },
  farmChipSub: { color: colors.muted, fontSize: 13 },

  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.md,
    marginTop: spacing.lg,
  },

  reasonList: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
    ...shadow.card,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  reasonRowActive: {
    backgroundColor: colors.brandSoft,
    borderBottomColor: colors.line,
  },
  reasonIconWrap: {
    width: 36, height: 36, borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  reasonIconActive: {
    backgroundColor: '#fff',
  },
  reasonLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  reasonLabelActive: {
    color: colors.brand,
    fontWeight: '800',
  },
  radioCircle: {
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 2, borderColor: colors.line,
  },

  datePicker: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
    ...shadow.card,
  },
  dateArrow: {
    padding: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 52,
  },
  dateArrowDisabled: { opacity: 0.3 },
  dateDisplay: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  dateText: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },

  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.muted,
  },
  chipTextActive: {
    color: colors.brand,
    fontWeight: '800',
  },

  infoRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xl,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  infoText: { color: colors.muted, fontSize: 12, lineHeight: 18, flex: 1 },

  errorText: {
    color: colors.danger,
    fontSize: 13,
    textAlign: 'center',
    marginTop: spacing.md,
  },

  submitBtn: {
    marginTop: spacing.xl,
    backgroundColor: colors.brand,
    borderRadius: radius.pill,
    paddingVertical: 16,
    alignItems: 'center',
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },

  // Confirmation
  successIcon: { alignItems: 'center', marginBottom: spacing.lg, marginTop: spacing.xl },
  successTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  successBody: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  confirmCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: spacing.xl,
    overflow: 'hidden',
    ...shadow.card,
  },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
  },
  confirmBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  confirmLabel: { color: colors.muted, fontSize: 13, fontWeight: '600', minWidth: 90 },
  confirmValue: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '700' },
  doneBtn: {
    backgroundColor: colors.brandDark,
    borderRadius: radius.pill,
    paddingVertical: 16,
    alignItems: 'center',
  },
  doneBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
});
