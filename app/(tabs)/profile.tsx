import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { FarmerRow, FarmerSection } from '@/components/FarmerUX';
import { AskBar } from '@/components/AskBar';
import { useAppData } from '@/context/AppDataContext';
import { BrandMark } from '@/components/BrandMark';
import { colors, radius, shadow, spacing } from '@/constants/theme';
import { createAuthService } from '@/lib/auth/AuthService';
import { consentStatusLabel } from '@/lib/copy/status';
import type { VerificationState } from '@/domain/types';

function verificationBadge(state: VerificationState, sw: boolean) {
  switch (state) {
    case 'verified':     return { label: sw ? 'Imethibitishwa' : 'Verified',     bg: colors.successSoft, text: colors.success, icon: 'checkmark-circle' as const };
    case 'supported':    return { label: sw ? 'Sehemu' : 'Partial corroboration', bg: colors.infoSoft,    text: colors.info,    icon: 'globe-outline' as const };
    case 'needs_review': return { label: sw ? 'Ukaguzi' : 'Needs review',         bg: colors.warningSoft, text: colors.warning, icon: 'alert-circle-outline' as const };
    default:             return { label: sw ? 'Inasubiri' : 'Pending',            bg: colors.accentSoft,  text: colors.brand,   icon: 'time-outline' as const };
  }
}

