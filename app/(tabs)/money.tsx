import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { FarmerRow, FarmerSection } from '@/components/FarmerUX';
import { EmptyState } from '@/components/EmptyState';
import { useAppData } from '@/context/AppDataContext';
import { colors, radius, shadow, spacing } from '@/constants/theme';
import { formatDate } from '@/lib/utils/format';

// Six simple farm record actions — no jargon, plain verbs
type RecordAction = {
  icon: keyof typeof Ionicons.glyphMap;
  titleEn: string;
  titleSw: string;
  subEn: string;
  subSw: string;
  route: string;
  params?: Record<string, string>;
  accent: string;
};

const RECORD_ACTIONS: RecordAction[] = [
  {
    icon: 'bag-handle-outline',
    titleEn: 'I bought something',
    titleSw: 'Nilinunua kitu',
    subEn: 'Input, feed, supplies',
    subSw: 'Pembejeo, chakula, vifaa',
    route: '/add/cost',
    accent: '#946018'
  },
  {
    icon: 'pricetag-outline',
    titleEn: 'I sold something',
    titleSw: 'Niliuza kitu',
    subEn: 'Crop, livestock, produce',
    subSw: 'Mazao, mifugo, bidhaa',
    route: '/add/sale',
    accent: colors.success
  },
  {
    icon: 'flower-outline',
    titleEn: 'I planted',
    titleSw: 'Nilipanda',
    subEn: 'Seeds, seedlings, cuttings',
    subSw: 'Mbegu, miche, vipandikizi',
    route: '/add/planting',
    accent: '#3D7A4E'
  },
  {
    icon: 'leaf-outline',
    titleEn: 'I harvested',
    titleSw: 'Nilivuna',
    subEn: 'Quantity and quality',
    subSw: 'Kiasi na ubora',
    route: '/record-harvest',
    accent: colors.brandDark
  },
  {
    icon: 'water-outline',
    titleEn: 'I produced milk',
    titleSw: 'Nilipata maziwa',
    subEn: 'Litres milked or delivered',
    subSw: 'Lita zilizokamua au kutolewa',
    route: '/record-milk',
    accent: '#3A7FB5'
  },
  {
    icon: 'camera-outline',
    titleEn: 'Take a photo',
    titleSw: 'Piga picha',
    subEn: 'Crop, animal or document',
    subSw: 'Mazao, mnyama au hati',
    route: '/add/observation',
    accent: colors.clay
  }
];

