import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { AskBar } from '@/components/AskBar';
import { Body, Caption, H2, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ReadinessChecklist, type ReadinessItem } from '@/components/ReadinessChecklist';
import { StatusPill } from '@/components/StatusPill';
import { EmptyState } from '@/components/EmptyState';
import { useAppData } from '@/context/AppDataContext';
import type { FinancialProduct, FinancingFacility } from '@/domain/types';
import { colors, radius, spacing } from '@/constants/theme';
import { strings } from '@/constants/strings';
import { formatDate, formatKes } from '@/lib/utils/format';

const facilityStatusLabel: Record<FinancingFacility['status'], string> = {
  submitted: 'Submitted',
  institution_review: 'With the institution',
  approved: 'Approved',
  declined: 'Declined',
  disbursed: 'Disbursed',
  active: 'Active',
  repaid: 'Repaid',
  restructured: 'Restructured'
};

const productTypeIcon: Record<FinancialProduct['productType'], keyof typeof Ionicons.glyphMap> = {
  loan: 'cash-outline',
  insurance: 'shield-outline',
  grant: 'gift-outline',
  savings: 'wallet-outline',
  input_credit: 'leaf-outline'
};

const productTypeLabel: Record<FinancialProduct['productType'], string> = {
  loan: 'Loan',
  insurance: 'Insurance',
  grant: 'Grant',
  savings: 'Savings',
  input_credit: 'Inputs on credit'
};

type FinancingIntent = 'input_credit' | 'insurance' | 'loan' | 'savings' | 'any';

const INTENT_LABELS: Record<FinancingIntent, { en: string; sw: string; productType?: string }> = {
  input_credit: { en: 'Inputs on credit',          sw: 'Pembejeo kwa mkopo',       productType: 'input_credit' },
  insurance:    { en: 'Crop or livestock insurance', sw: 'Bima ya mazao au mifugo', productType: 'insurance' },
  loan:         { en: 'Farm loan',                  sw: 'Mkopo wa shamba',          productType: 'loan' },
  savings:      { en: 'Savings group or SACCO',     sw: 'Kikundi cha akiba au SACCO', productType: 'savings' },
  any:          { en: 'All products',               sw: 'Bidhaa zote',              productType: undefined },
};

