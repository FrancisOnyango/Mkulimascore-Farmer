import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as Speech from 'expo-speech';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getSectorMeta } from '@/lib/sectors';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, Eyebrow, H1, H2, H3 } from '@/components/Typography';
import { EmptyState } from '@/components/EmptyState';
import { HomeSkeleton } from '@/components/Skeleton';
import { BrandMark } from '@/components/BrandMark';
import { InsightCard } from '@/components/InsightCard';
import { useAppData } from '@/context/AppDataContext';
import { colors, radius, shadow, spacing } from '@/constants/theme';
import { useMobileLayout } from '@/hooks/useMobileLayout';
import { scheduleDailyFarmBriefing } from '@/lib/notifications/farmNotifications';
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

type AdvisoryPriority = 'urgent' | 'advisory' | 'watch' | 'clear';

type Advisory = {
  priority: AdvisoryPriority;
  headline: string;
  body: string;
  source: string;
  action?: string;
};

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
    priority: 'urgent',
    headline: sw ? 'Mvua inatarajiwa leo' : 'Heavy rain expected today',
    body: sw
      ? 'Angalia mifereji ya maji na uhifadhi wa mazao yaliyovunwa. Epuka kufanya kazi kwenye udongo uliolowa.'
      : 'Check your drainage channels and protect harvested produce. Avoid working on waterlogged soil.',
    source: sw ? 'Utabiri wa hali ya hewa · sasa hivi' : 'Weather forecast · live',
    action: sw ? 'Angalia hali ya hewa' : 'View weather details'
  };

  if (temp > 36) return {
    priority: 'urgent',
    headline: sw ? 'Joto kali linatarajiwa' : 'Extreme heat warning',
    body: sw
      ? 'Lipa maji mazao yako na ufugaji mapema asubuhi au jioni. Pumzika wakati wa mchana na ulinde mifugo kutoka kwa jua.'
      : 'Water your crops and livestock in the early morning or evening. Rest during midday and shade your livestock.',
    source: sw ? 'Utabiri wa hali ya hewa · sasa hivi' : 'Weather forecast · live',
    action: sw ? 'Angalia hali ya hewa' : 'View weather details'
  };

  if (crop?.conditionClass === 'stress_likely') return {
    priority: 'urgent',
    headline: sw ? 'Mazao yako yanahitaji msaada' : 'Your crops need immediate attention',
    body: sw
      ? 'Setilaiti inagundua tatizo kubwa kwenye shamba lako. Tembelea shamba haraka na uangalie dalili za kunyauka, wadudu au magonjwa.'
      : 'Satellite has detected a significant problem on your farm. Visit your field promptly and look for signs of wilting, pests or disease.',
    source: sw ? 'Uchunguzi wa setilaiti · leo' : 'Satellite observation · today',
    action: sw ? 'Angalia hali ya mazao' : 'View crop health'
  };

  if (crop?.conditionClass === 'stress_possible') return {
    priority: 'advisory',
    headline: sw ? 'Angalia mazao yako kwa karibu' : 'Some crop stress detected',
    body: sw
      ? 'Uchunguzi wa setilaiti unaonyesha mabadiliko madogo ya rangi kwenye shamba. Angalia shamba lako katika siku zijazo.'
      : 'Satellite imagery shows minor spectral changes on your farm. Monitor your field closely over the coming days.',
    source: sw ? 'Uchunguzi wa setilaiti · juzi' : 'Satellite observation · yesterday',
    action: sw ? 'Angalia hali ya mazao' : 'View crop health'
  };

  if (soil?.phClass === 'strongly_acidic' || soil?.phClass === 'moderately_acidic') return {
    priority: 'advisory',
    headline: sw ? 'Udongo una asidi nyingi' : 'Soil acidity limiting yields',
    body: sw
      ? 'Modeli ya anga inagundua pH ya chini kwenye eneo lako. Udongo wenye asidi nyingi hupunguza upatikanaji wa virutubisho. Chokaa inaweza kusaidia kurejesha usawa.'
      : 'The spatial model estimates low pH in your area. Highly acidic soil reduces nutrient availability. Liming can help restore balance.',
    source: sw ? 'Modeli ya udongo wa anga · wiki iliyopita' : 'Spatial soil model · last week',
    action: sw ? 'Angalia hali ya udongo' : 'View soil profile'
  };

  if (soil?.phClass === 'slightly_acidic') return {
    priority: 'watch',
    headline: sw ? 'Udongo wako una asidi kidogo' : 'Slightly acidic soil detected',
    body: sw
      ? 'Mazao mengi hustawi katika udongo wenye pH ya wastani. Fikiria kupima udongo ili kupata ushauri sahihi.'
      : 'Most crops grow best in balanced soil. Consider a soil test for precise treatment guidance.',
    source: sw ? 'Modeli ya udongo wa anga' : 'Spatial soil model'
  };

  if (rain > 40) return {
    priority: 'watch',
    headline: sw ? 'Mvua inawezekana' : 'Rain possible today',
    body: sw
      ? 'Kuna nafasi ya mvua. Angalia hali ya hewa kabla ya kuanza kazi kubwa shambani au kunyunyizia dawa.'
      : 'There is a reasonable chance of rain. Check conditions before starting major field operations or applying sprays.',
    source: sw ? 'Utabiri wa hali ya hewa · saa 6 zilizopita' : 'Weather forecast · 6 hours ago',
    action: sw ? 'Angalia hali ya hewa' : 'View weather'
  };

  return {
    priority: 'clear',
    headline: sw ? 'Shamba linaonekana sawa leo' : 'Farm looking well today',
    body: sw
      ? 'Hakuna tahadhari inayohitajika kwa sasa. Endelea kusimamia mazao yako na rekodi shughuli zako za shamba.'
      : 'No alerts at this time. Keep monitoring your crops and recording your farm activities regularly.',
    source: sw ? 'Mifumo yote ya akili · hivi karibuni' : 'All intelligence systems · recently updated'
  };
}

