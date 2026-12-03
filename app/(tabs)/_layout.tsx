import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, layout, radius, spacing } from '@/constants/theme';
import { getStrings } from '@/constants/strings';
import { useAppData } from '@/context/AppDataContext';
import { useMobileLayout } from '@/hooks/useMobileLayout';

function TabIcon({ name, focused }: { name: keyof typeof Ionicons.glyphMap; focused: boolean }) {
  return (
    <Ionicons
      name={name}
      size={focused ? layout.tabBarIcon + 1 : layout.tabBarIcon}
      color={focused ? colors.brand : 'rgba(255,255,255,0.40)'}
    />
  );
}

function ScanTabIcon({ focused }: { focused: boolean }) {
  return (
    <View style={[styles.scanCircle, focused && styles.scanCircleActive]}>
      <Ionicons name="scan-outline" size={22} color={focused ? '#0D1007' : colors.brand} />
    </View>
  );
}

export default function TabsLayout() {
  const { settings } = useAppData();
  const strings = getStrings(settings.language);
  const { tabBarHeight, tabBottomInset, compact } = useMobileLayout();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: 'rgba(255,255,255,0.40)',
        tabBarHideOnKeyboard: true,
        tabBarAllowFontScaling: false,
        tabBarStyle: {
          height: tabBarHeight,
          paddingTop: 6,
          paddingBottom: tabBottomInset,
          borderTopWidth: 1,
          borderTopColor: 'rgba(255,255,255,0.08)',
          backgroundColor: '#0D1007',
          elevation: 20,
          shadowColor: '#000000',
          shadowOpacity: Platform.OS === 'ios' ? 0.5 : 0.6,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: -4 }
        },
        tabBarItemStyle: {
          paddingTop: 2,
          paddingBottom: 0
        },
        tabBarLabelStyle: {
          fontSize: compact ? 9 : layout.tabBarLabel,
          fontWeight: '700',
          marginTop: 1,
          marginBottom: 0
        },
        tabBarLabelPosition: 'below-icon'
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: strings.tabs.home,
          tabBarAccessibilityLabel: strings.tabs.home,
          tabBarIcon: ({ focused }) => <TabIcon name={focused ? 'home' : 'home-outline'} focused={focused} />
        }}
      />
      <Tabs.Screen
        name="farm"
        options={{
          title: strings.tabs.farm,
          tabBarAccessibilityLabel: strings.tabs.farm,
          tabBarIcon: ({ focused }) => <TabIcon name={focused ? 'leaf' : 'leaf-outline'} focused={focused} />
        }}
      />
      <Tabs.Screen
        name="money"
        options={{
          title: strings.tabs.money,
          tabBarAccessibilityLabel: strings.tabs.money,
          tabBarIcon: ({ focused }) => <ScanTabIcon focused={focused} />,
          tabBarLabel: () => null,
          tabBarItemStyle: { paddingTop: 0, marginTop: -6 }
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: strings.tabs.profile,
          tabBarAccessibilityLabel: strings.tabs.profile,
          tabBarIcon: ({ focused }) => <TabIcon name={focused ? 'person' : 'person-outline'} focused={focused} />
        }}
      />
      {/* Hidden screens — accessible via router.push but not shown as tabs */}
      <Tabs.Screen name="activity" options={{ href: null }} />
      <Tabs.Screen name="insights" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  scanCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(163,217,74,0.15)',
    borderWidth: 2,
    borderColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCircleActive: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  }
});
