import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { DataRow } from '@/components/DataRow';
import { Input } from '@/components/Input';
import { PrimaryButton } from '@/components/PrimaryButton';
import { StatusPill } from '@/components/StatusPill';
import { useAppData } from '@/context/AppDataContext';
import { BrandMark } from '@/components/BrandMark';
import { FarmerAppService } from '@/application/FarmerAppService';
import { colors, spacing } from '@/constants/theme';
import { strings } from '@/constants/strings';
import { formatDate } from '@/lib/utils/format';
import { passportNextActions } from '@/lib/passport/nextActions';
import { profileTimeline } from '@/lib/intelligence/timeline';
import { incomeSnapshot } from '@/lib/intelligence/income';

export default function PassportScreen() {
  const { passport, farms, enterprises, consents, financing, records, activity, refresh } = useAppData();
  const [nationalId, setNationalId] = useState('');
  const [savingId, setSavingId] = useState(false);

  useEffect(() => {
    void ScreenCapture.preventScreenCaptureAsync();
    return () => { void ScreenCapture.allowScreenCaptureAsync(); };
  }, []);
  if (!passport) return <AppShell><Body>Loading passport...</Body></AppShell>;
  const activeConsents = consents.filter((consent) => consent.status === 'active');
  const nextActions = passportNextActions({ passport, farms, enterprises, records, consents, activity });
  const timeline = profileTimeline({ passport, farms, enterprises, records, consents });
  const income = incomeSnapshot(activity, enterprises);
  const readinessItems = [
    { label: 'Identity', complete: Boolean(passport.displayName), next: 'Add your name' },
    { label: 'National ID', complete: Boolean(passport.hasNationalId), next: 'Add national ID for SACCO matching' },
    { label: 'Farm', complete: farms.length > 0, next: 'Add a farm' },
    { label: 'Place', complete: Boolean(farms[0]?.latitude && farms[0]?.longitude), next: 'Mark farm place' },
    { label: 'Enterprises', complete: enterprises.length > 0, next: 'Add an enterprise' },
    { label: 'Records', complete: passport.evidenceStatus.toLowerCase() !== 'none' && passport.evidenceStatus !== 'No records yet', next: 'Add a production record' },
    { label: 'Institution', complete: consents.length > 0 || passport.affiliations.length > 0, next: 'Connect a cooperative' }
  ];
  const strength = readinessItems.filter((item) => item.complete).length >= 4 ? 'Strong farm profile' : readinessItems.filter((item) => item.complete).length >= 2 ? 'Good progress' : 'Just getting started';
  const improve = nextActions.map((item) => item.title);

  async function saveNationalId() {
    setSavingId(true);
    try {
      await FarmerAppService.saveNationalId(nationalId);
      setNationalId('');
      await refresh();
      Alert.alert('Saved on this phone', 'National ID is added by you. SACCOs and banks usually match members by this number.');
    } catch {
      Alert.alert('Could not save', 'Enter a valid national ID number and try again.');
    } finally {
      setSavingId(false);
    }
  }

  return (
    <AppShell>
      <View style={styles.brandRow}>
        <BrandMark size={40} />
        <View style={{ flex: 1 }}>
          <Eyebrow>Mkulima Passport</Eyebrow>
          <H2 style={{ marginTop: spacing.sm }}>{passport.displayName || 'Your Passport'}</H2>
          <Caption>{passport.location || 'Location can be added later'}</Caption>
        </View>
      </View>

      <Card style={styles.hero}>
        <View style={styles.heroRail} />
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Caption style={styles.heroCaption}>Identity</Caption>
            <H3 style={styles.heroText}>{passport.identityVerified ? 'Verified identity' : 'Needs verification'}</H3>
            <Caption style={styles.heroCaption}>{passport.evidenceStatus}</Caption>
          </View>
          <StatusPill label={strength} tone={improve.length ? 'attention' : 'verified'} />
        </View>
      </Card>

      <Card style={{ marginTop: spacing.md }}>
        <Caption>Strengthen my profile</Caption>
        <H3 style={{ marginTop: spacing.xs }}>{strength}</H3>
        <Body style={{ marginTop: spacing.sm }}>What you can do next. Not a score — just what institutions find most useful.</Body>
        <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
          {nextActions.length ? nextActions.map((item) => (
            <Pressable key={item.id} style={styles.checkRow} onPress={() => router.push(item.route as never)} accessibilityRole="button">
              <Caption style={styles.check}>Next</Caption>
              <View style={{ flex: 1 }}>
                <Body>{item.title}</Body>
                <Caption>{item.why}</Caption>
              </View>
            </Pressable>
          )) : readinessItems.map((item) => (
            <View key={item.label} style={styles.checkRow}>
              <Caption style={[styles.check, item.complete && styles.checkComplete]}>{item.complete ? 'Yes' : '—'}</Caption>
              <Body>{item.complete ? item.label : item.next}</Body>
            </View>
          ))}
        </View>
      </Card>

      <Card style={{ marginTop: spacing.md }}>
        <DataRow label="Phone" value={passport.phoneMasked} />
        <DataRow
          label="National ID"
          value={passport.hasNationalId ? `${passport.nationalIdMasked ?? 'Added'} · Added by you` : 'Not added yet'}
        />
        <DataRow label="Location" value={passport.location} />
        <DataRow label="Evidence" value={passport.evidenceStatus} />
        <DataRow label="Freshness" value={passport.recordFreshness} />
        <DataRow label="Last updated" value={formatDate(passport.lastUpdated)} last />
      </Card>
      {!passport.hasNationalId ? (
        <Card style={{ marginTop: spacing.md }}>
          <Caption>National ID for SACCO and bank matching</Caption>
          <H3 style={{ marginTop: spacing.xs }}>Add your ID number</H3>
          <Body style={{ marginTop: spacing.sm }}>Added by you until verified. Full number stays on this phone; Passport shows a masked value.</Body>
          <Input
            label="National ID"
            value={nationalId}
            onChangeText={setNationalId}
            keyboardType="number-pad"
            placeholder="e.g. 12345678"
            hint="Optional now. Useful when an institution looks you up."
          />
          <PrimaryButton label={savingId ? 'Saving...' : 'Save national ID'} disabled={savingId || !nationalId.trim()} onPress={() => void saveNationalId()} />
        </Card>
      ) : null}
      <Card style={styles.trustCard}>
        <H3>Keep your farm profile current</H3>
        <Body style={{ marginTop: spacing.sm }}>Adding records regularly — production, sales, costs — makes your profile more useful when you choose to share it with an institution.</Body>
        <View style={styles.trustActions}>
          <StatusPill label={`${activeConsents.length} active permission${activeConsents.length === 1 ? '' : 's'}`} tone="verified" />
          <Body style={styles.trustLink} onPress={() => router.push('/consents')}>Review permissions</Body>
        </View>
      </Card>
      {farms.length > 0 ? (
        <View style={styles.visitCard}>
          <View style={styles.visitCardTop}>
            <View style={styles.visitIconWrap}>
              <Ionicons name="home-outline" size={22} color="rgba(255,255,255,0.8)" />
            </View>
            <View style={{ flex: 1 }}>
              <Caption style={{ color: '#D8E8DE' }}>Farm verification</Caption>
              <H3 style={styles.visitCardTitle}>Confirm your farm information</H3>
            </View>
          </View>
          <Body style={styles.visitCardBody}>
            A verification officer visits your farm to confirm boundaries, land size, and enterprise details. This strengthens your farm profile.
          </Body>
          <Pressable
            style={styles.visitBtn}
            onPress={() => router.push(`/request-visit?farmId=${farms[0]?.id ?? ''}` as never)}
            accessibilityRole="button"
          >
            <Body style={styles.visitBtnText}>Arrange a farm visit</Body>
          </Pressable>
        </View>
      ) : null}
      {timeline.length ? (
        <Card style={{ marginTop: spacing.md }}>
          <Caption>How your record is growing</Caption>
          <H3 style={{ marginTop: spacing.xs }}>Farm profile timeline</H3>
          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            {timeline.map((event) => (
              <View key={event.id} style={styles.listRow}>
                <View style={styles.dot} />
                <View style={{ flex: 1 }}>
                  <Body>{event.title}</Body>
                  <Caption>{event.detail}{event.at ? ` · ${formatDate(event.at)}` : ''}</Caption>
                </View>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {income.line ? (
        <Card style={{ marginTop: spacing.md }}>
          <Caption>Income and sales</Caption>
          <H3 style={{ marginTop: spacing.xs }}>Recent farm money</H3>
          <Body style={{ marginTop: spacing.sm }}>{income.line}</Body>
          {income.buyers.length ? <Caption style={{ marginTop: spacing.sm }}>Buyers: {income.buyers.join(' · ')}</Caption> : null}
          <Caption style={{ marginTop: spacing.sm }}>Not full accounts. Only what you saved.</Caption>
        </Card>
      ) : null}

      <Section title="Affiliations" values={passport.affiliations} />
      <Section title="Farms" values={farms.map((farm) => `${farm.name} - ${farm.location}`)} />
      <Section title="Enterprises" values={enterprises.map((enterprise) => `${enterprise.sector} - ${enterprise.productionValue}`)} />
      <Section title="Permitted financing information" values={financing.map((item) => `${item.institution} - ${item.purpose}`)} />
      <Section title="Active permissions" values={activeConsents.map((item) => `${item.institution}: ${item.scopes.join(', ')}`)} />

      <Caption style={styles.note}>{strings.disclaimer}</Caption>
    </AppShell>
  );
}

function Section({ title, values }: { title: string; values: string[] }) {
  return (
    <Card style={{ marginTop: spacing.md }}>
      <H3>{title}</H3>
      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        {values.length ? values.map((value) => (
          <View key={value} style={styles.listRow}>
            <View style={styles.dot} />
            <Body style={{ flex: 1 }}>{value}</Body>
          </View>
        )) : <Caption>None currently shown.</Caption>}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  hero: { marginTop: spacing.xl, backgroundColor: colors.brandDark, borderColor: colors.brandDark, overflow: 'hidden' },
  heroRail: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: colors.info },
  heroCaption: { color: '#D8E8DE' },
  heroText: { color: '#fff', marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  listRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.brand, marginTop: 8 },
  note: { marginTop: spacing.xxl, textAlign: 'center' },
  trustCard: { marginTop: spacing.md, backgroundColor: colors.surfaceAlt },
  trustActions: { marginTop: spacing.lg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  trustLink: { color: colors.info, fontWeight: '800' },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden', marginTop: spacing.lg },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: colors.brand },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  check: { width: 22, color: colors.muted, fontWeight: '900' },
  checkComplete: { color: colors.success },

  visitCard: {
    marginTop: spacing.md,
    backgroundColor: colors.midnight,
    borderRadius: 20,
    padding: spacing.lg,
    overflow: 'hidden',
  },
  visitCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: spacing.md },
  visitIconWrap: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  visitCardTitle: { color: '#fff', marginTop: 2 },
  visitCardBody: { color: '#DADAF0', fontSize: 14, lineHeight: 21, marginBottom: spacing.lg },
  visitBtn: {
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
  },
  visitBtnText: { color: colors.midnight, fontSize: 15, fontWeight: '800' },
});
