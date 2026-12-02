import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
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
    route: '/add/expense',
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
    route: '/add/harvest',
    accent: colors.brandDark
  },
  {
    icon: 'water-outline',
    titleEn: 'I produced milk',
    titleSw: 'Nilipata maziwa',
    subEn: 'Litres milked or delivered',
    subSw: 'Lita zilizokamua au kutolewa',
    route: '/add/milk',
    accent: '#3A7FB5'
  },
  {
    icon: 'camera-outline',
    titleEn: 'Take a photo',
    titleSw: 'Piga picha',
    subEn: 'Crop, animal or document',
    subSw: 'Mazao, mnyama au hati',
    route: '/add/photo',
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

  // Activity summary for the current month
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const monthActivity = activity.filter((a) => a.occurredAt >= monthStart);
  const salesCount = monthActivity.filter((a) => a.type === 'sale' || a.title?.toLowerCase().includes('sale') || a.title?.toLowerCase().includes('sold')).length;
  const expenseCount = monthActivity.filter((a) => a.type === 'expense' || a.title?.toLowerCase().includes('bought') || a.title?.toLowerCase().includes('expense')).length;
  const thisMonth = now.toLocaleDateString(sw ? 'sw-KE' : 'en-KE', { month: 'long' });

  return (
    <AppShell ask={{ screen: 'records', farmId: farm?.id }}>
      {/* ── Header with snapshot ─────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>{sw ? 'Pesa na Shughuli' : 'Money & Activity'}</Text>
          <Text style={styles.headerSub}>
            {sw ? 'Rekodi shughuli zako za shamba' : 'Record what happens on your farm'}
          </Text>
        </View>
      </View>

      {/* Month snapshot + activity distribution */}
      {monthActivity.length > 0 ? (
        <View style={styles.snapshotCard}>
          {/* Top metrics row */}
          <View style={styles.snapshotStrip}>
            <View style={styles.snapshotItem}>
              <Text style={styles.snapshotNum}>{monthActivity.length}</Text>
              <Text style={styles.snapshotLabel}>{sw ? 'Shughuli' : 'Activities'}</Text>
              <Text style={styles.snapshotMonth}>{thisMonth}</Text>
            </View>
            <View style={styles.snapshotDivider} />
            <View style={styles.snapshotItem}>
              <Text style={[styles.snapshotNum, { color: colors.success }]}>{salesCount}</Text>
              <Text style={styles.snapshotLabel}>{sw ? 'Mauzo' : 'Sales'}</Text>
              <Text style={styles.snapshotMonth}>{sw ? 'Mwezi huu' : 'This month'}</Text>
            </View>
            <View style={styles.snapshotDivider} />
            <View style={styles.snapshotItem}>
              <Text style={[styles.snapshotNum, { color: '#AE5209' }]}>{expenseCount}</Text>
              <Text style={styles.snapshotLabel}>{sw ? 'Gharama' : 'Expenses'}</Text>
              <Text style={styles.snapshotMonth}>{sw ? 'Mwezi huu' : 'This month'}</Text>
            </View>
          </View>

          {/* Activity distribution bar */}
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
                      <Text style={styles.distLegendText}>{sw ? 'Mauzo' : 'Sales'} {salePct}%</Text>
                    </View>
                  ) : null}
                  {expPct > 0 ? (
                    <View style={styles.distLegendItem}>
                      <View style={[styles.distDot, { backgroundColor: '#AE5209' }]} />
                      <Text style={styles.distLegendText}>{sw ? 'Gharama' : 'Expenses'} {expPct}%</Text>
                    </View>
                  ) : null}
                  {otherPct > 0 ? (
                    <View style={styles.distLegendItem}>
                      <View style={[styles.distDot, { backgroundColor: colors.brand }]} />
                      <Text style={styles.distLegendText}>{sw ? 'Mengine' : 'Other'} {otherPct}%</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })() : null}
        </View>
      ) : null}

      {/* ── 6 simple record actions ─────────────────────────────────────────── */}
      <Text style={styles.sectionKicker}>{sw ? 'Nilikuwa nikiwa?' : 'What happened?'}</Text>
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
            <Text style={styles.actionTitle}>{sw ? action.titleSw : action.titleEn}</Text>
            <Text style={styles.actionSub}>{sw ? action.subSw : action.subEn}</Text>
          </Pressable>
        ))}
      </View>

      {unsynced > 0 ? (
        <View style={styles.syncNote}>
          <Ionicons name="cloud-upload-outline" size={15} color={colors.warmInk} />
          <Text style={styles.syncText}>
            {unsynced} {sw ? 'zinasubiri kutumwa · zimehifadhiwa' : 'waiting to send · saved on this phone'}
          </Text>
        </View>
      ) : null}

      {/* ── Market discovery ───────────────────────────────────────────────── */}
      <Pressable style={styles.financingCard} onPress={() => router.push('/markets' as never)} accessibilityRole="button">
        <View style={[styles.financingIcon, { backgroundColor: colors.earthSoft }]}>
          <Ionicons name="storefront-outline" size={22} color={colors.earthMid} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.financingTitle}>{sw ? 'Pata soko karibu nawe' : 'Find nearby markets'}</Text>
          <Text style={styles.financingSub}>{sw ? 'Masoko 290 ya Kenya · WFP na OSM' : '290 Kenya markets · WFP & OSM data'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      </Pressable>

      {/* ── Financing opportunities ─────────────────────────────────────────── */}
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
        <Pressable style={styles.financingCard} onPress={() => router.push('/financing-start' as never)} accessibilityRole="button">
          <View style={styles.financingIcon}>
            <Ionicons name="cash-outline" size={22} color={colors.brandDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.financingTitle}>{sw ? 'Pata mkopo au pembejeo kwa mkopo' : 'Get financing or inputs on credit'}</Text>
            <Text style={styles.financingSub}>{sw ? 'Bidhaa zilizochaguliwa kwa shamba lako' : 'Products matched to your farm'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </Pressable>
      )}

      {/* ── Recent activity ─────────────────────────────────────────────────── */}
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

