import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { StatusPill } from '@/components/StatusPill';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { FarmerStatusPanel } from '@/components/FarmerUX';
import { useAppData } from '@/context/AppDataContext';
import type { InstitutionRequest } from '@/domain/types';
import { colors, radius, spacing } from '@/constants/theme';
import { formatDate, freshnessLabel } from '@/lib/utils/format';

const STATUS_LABEL: Record<InstitutionRequest['status'], string> = {
  open: 'Open',
  completed: 'Completed',
  expired: 'Expired',
  withdrawn: 'Withdrawn'
};

const STATUS_TONE: Record<InstitutionRequest['status'], 'attention' | 'verified' | 'neutral'> = {
  open: 'attention',
  completed: 'verified',
  expired: 'neutral',
  withdrawn: 'neutral'
};

export default function InstitutionRequests() {
  const { requests, consents } = useAppData();

  const { open, closed } = useMemo(() => ({
    open: requests.filter((r) => r.status === 'open').sort((a, b) => {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate < b.dueDate ? -1 : 1;
    }),
    closed: requests.filter((r) => r.status !== 'open')
  }), [requests]);

  const activeConsents = consents.filter((c) => c.status === 'active').length;

  return (
    <AppShell>
      <Eyebrow>Institution requests</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>Data requests</H2>
      <Body style={styles.lead}>
        When a lender or cooperative wants to review your farm profile, they send a request here. You choose what to share.
      </Body>

      <FarmerStatusPanel
        eyebrow="Request status"
        title={
          open.length
            ? `${open.length} open request${open.length === 1 ? '' : 's'}`
            : requests.length
            ? 'All requests handled'
            : 'No requests yet'
        }
        body={
          open.length
            ? `You have ${open.length} pending request${open.length === 1 ? '' : 's'} from institution${open.length === 1 ? '' : 's'}. Review and respond before the deadline.`
            : requests.length
            ? 'Your records are up to date. New requests will appear here when institutions need to verify your profile.'
            : 'Requests from lenders, cooperatives and verification teams will appear here. No action needed until one arrives.'
        }
        statusLabel={open.length ? `${open.length} open` : requests.length ? 'All done' : 'No requests'}
        statusTone={open.length ? 'attention' : requests.length ? 'verified' : 'neutral'}
        secondaryAction={{ label: `Permissions (${activeConsents})`, onPress: () => router.push('/consents') }}
      />

      {/* ── Open requests ──────────────────────────────────────────────── */}
      {open.length > 0 ? (
        <View style={{ marginTop: spacing.xl }}>
          <Caption style={styles.groupLabel}>Needs your attention</Caption>
          {open.map((req) => (
            <RequestCard key={req.id} request={req} />
          ))}
        </View>
      ) : null}

      {/* ── Closed requests ───────────────────────────────────────────── */}
      {closed.length > 0 ? (
        <View style={{ marginTop: spacing.xl }}>
          <Caption style={styles.groupLabel}>Past requests</Caption>
          {closed.map((req) => (
            <RequestCard key={req.id} request={req} />
          ))}
        </View>
      ) : null}

      {/* ── Empty state ───────────────────────────────────────────────── */}
      {requests.length === 0 ? (
        <EmptyState
          title="No requests yet"
          body="Institutions you have connected with can request to review your farm data here. You stay in control of what you share."
          action="Connect a SACCO or cooperative"
          onAction={() => router.push('/connect-institution')}
        />
      ) : null}

      {/* ── Footer actions ────────────────────────────────────────────── */}
      <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
        <PrimaryButton
          label="Connect a SACCO or cooperative"
          variant="secondary"
          onPress={() => router.push('/connect-institution')}
        />
      </View>

      <Card style={styles.infoCard}>
        <View style={styles.infoRow}>
          <Ionicons name="shield-checkmark-outline" size={16} color={colors.muted} />
          <Caption style={{ flex: 1, color: colors.muted }}>
            Responding to a request does not automatically share your records. You can revoke permissions at any time from the Permissions screen.
          </Caption>
        </View>
      </Card>
    </AppShell>
  );
}