type WxLevel = 'rain' | 'hot' | 'ok';
type WxLine = { temp: string; condition: string; level: WxLevel; icon: keyof typeof Ionicons.glyphMap };

function buildWxLine(weather?: FarmWeather, sw = false): WxLine | null {
  if (!weather) return null;
  const rain = weather.rainProbabilityPct ?? 0;
  const temp = weather.temperatureHighC ?? 0;
  if (rain > 70) return { temp: `${temp}°`, condition: sw ? 'Mvua inatarajiwa' : 'Rain expected', level: 'rain', icon: 'rainy-outline' };
  if (rain > 40) return { temp: `${temp}°`, condition: sw ? 'Mvua inawezekana' : 'Rain possible', level: 'rain', icon: 'partly-sunny-outline' };
  if (temp > 36) return { temp: `${temp}°`, condition: sw ? 'Joto kali' : 'Very hot', level: 'hot', icon: 'sunny-outline' };
  return { temp: `${temp}°`, condition: (weather.condition || 'Clear').split(' ')[0] ?? 'Clear', level: 'ok', icon: 'partly-sunny-outline' } as WxLine;
}

function conditionIcon(condition: string): keyof typeof Ionicons.glyphMap {
  const c = (condition || '').toLowerCase();
  if (c.includes('rain') || c.includes('storm') || c.includes('shower') || c.includes('drizzle')) return 'rainy-outline';
  if (c.includes('cloud') || c.includes('overcast')) return 'cloudy-outline';
  if (c.includes('sun') || c.includes('clear')) return 'sunny-outline';
  if (c.includes('fog') || c.includes('mist') || c.includes('haze')) return 'cloud-outline';
  return 'partly-sunny-outline';
}

function formatForecastDay(dayStr: string, index: number, sw: boolean): string {
  if (index === 0) return sw ? 'Leo' : 'Today';
  if (index === 1) return sw ? 'Kesho' : 'Tomorrow';
  try {
    const d = new Date(dayStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString(sw ? 'sw-KE' : 'en-KE', { weekday: 'short' });
    }
  } catch {}
  return dayStr.slice(0, 3);
}

const PRIORITY_META: Record<AdvisoryPriority, { label: string; labelSw: string; bg: string; text: string; border: string }> = {
  urgent:   { label: 'Action needed',  labelSw: 'Hatua inahitajika', bg: 'rgba(224,85,53,0.14)',  text: '#FF7055',  border: '#E05535' },
  advisory: { label: 'Advisory',       labelSw: 'Ushauri',           bg: 'rgba(224,123,48,0.14)', text: '#F0A050',  border: '#E07B30' },
  watch:    { label: 'Watch',          labelSw: 'Angalia',           bg: 'rgba(91,196,232,0.12)', text: '#7DD4F0',  border: '#5BC4E8' },
  clear:    { label: 'All clear',      labelSw: 'Hali nzuri',        bg: 'rgba(163,217,74,0.12)', text: '#A3D94A',  border: '#A3D94A' }
};

function quickActions(sw: boolean) {
  return [
    {
      icon: 'leaf' as const,
      title: sw ? 'Mazao yangu' : 'My crops',
      sub: sw ? 'Angalia hali ya mazao' : 'Satellite health check',
      route: '/insights/crop',
      accent: '#A3D94A',
      bg: 'rgba(163,217,74,0.10)'
    },
    {
      icon: 'layers' as const,
      title: sw ? 'Udongo wangu' : 'My soil',
      sub: sw ? 'pH, unyevu, rutuba' : 'pH, moisture, nutrients',
      route: '/insights/soil',
      accent: '#E07B30',
      bg: 'rgba(224,123,48,0.10)'
    },
    {
      icon: 'create' as const,
      title: sw ? 'Rekodi shughuli' : 'Record activity',
      sub: sw ? 'Upandaji, mavuno, mauzo, gharama' : 'Planting, harvest, sales, costs',
      route: '/add',
      accent: '#A3D94A',
      bg: 'rgba(163,217,74,0.10)'
    },
    {
      icon: 'cash' as const,
      title: sw ? 'Kupata mkopo' : 'Get financing',
      sub: sw ? 'Mikopo, bima, pembejeo' : 'Matched products for your farm',
      route: '/financing-start',
      accent: '#5BC4E8',
      bg: 'rgba(91,196,232,0.10)'
    }
  ] as const;
}