const styles = StyleSheet.create({
  header: {
    paddingBottom: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    marginBottom: spacing.lg
  },
  headerTitle: { color: colors.ink, fontSize: 26, fontWeight: '800' },
  headerSub: { color: colors.muted, fontSize: 14, marginTop: 4 },

  sectionKicker: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: spacing.md
  },

  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md
  },
  actionCard: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.surfaceGlass,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    minHeight: 118,
    alignItems: 'flex-start',
    ...shadow.card
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm
  },
  actionTitle: { color: colors.ink, fontSize: 13, fontWeight: '800', marginBottom: 3, lineHeight: 17 },
  actionSub: { color: colors.muted, fontSize: 11, lineHeight: 15 },

  syncNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md
  },
  syncText: { color: colors.warmInk, fontSize: 13, fontWeight: '700', flex: 1 },

  financingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.brand + '33',
    padding: spacing.lg,
    marginBottom: spacing.lg,
    minHeight: 68
  },
  financingIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card
  },
  financingTitle: { color: colors.brandDark, fontSize: 15, fontWeight: '800' },
  financingSub: { color: colors.muted, fontSize: 13, marginTop: 2 },

  snapshotCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: spacing.lg,
    overflow: 'hidden',
    ...shadow.card
  },
  snapshotStrip: {
    flexDirection: 'row',
  },
  snapshotItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: 2
  },
  snapshotDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.line,
    marginVertical: spacing.sm
  },
  snapshotNum: { color: colors.ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  snapshotLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  snapshotMonth: { color: colors.faint, fontSize: 10 },

  // Activity distribution bar
  distRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.sm
  },
  distBar: {
    flexDirection: 'row',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: colors.line,
    gap: 1
  },
  distSegment: { borderRadius: 3 },
  distLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  distLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  distDot: { width: 7, height: 7, borderRadius: 4 },
  distLegendText: { color: colors.muted, fontSize: 11, fontWeight: '700' }
});
