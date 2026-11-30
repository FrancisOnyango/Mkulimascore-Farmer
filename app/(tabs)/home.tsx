import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { EmptyState } from '@/components/EmptyState';
import { HomeSkeleton } from '@/components/Skeleton';
import { BrandMark } from '@/components/BrandMark';
import { useAppData } from '@/context/AppDataContext';
import { colors, radius, shadow, spacing } from '@/constants/theme';
import { useMobileLayout } from '@/hooks/useMobileLayout';
import type { FarmWeather, SoilProfile, CropIndicator } from '@/domain/types';

// ── Intelligence translation ────────────────────────────────────────────────

function timeGreeting(language: string, name: string): string {
  const h = new Date().getHours();
  const first = (name || 'Farmer').split(' ')[0];
  if (language === 'sw') {
    const slot = h < 12 ? 'asubuhi' : h < 17 ? 'mchana' : 'jioni';
    return `Habari za ${slot}, ${first}!`;
  }
  const slot = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
  return `Good ${slot}, ${first}!`;
}

type Advisory = { headline: string; body: string };

function buildAdvisory(params: {
  sw: boolean;
  weather?: FarmWeather;
  soil?: SoilProfile;
  crop?: CropIndicator;
}): Advisory {
  const { sw, weather, soil, crop } = params;

  const rain = weather?.rainProbabilityPct ?? 0;
  const temp = weather?.temperatureHighC ?? 0;

  if (rain > 70) return {
    headline: sw ? 'Mvua inatarajiwa' : 'Rain expected',
    body: sw
      ? 'Angalia mifereji ya maji na uhifadhi wa mazao yaliyovunwa.'
      : 'Check your drainage channels and protect harvested produce from rain.'
  };

  if (temp > 36) return {
    headline: sw ? 'Joto kali leo' : 'Very hot conditions today',
    body: sw
      ? 'Lipa maji mazao yako na ufugaji. Pumzika wakati wa mchana.'
      : 'Water your crops and livestock. Avoid heavy work during midday.'
  };

  if (crop?.conditionClass === 'stress_likely') return {
    headline: sw ? 'Angalia mazao yako' : 'Your crops need attention',
    body: sw
      ? 'Setilaiti inagundua tatizo. Tembelea shamba na uangalie dalili za kunyauka au wadudu.'
      : 'Satellite has detected a problem. Visit your field and check for wilting or pests.'
  };

  if (crop?.conditionClass === 'stress_possible') return {
    headline: sw ? 'Mazao yako yanaonyesha dalili' : 'Some stress detected in your crop',
    body: sw
      ? 'Angalia shamba lako kwa karibu katika siku zijazo.'
      : 'Monitor your field closely over the coming days.'
  };

  if (soil?.phClass === 'strongly_acidic' || soil?.phClass === 'moderately_acidic') return {
    headline: sw ? 'Udongo una asidi nyingi' : 'Soil may be too acidic',
    body: sw
      ? 'Udongo wenye asidi nyingi hupunguza mavuno. Chokaa inaweza kusaidia.'
      : 'Highly acidic soil reduces yields. Liming can help restore balance.'
  };

  if (soil?.phClass === 'slightly_acidic') return {
    headline: sw ? 'Udongo wako una asidi kidogo' : 'Your soil may be slightly acidic',
    body: sw
      ? 'Mazao mengi hustawi katika udongo wenye pH ya wastani. Fikiria kupima udongo.'
      : 'Most crops grow better in balanced soil. A soil test can guide any treatment.'
  };

  if (rain > 40) return {
    headline: sw ? 'Mvua inawezekana' : 'Some rain possible',
    body: sw
      ? 'Kuna nafasi ya mvua. Angalia hali ya hewa kabla ya kufanya kazi shambani.'
      : 'There is a chance of rain. Monitor the weather before field operations.'
  };

  return {
    headline: sw ? 'Shamba linaonekana sawa' : 'Farm looking well today',
    body: sw
      ? 'Endelea kusimamia mazao yako na rekodi shughuli zako za shamba.'
      : 'Keep monitoring your crops and record your farm activities.'
  };
}

type WxLevel = 'rain' | 'hot' | 'ok';
type WxLine = { temp: string; condition: string; level: WxLevel; icon: keyof typeof Ionicons.glyphMap };