export default function Profile() {
  const { passport, farms, enterprises, selectedFarmId, consents, settings } = useAppData();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    void ScreenCapture.preventScreenCaptureAsync();
    return () => { void ScreenCapture.allowScreenCaptureAsync(); };
  }, []);

  if (!passport) return <AppShell><Body>Loading profile...</Body></AppShell>;

  const sw = settings.language === 'sw';
  const farm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const farmEnterprises = enterprises.filter((e) => e.farmId === farm?.id);

  // Profile completeness (4 attributes × 25%)
  let completeness = 0;
  if (passport.phoneMasked) completeness += 25;
  if (farm?.latitude != null) completeness += 25;
  if ((farm?.reportedArea ?? 0) > 0 || (farm?.measuredArea ?? 0) > 0) completeness += 25;
  if (farmEnterprises.length > 0) completeness += 25;

  const verState = farm?.verification ?? 'reported';
  const vb = verificationBadge(verState, sw);
  const connected = consents.filter((item) => item.status === 'active' || item.status === 'pending');

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await createAuthService().signOut();
      router.replace('/(auth)/welcome');
    } catch {
      Alert.alert('Could not sign out', 'Please try again.');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <AppShell ask={{ screen: 'profile' }}>

      {/* ── Mkulima Passport Card ───────────────────────────────────────────── */}
      <View style={styles.passportCard}>
        {/* Decorative corner accent */}
        <View style={styles.cardGlow} pointerEvents="none" />

        {/* Header row */}
        <View style={styles.cardHeader}>
          <BrandMark size={28} light />
          <Caption style={styles.cardKicker}>MKULIMA PASSPORT</Caption>
          <View style={{ flex: 1 }} />
          <View style={[styles.verBadge, { backgroundColor: vb.bg + '33' }]}>
            <Ionicons name={vb.icon} size={12} color={vb.text === colors.success ? '#6FEEAD' : vb.text} />
            <Caption style={[styles.verBadgeText, { color: vb.text === colors.success ? '#6FEEAD' : vb.text }]}>
              {vb.label}
            </Caption>
          </View>
        </View>

        {/* Farmer name */}
        <H2 style={styles.cardName}>{passport.displayName || (sw ? 'Mkulima' : 'Farmer')}</H2>
        <Caption style={styles.cardSub}>
          {[farm?.location ?? passport.location, passport.phoneMasked].filter(Boolean).join('  ·  ')}
        </Caption>

        {/* Metrics row */}
        <View style={styles.cardMetrics}>
          <View style={styles.cardMetric}>
            <H2 style={styles.cardMetricNum}>{farms.length}</H2>
            <Caption style={styles.cardMetricLabel}>{sw ? 'Mashamba' : 'Farms'}</Caption>
          </View>
          <View style={styles.cardMetricDivider} />
          <View style={styles.cardMetric}>
            <H2 style={styles.cardMetricNum}>{enterprises.length}</H2>
            <Caption style={styles.cardMetricLabel}>{sw ? 'Biashara' : 'Enterprises'}</Caption>
          </View>
          <View style={styles.cardMetricDivider} />
          <View style={styles.cardMetric}>
            <H2 style={styles.cardMetricNum}>{consents.filter(c => c.status === 'active').length}</H2>
            <Caption style={styles.cardMetricLabel}>{sw ? 'Washirika' : 'Partners'}</Caption>
          </View>
        </View>

        {/* Completeness bar */}
        <View style={styles.completenessRow}>
          <View style={styles.completenessTrack}>
            <View style={[styles.completenessBar, { width: `${completeness}%` }]} />
          </View>
          <Caption style={styles.completenesPct}>{completeness}%</Caption>
        </View>
        <Caption style={styles.completenessLabel}>
          {completeness === 100
            ? (sw ? 'Wasifu umekamilika' : 'Profile complete')
            : (sw ? 'Ukamilishaji wa wasifu' : 'Profile completeness')}
        </Caption>
      </View>

      {/* ── Verification shortcut (if not fully verified) ───────────────────── */}
      {farm && verState !== 'verified' ? (
        <Pressable
          style={styles.verifyCard}
          onPress={() => router.push({ pathname: '/farm/verify', params: { farmId: farm.id } })}
          accessibilityRole="button"
          accessibilityLabel={sw ? 'Angalia uthibitisho wa shamba' : 'View farm verification'}
        >
          <View style={[styles.verifyIconWrap, { backgroundColor: vb.bg }]}>
            <Ionicons name={vb.icon} size={20} color={vb.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Body style={styles.verifyTitle}>
              {sw ? 'Uthibitisho wa shamba' : 'Farm verification'}
            </Body>
            <Caption style={styles.verifySub}>
              {verState === 'needs_review'
                ? (sw ? 'Kuna tatizo linalohitaji ufafanuzi' : 'A discrepancy needs your attention')
                : (sw ? 'Thibitisha maelezo ya shamba lako' : 'Confirm your farm details')}
            </Caption>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </Pressable>
      ) : null}

      {/* ── Ask bar ─────────────────────────────────────────────────────────── */}
      <View style={{ marginBottom: spacing.lg }}>
        <AskBar hint={sw ? 'Pasipoti yangu inaonekana vipi?' : 'How is my Passport looking?'} onPress={() => router.push({ pathname: '/ask', params: { screen: 'profile' } })} />
      </View>

      {/* ── Enterprise tags ─────────────────────────────────────────────────── */}
      {farmEnterprises.length > 0 ? (
        <View style={styles.enterpriseSection}>
          <Eyebrow style={styles.sectionKicker}>{sw ? 'Biashara zangu' : 'My enterprises'}</Eyebrow>
          <View style={styles.enterpriseTags}>
            {farmEnterprises.map((e) => (
              <View key={e.id} style={styles.enterpriseTag}>
                <Ionicons name="leaf-outline" size={12} color={colors.earthMid} />
                <Body style={styles.enterpriseTagText}>{e.name}</Body>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* ── Passport section ─────────────────────────────────────────────────── */}
      <FarmerSection title={sw ? 'Mkulima Passport' : 'Mkulima Passport'} action={sw ? 'Fungua' : 'Open'} onAction={() => router.push('/passport')}>
        <FarmerRow value={sw ? 'Utambulisho, shamba na biashara' : 'Identity, farm and enterprises'} label={sw ? 'Wasifu wako wa kilimo' : 'Your agricultural profile'} onPress={() => router.push('/passport')} last />
      </FarmerSection>

      {/* ── Data & permissions ───────────────────────────────────────────────── */}
      <FarmerSection title={sw ? 'Data na ruhusa' : 'Data & permissions'} detail={sw ? 'Wewe unaamua nani anaweza kutumia habari zako.' : 'You control who can use your information.'}>
        {connected.length ? connected.map((item, index) => (
          <FarmerRow
            key={item.id}
            value={item.institution}
            label={item.purpose}
            status={consentStatusLabel(item.status)}
            tone={item.status === 'active' ? 'verified' : 'attention'}
            onPress={() => router.push('/consents')}
            last={false}
          />
        )) : (
          <FarmerRow value={sw ? 'Hakuna ushirikiano bado' : 'No sharing yet'} label={sw ? 'SACCO au ushirika huona tu unachochagua kushiriki.' : 'A SACCO or cooperative only sees what you choose to share.'} onPress={() => router.push('/consents')} />
        )}
        <FarmerRow value={sw ? 'Maombi ya data' : 'Data requests'} label={sw ? 'Maombi kutoka kwa taasisi' : 'Requests from lenders and cooperatives'} onPress={() => router.push('/request')} />
        <FarmerRow value={sw ? 'Unganisha ushirika' : 'Connect a cooperative'} label={sw ? 'Unda ombi la uanachama' : 'Create a membership request'} onPress={() => router.push('/connect-institution')} last />
      </FarmerSection>

      {/* ── App settings ─────────────────────────────────────────────────────── */}
      <FarmerSection title={sw ? 'Programu' : 'App'}>
        <FarmerRow value={sw ? 'Arifa' : 'Notifications'} label={sw ? 'Hali ya hewa na sasisho muhimu tu' : 'Weather and important updates only'} onPress={() => router.push('/notifications')} />
        <FarmerRow value={sw ? 'Lugha' : 'Language'} label={sw ? 'Kiswahili' : 'English'} onPress={() => router.push('/settings')} />
        <FarmerRow value={sw ? 'Masasisho yaliyohifadhiwa' : 'Saved updates'} label={sw ? 'Angalia yaliyopo kwenye simu hii' : 'See what is still on this phone'} onPress={() => router.push('/sync')} />
        <FarmerRow value={sw ? 'Rekodi' : 'Records'} label={sw ? 'Nyaraka na ushahidi' : 'Documents and evidence'} onPress={() => router.push('/records')} last />
      </FarmerSection>

      {/* ── Help ─────────────────────────────────────────────────────────────── */}
      <FarmerSection title={sw ? 'Msaada' : 'Help'}>
        <FarmerRow value={sw ? 'Pasipoti' : 'Passport'} label={sw ? 'Utambulisho wako wa shamba kwenye simu hii' : 'Your farm identity on this phone'} onPress={() => router.push('/passport')} />
        <FarmerRow value={sw ? 'Nani anaweza kuona hii?' : 'Who can see this?'} label={sw ? 'Wewe tu, hadi ushiriki' : 'Only you, until you share'} onPress={() => router.push('/consents')} last />
      </FarmerSection>

      {/* ── Account ──────────────────────────────────────────────────────────── */}
      <FarmerSection title={sw ? 'Akaunti' : 'Account'}>
        <FarmerRow value={sw ? 'Hariri jina' : 'Edit display name'} label={sw ? 'Badilisha jinsi jina lako linavyoonekana' : 'Change how your name appears on this phone'} onPress={() => router.push('/add/correction')} />
        <FarmerRow value={sw ? 'Hamisha data yangu' : 'Export my data'} label={sw ? 'Pakua nakala ya Pasipoti na rekodi zako' : 'Download a copy of your Passport and records'} onPress={() => router.push('/passport')} />
        <FarmerRow value={sw ? 'Futa akaunti' : 'Delete account'} label={sw ? 'Ondoa data yote kwenye simu hii' : 'Remove all data from this phone'} onPress={() => router.push('/settings')} last />
      </FarmerSection>

      {/* ── Sign out ─────────────────────────────────────────────────────────── */}
      <Pressable
        onPress={() => void signOut()}
        disabled={signingOut}
        accessibilityRole="button"
        accessibilityLabel={sw ? 'Ondoka' : 'Sign out'}
        style={({ pressed }) => [styles.logout, pressed && { opacity: 0.82 }]}
      >
        <Ionicons name="log-out-outline" size={16} color={colors.danger} />
        <Body style={styles.logoutText}>
          {signingOut ? (sw ? 'Inatoka...' : 'Signing out...') : (sw ? 'Ondoka' : 'Sign out')}
        </Body>
      </Pressable>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  // Passport card
  passportCard: {
    backgroundColor: colors.midnight,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    ...shadow.lift
  },
  cardGlow: {
    position: 'absolute',
    top: -60,
    right: -60,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: colors.brand,
    opacity: 0.07
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg
  },
  cardKicker: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5
  },
  verBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill
  },
  verBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },

  cardName: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '800',
    lineHeight: 34,
    letterSpacing: -0.5,
    marginBottom: 4
  },
  cardSub: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: spacing.lg
  },

  cardMetrics: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radius.md,
    marginBottom: spacing.md,
    overflow: 'hidden'
  },
  cardMetric: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: 2
  },
  cardMetricDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginVertical: spacing.sm
  },
  cardMetricNum: { color: '#fff', fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  cardMetricLabel: { color: 'rgba(255,255,255,0.45)', fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },

  // Completeness bar
  completenessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 4
  },
  completenessTrack: {
    flex: 1,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 2,
    overflow: 'hidden'
  },
  completenessBar: {
    height: 4,
    backgroundColor: colors.brand,
    borderRadius: 2
  },
  completenesPct: { color: 'rgba(255,255,255,0.65)', fontSize: 12, fontWeight: '800', minWidth: 36, textAlign: 'right' },
  completenessLabel: { color: 'rgba(255,255,255,0.35)', fontSize: 10, fontWeight: '600' },

  // Verify shortcut card
  verifyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceWarm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    marginBottom: spacing.lg,
    ...shadow.card
  },
  verifyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center'
  },
  verifyTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  verifySub: { color: colors.muted, fontSize: 12, marginTop: 2, lineHeight: 17 },

  // Enterprise tags
  enterpriseSection: { marginBottom: spacing.lg },
  sectionKicker: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm
  },
  enterpriseTags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  enterpriseTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.earthSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.earthMid + '33'
  },
  enterpriseTagText: { color: colors.earthMid, fontSize: 13, fontWeight: '700' },

  // Sign out
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 48,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.surfaceGlass,
    marginTop: spacing.xl,
    marginBottom: spacing.md
  },
  logoutText: { color: colors.danger, fontWeight: '800', fontSize: 15 }
});
