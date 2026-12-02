import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true
  })
});

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function scheduleDailyFarmBriefing(params: {
  title: string;
  body: string;
  hour?: number;
  minute?: number;
}): Promise<string | null> {
  const granted = await requestNotificationPermission();
  if (!granted) return null;

  // Cancel any existing daily briefing
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const existing = scheduled.find((n) => n.content.data?.type === 'daily_briefing');
  if (existing) await Notifications.cancelScheduledNotificationAsync(existing.identifier);

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: params.title,
      body: params.body,
      sound: true,
      data: { type: 'daily_briefing' }
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: params.hour ?? 7,
      minute: params.minute ?? 0
    }
  });
  return id;
}

export async function sendUrgentFarmAlert(params: {
  title: string;
  body: string;
  route?: string;
}): Promise<string | null> {
  const granted = await requestNotificationPermission();
  if (!granted) return null;

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: params.title,
      body: params.body,
      sound: true,
      data: { type: 'urgent_alert', route: params.route ?? '/(tabs)/home' }
    },
    trigger: { seconds: 1, type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL }
  });
  return id;
}

export async function cancelAllFarmNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
