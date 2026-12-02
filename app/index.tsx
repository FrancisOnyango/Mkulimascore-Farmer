import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Redirect } from 'expo-router';
import { colors } from '@/constants/theme';
import type { OnboardingStep } from '@/domain/types';

const wordmark = require('../assets/branding/wordmark.webp');

export default function Index() {
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    const handle = setTimeout(() => {
      void (async () => {
        try {
          const [{ getAccessToken }, { FarmerAppService }, { routeForStep }] = await Promise.all([
            import('@/lib/auth/tokenStore'),
            import('@/application/FarmerAppService'),
            import('@/lib/onboarding/routes')
          ]);
          const token = await getAccessToken();
          if (!token) {
            setTarget('/(auth)/welcome');
            return;
          }
          const session = await FarmerAppService.getSessionState();
          if (session.kind === 'self_onboarded' && session.step !== 'done') {
            setTarget(routeForStep(session.step as OnboardingStep));
            return;
          }
          setTarget('/(tabs)/home');
        } catch {
          setTarget('/(auth)/welcome');
        }
      })();
    }, 50);
    return () => clearTimeout(handle);
  }, []);

  if (!target) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas }}>
        <Image source={wordmark} resizeMode="contain" style={{ width: 220, height: 60 }} accessibilityLabel="MkulimaScore" />
      </View>
    );
  }
  return <Redirect href={target as never} />;
}