function RequestCard({ request }: { request: InstitutionRequest }) {
  const isOpen = request.status === 'open';
  const isUrgent = isOpen && !!request.dueDate && new Date(request.dueDate) < new Date(Date.now() + 3 * 86400000);
  const dueColor = isUrgent ? colors.danger : colors.muted;

  return (
    <Pressable
      style={[styles.card, isOpen && styles.cardOpen, isUrgent && styles.cardUrgent]}
      onPress={() => router.push({ pathname: '/request/[id]', params: { id: request.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${request.institution} — ${request.title}`}
    >
      {isOpen ? <View style={[styles.rail, isUrgent && styles.railUrgent]} /> : null}

      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Eyebrow style={styles.institution}>{request.institution}</Eyebrow>
          <H3 style={{ marginTop: 2 }}>{request.title}</H3>
        </View>
        <StatusPill label={STATUS_LABEL[request.status]} tone={STATUS_TONE[request.status]} />
      </View>

      <Body style={styles.reason} numberOfLines={2}>{request.reason}</Body>

      <View style={styles.itemsRow}>
        {request.items.slice(0, 3).map((item) => (
          <View key={item} style={styles.itemChip}>
            <Caption style={styles.itemText}>{item}</Caption>
          </View>
        ))}
        {request.items.length > 3 ? (
          <Caption style={styles.itemMore}>+{request.items.length - 3} more</Caption>
        ) : null}
      </View>

      <View style={styles.cardFooter}>
        {request.dueDate ? (
          <View style={styles.dueRow}>
            <Ionicons name="time-outline" size={12} color={dueColor} />
            <Caption style={[styles.dueText, { color: dueColor }]}>
              Due {formatDate(request.dueDate)}
              {isUrgent ? ' — soon' : ''}
            </Caption>
          </View>
        ) : (
          <Caption style={{ color: colors.faint }}>No deadline set</Caption>
        )}
        {isOpen ? (
          <View style={styles.openCta}>
            <Caption style={styles.openCtaText}>Respond</Caption>
            <Ionicons name="chevron-forward" size={12} color={colors.brand} />
          </View>
        ) : (
          <Caption style={{ color: colors.faint }}>{freshnessLabel(request.dueDate ?? '')}</Caption>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lead: { color: colors.muted, marginTop: spacing.sm },
  groupLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    fontSize: 10,
    fontWeight: '800',
    marginBottom: spacing.sm,
    color: colors.muted
  },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    overflow: 'hidden'
  },
  cardOpen: {
    borderColor: '#B9D8C4',
    backgroundColor: '#FCFFFD'
  },
  cardUrgent: {
    borderColor: colors.warning,
    backgroundColor: colors.warningSoft
  },
  rail: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: colors.brand
  },
  railUrgent: {
    backgroundColor: colors.warning
  },

  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm
  },
  institution: {
    fontSize: 10,
    letterSpacing: 0.5,
    fontWeight: '800',
    color: colors.brand
  },
  reason: {
    color: colors.muted,
    marginTop: spacing.sm
  },

  itemsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.md
  },
  itemChip: {
    backgroundColor: colors.brandSoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3
  },
  itemText: {
    color: colors.brandDark,
    fontWeight: '700',
    fontSize: 11
  },
  itemMore: {
    color: colors.muted,
    alignSelf: 'center'
  },

  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line
  },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  dueText: {
    fontSize: 11
  },
  openCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2
  },
  openCtaText: {
    color: colors.brand,
    fontWeight: '800',
    fontSize: 12
  },

  infoCard: {
    marginTop: spacing.xl,
    backgroundColor: colors.surfaceAlt
  },
  infoRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start'
  }
});
