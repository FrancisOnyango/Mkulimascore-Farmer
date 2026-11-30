import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppData } from '@/context/AppDataContext';
import { colors, radius, shadow, spacing } from '@/constants/theme';
import type { VerificationState } from '@/domain/types';

// ── Attribute evidence statuses ─────────────────────────────────────────────

type EvidenceStatus = 'confirmed' | 'mapped' | 'corroborated' | 'reported' | 'awaiting' | 'needs_review';

interface AttributeRow {
  label: string;
  labelSw: string;
  status: EvidenceStatus;
  detail?: string;
  detailSw?: string;
}

function statusMeta(s: EvidenceStatus): { label: string; labelSw: string; color: string; icon: keyof typeof Ionicons.glyphMap } {
  switch (s) {
    case 'confirmed':     return { label: 'Confirmed',           labelSw: 'Imethibitishwa',       color: colors.success, icon: 'checkmark-circle' };
    case 'mapped':        return { label: 'Mapped',              labelSw: 'Imepangwa',             color: colors.success, icon: 'location' };
    case 'corroborated':  return { label: 'Spatially corroborated', labelSw: 'Imethibitishwa kwa ramani', color: colors.info, icon: 'globe-outline' };
    case 'reported':      return { label: 'Self-reported',       labelSw: 'Uliripoti wewe mwenyewe', color: colors.warning, icon: 'person-outline' };
    case 'awaiting':      return { label: 'Awaiting verification', labelSw: 'Inasubiri uthibitisho', color: colors.muted, icon: 'time-outline' };
    case 'needs_review':  return { label: 'Needs review',        labelSw: 'Inahitaji ukaguzi',     color: colors.warning, icon: 'alert-circle-outline' };
  }
}

function farmVerificationLabel(state: VerificationState, sw: boolean): { badge: string; body: string } {
  switch (state) {
    case 'verified':
      return {
        badge: sw ? 'Imethibitishwa' : 'Verified',
        body: sw
          ? 'Maelezo ya shamba lako yamekaguliwa na ofisa aliyeidhinishwa.'
          : 'Your farm details have been confirmed by an authorized officer.'
      };
    case 'supported':
      return {
        badge: sw ? 'Imethibitishwa kwa sehemu' : 'Partially corroborated',
        body: sw
          ? 'Baadhi ya maelezo ya shamba lako yanatiwa nguvu na data ya nje.'
          : 'Some of your farm details are supported by remote or satellite data.'
      };
    case 'needs_review':
      return {
        badge: sw ? 'Inahitaji ukaguzi' : 'Needs review',
        body: sw
          ? 'Kuna tofauti katika maelezo ya shamba lako inayohitaji ufafanuzi.'
          : 'There is a discrepancy in your farm details that needs to be resolved.'
      };
    default:
      return {
        badge: sw ? 'Uthibitisho unasubiriwa' : 'Verification pending',
        body: sw
          ? 'Kuthibitisha maelezo ya shamba lako husaidia kuhakikisha usahihi wa wasifu wako na inaweza kusaidia kupata fursa za fedha.'
          : 'Confirming your farm details helps keep your profile accurate and may support access to financial opportunities.'
      };
  }
}

function badgeStyle(state: VerificationState) {
  switch (state) {
    case 'verified':     return { bg: '#E6F4EE', color: colors.success };
    case 'supported':    return { bg: colors.infoSoft, color: colors.info };
    case 'needs_review': return { bg: colors.warningSoft, color: colors.warning };
    default:             return { bg: colors.accentSoft, color: colors.brand };
  }
}

// ── Screen ──────────────────────────────────────────────────────────────────

