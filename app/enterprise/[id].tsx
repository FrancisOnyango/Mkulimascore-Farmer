import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { AskBar } from '@/components/AskBar';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { FarmerRow, FarmerSection } from '@/components/FarmerUX';
import { PrimaryButton } from '@/components/PrimaryButton';
import { EnterpriseAttributeForm } from '@/components/EnterpriseAttributeForm';
import { EnterpriseSummaryCard } from '@/components/EnterpriseSummaryCard';
import { VerificationStatus } from '@/components/VerificationStatus';
import { FarmerAppService } from '@/application/FarmerAppService';
import { useAppData } from '@/context/AppDataContext';
import { enterpriseActions, parseDairySummary } from '@/lib/enterprises/detail';
import { getAttributeSchema } from '@/lib/enterprises/attributeSchema';
import { evidenceStatusLabel } from '@/lib/copy/status';
import type { Enterprise, EvidenceRecord } from '@/domain/types';
import { colors, radius, spacing } from '@/constants/theme';
import { formatDate } from '@/lib/utils/format';

export default function EnterpriseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [enterprise, setEnterprise] = useState<Enterprise | null>(null);
  const [attrDraft, setAttrDraft] = useState<Record<string, string>>({});
  const [attrDirty, setAttrDirty] = useState(false);
  const [savingAttrs, setSavingAttrs] = useState(false);
  const { records, markets, refresh } = useAppData();

  useEffect(() => {
    if (id) void FarmerAppService.getEnterprise(id).then((ent) => {
      setEnterprise(ent);
      setAttrDraft(ent?.attributes ?? {});
      setAttrDirty(false);
    });
  }, [id]);

  function handleAttrChange(key: string, value: string) {
    setAttrDraft((prev) => ({ ...prev, [key]: value }));
    setAttrDirty(true);
  }

  async function saveAttributes() {
    if (!enterprise) return;
    setSavingAttrs(true);
    try {
      await FarmerAppService.saveEnterpriseAttributes(enterprise.id, attrDraft);
      await refresh();
      setAttrDirty(false);
      Alert.alert('Saved', 'Enterprise details updated on this device.');
    } catch {
      Alert.alert('Could not save', 'Try again.');
    } finally {
      setSavingAttrs(false);
    }
  }

  const enterpriseRecords = useMemo(
    () => records.filter((record) => record.associatedEnterpriseId === enterprise?.id || textMentions(record, enterprise)),
    [enterprise, records]
  );
  const market = markets.find((item) => item.enterpriseId === enterprise?.id);
  const actions = enterprise ? enterpriseActions(enterprise.sector) : [];
  const attrSchema = enterprise ? getAttributeSchema(enterprise.sector) : [];

  if (!enterprise) return <AppShell><Body>Loading enterprise...</Body></AppShell>;

  const productionRecords = enterpriseRecords.filter((r) => r.category === 'Production');
  const verifiedCount = enterpriseRecords.filter((r) => r.status === 'verified').length;

  return (
    <AppShell>
      <Eyebrow>{enterprise.sector}</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>{enterprise.name}</H2>
      <Body style={styles.lead}>{enterprise.summary}</Body>
      <VerificationStatus state="reported" />

      <View style={{ marginTop: spacing.lg }}>
        <AskBar
          hint={`How is my ${enterprise.sector.toLowerCase()} enterprise performing?`}
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: enterprise.farmId } })}
        />
      </View>

      <FarmerSection title="Current status">
        {enterprise.sector === 'Dairy' ? <DairyRows enterprise={enterprise} /> : (
          <FarmerRow
            value={enterprise.productionValue}
            label={enterprise.productionMetric}
            detail={enterprise.buyer ? `Buyer: ${enterprise.buyer}` : undefined}
            last
          />
        )}
      </FarmerSection>

      {market && market.dataStatus !== 'unavailable' ? (
        <FarmerSection title="Market">
          <FarmerRow
            value={`${market.commodity} · ${market.localRange ?? market.observedPrice}`}
            label={[market.marketScope, market.sourceLabel].filter(Boolean).join(' · ')}
            detail={market.dataStatus === 'live' ? undefined : 'Saved reference. Not a live price.'}
            onPress={() => router.push('/insights/markets')}
            last
          />
        </FarmerSection>
      ) : null}

      {/* Farm business mini-dashboard */}
      <View style={{ marginTop: spacing.lg }}>
        <EnterpriseSummaryCard enterprise={enterprise} />
      </View>

      {attrSchema.length > 0 ? (
        <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <Caption>About this enterprise</Caption>
          <EnterpriseAttributeForm
            schema={attrSchema}
            values={attrDraft}
            onChange={handleAttrChange}
          />
          {attrDirty ? (
            <View style={{ marginTop: spacing.sm }}>
              <PrimaryButton
                label={savingAttrs ? 'Saving...' : 'Save details'}
                disabled={savingAttrs}
                onPress={() => void saveAttributes()}
              />
            </View>
          ) : enterprise.attributesUpdatedAt ? (
            <Caption style={{ color: colors.muted }}>
              Last updated {new Date(enterprise.attributesUpdatedAt).toLocaleDateString('en-KE')}
            </Caption>
          ) : null}
        </Card>
      ) : null}

      <FarmerSection title="Records" action="Add" onAction={() => router.push({ pathname: '/add', params: { context: 'enterprise', enterpriseId: enterprise.id, farmId: enterprise.farmId } })}>
        {enterpriseRecords.length ? enterpriseRecords.slice(0, 5).map((record, index) => (
          <FarmerRow
            key={record.id}
            value={record.title}
            label={`${record.source} · ${formatDate(record.documentDate)}`}
            status={evidenceStatusLabel(record.status)}
            tone={record.status === 'verified' ? 'verified' : ['needs_review', 'failed', 'rejected'].includes(record.status) ? 'attention' : 'neutral'}
            onPress={() => router.push(`/records/${record.id}`)}
            last={index === Math.min(enterpriseRecords.length, 5) - 1}
          />
        )) : (
          <EmptyState
            title="No production records yet"
            body="Add milk, harvest, eggs or a sale."
            action="Add activity"
            onAction={() => router.push({ pathname: '/add', params: { context: 'enterprise', enterpriseId: enterprise.id, farmId: enterprise.farmId } })}
          />
        )}
      </FarmerSection>

      {(enterprise.trendPct != null || enterprise.trendLabel) ? (
        <Card style={styles.analyticsCard}>
          <H3>Performance snapshot</H3>
          <View style={styles.analyticsRow}>
            <View style={styles.analyticsItem}>
              <Caption>Current output</Caption>
              <Body style={styles.analyticsValue}>{enterprise.productionValue}</Body>
              <Caption>{enterprise.productionMetric}</Caption>
            </View>
            {enterprise.trendPct != null ? (
              <View style={styles.analyticsItem}>
                <Caption>Trend</Caption>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons
                    name={enterprise.trendPct > 0 ? 'trending-up' : enterprise.trendPct < 0 ? 'trending-down' : 'remove'}
                    size={16}
                    color={enterprise.trendPct > 0 ? colors.success : enterprise.trendPct < 0 ? colors.danger : colors.muted}
                  />
                  <Body style={[styles.analyticsValue, { color: enterprise.trendPct > 0 ? colors.success : enterprise.trendPct < 0 ? colors.danger : colors.muted }]}>
                    {enterprise.trendPct > 0 ? '+' : ''}{enterprise.trendPct.toFixed(1)}%
                  </Body>
                </View>
                {enterprise.trendLabel ? <Caption>{enterprise.trendLabel}</Caption> : null}
              </View>
            ) : null}
            <View style={styles.analyticsItem}>
              <Caption>Records</Caption>
              <Body style={styles.analyticsValue}>{enterpriseRecords.length}</Body>
              <Caption>{verifiedCount} verified</Caption>
            </View>
          </View>
        </Card>
      ) : null}

      <View style={styles.quickActions}>
        {actions.map((action) => (
          <Pressable
            key={action.label}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            onPress={() => router.push({ pathname: action.route as never, params: { enterpriseId: enterprise.id, farmId: enterprise.farmId } })}
            style={styles.quickAction}
          >
            <Text style={styles.quickActionText}>{action.label}</Text>
          </Pressable>
        ))}
      </View>
    </AppShell>
  );
}

