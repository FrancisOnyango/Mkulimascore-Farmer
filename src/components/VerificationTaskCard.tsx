import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Body, Caption, H3 } from '@/components/Typography';
import { colors, radius, spacing } from '@/constants/theme';
import type { VisitLifecycle, VisitTask } from '@/lib/verification/verificationTaskLoop';

// ── Lifecycle display ─────────────────────────────────────────────────────────

function lifecycleMeta(lc: VisitLifecycle, sw: boolean): { label: string; color: string; icon: keyof typeof Ionicons.glyphMap } {
  switch (lc) {
    case 'requested':   return { label: sw ? 'Imeombwa' : 'Requested',    color: colors.brand,   icon: 'time-outline' };
    case 'scheduled':   return { label: sw ? 'Imepangwa' : 'Scheduled',   color: colors.info,    icon: 'calendar-outline' };
    case 'in_progress': return { label: sw ? 'Inaendelea' : 'In progress', color: colors.warning, icon: 'walk-outline' };
    case 'completed':   return { label: sw ? 'Imekamilika' : 'Completed',  color: colors.success, icon: 'checkmark-circle' };
    default:            return { label: sw ? 'Haijaombwa' : 'Not started', color: colors.muted,   icon: 'ellipse-outline' };
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

export function VerificationTaskCard({
  task,
  lifecycle,
  sw = false,
  onRequestVisit,
  requesting = false,
}: {
  task: VisitTask;
  lifecycle: VisitLifecycle;
  sw?: boolean;
  onRequestVisit: () => Promise<void> | void;
  requesting?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const busy = requesting || localBusy;

  const lc = lifecycleMeta(lifecycle, sw);
  const title = sw ? task.titleSw : task.title;
  const reason = sw ? task.reasonSw : task.reason;

  async function handleRequest() {
    setLocalBusy(true);
    try {
      await onRequestVisit();
    } finally {
      setLocalBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.brandDark} />
        </View>
        <View style={{ flex: 1 }}>
          <H3 style={styles.title}>{title}</H3>
        </View>
        {/* Lifecycle badge */}
        <View style={[styles.badge, { backgroundColor: `${lc.color}18` }]}>
          <Ionicons name={lc.icon} size={12} color={lc.color} />
          <Caption style={[styles.badgeText, { color: lc.color }]}>{lc.label}</Caption>
        </View>
      </View>

      {/* Reason */}
      <Body style={styles.reason}>{reason}</Body>

      {/* Expandable detail */}
      <Pressable onPress={() => setExpanded((v) => !v)} style={styles.expandRow} accessibilityRole="button">
        <Caption style={styles.expandLabel}>
          {expanded
            ? (sw ? 'Ficha maelezo' : 'Hide details')
            : (sw ? 'Angalia maelezo' : 'What happens during the visit')}
        </Caption>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={colors.muted} />
      </Pressable>

      {expanded ? (
        <View style={styles.detail}>
          {/* Officer checks */}
          <Caption style={styles.sectionLabel}>{sw ? 'Ofisa atakaguaje:' : 'What the officer will check:'}</Caption>
          {task.officerChecks.map((check) => (
            <View key={check} style={styles.checkRow}>
              <Ionicons name="checkmark" size={13} color={colors.success} style={{ marginTop: 2 }} />
              <Caption style={styles.checkText}>{check}</Caption>
            </View>
          ))}

          {/* Farmer prep */}
          <Caption style={[styles.sectionLabel, { marginTop: spacing.md }]}>
            {sw ? 'Jitayarishe:' : 'Come prepared with:'}
          </Caption>
          {task.farmerPrep.map((prep) => (
            <View key={prep} style={styles.checkRow}>
              <Ionicons name="ellipse" size={6} color={colors.muted} style={{ marginTop: 5 }} />
              <Caption style={styles.checkText}>{prep}</Caption>
            </View>
          ))}
        </View>
      ) : null}

      {/* CTA */}
      {lifecycle === 'not_requested' ? (
        <Pressable
          onPress={() => void handleRequest()}
          disabled={busy}
          style={[styles.btn, busy && styles.btnDisabled]}
          accessibilityRole="button"
        >
          <Ionicons name="calendar-outline" size={16} color="#fff" />
          <Caption style={styles.btnText}>{busy ? '…' : (sw ? 'Omba ziara' : 'Request a visit')}</Caption>
        </Pressable>
      ) : lifecycle === 'requested' ? (
        <View style={styles.requestedRow}>
          <Ionicons name="checkmark-circle" size={16} color={colors.success} />
          <Caption style={styles.requestedText}>
            {sw ? 'Ombi limepokelewa. Utajulishwa.' : 'Request received. You will be notified.'}
          </Caption>
        </View>
      ) : lifecycle === 'completed' ? (
        <View style={styles.requestedRow}>
          <Ionicons name="ribbon-outline" size={16} color={colors.success} />
          <Caption style={styles.requestedText}>
            {sw ? 'Ziara imekamilika.' : 'Visit completed.'}
          </Caption>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.midnight,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.sm,
  },

  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  iconWrap: {
    width: 36, height: 36, borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  title: { color: '#fff', fontSize: 15, fontWeight: '800', flexShrink: 1 },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: spacing.sm, paddingVertical: 4,
    borderRadius: radius.pill,
    flexShrink: 0,
  },
  badgeText: { fontSize: 11, fontWeight: '800' },

  reason: { color: '#DADAF0', fontSize: 14, lineHeight: 21 },

  expandRow: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingVertical: spacing.xs,
    alignSelf: 'flex-start',
  },
  expandLabel: { color: colors.muted, fontWeight: '700' },

  detail: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  sectionLabel: { color: '#8A93C2', fontWeight: '800', fontSize: 11, marginBottom: 2 },
  checkRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  checkText: { color: '#DADAF0', fontSize: 13, flex: 1, lineHeight: 19 },

  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brand,
    borderRadius: radius.lg,
    minHeight: 50,
    marginTop: spacing.sm,
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '800' },

  requestedRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  requestedText: { color: '#fff', flex: 1, fontWeight: '600' },
});