export default function VerifyScreen() {
  const { farmId } = useLocalSearchParams<{ farmId?: string }>();
  const { farms, enterprises, passport, settings } = useAppData();
  const sw = settings.language === 'sw';
  const [visitRequested, setVisitRequested] = useState(false);

  const farm = farms.find((f) => f.id === farmId) ?? farms[0];
  const farmEnterprises = enterprises.filter((e) => e.farmId === farm?.id);

  if (!farm) {
    return (
      <View style={styles.root}>
        <Text style={styles.empty}>{sw ? 'Hakuna shamba lililochaguliwa' : 'No farm selected'}</Text>
      </View>
    );
  }

  // Derive per-attribute evidence status from existing farm data
  const hasLocation = farm.latitude != null && farm.longitude != null;
  const hasMeasured = farm.measuredArea != null && farm.measuredArea > 0;
  const hasArea = farm.reportedArea > 0;
  const hasEnterprises = farmEnterprises.length > 0;

  const attributes: AttributeRow[] = [
    {
      label: 'Phone number',
      labelSw: 'Nambari ya simu',
      status: 'confirmed',
      detail: passport?.phoneMasked ?? undefined,
      detailSw: passport?.phoneMasked ?? undefined
    },
    {
      label: 'Farm location',
      labelSw: 'Eneo la shamba',
      status: hasLocation ? 'mapped' : 'awaiting',
      detail: hasLocation ? farm.location : undefined
    },
    {
      label: 'Farm size',
      labelSw: 'Ukubwa wa shamba',
      status: hasMeasured ? 'corroborated' : hasArea ? 'reported' : 'awaiting',
      detail: hasMeasured
        ? `${farm.measuredArea} ${farm.areaUnit} (measured)`
        : hasArea
        ? `${farm.reportedArea} ${farm.areaUnit} (reported)`
        : undefined,
      detailSw: hasMeasured
        ? `${farm.measuredArea} ${farm.areaUnit} (imepimwa)`
        : hasArea
        ? `${farm.reportedArea} ${farm.areaUnit} (uliripoti)`
        : undefined
    },
    {
      label: 'Crop and livestock',
      labelSw: 'Mazao na mifugo',
      status: hasEnterprises ? 'reported' : 'awaiting',
      detail: hasEnterprises ? farmEnterprises.map((e) => e.name).join(', ') : undefined
    }
  ];

  const { badge: badgeLabel, body: bodyText } = farmVerificationLabel(farm.verification, sw);
  const bs = badgeStyle(farm.verification);
  const farmArea = farm.reportedArea > 0 ? `${farm.reportedArea} ${farm.areaUnit} reported` : null;
  const farmAreaSw = farm.reportedArea > 0 ? `${farm.reportedArea} ${farm.areaUnit} imeripotiwa` : null;

  function handleArrangeVisit() {
    setVisitRequested(true);
  }

  return (
    <View style={styles.root}>
      {/* Back header */}
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={22} color={colors.brandDark} />
        </Pressable>
        <Text style={styles.topBarTitle}>{sw ? 'Uthibitisho wa Shamba' : 'My farm verification'}</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Status badge */}
        <View style={[styles.badge, { backgroundColor: bs.bg }]}>
          <Text style={[styles.badgeText, { color: bs.color }]}>{badgeLabel}</Text>
        </View>

        {/* Body text */}
        <Text style={styles.bodyText}>{bodyText}</Text>

        {/* Farm identity */}
        <View style={styles.farmIdRow}>
          <View style={styles.farmIconWrap}>
            <Ionicons name="leaf" size={18} color={colors.brandDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.farmName}>{farm.name}</Text>
            <Text style={styles.farmMeta}>
              {[farm.location, sw ? farmAreaSw : farmArea].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>

        {/* Attribute rows */}
        <View style={styles.attrCard}>
          {attributes.map((attr, i) => {
            const meta = statusMeta(attr.status);
            const label = sw ? attr.labelSw : attr.label;
            const detail = sw ? (attr.detailSw ?? attr.detail) : attr.detail;
            return (
              <View key={attr.label} style={[styles.attrRow, i < attributes.length - 1 && styles.attrRowBorder]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.attrLabel}>{label}</Text>
                  {detail ? <Text style={styles.attrDetail} numberOfLines={1}>{detail}</Text> : null}
                </View>
                <View style={styles.attrStatus}>
                  <Ionicons name={meta.icon} size={15} color={meta.color} />
                  <Text style={[styles.attrStatusText, { color: meta.color }]}>
                    {sw ? meta.labelSw : meta.label}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Request a farm visit */}
        <View style={styles.visitSection}>
          <Text style={styles.visitTitle}>{sw ? 'Omba ziara ya shamba' : 'Request a farm visit'}</Text>
          <Text style={styles.visitBody}>
            {sw
              ? 'Ofisa aliyeidhinishwa anaweza kutembelea shamba lako kuthibitisha maelezo yake.'
              : 'An authorized officer may visit your farm to confirm its details.'}
          </Text>

          {visitRequested ? (
            <View style={styles.visitConfirm}>
              <Ionicons name="checkmark-circle" size={22} color={colors.success} />
              <Text style={styles.visitConfirmText}>
                {sw
                  ? 'Ombi lako limepokelewa. Utajulishwa kuhusu wakati wa ziara.'
                  : 'Your request has been received. You will be notified about the visit.'}
              </Text>
            </View>
          ) : (
            <Pressable
              onPress={handleArrangeVisit}
              style={styles.visitBtn}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Panga ziara' : 'Arrange a visit'}
            >
              <Ionicons name="calendar-outline" size={18} color="#fff" />
              <Text style={styles.visitBtnText}>{sw ? 'Panga ziara' : 'Arrange a visit'}</Text>
            </Pressable>
          )}

          <Text style={styles.visitNote}>
            {sw ? 'Akili ya shamba lako inaendelea kupatikana.' : 'Your farm intelligence remains available.'}
          </Text>
        </View>

        {/* What gets verified info */}
        <View style={styles.infoCard}>
          <Ionicons name="information-circle-outline" size={16} color={colors.muted} style={{ marginTop: 1 }} />
          <Text style={styles.infoText}>
            {sw
              ? 'Kila sifa ina hali yake ya uthibitisho. Uthibitisho wa shamba mzima unafuata taratibu nyingi — ziara ya kimwili inapoombwa, hatua nyingine za kukagua zinaendelea kwanza.'
              : 'Each attribute carries its own evidence status. Full farm verification follows multiple steps — when a physical visit is requested, other corroboration steps continue in the background.'}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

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
    backgroundColor: colors.surface
  },
  backBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center', justifyContent: 'center'
  },
  topBarTitle: {
    flex: 1, textAlign: 'center',
    color: colors.ink, fontSize: 16, fontWeight: '800'
  },

  scroll: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 80 },

  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginBottom: spacing.md
  },
  badgeText: { fontSize: 13, fontWeight: '800' },

  bodyText: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 23,
    marginBottom: spacing.lg
  },

  farmIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.line
  },
  farmIconWrap: {
    width: 40, height: 40, borderRadius: radius.md,
    backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
    ...shadow.card
  },
  farmName: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  farmMeta: { color: colors.muted, fontSize: 13, marginTop: 2 },

  attrCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: spacing.lg,
    overflow: 'hidden',
    ...shadow.card
  },
  attrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    minHeight: 60,
    gap: spacing.sm
  },
  attrRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line
  },
  attrLabel: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  attrDetail: { color: colors.muted, fontSize: 12, marginTop: 2 },
  attrStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '45%'
  },
  attrStatusText: { fontSize: 12, fontWeight: '700', flexShrink: 1 },

  visitSection: {
    backgroundColor: colors.midnight,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.lg
  },
  visitTitle: { color: '#fff', fontSize: 17, fontWeight: '800', marginBottom: spacing.sm },
  visitBody: { color: '#DADAF0', fontSize: 14, lineHeight: 21, marginBottom: spacing.lg },
  visitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brand,
    borderRadius: radius.lg,
    padding: spacing.md,
    minHeight: 52,
    marginBottom: spacing.md
  },
  visitBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  visitConfirm: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md
  },
  visitConfirmText: { color: '#fff', fontSize: 14, lineHeight: 20, flex: 1 },
  visitNote: { color: '#8A93C2', fontSize: 12, textAlign: 'center' },

  infoCard: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.line
  },
  infoText: { color: colors.muted, fontSize: 12, lineHeight: 18, flex: 1 }
});
