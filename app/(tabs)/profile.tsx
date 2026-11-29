import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, H1 } from '@/components/Typography';
import { FarmerRow, FarmerSection } from '@/components/FarmerUX';
import { AskBar } from '@/components/AskBar';
import { useAppData } from '@/context/AppDataContext';
import { BrandMark } from '@/components/BrandMark';
import { colors, radius, shadow, spacing } from '@/constants/theme';
import { createAuthService } from '@/lib/auth/AuthService';
import { consentStatusLabel } from '@/lib/copy/status';

export default function Profile() {
  const { passport, consents, settings } = useAppData();
  const [signingOut, setSigningOut] = useState(false);
  if (!passport) return <AppShell><Body>Loading profile...</Body></AppShell>;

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

  const connected = consents.filter((item) => item.status === 'active' || item.status === 'pending');

  return (
    <AppShell ask={{ screen: 'profile' }}>
      <View style={styles.hero}>
        <BrandMark size={48} light />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroKicker}>Mkulima Passport</Text>
          <H1 style={styles.heroTitle}>{passport.displayName || 'Farmer'}</H1>
          <Caption style={styles.heroCopy}>{passport.location || passport.phoneMasked}</Caption>
        </View>
      </View>
      <View style={{ marginTop: spacing.lg }}>
        <AskBar hint="How is my Passport looking?" onPress={() => router.push({ pathname: '/ask', params: { screen: 'profile' } })} />
      </View>

      <FarmerSection title="Mkulima Passport" action="Open" onAction={() => router.push('/passport')}>
        <FarmerRow value="Identity, farm and enterprises" label="Your agricultural profile" onPress={() => router.push('/passport')} last />
      </FarmerSection>

      <FarmerSection title="Data & permissions" detail="You control who can use your information.">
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
          <FarmerRow value="No sharing yet" label="A SACCO or cooperative only sees what you choose to share." onPress={() => router.push('/consents')} />
        )}
        <FarmerRow value="Connect a cooperative" label="Create a membership request" onPress={() => router.push('/connect-institution')} last />
      </FarmerSection>

      <FarmerSection title="App">
        <FarmerRow value="Notifications" label="Weather and important updates only" onPress={() => router.push('/notifications')} />
        <FarmerRow value="Language" label={settings.language === 'sw' ? 'Kiswahili' : 'English'} onPress={() => router.push('/settings')} />
        <FarmerRow value="Saved updates" label="See what is still on this phone" onPress={() => router.push('/sync')} />
        <FarmerRow value="Records" label="Documents and evidence" onPress={() => router.push('/records')} last />
      </FarmerSection>

      <FarmerSection title="Help">
        <FarmerRow value="Passport" label="Your farm identity on this phone" onPress={() => router.push('/passport')} />
        <FarmerRow value="Who can see this?" label="Only you, until you share" onPress={() => router.push('/consents')} last />
      </FarmerSection>

      <FarmerSection title="Account">
        <FarmerRow value="Edit display name" label="Change how your name appears on this phone" onPress={() => router.push('/add/correction')} />
        <FarmerRow value="Export my data" label="Download a copy of your Passport and records" onPress={() => router.push('/passport')} />
        <FarmerRow value="Delete account" label="Remove all data from this phone" onPress={() => router.push('/settings')} last />
      </FarmerSection>

      <Pressable onPress={() => void signOut()} disabled={signingOut} accessibilityRole="button" accessibilityLabel="Sign out" style={({ pressed }) => [styles.logout, pressed && { opacity: 0.82 }]}>
        <Text style={styles.logoutText}>{signingOut ? 'Signing out...' : 'Sign out'}</Text>
      </Pressable>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.midnight, borderRadius: radius.xl, padding: spacing.lg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', ...shadow.lift },
  heroKicker: { color: '#95A3EC', fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: spacing.xs },
  heroTitle: { color: '#fff' },
  heroCopy: { color: '#DADAF0', marginTop: spacing.xs },
  logout: { minHeight: 48, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.surfaceGlass, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xl, marginBottom: spacing.md },
  logoutText: { color: colors.danger, fontWeight: '800', fontSize: 15 }
});