function DairyRows({ enterprise }: { enterprise: Enterprise }) {
  const dairy = parseDairySummary(enterprise);
  return (
    <>
      {dairy.cattle ? <FarmerRow value={`${dairy.cattle} cattle`} label="Herd" /> : null}
      {dairy.lactating ? <FarmerRow value={`${dairy.lactating} lactating`} label="In milk" /> : null}
      <FarmerRow value={dairy.milk} label="Approximate milk / day" detail={dairy.buyer} last />
    </>
  );
}

function textMentions(record: EvidenceRecord, enterprise: Enterprise | null) {
  if (!enterprise) return false;
  const haystack = `${record.title} ${record.category} ${record.source}`.toLowerCase();
  return haystack.includes(enterprise.sector.toLowerCase());
}

const styles = StyleSheet.create({
  lead: { color: colors.muted, marginTop: spacing.sm, marginBottom: spacing.md },
  analyticsCard: { marginTop: spacing.lg },
  analyticsRow: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.md, flexWrap: 'wrap' },
  analyticsItem: { gap: 2, minWidth: 80 },
  analyticsValue: { fontWeight: '900', fontSize: 18, color: colors.ink },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xxl },
  quickAction: { minHeight: 48, minWidth: 104, flexGrow: 1, borderRadius: radius.md, backgroundColor: colors.brandDark, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  quickActionText: { color: '#fff', fontWeight: '800', fontSize: 15 }
});
