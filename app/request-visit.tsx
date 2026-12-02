import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { FarmerAppService, type FarmVisitReason, type FarmVisitTimePreference } from '@/application/FarmerAppService';
import { useAppData } from '@/context/AppDataContext';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { StatusPill } from '@/components/StatusPill';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { colors, radius, shadow, spacing } from '@/constants/theme';

type Step = 'form' | 'confirmed';

const REASONS: Array<{
  key: FarmVisitReason;
  label: string;
  labelSw: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  detail: string;
  detailSw: string;
}> = [
  {
    key: 'confirm_info',
    label: 'Confirm my farm information',
    labelSw: 'Thibitisha maelezo ya shamba',
    icon: 'checkmark-circle-outline',
    detail: 'An officer visits to verify what you have recorded',
    detailSw: 'Afisa anakuja kuthibitisha ulichoandika',
  },
  {
    key: 'help_mapping',
    label: 'Help mapping my farm',
    labelSw: 'Nisaidie kupanga ramani ya shamba',
    icon: 'map-outline',
    detail: 'Get GPS boundary and area measurements done on-site',
    detailSw: 'Pima mipaka na ukubwa wa shamba kwa GPS',
  },
  {
    key: 'correct_info',
    label: 'Correct existing information',
    labelSw: 'Sahihisha maelezo yaliyopo',
    icon: 'create-outline',
    detail: 'Fix incorrect details already on your profile',
    detailSw: 'Rekebisha maelezo yasiyo sahihi kwenye wasifu wako',
  },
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
    weekday: 'long',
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

  const tomorrow = addDays(new Date(), 1);
  const minDate = tomorrow;
  const maxDate = addDays(new Date(), 60);

  const [selectedReason, setSelectedReason] = useState<FarmVisitReason>('confirm_info');
  const [selectedDate, setSelectedDate] = useState<Date>(addDays(new Date(), 7));
  const [timePreference, setTimePreference] = useState<FarmVisitTimePreference>('morning');
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<Step>('form');
  const [error, setError] = useState<string | null>(null);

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
      await FarmerAppService.requestFarmVisit(farm.id, selectedReason, toIsoDate(selectedDate), timePreference);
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
      <AppShell>
        <EmptyState
          title={sw ? 'Hakuna shamba' : 'No farm found'}
          body={sw ? 'Ongeza shamba kwanza kabla ya kuomba ziara.' : 'Add a farm first before requesting a visit.'}
          action={sw ? 'Nenda Mashambani' : 'Go to Farms'}
          onAction={() => router.push('/(tabs)/farm')}
        />
      </AppShell>
    );
  }

  if (step === 'confirmed') {
    const reasonObj = REASONS.find((r) => r.key === selectedReason);
    const timeObj   = TIME_PREFS.find((t) => t.key === timePreference);
    return (
      <AppShell>
        <View style={styles.successTop}>
          <View style={styles.successIconWrap}>
            <Ionicons name="checkmark-circle" size={48} color={colors.success} />
          </View>
          <H2 style={styles.successTitle}>
            {sw ? 'Ombi limewasilishwa' : 'Visit request sent'}
          </H2>
          <Body style={styles.successBody}>
            {sw
              ? 'Kituo cha Uthibitisho kitaangalia upatikanaji wa afisa kabla ya kuthibitisha ziara.'
              : 'The Verification Centre checks officer availability before confirming a visit. We will let you know.'}
          </Body>
        </View>

        <Card style={{ marginTop: spacing.xl }}>
          <H3 style={{ marginBottom: spacing.md }}>{sw ? 'Muhtasari' : 'Request summary'}</H3>
          <ConfirmRow icon="location-outline" label={sw ? 'Shamba' : 'Farm'} value={farm.name} />
          <ConfirmRow icon="help-circle-outline" label={sw ? 'Sababu' : 'Reason'} value={reasonObj ? (sw ? reasonObj.labelSw : reasonObj.label) : ''} />
          <ConfirmRow icon="calendar-outline" label={sw ? 'Tarehe' : 'Preferred date'} value={formatDisplay(selectedDate, sw)} />
          <ConfirmRow icon="time-outline" label={sw ? 'Wakati' : 'Time'} value={timeObj ? (sw ? timeObj.labelSw : timeObj.label) : ''} last />
        </Card>

        <View style={{ marginTop: spacing.xl }}>
          <PrimaryButton label={sw ? 'Rudi' : 'Done'} onPress={() => router.back()} />
        </View>
      </AppShell>
    );
  }

  return (
    <AppShell scroll={false}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <Eyebrow>{sw ? 'MkulimaCollect' : 'MkulimaCollect'}</Eyebrow>
          <H2 style={{ marginTop: spacing.sm }}>
            {sw ? 'Omba ziara ya shamba' : 'Request a farm visit'}
          </H2>
          <Body style={styles.lead}>
            {sw
              ? 'Afisa wa uthibitisho atakuja shambani kwako kufanya kazi unayoihitaji.'
              : 'A verification officer will come to your farm to do the work you need.'}
          </Body>

          {/* Farm context chip */}
          <View style={styles.farmChip}>
            <Ionicons name="leaf-outline" size={14} color={colors.brandDark} />
            <Caption style={styles.farmChipText}>{farm.name}</Caption>
            {farm.location ? <Caption style={styles.farmChipSub}>· {farm.location}</Caption> : null}
          </View>

          {/* ── Reason ───────────────────────────────────────────────── */}
          <Caption style={styles.sectionLabel}>
            {sw ? 'Sababu ya ziara' : 'Reason for visit'}
          </Caption>
          <Card style={styles.reasonCard}>
            {REASONS.map((r, index) => (
              <Pressable
                key={r.key}
                style={[
                  styles.reasonRow,
                  index < REASONS.length - 1 && styles.reasonBorder,
                  selectedReason === r.key && styles.reasonRowActive,
                ]}
                onPress={() => setSelectedReason(r.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selectedReason === r.key }}
              >
                <View style={[styles.reasonIconWrap, selectedReason === r.key && styles.reasonIconActive]}>
                  <Ionicons name={r.icon} size={18} color={selectedReason === r.key ? colors.brand : colors.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Body style={[styles.reasonLabel, selectedReason === r.key && styles.reasonLabelActive]}>
                    {sw ? r.labelSw : r.label}
                  </Body>
                  <Caption style={{ color: selectedReason === r.key ? colors.brand : colors.muted }}>
                    {sw ? r.detailSw : r.detail}
                  </Caption>
                </View>
                {selectedReason === r.key
                  ? <Ionicons name="checkmark-circle" size={20} color={colors.brand} />
                  : <View style={styles.radioCircle} />}
              </Pressable>
            ))}
          </Card>

          {/* ── Date ─────────────────────────────────────────────────── */}
          <Caption style={styles.sectionLabel}>
            {sw ? 'Tarehe unayopendelea' : 'Preferred date'}
          </Caption>
          <Card style={styles.dateCard}>
            <Pressable
              style={[styles.dateArrow, selectedDate <= minDate && styles.dateArrowDisabled]}
              onPress={() => shiftDate(-1)}
              disabled={selectedDate <= minDate}
              accessibilityRole="button"
            >
              <Ionicons name="chevron-back" size={22} color={selectedDate <= minDate ? colors.line : colors.brandDark} />
            </Pressable>
            <View style={styles.dateDisplay}>
              <Body style={styles.dateText}>{formatDisplay(selectedDate, sw)}</Body>
            </View>
            <Pressable
              style={[styles.dateArrow, selectedDate >= maxDate && styles.dateArrowDisabled]}
              onPress={() => shiftDate(1)}
              disabled={selectedDate >= maxDate}
              accessibilityRole="button"
            >
              <Ionicons name="chevron-forward" size={22} color={selectedDate >= maxDate ? colors.line : colors.brandDark} />
            </Pressable>
          </Card>
          <Caption style={styles.dateHint}>
            {sw ? 'Chagua siku 1–60 zinazokuja' : 'Choose any day 1–60 days from today'}
          </Caption>

          {/* ── Time preference ──────────────────────────────────────── */}
          <Caption style={styles.sectionLabel}>
            {sw ? 'Wakati unaofaa' : 'Preferred time of day'}
          </Caption>
          <View style={styles.chipRow}>
            {TIME_PREFS.map((t) => (
              <Pressable
                key={t.key}
                style={[styles.chip, timePreference === t.key && styles.chipActive]}
                onPress={() => setTimePreference(t.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: timePreference === t.key }}
              >
                <Body style={[styles.chipText, timePreference === t.key && styles.chipTextActive]}>
                  {sw ? t.labelSw : t.label}
                </Body>
              </Pressable>
            ))}
          </View>

          {/* ── Info note ────────────────────────────────────────────── */}
          <Card style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Ionicons name="information-circle-outline" size={16} color={colors.muted} style={{ marginTop: 1 }} />
              <Caption style={styles.infoText}>
                {sw
                  ? 'Kituo cha Uthibitisho kitaangalia upatikanaji wa afisa kabla ya kuthibitisha tarehe yoyote ya ziara.'
                  : 'The Verification Centre checks officer availability before confirming any visit date. Expect confirmation within 2–3 days.'}
              </Caption>
            </View>
          </Card>

          {error ? (
            <Card style={styles.errorCard}>
              <View style={styles.infoRow}>
                <Ionicons name="alert-circle-outline" size={16} color={colors.danger} style={{ marginTop: 1 }} />
                <Body style={styles.errorText}>{error}</Body>
              </View>
            </Card>
          ) : null}

          <View style={{ marginTop: spacing.xl }}>
            <PrimaryButton
              label={submitting ? (sw ? 'Inawasilisha...' : 'Sending...') : (sw ? 'Wasilisha ombi' : 'Send request')}
              disabled={submitting}
              onPress={() => { void handleSubmit(); }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </AppShell>
  );
}

function ConfirmRow({
  icon,
  label,
  value,
  last,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.confirmRow, !last && styles.confirmBorder]}>
      <Ionicons name={icon} size={16} color={colors.muted} />
      <Caption style={styles.confirmLabel}>{label}</Caption>
      <Body style={styles.confirmValue}>{value}</Body>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing.xl * 3 },
  lead: { color: colors.muted, marginTop: spacing.sm },

  farmChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignSelf: 'flex-start',
    marginTop: spacing.lg,
  },
  farmChipText: { color: colors.brandDark, fontWeight: '800' },
  farmChipSub: { color: colors.muted },

  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    fontSize: 10,
    fontWeight: '800',
    color: colors.muted,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },

  reasonCard: { padding: 0, overflow: 'hidden' },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  reasonBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  reasonRowActive: { backgroundColor: colors.brandSoft },
  reasonIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  reasonIconActive: { backgroundColor: '#fff' },
  reasonLabel: { fontWeight: '600' },
  reasonLabelActive: { color: colors.brand, fontWeight: '800' },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.line,
  },

  dateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 0,
    overflow: 'hidden',
  },
  dateArrow: {
    padding: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 52,
    minHeight: 56,
  },
  dateArrowDisabled: { opacity: 0.3 },
  dateDisplay: { flex: 1, alignItems: 'center', paddingVertical: spacing.md },
  dateText: { fontWeight: '800', color: colors.ink },
  dateHint: { color: colors.faint, marginTop: spacing.xs },

  chipRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    minHeight: 44,
    justifyContent: 'center',
  },
  chipActive: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  chipText: { fontWeight: '600', color: colors.muted },
  chipTextActive: { color: colors.brand, fontWeight: '800' },

  infoCard: { marginTop: spacing.xl, backgroundColor: colors.surfaceAlt },
  infoRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  infoText: { flex: 1, color: colors.muted },

  errorCard: { marginTop: spacing.md, backgroundColor: colors.dangerSoft },
  errorText: { flex: 1, color: colors.danger },

  successTop: { alignItems: 'center', paddingTop: spacing.xl },
  successIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  successTitle: { textAlign: 'center' },
  successBody: { textAlign: 'center', color: colors.muted, marginTop: spacing.sm, paddingHorizontal: spacing.sm },

  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  confirmBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  confirmLabel: { color: colors.muted, minWidth: 100 },
  confirmValue: { flex: 1, fontWeight: '700', color: colors.ink },
});