function buildWxLine(weather?: FarmWeather, sw = false): WxLine | null {
  if (!weather) return null;
  const rain = weather.rainProbabilityPct ?? 0;
  const temp = weather.temperatureHighC ?? 0;
  if (rain > 70) return { temp: `${temp}°C`, condition: sw ? 'Mvua inatarajiwa' : 'Rain expected', level: 'rain', icon: 'rainy-outline' };
  if (rain > 40) return { temp: `${temp}°C`, condition: sw ? 'Mvua inawezekana' : 'Rain possible', level: 'rain', icon: 'partly-sunny-outline' };
  if (temp > 36) return { temp: `${temp}°C`, condition: sw ? 'Joto kali' : 'Very hot', level: 'hot', icon: 'sunny-outline' };
  return { temp: `${temp}°C`, condition: (weather.condition || 'Clear').split(' ')[0] ?? 'Clear', level: 'ok', icon: 'partly-sunny-outline' } as WxLine;
}

// ── Quick actions ────────────────────────────────────────────────────────────

function quickActions(sw: boolean) {
  return [
    {
      icon: 'leaf-outline' as const,
      title: sw ? 'Mazao yangu' : 'My crops',
      sub: sw ? 'Hali ya mazao' : 'Check crop conditions',
      route: '/insights/crop',
      accent: '#247A56'
    },
    {
      icon: 'layers-outline' as const,
      title: sw ? 'Udongo wangu' : 'My soil',
      sub: sw ? 'Jua ardhi yako' : 'Understand your land',
      route: '/insights/soil',
      accent: colors.brandDark
    },
    {
      icon: 'create-outline' as const,
      title: sw ? 'Rekodi shughuli' : 'Record activity',
      sub: sw ? 'Mauzo, gharama, mavuno' : 'Sales, expenses, harvest',
      route: '/(tabs)/money',
      accent: '#946018'
    },
    {
      icon: 'cash-outline' as const,
      title: sw ? 'Kupata mkopo' : 'Get financing',
      sub: sw ? 'Fursa za fedha' : 'Explore opportunities',
      route: '/financing',
      accent: colors.clay
    }
  ] as const;
}

// ── Screen ───────────────────────────────────────────────────────────────────

