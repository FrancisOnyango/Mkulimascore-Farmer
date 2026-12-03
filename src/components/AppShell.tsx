import React from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Body, Caption } from '@/components/Typography';
import { AskFab } from '@/components/AskFab';
import { colors, layout, radius, shadow, spacing } from '@/constants/theme';
import { useAppData } from '@/context/AppDataContext';
import { useMobileLayout } from '@/hooks/useMobileLayout';
import type { AskScreen } from '@/domain/ask';

export function AppShell({
  children,
  scroll = true,
  contentStyle,
  ask
}: {
  children: React.ReactNode;
  scroll?: boolean;
  contentStyle?: ViewStyle;
  ask?: { screen: AskScreen; farmId?: string };
}) {
  const { refreshing, refreshError, offline, lastUpdatedAt, lastSyncAt, refresh } = useAppData();
  const { screenPad, scrollBottom } = useMobileLayout();
  const padStyle = { paddingHorizontal: screenPad };
  const content = (
    <View style={[styles.content, padStyle, { paddingTop: spacing.md }, contentStyle]}>
      {children}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottom(Boolean(ask)) }]}
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.brand} colors={[colors.brand]} />}
        >
          {refreshError ? (
            <Pressable onPress={() => void refresh()} style={[styles.errorBanner, padStyle]}>
              <Body style={styles.errorTitle}>We could not refresh your farm data</Body>
              <Body style={styles.errorAction}>Tap to try again</Body>
            </Pressable>
          ) : null}
          {offline ? (
            <Pressable onPress={() => void refresh()} style={[styles.offlineBanner, padStyle]} accessibilityRole="button">
              <Body style={styles.offlineTitle}>You are offline</Body>
              <Caption style={styles.offlineText}>Showing what is saved on this phone. Tap to try again when you have a signal.</Caption>
            </Pressable>
          ) : null}
          {lastUpdatedAt && !refreshing ? (
            <Caption style={[styles.freshness, padStyle]}>
              Updated {lastUpdatedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
              {lastSyncAt ? ` · Synced` : ''}
            </Caption>
          ) : null}
          {content}
        </ScrollView>
      ) : (
        content
      )}
      {ask ? <AskFab screen={ask.screen} farmId={ask.farmId} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, backgroundColor: colors.canvas },
  content: { flex: 1, width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center' },
  errorBanner: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(224,85,53,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(224,85,53,0.30)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md
  },
  errorTitle: { flex: 1, color: '#FF7055', fontSize: 14, fontWeight: '800' },
  errorAction: { color: colors.brand, fontSize: 14, fontWeight: '800' },
  offlineBanner: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(224,123,48,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(224,123,48,0.28)',
    ...shadow.card
  },
  offlineTitle: { color: colors.warmInk, fontWeight: '800' },
  offlineText: { marginTop: 2 },
  freshness: { marginTop: spacing.xs, fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.28)' }
});
