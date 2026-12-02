import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AntDesign } from '@expo/vector-icons';
import { AuthShell } from '@/components/AuthShell';
import { Body, Caption, H2 } from '@/components/Typography';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FarmerAppService } from '@/application/FarmerAppService';
import { useAppData } from '@/context/AppDataContext';
import { createAuthService } from '@/lib/auth/AuthService';
import { routeForStep } from '@/lib/onboarding/routes';
import { strings } from '@/constants/strings';
import { colors, radius, spacing } from '@/constants/theme';
import {
  TRIAL_CHALLENGE_ID,
  TRIAL_OTP,
  TRIAL_PHONE,
  TRIAL_PHONE_DISPLAY,
  trialAccessEnabled
} from '@/lib/auth/trialCredentials';

const wordmark = require('../../assets/branding/wordmark.webp');

export default function Welcome() {
  const { refresh } = useAppData();
  const [openingTrial, setOpeningTrial] = useState(false);
  const [trialError, setTrialError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const showTrial = trialAccessEnabled();

  async function signInWithGoogle() {
    setGoogleLoading(true);
    setGoogleError(null);
    try {
      const session = await createAuthService().signInWithGoogle();
      if (session.isNewFarmer) {
        const draft = await FarmerAppService.beginSelfOnboarding('');
        await refresh();
        router.replace(routeForStep(draft.step));
      } else {
        await FarmerAppService.markReturningSession();
        await refresh();
        router.replace('/(tabs)/home');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'GOOGLE_SIGN_IN_CANCELLED') return;
      if (msg === 'GOOGLE_NOT_AVAILABLE') {
        setGoogleError('Google Sign-In needs a development build, not Expo Go.');
        return;
      }
      if (msg === 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is not set') {
        setGoogleError('Google Sign-In is not configured yet.');
        return;
      }
      setGoogleError('Google Sign-In failed. Try again or use your phone number.');
    } finally {
      setGoogleLoading(false);
    }
  }

  async function start(intent: 'new' | 'returning') {
    await FarmerAppService.setOnboardingIntent(intent);
    router.push({ pathname: '/(auth)/phone', params: { intent } });
  }

  async function openSampleFarm() {
    setOpeningTrial(true);
    setTrialError(null);
    try {
      await createAuthService().requestOtp(TRIAL_PHONE);
      await createAuthService().verifyOtp(TRIAL_CHALLENGE_ID, TRIAL_OTP);
      await FarmerAppService.restoreSampleFarm();
      await refresh();
      router.replace('/(tabs)/home');
    } catch {
      setTrialError('The sample farm could not open. Try again, or create a Passport with your own number.');
    } finally {
      setOpeningTrial(false);
    }
  }

  return (
    <AuthShell>
      {/* Brand identity */}
      <View style={styles.identity}>
        <Image source={wordmark} resizeMode="contain" style={styles.wordmark} accessibilityLabel="MkulimaScore" />
        <View style={styles.taglineRow}>
          <View style={styles.taglineDot} />
          <Caption style={styles.tagline}>Agricultural intelligence · Kenya</Caption>
          <View style={styles.taglineDot} />
        </View>
      </View>

      {/* Value proposition */}
      <H2 style={styles.headline}>{strings.welcome.line1}</H2>
      <H2 style={styles.headline}>{strings.welcome.line2}</H2>
      <H2 style={styles.headline}>{strings.welcome.line3}</H2>
      <Body style={styles.support}>{strings.welcome.support}</Body>

      <View style={styles.benefits}>
        <Benefit label={strings.welcome.saved} />
        <Benefit label={strings.welcome.control} />
        <Benefit label={strings.welcome.noLoan} />
      </View>

      {/* Primary actions */}
      <View style={styles.actions}>
        <PrimaryButton label={strings.welcome.start} onPress={() => void start('new')} />
        <PrimaryButton label={strings.welcome.signIn} variant="secondary" onPress={() => void start('returning')} />

        <View style={styles.orRow}>
          <View style={styles.orLine} />
          <Caption style={styles.orText}>or</Caption>
          <View style={styles.orLine} />
        </View>

        <Pressable
          onPress={() => void signInWithGoogle()}
          disabled={googleLoading}
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
          style={({ pressed }) => [styles.googleBtn, pressed && { opacity: 0.85 }, googleLoading && { opacity: 0.6 }]}
        >
          <AntDesign name="google" size={18} color="#4285F4" />
          <Body style={styles.googleBtnText}>
            {googleLoading ? 'Signing in...' : 'Continue with Google'}
          </Body>
        </Pressable>

        {googleError ? <Caption style={styles.googleError}>{googleError}</Caption> : null}
      </View>

      {/* Trial access (staging/demo only) */}
      {showTrial ? (
        <View style={styles.trial}>
          <Caption style={styles.trialEyebrow}>{strings.welcome.trialTitle}</Caption>
          <Body style={styles.trialBody}>{strings.welcome.trialBody}</Body>
          <View style={styles.creds}>
            <View style={styles.cred}>
              <Caption style={styles.credLabel}>{strings.welcome.trialPhone}</Caption>
              <Body style={styles.credValue}>{TRIAL_PHONE_DISPLAY}</Body>
            </View>
            <View style={styles.cred}>
              <Caption style={styles.credLabel}>{strings.welcome.trialCode}</Caption>
              <Body style={styles.credValue}>{TRIAL_OTP}</Body>
            </View>
          </View>
          <Pressable
            onPress={() => void openSampleFarm()}
            disabled={openingTrial}
            accessibilityRole="button"
            accessibilityLabel={strings.welcome.trialAction}
            style={({ pressed }) => [styles.trialButton, pressed && { opacity: 0.85 }, openingTrial && { opacity: 0.5 }]}
          >
            <Body style={styles.trialButtonText}>{openingTrial ? 'Opening sample farm...' : strings.welcome.trialAction}</Body>
          </Pressable>
          {trialError ? <Caption style={styles.trialError}>{trialError}</Caption> : null}
        </View>
      ) : null}
    </AuthShell>
  );
}

function Benefit({ label }: { label: string }) {
  return (
    <View style={styles.benefit}>
      <View style={styles.benefitDot} />
      <Body style={styles.benefitText}>{label}</Body>
    </View>
  );
}

const styles = StyleSheet.create({
  identity: { alignItems: 'center', marginBottom: spacing.xxl, marginTop: spacing.xl },
  wordmark: { width: 260, height: 72 },
  taglineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  taglineDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.brand },
  tagline: { color: colors.brand, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  headline: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.ink },
  support: { marginTop: spacing.md, color: colors.muted, maxWidth: 360 },
  benefits: { marginTop: spacing.xl, gap: spacing.sm },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  benefitDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  benefitText: { color: colors.text, fontSize: 15, fontWeight: '700', flex: 1 },
  actions: { marginTop: spacing.xxl, gap: spacing.sm },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.xs },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  orText: { color: colors.faint },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  googleBtnText: { color: colors.ink, fontWeight: '700' },
  googleError: { color: colors.danger, fontWeight: '600', textAlign: 'center' },
  trial: {
    marginTop: spacing.xl,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line
  },
  trialEyebrow: { color: colors.brand, fontWeight: '800' },
  trialBody: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: spacing.xs },
  creds: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  cred: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md },
  credLabel: { color: colors.faint, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  credValue: { color: colors.ink, fontSize: 16, fontWeight: '800', marginTop: 4 },
  trialButton: { minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: spacing.md },
  trialButtonText: { color: colors.brandDark, fontSize: 15, fontWeight: '800' },
  trialError: { color: colors.danger, fontSize: 13, fontWeight: '700', marginTop: spacing.sm }
});