export default function Money() {
  const {
    activity,
    enterprises,
    farms,
    financialProducts,
    outbox,
    selectedFarmId,
    settings
  } = useAppData();

  const sw = settings.language === 'sw';
  const farm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const enterpriseId = enterprises.find((e) => e.farmId === farm?.id)?.id;
  const unsynced = outbox.filter((item) => item.state !== 'SYNCED').length;
  const recentActivity = activity.slice(0, 8);

  function navigate(action: RecordAction) {
    router.push({
      pathname: action.route as never,
      params: { enterpriseId, farmId: farm?.id, ...action.params }
    });
  }

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const monthActivity = useMemo(
    () => activity.filter((a) => a.occurredAt >= monthStart),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activity]
  );
  const salesCount = monthActivity.filter((a) => a.type === 'sale' || a.title?.toLowerCase().includes('sale') || a.title?.toLowerCase().includes('sold')).length;
  const expenseCount = monthActivity.filter((a) => a.type === 'expense' || a.title?.toLowerCase().includes('bought') || a.title?.toLowerCase().includes('expense')).length;
  const thisMonth = now.toLocaleDateString(sw ? 'sw-KE' : 'en-KE', { month: 'long' });

  return (
    <AppShell ask={{ screen: 'records', farmId: farm?.id }}>

      {/* ── Header ───────────────────────────────────────────────────────────── */}
      <Eyebrow>{sw ? 'Rekodi ya shamba' : 'Farm records'}</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>{sw ? 'Pesa na Shughuli' : 'Money & Activity'}</H2>
      <Body style={styles.lead}>{sw ? 'Rekodi shughuli zako za shamba' : 'Record what happens on your farm'}</Body>

      {/* ── Month snapshot ───────────────────────────────────────────────────── */}
      {monthActivity.length > 0 ? (
        <Card style={styles.snapshotCard}>
          <View style={styles.snapshotStrip}>
            <SnapshotMetric value={monthActivity.length} label={sw ? 'Shughuli' : 'Activities'} sub={thisMonth} />
            <View style={styles.snapshotDivider} />
            <SnapshotMetric value={salesCount} label={sw ? 'Mauzo' : 'Sales'} sub={sw ? 'Mwezi huu' : 'This month'} valueColor={colors.success} />
            <View style={styles.snapshotDivider} />
            <SnapshotMetric value={expenseCount} label={sw ? 'Gharama' : 'Expenses'} sub={sw ? 'Mwezi huu' : 'This month'} valueColor="#AE5209" />
          </View>

          {monthActivity.length > 0 ? (() => {
            const total = monthActivity.length;
            const salePct = Math.round((salesCount / total) * 100);
            const expPct = Math.round((expenseCount / total) * 100);
            const otherPct = 100 - salePct - expPct;
            return (
              <View style={styles.distRow}>
                <View style={styles.distBar}>
                  {salePct > 0 ? <View style={[styles.distSegment, { flex: salePct, backgroundColor: colors.success }]} /> : null}
                  {expPct > 0 ? <View style={[styles.distSegment, { flex: expPct, backgroundColor: '#AE5209' }]} /> : null}
                  {otherPct > 0 ? <View style={[styles.distSegment, { flex: otherPct, backgroundColor: colors.brand + '55' }]} /> : null}
                </View>
                <View style={styles.distLegend}>
                  {salePct > 0 ? (
                    <View style={styles.distLegendItem}>
                      <View style={[styles.distDot, { backgroundColor: colors.success }]} />
                      <Caption>{sw ? 'Mauzo' : 'Sales'} {salePct}%</Caption>
                    </View>
                  ) : null}
                  {expPct > 0 ? (
                    <View style={styles.distLegendItem}>
                      <View style={[styles.distDot, { backgroundColor: '#AE5209' }]} />
                      <Caption>{sw ? 'Gharama' : 'Expenses'} {expPct}%</Caption>
                    </View>
                  ) : null}
                  {otherPct > 0 ? (
                    <View style={styles.distLegendItem}>
                      <View style={[styles.distDot, { backgroundColor: colors.brand }]} />
                      <Caption>{sw ? 'Mengine' : 'Other'} {otherPct}%</Caption>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })() : null}
        </Card>
      ) : null}

      {/* ── 6 simple record actions ──────────────────────────────────────────── */}
      <Eyebrow style={{ marginBottom: spacing.md }}>{sw ? 'Nilikuwa nikiwa?' : 'What happened?'}</Eyebrow>
      <View style={styles.actionsGrid}>
        {RECORD_ACTIONS.map((action) => (
          <Pressable
            key={action.route}
            onPress={() => navigate(action)}
            style={styles.actionCard}
            accessibilityRole="button"
            accessibilityLabel={sw ? action.titleSw : action.titleEn}
          >
            <View style={[styles.actionIcon, { backgroundColor: action.accent + '18' }]}>
              <Ionicons name={action.icon} size={26} color={action.accent} />
            </View>
            <Body style={styles.actionTitle}>{sw ? action.titleSw : action.titleEn}</Body>
            <Caption style={styles.actionSub}>{sw ? action.subSw : action.subEn}</Caption>
          </Pressable>
        ))}
      </View>

      {unsynced > 0 ? (
        <Card style={styles.syncCard}>
          <View style={styles.syncRow}>
            <Ionicons name="cloud-upload-outline" size={15} color={colors.warmInk} />
            <Body style={styles.syncText}>
              {unsynced} {sw ? 'zinasubiri kutumwa · zimehifadhiwa kwenye simu hii' : 'waiting to send · saved on this phone'}
            </Body>
          </View>
        </Card>
      ) : null}

      {/* ── Market discovery ─────────────────────────────────────────────────── */}
      <Card style={styles.navCard} onPress={() => router.push('/markets' as never)}>
        <View style={[styles.navIcon, { backgroundColor: colors.earthSoft }]}>
          <Ionicons name="storefront-outline" size={22} color={colors.earthMid} />
        </View>
        <View style={{ flex: 1 }}>
          <H3 style={styles.navTitle}>{sw ? 'Pata soko karibu nawe' : 'Find nearby markets'}</H3>
          <Caption style={styles.navSub}>{sw ? 'Masoko 290 ya Kenya · WFP na OSM' : '290 Kenya markets · WFP & OSM data'}</Caption>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      </Card>

      {/* ── Financing opportunities ──────────────────────────────────────────── */}
      {financialProducts.length > 0 ? (
        <FarmerSection
          title={sw ? 'Fursa za Fedha' : 'Financing Opportunities'}
          action={sw ? 'Zote' : 'All'}
          onAction={() => router.push('/financing-start' as never)}
        >
          {financialProducts.slice(0, 3).map((product, index) => (
            <FarmerRow
              key={product.id}
              value={product.productName}
              label={product.institution}
              detail={product.description}
              onPress={() => router.push('/financing-start' as never)}
              last={index === Math.min(financialProducts.length, 3) - 1}
            />
          ))}
        </FarmerSection>
      ) : (
        <Card style={styles.navCard} onPress={() => router.push('/financing-start' as never)}>
          <View style={styles.navIcon}>
            <Ionicons name="cash-outline" size={22} color={colors.brandDark} />
          </View>
          <View style={{ flex: 1 }}>
            <H3 style={styles.navTitle}>{sw ? 'Pata mkopo au pembejeo kwa mkopo' : 'Get financing or inputs on credit'}</H3>
            <Caption style={styles.navSub}>{sw ? 'Bidhaa zilizochaguliwa kwa shamba lako' : 'Products matched to your farm'}</Caption>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </Card>
      )}

      {/* ── Recent activity ──────────────────────────────────────────────────── */}
      <FarmerSection
        title={sw ? 'Hivi karibuni' : 'Recent'}
        action={sw ? 'Zote' : 'All'}
        onAction={() => router.push('/records')}
      >
        {recentActivity.length ? recentActivity.map((item, index) => (
          <FarmerRow
            key={item.id}
            value={item.title}
            label={formatDate(item.occurredAt)}
            detail={item.detail}
            last={index === recentActivity.length - 1}
          />
        )) : (
          <EmptyState
            title={sw ? 'Hakuna rekodi bado' : 'Nothing recorded yet'}
            body={sw ? 'Bonyeza kitufe chochote juu ili kuanza.' : 'Tap any button above to start recording.'}
          />
        )}
      </FarmerSection>
    </AppShell>
  );
}

function SnapshotMetric({ value, label, sub, valueColor }: {
  value: number;
  label: string;
  sub: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.snapshotItem}>
      <H2 style={[styles.snapshotNum, valueColor ? { color: valueColor } : undefined]}>{value}</H2>
      <Caption style={styles.snapshotLabel}>{label}</Caption>
      <Caption style={styles.snapshotMonth}>{sub}</Caption>
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { color: colors.muted, marginTop: spacing.sm, marginBottom: spacing.xl },

  snapshotCard: { marginBottom: spacing.lg, padding: 0, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.07)', borderColor: 'rgba(255,255,255,0.10)' },
  snapshotStrip: { flexDirection: 'row' },
  snapshotItem: { flex: 1, alignItems: 'center', paddingVertical: spacing.md, gap: 2 },
  snapshotDivider: { width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.12)', marginVertical: spacing.sm },
  snapshotNum: { letterSpacing: -0.5 },
  snapshotLabel: { textTransform: 'uppercase', letterSpacing: 0.4 },
  snapshotMonth: { color: colors.faint },

  distRow: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
  distBar: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.line, gap: 1 },
  distSegment: { borderRadius: 3 },
  distLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  distLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  distDot: { width: 7, height: 7, borderRadius: 4 },

  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  actionCard: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    padding: spacing.md,
    minHeight: 118,
    alignItems: 'flex-start',
    ...shadow.card
  },
  actionIcon: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  actionTitle: { fontWeight: '800', fontSize: 13, marginBottom: 3, lineHeight: 17 },
  actionSub: { lineHeight: 15 },

  syncCard: { backgroundColor: 'rgba(224,123,48,0.14)', marginBottom: spacing.md },
  syncRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  syncText: { flex: 1, color: colors.warmInk },

  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: 'rgba(163,217,74,0.09)',
    borderColor: 'rgba(163,217,74,0.22)',
    marginBottom: spacing.lg,
    minHeight: 68
  },
  navIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center', ...shadow.card },
  navTitle: { color: colors.brand },
  navSub: { marginTop: 2 },
});
