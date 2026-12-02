import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, layout } from '@/constants/theme';
import { getStrings } from '@/constants/strings';
import { useAppData } from '@/context/AppDataContext';
import { useMobileLayout } from '@/hooks/useMobileLayout';

function TabIcon({ name, focused }: { name: keyof typeof Ionicons.glyphMap; focused: boolean }) {
  return (
    <Ionicons
      name={name}
      size={focused ? layout.tabBarIcon + 1 : layout.tabBarIcon}
      color={focused ? colors.brand : colors.faint}
    />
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
        tabBarActiveTintColor: colors.brandDark,
        tabBarInactiveTintColor: colors.muted,
        tabBarHideOnKeyboard: true,
        tabBarAllowFontScaling: false,
        tabBarStyle: {
          height: tabBarHeight,
          paddingTop: 4,
          paddingBottom: tabBottomInset,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: 'rgba(14,59,34,0.10)',
          backgroundColor: colors.surfaceGlass,
          elevation: 8,
          shadowColor: colors.brandDark,
          shadowOpacity: Platform.OS === 'ios' ? 0.12 : 0.16,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: -6 }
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
          tabBarIcon: ({ focused }) => <TabIcon name={focused ? 'cash' : 'cash-outline'} focused={focused} />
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