export default function Financing() {
  const { passport, farms, enterprises, records, consents, financing, financialProducts } = useAppData();
  const params = useLocalSearchParams<{ intent?: string }>();
  const rawIntent = Array.isArray(params.intent) ? params.intent[0] : params.intent;
  const intent: FinancingIntent | null = (rawIntent && rawIntent in INTENT_LABELS) ? rawIntent as FinancingIntent : null;
  const intentMeta = intent ? INTENT_LABELS[intent] : null;

  const checklist: ReadinessItem[] = [
    { label: 'Identity', detail: passport?.displayName ? 'Your name is on the Passport.' : 'Add your name.', state: passport?.displayName ? 'complete' : 'attention' },
    { label: 'Farm', detail: farms[0] ? farms[0].name : 'Add a farm location.', state: farms.length ? 'complete' : 'attention' },
    { label: 'Enterprise', detail: enterprises[0] ? enterprises.map((item) => item.sector).join(' · ') : 'Add what you farm.', state: enterprises.length ? 'complete' : 'attention' },
    { label: 'Recent record', detail: records.length ? 'You have saved farm records.' : 'Add a production or sales record.', state: records.length ? 'complete' : 'attention' },
    { label: 'Institution', detail: consents.length ? 'A connection exists or is pending.' : 'Connect a SACCO or cooperative if you have one.', state: consents.length ? 'complete' : 'attention' }
  ];

  const farmerSectors = new Set(enterprises.map((e) => e.sector));
  const sectorMatched = financialProducts.filter(
    (p) => !p.targetSectors?.length || p.targetSectors.some((s) => farmerSectors.has(s as never))
  );
  const matchedProducts = intent && intentMeta?.productType
    ? sectorMatched.filter((p) => p.productType === intentMeta.productType)
    : sectorMatched;

  const sw = false; // financing screen doesn't have settings in scope yet — use context if needed

  return (
    <AppShell>
      <H2>Financing & input credit</H2>
      <Body style={styles.lead}>{strings.disclaimer}</Body>

      {/* Intent banner */}
      {intentMeta ? (
        <View style={styles.intentBanner}>
          <View style={{ flex: 1 }}>
            <Caption style={{ color: colors.brand }}>Filtered for</Caption>
            <Text style={styles.intentLabel}>{intentMeta.en}</Text>
          </View>
          <Pressable
            onPress={() => router.push('/financing-start' as never)}
            style={styles.changeBtn}
            accessibilityRole="button"
            accessibilityLabel="Change"
          >
            <Text style={styles.changeBtnText}>Change</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={{ marginTop: spacing.lg }}>
        <AskBar hint="Can I get inputs on credit for the next season?" onPress={() => router.push({ pathname: '/ask', params: { screen: 'financing' } })} />
      </View>

      <Card style={styles.stateCard}>
        <Caption>Profile readiness</Caption>
        <H3 style={{ marginTop: spacing.sm }}>{passport?.readinessLabel ?? 'Just getting started'}</H3>
        <Body style={{ marginTop: spacing.sm }}>A stronger profile helps lenders and input firms assess your farm. They make their own decisions after you choose to share.</Body>
      </Card>

      <View style={{ marginTop: spacing.md }}>
        <ReadinessChecklist title="What is in place" items={checklist.filter((item) => item.state === 'complete')} />
      </View>
      <View style={{ marginTop: spacing.md }}>
        <ReadinessChecklist title="What can make it stronger" items={checklist.filter((item) => item.state !== 'complete')} />
      </View>

      <H3 style={{ marginTop: spacing.xxl }}>Products for your farm</H3>
      <Body style={{ marginTop: spacing.sm, color: colors.muted }}>Loans, insurance, and inputs on credit matched to your enterprise profile. Eligibility is decided by each partner.</Body>

      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        {matchedProducts.length ? matchedProducts.map((product) => (
          <ProductCard key={product.id} product={product} />
        )) : (
          <EmptyState title="No products loaded" body="Financial products load from participating institutions. Check back as new products become available." />
        )}
      </View>

      <H3 style={{ marginTop: spacing.xxl }}>From participating institutions</H3>
      <View style={{ gap: spacing.md, marginTop: spacing.md }}>
        {financing.length ? financing.map((item) => (
          <Card key={item.id}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <H3>{item.institution}</H3>
                <Caption style={{ marginTop: spacing.xs }}>{item.purpose}</Caption>
              </View>
              <StatusPill label={facilityStatusLabel[item.status]} tone={item.status === 'active' || item.status === 'approved' ? 'verified' : 'neutral'} />
            </View>
            {item.amount ? <Body style={styles.line}>Amount: {formatKes(item.amount)}</Body> : null}
            {item.nextPaymentDate ? <Body style={styles.line}>Next payment: {formatDate(item.nextPaymentDate)}</Body> : null}
            {item.balance ? <Body style={styles.line}>Balance: {formatKes(item.balance)}</Body> : null}
            <Caption style={{ marginTop: spacing.md }}>Updated {formatDate(item.updatedAt)}</Caption>
          </Card>
        )) : (
          <EmptyState title="No institution assessment yet" body="When you share your Passport with a participating institution, their status appears here." />
        )}
      </View>

      <View style={{ marginTop: spacing.xl }}>
        <PrimaryButton label="Add a record" onPress={() => router.push('/add')} />
      </View>
    </AppShell>
  );
}

function ProductCard({ product }: { product: FinancialProduct }) {
  return (
    <Card style={product.badge === 'Matched' ? styles.matchedCard : undefined}>
      <View style={styles.productHeader}>
        <View style={styles.productIconWrap}>
          <Ionicons name={productTypeIcon[product.productType]} size={18} color={colors.brand} />
        </View>
        <View style={{ flex: 1 }}>
          <Body style={styles.productName}>{product.productName}</Body>
          <Caption>{product.institution} · {productTypeLabel[product.productType]}</Caption>
        </View>
        {product.badge ? <StatusPill label={product.badge} tone={product.badge === 'Matched' ? 'verified' : product.badge === 'New' ? 'attention' : 'neutral'} /> : null}
      </View>

      <Body style={{ marginTop: spacing.sm, color: colors.muted }}>{product.description}</Body>

      <View style={styles.productMeta}>
        {product.maxAmountKes ? (
          <View style={styles.metaItem}>
            <Caption>Up to</Caption>
            <Body style={styles.metaValue}>{formatKes(product.maxAmountKes)}</Body>
          </View>
        ) : product.coverageLabel ? (
          <View style={styles.metaItem}>
            <Caption>Coverage</Caption>
            <Body style={styles.metaValue}>{product.coverageLabel}</Body>
          </View>
        ) : null}
        {product.tenorLabel ? (
          <View style={styles.metaItem}>
            <Caption>Term</Caption>
            <Body style={styles.metaValue}>{product.tenorLabel}</Body>
          </View>
        ) : null}
        {product.interestRateLabel ? (
          <View style={styles.metaItem}>
            <Caption>Rate</Caption>
            <Body style={styles.metaValue}>{product.interestRateLabel}</Body>
          </View>
        ) : null}
      </View>

      {product.eligibilityHighlights.length ? (
        <View style={{ marginTop: spacing.md }}>
          <Caption style={{ fontWeight: '800', marginBottom: spacing.xs }}>Eligibility highlights</Caption>
          {product.eligibilityHighlights.map((highlight) => (
            <View key={highlight} style={styles.eligRow}>
              <View style={styles.eligDot} />
              <Caption style={{ flex: 1 }}>{highlight}</Caption>
            </View>
          ))}
        </View>
      ) : null}

      {product.applyRoute ? (
        <Pressable
          onPress={() => router.push('/connect-institution')}
          style={styles.applyButton}
          accessibilityRole="button"
        >
          <Text style={styles.applyButtonText}>Express interest</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  lead: { color: colors.muted, marginTop: spacing.sm },
  intentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.lg,
    borderWidth: 1,
    borderColor: colors.brand + '33',
  },
  intentLabel: { color: colors.brandDark, fontSize: 15, fontWeight: '800', marginTop: 2 },
  changeBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.brand,
  },
  changeBtnText: { color: colors.brand, fontSize: 13, fontWeight: '800' },
  stateCard: { marginTop: spacing.xl, backgroundColor: colors.surfaceAlt },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, alignItems: 'flex-start' },
  line: { marginTop: spacing.md, fontWeight: '700' },
  matchedCard: { borderColor: colors.brand, borderWidth: 1 },
  productHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  productIconWrap: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.brandMist, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  productName: { fontWeight: '800', fontSize: 15 },
  productMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.line },
  metaItem: { gap: 2 },
  metaValue: { fontWeight: '800', fontSize: 14 },
  eligRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.xs },
  eligDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.brand, marginTop: 7, flexShrink: 0 },
  applyButton: { marginTop: spacing.lg, minHeight: 46, borderRadius: radius.md, backgroundColor: colors.brandDark, alignItems: 'center', justifyContent: 'center' },
  applyButtonText: { color: '#fff', fontWeight: '800', fontSize: 15 }
});