export default function Home() {
  const {
    ready,
    passport,
    farms,
    weather,
    soilProfiles,
    cropIndicators,
    notifications,
    settings,
    selectedFarmId,
    refresh,
    refreshError
  } = useAppData();
  const { screenPad } = useMobileLayout();

  if (!ready || !passport) {
    return (
      <AppShell>
        {refreshError
          ? <EmptyState title="Could not load" body={refreshError} action="Try again" onAction={() => void refresh()} />
          : <HomeSkeleton />}
      </AppShell>
    );
  }

  const sw = settings.language === 'sw';
  const farm = farms.find((f) => f.id === selectedFarmId) ?? farms[0];
  const farmWeather = weather.find((w) => w.farmId === farm?.id) ?? weather[0];
  const soil = soilProfiles.find((p) => p.farmId === farm?.id) ?? soilProfiles[0];
  const crop = cropIndicators.find((c) => c.farmId === farm?.id) ?? cropIndicators[0];
  const unread = notifications.filter((n) => !n.read).length;

  const hello = timeGreeting(settings.language, passport.displayName);
  const advisory = buildAdvisory({ sw, weather: farmWeather, soil, crop });
  const wx = buildWxLine(farmWeather, sw);
  const farmArea = farm?.reportedArea ? `${farm.reportedArea} ${farm.areaUnit || 'acres'}` : null;
  const today = new Date().toLocaleDateString(sw ? 'sw-KE' : 'en-KE', {
    weekday: 'long', day: 'numeric', month: 'long'
  });
  const actions = quickActions(sw);

  return (
    <AppShell>
      {/* ── Hero header ────────────────────────────────────────────────────── */}
      <View style={[styles.hero, { marginHorizontal: -screenPad, paddingHorizontal: screenPad }]}>
        <View style={styles.heroTop}>
          <BrandMark size={40} light />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.hello} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
              {hello}
            </Text>
            {farm ? (
              <Text style={styles.farmLine} numberOfLines={1}>
                {farm.name}{farmArea ? ` · ${farmArea}` : ''}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={() => router.push('/notifications')}
            accessibilityRole="button"
            accessibilityLabel={`Notifications${unread ? `, ${unread} unread` : ''}`}
            style={styles.bell}
          >
            <Ionicons name="notifications-outline" size={22} color="#fff" />
            {unread > 0 ? (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Weather line */}
        {wx ? (
          <View style={styles.wxRow}>
            <Text style={styles.wxTemp}>{wx.temp}</Text>
            <View style={[styles.wxPill, wx.level !== 'ok' && styles.wxPillActive]}>
              <Ionicons name={wx.icon} size={13} color={wx.level === 'ok' ? '#95A3EC' : '#fff'} />
              <Text style={[styles.wxCondition, wx.level !== 'ok' && styles.wxConditionActive]}>
                {wx.condition}
              </Text>
            </View>
          </View>
        ) : null}

        <Text style={styles.dateText}>{today}</Text>
      </View>

      {/* ── Advisory card ───────────────────────────────────────────────────── */}
      <Pressable
        style={styles.advisory}
        onPress={() => router.push({ pathname: '/ask', params: { screen: 'home' } })}
        accessibilityRole="button"
        accessibilityLabel={advisory.headline}
      >
        <Text style={styles.advisoryKicker}>{sw ? 'Fanya leo' : 'What to do today'}</Text>
        <Text style={styles.advisoryHeadline}>{advisory.headline}</Text>
        <Text style={styles.advisoryBody}>{advisory.body}</Text>
        <View style={styles.listenRow}>
          <Ionicons name="volume-high-outline" size={16} color={colors.brand} />
          <Text style={styles.listenText}>{sw ? 'Sikiliza ushauri' : 'Listen to this advice'}</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.brand} style={{ marginLeft: 'auto' }} />
        </View>
      </Pressable>

      {/* ── Ask Mkulima — prominent voice button ───────────────────────────── */}
      <Pressable
        onPress={() => router.push('/ask')}
        style={styles.askBtn}
        accessibilityRole="button"
        accessibilityLabel={sw ? 'Uliza Mkulima' : 'Ask Mkulima'}
      >
        <View style={styles.askMicCircle}>
          <Ionicons name="mic" size={22} color={colors.brandDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.askTitle}>{sw ? 'Uliza Mkulima' : 'Ask Mkulima'}</Text>
          <Text style={styles.askSub}>{sw ? 'Sema kwa lugha yako' : 'Speak in your own language'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.brand} />
      </Pressable>

      {/* ── Quick actions 2×2 grid ──────────────────────────────────────────── */}
      <Text style={styles.actionsKicker}>{sw ? 'Tunaweza kukusaidia?' : 'How can we help you?'}</Text>
      <View style={styles.actionsGrid}>
        {actions.map((action) => (
          <Pressable
            key={action.route}
            onPress={() => router.push(action.route as never)}
            style={styles.actionCard}
            accessibilityRole="button"
            accessibilityLabel={action.title}
          >
            <View style={[styles.actionIconWrap, { backgroundColor: action.accent + '1A' }]}>
              <Ionicons name={action.icon} size={22} color={action.accent} />
            </View>
            <Text style={styles.actionTitle}>{action.title}</Text>
            <Text style={styles.actionSub} numberOfLines={2}>{action.sub}</Text>
          </Pressable>
        ))}
      </View>
    </AppShell>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Hero
  hero: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    marginBottom: spacing.lg,
    backgroundColor: colors.midnight,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: spacing.sm },
  hello: { color: '#fff', fontSize: 22, fontWeight: '800', lineHeight: 28 },
  farmLine: { color: '#DADAF0', fontSize: 13, fontWeight: '700', marginTop: 3 },

  // Bell
  bell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  bellBadge: {
    position: 'absolute',
    top: 7,
    right: 7,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.clay,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: colors.midnight
  },
  bellBadgeText: { color: '#fff', fontSize: 9, fontWeight: '900', lineHeight: 11 },

  // Weather
  wxRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  wxTemp: { color: '#fff', fontSize: 28, fontWeight: '800', lineHeight: 32 },
  wxPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  wxPillActive: { backgroundColor: 'rgba(80,93,195,0.4)' },
  wxCondition: { color: '#95A3EC', fontSize: 13, fontWeight: '700' },
  wxConditionActive: { color: '#fff' },
  dateText: { color: '#95A3EC', fontSize: 12, fontWeight: '600' },

  // Advisory
  advisory: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    borderLeftWidth: 4,
    borderLeftColor: colors.brand,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    ...shadow.card
  },
  advisoryKicker: {
    color: colors.brand,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm
  },
  advisoryHeadline: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 28,
    marginBottom: spacing.sm
  },
  advisoryBody: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: spacing.md
  },
  listenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line
  },
  listenText: { color: colors.brand, fontWeight: '800', fontSize: 13 },

  // Ask Mkulima
  askBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderColor: colors.brand + '44',
    padding: spacing.lg,
    marginBottom: spacing.lg,
    minHeight: 72
  },
  askMicCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card
  },
  askTitle: { color: colors.brandDark, fontSize: 17, fontWeight: '800' },
  askSub: { color: colors.muted, fontSize: 13, marginTop: 2 },

  // Quick actions
  actionsKicker: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: spacing.md
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg
  },
  actionCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.surfaceGlass,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    minHeight: 110,
    justifyContent: 'flex-start',
    ...shadow.card
  },
  actionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm
  },
  actionTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', marginBottom: 3 },
  actionSub: { color: colors.muted, fontSize: 12, lineHeight: 17 }
});
