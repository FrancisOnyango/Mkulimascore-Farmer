import '@/lib/debug/bootstrap';
import React, { useEffect } from 'react';
import { Alert, Linking, View } from 'react-native';
import { Body, H2 } from '@/components/Typography';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import { colors } from '@/constants/theme';
import { AppDataProvider } from '@/context/AppDataContext';

type StartupBoundaryState = { error: Error | null };

class StartupBoundary extends React.Component<React.PropsWithChildren, StartupBoundaryState> {
  state: StartupBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): StartupBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.canvas }}>
          <H2 style={{ color: colors.ink, fontSize: 22, fontWeight: '800', marginBottom: 12 }}>Mkulima could not start</H2>
          <Body style={{ color: colors.muted }}>{this.state.error.message || 'Please restart the app.'}</Body>
        </View>
      );
    }
    return this.props.children;
  }
}

function useDeepLinkHandler() {
  useEffect(() => {
    function handleUrl({ url }: { url: string }) {
      try {
        const parsed = new URL(url);
        const path = parsed.pathname.replace(/^\/+/, '');
        const params = Object.fromEntries(parsed.searchParams.entries());
        if (path === 'auth/verify' || path === 'otp') {
          router.replace({ pathname: '/(auth)/otp', params });
        } else if (path.startsWith('farm/')) {
          const farmId = path.split('/')[1];
          if (farmId) router.push({ pathname: '/farm/[id]', params: { id: farmId } });
        } else if (path.startsWith('request/')) {
          const id = path.split('/')[1];
          if (id) router.push({ pathname: '/request/[id]', params: { id } });
        } else if (path === 'notifications') {
          router.push('/notifications');
        } else if (path === 'sync') {
          router.push('/sync');
        }
      } catch {
        // malformed URL — ignore
      }
    }

    void Linking.getInitialURL().then((url) => {
      if (url) handleUrl({ url });
    });

    const subscription = Linking.addEventListener('url', handleUrl);
    return () => subscription.remove();
  }, []);
}

function useOtaUpdates() {
  useEffect(() => {
    if (!Updates.isEnabled) return;
    void (async () => {
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!result.isAvailable) return;
        await Updates.fetchUpdateAsync();
        Alert.alert(
          'Update ready',
          'A new version of Mkulima is ready. Restart now to apply it.',
          [
            { text: 'Later', style: 'cancel' },
            { text: 'Restart', onPress: () => void Updates.reloadAsync() }
          ]
        );
      } catch {
        // OTA check failed — not fatal, cached bundle continues
      }
    })();
  }, []);
}

export default function RootLayout() {
  useDeepLinkHandler();
  useOtaUpdates();
  const stack = (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{
          headerStyle: { backgroundColor: colors.canvas },
          headerShadowVisible: false,
          headerTintColor: colors.ink,
          headerTitleStyle: { fontSize: 17, fontWeight: '700' },
          headerTitleAlign: 'center',
          contentStyle: { backgroundColor: colors.canvas }
        }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="records/index" options={{ title: 'My records' }} />
          <Stack.Screen name="add/index" options={{ title: 'Add', presentation: 'modal' }} />
          <Stack.Screen name="add/production" options={{ title: 'Add production', presentation: 'modal' }} />
          <Stack.Screen name="add/sale" options={{ title: 'Add sale', presentation: 'modal' }} />
          <Stack.Screen name="add/cost" options={{ title: 'Add cost', presentation: 'modal' }} />
          <Stack.Screen name="add/record" options={{ title: 'Add record', presentation: 'modal' }} />
          <Stack.Screen name="add/correction" options={{ title: 'Request correction', presentation: 'modal' }} />
          <Stack.Screen name="farm/[id]" options={{ title: 'Farm' }} />
          <Stack.Screen name="farm/map" options={{ title: 'Farm place' }} />
          <Stack.Screen name="farm/compare" options={{ title: 'Compare markets' }} />
          <Stack.Screen name="places/index" options={{ title: 'Near your farm' }} />
          <Stack.Screen name="places/[id]" options={{ title: 'Place' }} />
          <Stack.Screen name="places/add" options={{ title: 'Add a place', presentation: 'modal' }} />
          <Stack.Screen name="enterprise/[id]" options={{ title: 'Enterprise' }} />
          <Stack.Screen name="request/[id]" options={{ title: 'Request' }} />
          <Stack.Screen name="records/[id]" options={{ title: 'Record' }} />
          <Stack.Screen name="insights/[kind]" options={{ title: 'Insights' }} />
          <Stack.Screen name="insights/weather" options={{ title: 'Weather & early warning' }} />
          <Stack.Screen name="insights/markets" options={{ title: 'Market intelligence' }} />
          <Stack.Screen name="insights/livestock" options={{ title: 'Livestock intelligence' }} />
          <Stack.Screen name="insights/water" options={{ title: 'Water & irrigation' }} />
          <Stack.Screen name="passport" options={{ title: 'Mkulima Passport' }} />
          <Stack.Screen name="ask" options={{ title: 'Ask Mkulima', headerShown: false }} />
          <Stack.Screen name="financing" options={{ title: 'Financing readiness' }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="warnings/[id]" options={{ title: 'Early warning' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="consents" options={{ title: 'My permissions' }} />
          <Stack.Screen name="connect-institution" options={{ title: 'Connect institution' }} />
          <Stack.Screen name="activity" options={{ title: 'Activity' }} />
          <Stack.Screen name="sync" options={{ title: 'Sync' }} />
          <Stack.Screen name="record-planting" options={{ title: 'Record planting' }} />
          <Stack.Screen name="record-harvest" options={{ title: 'Record harvest' }} />
          <Stack.Screen name="record-milk" options={{ title: 'Record milk production' }} />
          <Stack.Screen name="add/planting" options={{ title: 'Record planting', presentation: 'modal' }} />
        </Stack>
    </>
  );

  return (
    <StartupBoundary>
      <AppDataProvider>{stack}</AppDataProvider>
    </StartupBoundary>
  );
}
