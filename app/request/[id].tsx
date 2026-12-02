import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { StatusPill } from '@/components/StatusPill';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FarmerAppService } from '@/application/FarmerAppService';
import { useAppData } from '@/context/AppDataContext';
import type { InstitutionRequest } from '@/domain/types';
import { colors, radius, spacing } from '@/constants/theme';
import { formatDate } from '@/lib/utils/format';

export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [request, setRequest] = useState<InstitutionRequest | null>(null);
  const { records } = useAppData();
  useEffect(() => { if (id) void FarmerAppService.getRequest(id).then(setRequest); }, [id]);
  if (!request) return <AppShell><Body>Loading request...</Body></AppShell>;

  const relatedRecords = records.filter((r) =>
    request.items.some((item) => r.title.toLowerCase().includes(item.toLowerCase()) || r.category.toLowerCase().includes(item.toLowerCase()))
  );
  const isOpen = request.status === 'open';
  const dueStatus: 'attention' | 'neutral' = request.dueDate && new Date(request.dueDate) < new Date(Date.now() + 3 * 86400000) ? 'attention' : 'neutral';

  return (
    <AppShell>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Eyebrow>{request.institution}</Eyebrow>
          <H2 style={{ marginTop: spacing.sm }}>{request.title}</H2>
        </View>
        <StatusPill
          label={request.status === 'open' ? 'Open' : request.status === 'completed' ? 'Completed' : request.status === 'expired' ? 'Expired' : 'Withdrawn'}
          tone={request.status === 'completed' ? 'verified' : request.status === 'open' ? 'attention' : 'neutral'}
        />
      </View>
      <Body style={styles.reason}>{request.reason}</Body>
      {request.dueDate ? (
        <View style={styles.dueRow}>
          <Ionicons name="time-outline" size={14} color={dueStatus === 'attention' ? colors.danger : colors.muted} />
          <Caption style={{ color: dueStatus === 'attention' ? colors.danger : colors.muted }}>Due {formatDate(request.dueDate)}</Caption>
        </View>
      ) : null}

      <Card style={{ marginTop: spacing.xl }}>
        <H3>Requested information</H3>
        <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
          {request.items.map((item) => (
            <View key={item} style={styles.itemRow}>
              <Ionicons name="document-outline" size={16} color={colors.muted} />
              <Body style={{ flex: 1 }}>{item}</Body>
              <Pressable
                onPress={() => router.push({ pathname: '/add/record', params: { requestId: request.id, institution: request.institution, category: item } } as never)}
                style={styles.uploadBtn}
                accessibilityRole="button"
              >
                <Caption style={styles.uploadBtnText}>Upload</Caption>
              </Pressable>
            </View>
          ))}
        </View>
      </Card>

      {relatedRecords.length ? (
        <Card style={{ marginTop: spacing.md }}>
          <H3>Records you may already have</H3>
          <Body style={{ marginTop: spacing.sm, color: colors.muted }}>These records may satisfy part or all of this request. Check with {request.institution} before assuming they are sufficient.</Body>
          {relatedRecords.slice(0, 3).map((record) => (
            <Pressable key={record.id} onPress={() => router.push(`/records/${record.id}`)} style={styles.recordRow} accessibilityRole="button">
              <Ionicons name="document-text-outline" size={16} color={colors.brand} />
              <View style={{ flex: 1 }}>
                <Body style={{ fontWeight: '700' }}>{record.title}</Body>
                <Caption>{record.source} · {formatDate(record.documentDate)}</Caption>
              </View>
              <StatusPill label={record.status === 'verified' ? 'Verified' : 'Saved'} tone={record.status === 'verified' ? 'verified' : 'neutral'} />
            </Pressable>
          ))}
        </Card>
      ) : null}

      <Card style={{ marginTop: spacing.md, backgroundColor: colors.warm }}>
        <H3>Your rights</H3>
        <Body style={{ marginTop: spacing.sm }}>Institutions should only request information within an authorized purpose and consent scope. Uploading a record does not guarantee financing. You can review or withdraw permissions at any time.</Body>
      </Card>

      <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
        {isOpen ? (
          <PrimaryButton
            label="Upload requested record"
            onPress={() => router.push({ pathname: '/add/record', params: { requestId: request.id, institution: request.institution, category: request.items[0] ?? 'Evidence' } } as never)}
          />
        ) : null}
        <PrimaryButton label="Review my permissions" variant="secondary" onPress={() => router.push('/consents')} />
      </View>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  reason: { color: colors.muted, marginTop: spacing.md, marginBottom: spacing.sm },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  uploadBtn: { minHeight: 32, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.brandDark, alignItems: 'center', justifyContent: 'center' },
  uploadBtnText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  recordRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line, marginTop: spacing.sm }
});