// ── Animated pulse ring ──────────────────────────────────────────────────────

function PulseRing({ color }: { color: string }) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.6, duration: 1200, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1,   duration: 0,    useNativeDriver: true })
        ]),
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0,   duration: 1200, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0.5, duration: 0,    useNativeDriver: true })
        ])
      ])
    ).start();
  }, [opacity, scale]);

  return (
    <Animated.View
      style={[
        styles.pulseRing,
        { borderColor: color, transform: [{ scale }], opacity }
      ]}
      pointerEvents="none"
    />
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────

export default function Home() {
  const {
    ready,
    passport,
    farms,
    enterprises,
    weather,
    soilProfiles,
    cropIndicators,
    notifications,
    settings,
    selectedFarmId,
    insights,
    markets,
    outbox,
    refresh,
    refreshError
  } = useAppData();
  const { screenPad } = useMobileLayout();
  const [speaking, setSpeaking] = useState(false);

  // Schedule a daily 7am farm briefing when urgent weather is detected
  const farmWeatherEarly = weather.find((w) => w.farmId === selectedFarmId) ?? weather[0];
  useEffect(() => {
    if (!ready || !farmWeatherEarly) return;
    const rain = farmWeatherEarly.rainProbabilityPct ?? 0;
    const temp = farmWeatherEarly.temperatureHighC ?? 0;
    const sw = settings.language === 'sw';
    if (rain > 70) {
      void scheduleDailyFarmBriefing({
        title: sw ? 'Mvua inatarajiwa leo' : 'Heavy rain expected today',
        body: sw
          ? 'Angalia mifereji ya maji na uhifadhi wa mazao yaliyovunwa.'
          : 'Check your drainage channels and protect harvested produce.'
      });
    } else if (temp > 36) {
      void scheduleDailyFarmBriefing({
        title: sw ? 'Joto kali linatarajiwa' : 'Extreme heat warning',
        body: sw
          ? 'Lipa maji mazao yako mapema asubuhi au jioni.'
          : 'Water your crops in the early morning or evening.'
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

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
  const unsynced = outbox.filter((item) => item.state !== 'SYNCED').length;
  const farmEnterprises = farm ? enterprises.filter((e) => e.farmId === farm.id) : enterprises;
  const dairyEnterprise = farmEnterprises.find((e) => e.sector === 'Dairy') ?? null;
  const cropEnterprise = farmEnterprises.find((e) => e.sector !== 'Dairy' && !['Poultry', 'Livestock', 'Beef', 'Goats & sheep', 'Pigs', 'Camels', 'Rabbits', 'Beekeeping'].includes(e.sector)) ?? null;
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
  const pm = PRIORITY_META[advisory.priority];

  function handleListen() {
    if (speaking) {
      void Speech.stop();
      setSpeaking(false);
    } else {
      setSpeaking(true);
      void Speech.speak(`${advisory.headline}. ${advisory.body}`, {
        language: sw ? 'sw' : 'en-KE',
        rate: 0.9,
        onDone: () => setSpeaking(false),
        onError: () => setSpeaking(false)
      });
    }
  }

  return (
    <AppShell>
      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <View style={[styles.hero, { marginHorizontal: -screenPad, paddingHorizontal: screenPad }]}>
        {/* Decorative glow blobs */}
        <View style={styles.glowTopRight} pointerEvents="none" />
        <View style={styles.glowBottomLeft} pointerEvents="none" />

        {/* Top row: brand + bell */}
        <View style={styles.heroTop}>
          <BrandMark size={36} light />
          <View style={{ flex: 1, minWidth: 0 }}>
            <H2 style={styles.hello} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {hello}
            </H2>
            {farm ? (
              <Caption style={styles.farmLine} numberOfLines={1}>
                {farm.name}{farmArea ? ` · ${farmArea}` : ''}
              </Caption>
            ) : null}
            {unsynced > 0 ? (
              <View style={styles.syncPill}>
                <Ionicons name="cloud-upload-outline" size={10} color="#FFD166" />
                <Caption style={styles.syncPillText}>
                  {unsynced} {sw ? 'inangoja kutumwa' : 'waiting to sync'}
                </Caption>
              </View>
            ) : null}
          </View>
          <Pressable
            onPress={() => router.push('/notifications')}
            accessibilityRole="button"
            accessibilityLabel={`Notifications${unread ? `, ${unread} unread` : ''}`}
            style={styles.bell}
          >
            <Ionicons name="notifications-outline" size={20} color="rgba(255,255,255,0.90)" />
            {unread > 0 ? (
              <View style={styles.bellBadge}>
                <Caption style={styles.bellBadgeText}>{unread > 9 ? '9+' : unread}</Caption>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Weather + date */}
        {wx ? (
          <View style={styles.wxRow}>
            <H1 style={styles.wxTemp}>{wx.temp}</H1>
            <View style={styles.wxRight}>
              <View style={[styles.wxPill, wx.level !== 'ok' && styles.wxPillActive]}>
                <Ionicons name={wx.icon} size={12} color={wx.level === 'ok' ? 'rgba(255,255,255,0.65)' : '#fff'} />
                <Caption style={[styles.wxCondition, wx.level !== 'ok' && styles.wxConditionActive]}>
                  {wx.condition}
                </Caption>
              </View>
              <Caption style={styles.dateText}>{today}</Caption>
            </View>
          </View>
        ) : (
          <Caption style={styles.dateText}>{today}</Caption>
        )}
      </View>

      {/* ── Intelligence card ────────────────────────────────────────────────── */}
      <View style={[styles.advisory, { backgroundColor: pm.bg, borderColor: pm.border }]}>
        <Pressable
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'home' } })}
          accessibilityRole="button"
          accessibilityLabel={advisory.headline}
        >
          <View style={styles.advisoryHeader}>
            <View style={[styles.priorityDot, { backgroundColor: pm.border }]} />
            <Caption style={[styles.advisoryKicker, { color: pm.text }]}>
              {sw ? pm.labelSw : pm.label}
            </Caption>
            <View style={styles.advisoryKickerSpacer} />
            <Ionicons name="chevron-forward" size={14} color={pm.text} style={{ opacity: 0.6 }} />
          </View>
          <H2 style={[styles.advisoryHeadline, { color: colors.ink }]}>{advisory.headline}</H2>
          <Body style={styles.advisoryBody}>{advisory.body}</Body>
        </Pressable>
        <View style={[styles.advisoryFooter, { borderTopColor: pm.border + '33' }]}>
          <Ionicons name="git-network-outline" size={12} color={colors.muted} />
          <Caption style={styles.advisorySource}>{advisory.source}</Caption>
          <View style={{ flex: 1 }} />
          {/* Field check CTA for crop stress anomalies */}
          {(crop?.conditionClass === 'stress_possible' || crop?.conditionClass === 'stress_likely') && farm ? (
            <Pressable
              onPress={() => router.push({
                pathname: '/field-check',
                params: { farmId: farm.id, cropId: crop.id, anomaly: crop.conditionClass }
              })}
              style={styles.listenBtn}
              accessibilityRole="button"
              accessibilityLabel={sw ? 'Niambie unachokiona' : 'Tell us what you see'}
            >
              <Ionicons name="eye-outline" size={14} color={pm.text} />
              <Caption style={[styles.advisoryAction, { color: pm.text }]}>
                {sw ? 'Niambie' : 'Tell us'}
              </Caption>
            </Pressable>
          ) : advisory.action ? (
            <Pressable
              onPress={handleListen}
              style={styles.listenBtn}
              accessibilityRole="button"
              accessibilityLabel={speaking ? (sw ? 'Simama' : 'Stop') : (sw ? 'Sikiliza' : 'Listen')}
            >
              <Ionicons
                name={speaking ? 'stop-circle-outline' : 'volume-high-outline'}
                size={14}
                color={pm.text}
              />
              <Caption style={[styles.advisoryAction, { color: pm.text }]}>
                {speaking ? (sw ? 'Simama' : 'Stop') : (sw ? 'Sikiliza' : 'Listen')}
              </Caption>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* ── 7-day forecast strip ────────────────────────────────────────────── */}
      {(farmWeather?.forecast?.length ?? 0) > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.forecastScroll}
          contentContainerStyle={styles.forecastContent}
        >
          {farmWeather!.forecast.slice(0, 7).map((day, i) => (
            <View key={i} style={[styles.forecastDay, i === 0 && styles.forecastDayToday]}>
              <Caption style={[styles.forecastDayLabel, i === 0 && styles.forecastDayLabelToday]}>
                {formatForecastDay(day.day, i, sw)}
              </Caption>
              <Ionicons
                name={conditionIcon(day.condition)}
                size={18}
                color={i === 0
                  ? (day.rainProbabilityPct > 50 ? '#7CC4F7' : 'rgba(255,255,255,0.65)')
                  : (day.rainProbabilityPct > 50 ? colors.info : colors.muted)
                }
              />
              <Caption style={[styles.forecastTemp, i === 0 && styles.forecastTempToday]}>
                {day.temperatureHighC}°
              </Caption>
              {day.rainProbabilityPct > 20 ? (
                <View style={styles.forecastRainRow}>
                  <Ionicons name="water-outline" size={9} color={i === 0 ? '#7CC4F7' : colors.info} />
                  <Caption style={[styles.forecastRainPct, i === 0 && { color: '#7CC4F7' }]}>
                    {day.rainProbabilityPct}%
                  </Caption>
                </View>
              ) : null}
            </View>
          ))}
        </ScrollView>
      ) : null}

      {/* ── Farm strength progress (shown until profile is strong) ─────────── */}
      {farms.length > 0 && passport && (() => {
        const steps = [
          { done: Boolean(passport.displayName), label: sw ? 'Jina lako' : 'Your name' },
          { done: Boolean(farms[0]?.latitude && farms[0]?.longitude), label: sw ? 'Mahali pa shamba' : 'Farm location' },
          { done: enterprises.length > 0, label: sw ? 'Unalolima' : 'What you grow' },
          { done: passport.evidenceStatus !== 'No records yet' && passport.evidenceStatus.toLowerCase() !== 'none', label: sw ? 'Rekodi ya kwanza' : 'First record' },
          { done: Boolean(passport.affiliations?.length), label: sw ? 'Ushirika' : 'Cooperative' },
        ];
        const done = steps.filter((s) => s.done).length;
        if (done >= steps.length) return null;
        const nextStep = steps.find((s) => !s.done);
        return (
          <View style={styles.progressCard}>
            <View style={styles.progressHeader}>
              <Caption style={styles.progressLabel}>
                {sw ? 'Nguvu ya wasifu' : 'Farm profile strength'}
              </Caption>
              <Caption style={styles.progressFraction}>{done}/{steps.length}</Caption>
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${(done / steps.length) * 100}%` as `${number}%` }]} />
            </View>
            {nextStep ? (
              <Pressable
                onPress={() => router.push('/passport')}
                style={styles.progressNext}
                accessibilityRole="button"
              >
                <Caption style={styles.progressNextText}>
                  {sw ? `Kinachofuata: ${nextStep.label}` : `Next: ${nextStep.label}`}
                </Caption>
                <Ionicons name="chevron-forward" size={12} color={colors.brand} />
              </Pressable>
            ) : null}
          </View>
        );
      })()}

      {/* ── First-week onboarding prompt ────────────────────────────────────── */}
      {enterprises.length === 0 ? (
        <View style={styles.onboardCard}>
          <H3 style={styles.onboardTitle}>
            {sw ? 'Anza hapa — hatua 4 tu' : 'Get started — 4 steps'}
          </H3>
          <Body style={styles.onboardBody}>
            {sw
              ? 'Ongeza shamba lako, unaolima, rekodi ya kwanza, na muunganisho wa ushirika.'
              : 'Add your farm, what you grow, your first record, and connect your cooperative.'}
          </Body>
          <Pressable
            style={styles.onboardBtn}
            onPress={() => router.push('/add')}
            accessibilityRole="button"
          >
            <Body style={styles.onboardBtnText}>
              {sw ? 'Anza sasa' : 'Get started'}
            </Body>
          </Pressable>
        </View>
      ) : null}

      {/* ── Market price strip ──────────────────────────────────────────────── */}
      {markets.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.marketScroll}
          contentContainerStyle={styles.marketContent}
        >
          {markets.map((m) => (
            <Pressable
              key={m.id}
              style={styles.marketChip}
              onPress={() => router.push({ pathname: '/ask', params: { screen: 'markets' } })}
              accessibilityRole="button"
              accessibilityLabel={`${m.commodity} ${m.observedPrice}`}
            >
              <Caption style={styles.marketCommodity} numberOfLines={1}>{m.commodity}</Caption>
              <Body style={styles.marketPrice}>{m.observedPrice}</Body>
              <Caption style={styles.marketMovement}>{m.movementLabel}</Caption>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {/* ── Ask Mkulima — AI voice interface ────────────────────────────────── */}
      <Pressable
        onPress={() => router.push('/ask')}
        style={styles.askBtn}
        accessibilityRole="button"
        accessibilityLabel={sw ? 'Uliza Mkulima' : 'Ask Mkulima'}
      >
        {/* Mic with pulse */}
        <View style={styles.askMicWrap}>
          <PulseRing color={colors.brand} />
          <View style={styles.askMicCircle}>
            <Ionicons name="mic" size={22} color="#fff" />
          </View>
        </View>

        <View style={{ flex: 1 }}>
          <H3 style={styles.askTitle}>{sw ? 'Uliza Mkulima' : 'Ask Mkulima'}</H3>
          <Caption style={styles.askSub}>
            {sw ? 'Swali lolote kuhusu shamba lako' : 'Any question about your farm'}
          </Caption>
        </View>

        {/* AI badge */}
        <View style={styles.aiBadge}>
          <Caption style={styles.aiBadgeText}>AI</Caption>
        </View>
      </Pressable>

      {/* ── Farm intelligence strip ──────────────────────────────────────────── */}
      {(farmWeather || soil || crop) ? (
        <View style={styles.intelStrip}>
          {farmWeather ? (
            <Pressable style={styles.intelItem} onPress={() => router.push('/insights/crop' as never)} accessibilityRole="button">
              <Ionicons name="thermometer-outline" size={16} color={colors.info} />
              <Caption style={styles.intelLabel}>{sw ? 'Hewa' : 'Weather'}</Caption>
              <Body style={styles.intelValue}>
                {farmWeather.temperatureHighC ? `${farmWeather.temperatureHighC}°C` : '—'}
              </Body>
            </Pressable>
          ) : null}
          {crop ? (
            <Pressable style={[styles.intelItem, styles.intelItemMid]} onPress={() => router.push('/insights/crop' as never)} accessibilityRole="button">
              <Ionicons name="leaf-outline" size={16} color={colors.earthMid} />
              <Caption style={styles.intelLabel}>{sw ? 'Mazao' : 'Crops'}</Caption>
              <Body style={[styles.intelValue, {
                color: crop.conditionClass === 'stress_likely' ? colors.danger
                  : crop.conditionClass === 'stress_possible' ? colors.warning
                  : colors.success
              }]}>
                {crop.conditionClass === 'stress_likely' ? (sw ? 'Tatizo' : 'Problem')
                  : crop.conditionClass === 'stress_possible' ? (sw ? 'Angalia' : 'Watch')
                  : crop.conditionClass === 'stable' || crop.conditionClass === 'improving' ? (sw ? 'Nzuri' : 'Good')
                  : '—'}
              </Body>
            </Pressable>
          ) : null}
          {soil ? (
            <Pressable style={styles.intelItem} onPress={() => router.push('/insights/soil' as never)} accessibilityRole="button">
              <Ionicons name="layers-outline" size={16} color={colors.harvest} />
              <Caption style={styles.intelLabel}>{sw ? 'Udongo' : 'Soil'}</Caption>
              <Body style={styles.intelValue}>
                {soil.phClass === 'neutral' ? (sw ? 'Bora' : 'Optimal')
                  : soil.phClass?.includes('acidic') ? (sw ? 'Asidi' : 'Acidic')
                  : soil.phClass?.includes('alkaline') ? (sw ? 'Alkali' : 'Alkaline')
                  : '—'}
              </Body>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* ── Mkulima intelligence ────────────────────────────────────────────── */}
      {insights.length > 0 ? (
        <View style={styles.intelligenceSection}>
          <Eyebrow style={styles.intelligenceKicker}>
            {sw ? 'Akili ya Mkulima' : 'Mkulima intelligence'}
          </Eyebrow>
          {insights.map((insight) => (
            <InsightCard key={insight.id} insight={insight} />
          ))}
        </View>
      ) : null}

      {/* ── Dairy enterprise card ────────────────────────────────────────────── */}
      {dairyEnterprise ? (() => {
        const meta = getSectorMeta(dairyEnterprise.sector);
        return (
          <View style={styles.enterpriseCard}>
            <View style={styles.enterpriseHero}>
              <Image source={{ uri: meta.imageUri }} style={styles.enterpriseHeroImg} resizeMode="cover" />
              <View style={styles.enterpriseHeroOverlay} />
              <View style={[styles.enterpriseSectorBadge, { borderColor: `${meta.color}44`, backgroundColor: `${meta.color}22` }]}>
                <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={11} color={meta.color} />
                <Caption style={[styles.enterpriseSectorText, { color: meta.color }]}>{dairyEnterprise.sector}</Caption>
              </View>
              <Body style={styles.enterpriseHeroTitle}>{dairyEnterprise.name}</Body>
            </View>
            <View style={styles.enterpriseActions}>
              <Pressable
                onPress={() => router.push({ pathname: '/record-milk', params: { enterpriseId: dairyEnterprise.id } })}
                style={[styles.enterpriseBtn, styles.enterpriseBtnPrimary]}
                accessibilityRole="button"
                accessibilityLabel={sw ? 'Rekodi maziwa' : 'Record milk'}
              >
                <Ionicons name="add-circle-outline" size={15} color="#0D1007" />
                <Caption style={styles.enterpriseBtnText}>{sw ? 'Rekodi maziwa' : 'Record milk'}</Caption>
              </Pressable>
              <Pressable
                onPress={() => router.push({ pathname: '/ask', params: { screen: 'home' } })}
                style={styles.enterpriseBtn}
                accessibilityRole="button"
                accessibilityLabel={sw ? 'Pata ushauri' : 'Get advice'}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.brand} />
                <Caption style={[styles.enterpriseBtnText, { color: colors.brand }]}>{sw ? 'Pata ushauri' : 'Get advice'}</Caption>
              </Pressable>
            </View>
          </View>
        );
      })() : null}

      {/* ── Crop enterprise card ─────────────────────────────────────────────── */}
      {cropEnterprise ? (() => {
        const meta = getSectorMeta(cropEnterprise.sector);
        return (
          <View style={[styles.enterpriseCard, styles.enterpriseCardCrop]}>
            <View style={styles.enterpriseHero}>
              <Image source={{ uri: meta.imageUri }} style={styles.enterpriseHeroImg} resizeMode="cover" />
              <View style={styles.enterpriseHeroOverlay} />
              <View style={[styles.enterpriseSectorBadge, { borderColor: `${meta.color}44`, backgroundColor: `${meta.color}22` }]}>
                <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={11} color={meta.color} />
                <Caption style={[styles.enterpriseSectorText, { color: meta.color }]}>{cropEnterprise.sector}</Caption>
              </View>
              <Body style={styles.enterpriseHeroTitle}>{cropEnterprise.name}</Body>
            </View>
            <View style={styles.enterpriseActions}>
              <Pressable
                onPress={() => router.push({ pathname: '/record-planting', params: { enterpriseId: cropEnterprise.id } })}
                style={[styles.enterpriseBtn, styles.enterpriseBtnCrop]}
                accessibilityRole="button"
                accessibilityLabel={sw ? 'Rekodi upandaji' : 'Record planting'}
              >
                <Ionicons name="add-circle-outline" size={15} color="#0D1007" />
                <Caption style={styles.enterpriseBtnText}>{sw ? 'Upandaji' : 'Record planting'}</Caption>
              </Pressable>
              <Pressable
                onPress={() => router.push({ pathname: '/record-harvest', params: { enterpriseId: cropEnterprise.id } })}
                style={[styles.enterpriseBtn, { borderColor: colors.success }]}
                accessibilityRole="button"
                accessibilityLabel={sw ? 'Rekodi mavuno' : 'Record harvest'}
              >
                <Ionicons name="basket-outline" size={15} color={colors.success} />
                <Caption style={[styles.enterpriseBtnText, { color: colors.success }]}>{sw ? 'Mavuno' : 'Harvest'}</Caption>
              </Pressable>
              <Pressable
                onPress={() => router.push({ pathname: '/ask', params: { screen: 'home' } })}
                style={styles.enterpriseBtn}
                accessibilityRole="button"
                accessibilityLabel={sw ? 'Pata ushauri' : 'Get advice'}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.brand} />
                <Caption style={[styles.enterpriseBtnText, { color: colors.brand }]}>{sw ? 'Ushauri' : 'Ask'}</Caption>
              </Pressable>
            </View>
          </View>
        );
      })() : null}

      {/* ── Quick actions ────────────────────────────────────────────────────── */}
      <Eyebrow style={styles.actionsKicker}>{sw ? 'Tunaweza kukusaidia?' : 'What can we help you with?'}</Eyebrow>
      <View style={styles.actionsGrid}>
        {actions.map((action) => (
          <Pressable
            key={action.route}
            onPress={() => router.push(action.route as never)}
            style={[styles.actionCard, { backgroundColor: action.bg }]}
            accessibilityRole="button"
            accessibilityLabel={action.title}
          >
            <View style={[styles.actionIconWrap, { backgroundColor: action.accent + '22' }]}>
              <Ionicons name={action.icon} size={20} color={action.accent} />
            </View>
            <Body style={[styles.actionTitle, { color: action.accent }]}>{action.title}</Body>
            <Caption style={styles.actionSub} numberOfLines={2}>{action.sub}</Caption>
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
    paddingBottom: spacing.xxl,
    marginBottom: spacing.lg,
    backgroundColor: colors.midnight,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden'
  },
  glowTopRight: {
    position: 'absolute',
    top: -80,
    right: -80,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: colors.midnightGlow,
    opacity: 0.9
  },
  glowBottomLeft: {
    position: 'absolute',
    bottom: -40,
    left: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.brand,
    opacity: 0.08
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.lg
  },
  hello: {
    color: '#fff',
    fontSize: 23,
    fontWeight: '800',
    lineHeight: 29,
    letterSpacing: -0.3
  },
  farmLine: { color: 'rgba(255,255,255,0.55)', fontSize: 12, fontWeight: '700', marginTop: 3 },
  bell: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  bellBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderWidth: 1.5,
    borderColor: colors.midnight
  },
  bellBadgeText: { color: '#fff', fontSize: 8, fontWeight: '900', lineHeight: 10 },

  // Weather
  wxRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  wxTemp: { color: '#fff', fontSize: 52, fontWeight: '800', lineHeight: 56, letterSpacing: -2 },
  wxRight: { paddingBottom: 8, gap: 6 },
  wxPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start'
  },
  wxPillActive: { backgroundColor: 'rgba(163,217,74,0.20)' },
  wxCondition: { color: 'rgba(255,255,255,0.65)', fontSize: 12, fontWeight: '700' },
  wxConditionActive: { color: '#fff' },
  dateText: { color: 'rgba(255,255,255,0.45)', fontSize: 11, fontWeight: '700', letterSpacing: 0.2 },

  // Advisory / Intelligence card
  advisory: {
    borderRadius: radius.xl,
    borderWidth: 1.5,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadow.card
  },
  advisoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: spacing.sm
  },
  priorityDot: { width: 7, height: 7, borderRadius: 4 },
  advisoryKicker: { fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.6 },
  advisoryKickerSpacer: { flex: 1 },
  advisoryHeadline: {
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 28,
    letterSpacing: -0.3,
    marginBottom: spacing.sm
  },
  advisoryBody: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 15,
    lineHeight: 23,
    marginBottom: spacing.md
  },
  advisoryFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: spacing.sm,
    borderTopWidth: 1
  },
  advisorySource: { color: colors.muted, fontSize: 11, fontWeight: '600', flex: 1 },
  advisoryAction: { fontSize: 12, fontWeight: '800' },

  // Ask Mkulima
  askBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.midnight,
    borderRadius: radius.xl,
    padding: spacing.md,
    paddingRight: spacing.lg,
    marginBottom: spacing.md,
    minHeight: 70,
    ...shadow.lift
  },
  askMicWrap: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center'
  },
  askMicCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card
  },
  pulseRing: {
    position: 'absolute',
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 2
  },
  askTitle: { color: '#fff', fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  askSub: { color: 'rgba(255,255,255,0.50)', fontSize: 12, marginTop: 2 },
  aiBadge: {
    backgroundColor: colors.brand,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  aiBadgeText: { color: '#fff', fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },

  // Intelligence strip
  intelStrip: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    marginBottom: spacing.lg,
    overflow: 'hidden',
    ...shadow.card
  },
  intelItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: 4
  },
  intelItemMid: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line
  },
  intelLabel: { color: colors.muted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  intelValue: { color: colors.ink, fontSize: 14, fontWeight: '800' },

  // Mkulima intelligence
  intelligenceSection: { gap: spacing.sm, marginBottom: spacing.lg },
  intelligenceKicker: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.xs
  },

  // Quick actions
  actionsKicker: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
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
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    padding: spacing.md,
    minHeight: 112,
    justifyContent: 'flex-start',
    ...shadow.card
  },
  actionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm
  },
  actionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 3, letterSpacing: -0.2 },
  actionSub: { color: colors.muted, fontSize: 12, lineHeight: 17 },

  // 7-day forecast
  forecastScroll: { marginBottom: spacing.md, marginHorizontal: -4 },
  forecastContent: { paddingHorizontal: 4, gap: spacing.xs },
  forecastDay: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    minWidth: 70,
    gap: 5,
    ...shadow.card
  },
  forecastDayToday: { backgroundColor: 'rgba(163,217,74,0.14)', borderColor: 'rgba(163,217,74,0.30)' },
  forecastDayLabel: { color: 'rgba(255,255,255,0.40)', fontSize: 9, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  forecastDayLabelToday: { color: 'rgba(163,217,74,0.80)' },
  forecastTemp: { color: 'rgba(255,255,255,0.84)', fontSize: 14, fontWeight: '800' },
  forecastTempToday: { color: '#A3D94A' },
  forecastRainRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  forecastRainPct: { color: colors.info, fontSize: 9, fontWeight: '700' },

  // Listen button
  listenBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 3, paddingHorizontal: 8 },

  // Sync pill
  syncPill: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, alignSelf: 'flex-start' },
  syncPillText: { color: '#FFD166', fontSize: 10, fontWeight: '700' },

  // Market price strip
  marketScroll: { marginBottom: spacing.md, marginHorizontal: -4 },
  marketContent: { paddingHorizontal: 4, gap: spacing.sm },
  marketChip: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    minWidth: 90,
    ...shadow.card,
  },
  marketCommodity: { color: 'rgba(255,255,255,0.45)', fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  marketPrice: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', marginTop: 2 },
  marketMovement: { color: 'rgba(255,255,255,0.45)', fontSize: 10, fontWeight: '600', marginTop: 1 },

  // Farm profile progress
  progressCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: spacing.md,
    marginBottom: spacing.md,
    ...shadow.card,
  },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  progressLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  progressFraction: { color: colors.brandDark, fontSize: 13, fontWeight: '900' },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: colors.brand },
  progressNext: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  progressNextText: { color: colors.brand, fontSize: 12, fontWeight: '700' },

  // First-week onboarding
  onboardCard: {
    backgroundColor: colors.brandDark,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadow.lift,
  },
  onboardTitle: { color: '#fff', fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  onboardBody: { color: 'rgba(255,255,255,0.70)', fontSize: 14, lineHeight: 21, marginTop: spacing.sm },
  onboardBtn: {
    marginTop: spacing.lg,
    backgroundColor: '#fff',
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  onboardBtnText: { color: colors.brandDark, fontSize: 15, fontWeight: '800' },

  // Enterprise hero cards
  enterpriseCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    marginBottom: spacing.lg,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.07)',
    ...shadow.card,
  },
  enterpriseCardCrop: {
    // same as above, sector color handled by hero image
  },
  enterpriseHero: {
    height: 140,
    position: 'relative',
    overflow: 'hidden',
  },
  enterpriseHeroImg: {
    ...StyleSheet.absoluteFill,
  },
  enterpriseHeroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8,12,4,0.58)',
  },
  enterpriseSectorBadge: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  enterpriseSectorText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  enterpriseHeroTitle: {
    position: 'absolute',
    bottom: spacing.md,
    left: spacing.md,
    right: spacing.md,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  enterpriseActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  enterpriseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.brand,
  },
  enterpriseBtnPrimary: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  enterpriseBtnCrop: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  enterpriseBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0D1007',
  },
});
