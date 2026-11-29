import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { AskBar } from '@/components/AskBar';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { StatusPill } from '@/components/StatusPill';
import { AlertCard } from '@/components/AlertCard';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { useAppData } from '@/context/AppDataContext';
import { loadFarmEarlyWarnings } from '@/lib/warnings/load';
import type { FarmerAlert } from '@/domain/warnings';
import { colors, radius, spacing } from '@/constants/theme';
import { weatherFreshnessLabel } from '@/lib/weather/liveWeather';

export default function WeatherIntelligence() {
  const { farmId } = useLocalSearchParams<{ farmId?: string }>();
  const { weather, farms, enterprises, settings, selectedFarmId } = useAppData();
  const [earlyWarnings, setEarlyWarnings] = useState<FarmerAlert[]>([]);

  const farm = farms.find((f) => f.id === (farmId ?? selectedFarmId)) ?? farms[0];
  const farmWeather = weather.find((w) => w.farmId === farm?.id) ?? weather[0];
  const farmEnterprises = enterprises.filter((e) => e.farmId === farm?.id);

  useEffect(() => {
    if (!farm) return;
    void loadFarmEarlyWarnings({
      farm,
      enterprises: farmEnterprises,
      weather: farmWeather,
      language: settings.language
    }).then(setEarlyWarnings);
  }, [farm?.id, farmWeather?.updatedAt, farmEnterprises.length, settings.language]);

  if (!farm) {
    return (
      <AppShell>
        <EmptyState title="No farm found" body="Register a farm to access weather intelligence." action="Go to Farms" onAction={() => router.push('/(tabs)/farm')} />
      </AppShell>
    );
  }

  if (!farmWeather) {
    return (
      <AppShell>
        <Eyebrow>Weather & early warning</Eyebrow>
        <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
        <EmptyState
          title="Weather needs a farm place"
          body="Mark a point or draw the farm boundary to get weather forecasts for this exact farm location."
          action="Mark farm place"
          onAction={() => router.push({ pathname: '/farm/map', params: { farmId: farm.id } })}
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Eyebrow>Weather & early warning</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
      <Caption style={{ marginTop: 4 }}>{farm.location}</Caption>

      <View style={{ marginTop: spacing.lg }}>
        <AskBar
          hint="Will it rain on this farm this week?"
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm.id } })}
        />
      </View>

      <View style={styles.freshnessRow}>
        <Ionicons name="time-outline" size={13} color={colors.muted} />
        <Caption style={{ color: colors.muted }}>{weatherFreshnessLabel(farmWeather)}</Caption>
        {farmWeather.sourceDisclaimer ? <Caption style={{ color: colors.faint, flex: 1 }}> · {farmWeather.sourceDisclaimer}</Caption> : null}
      </View>

      <Card style={styles.todayCard}>
        <View style={styles.todayRow}>
          <View style={{ flex: 1 }}>
            <Caption>Today</Caption>
            <H3 style={{ marginTop: spacing.xs }}>{farmWeather.condition}</H3>
            <Body style={{ marginTop: spacing.xs }}>{farmWeather.temperatureLowC}–{farmWeather.temperatureHighC}°C · {farmWeather.rainProbabilityPct}% rain</Body>
          </View>
          <View style={styles.rainBadge}>
            <Text style={styles.rainPct}>{farmWeather.rainProbabilityPct}%</Text>
            <Caption style={{ color: colors.info }}>rain</Caption>
          </View>
        </View>
        <Body style={{ marginTop: spacing.sm, color: colors.muted }}>{farmWeather.fieldActivityNote}</Body>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm }}>
          <StatusPill label={farmWeather.windLabel} tone="neutral" />
          {farmWeather.rainMm > 0 ? <StatusPill label={`${farmWeather.rainMm} mm expected`} tone={farmWeather.rainMm >= 15 ? 'attention' : 'neutral'} /> : null}
        </View>
      </Card>

      {farmWeather.forecast.length ? (
        <View style={{ marginTop: spacing.md }}>
          <Caption style={styles.sectionLabel}>5-day outlook</Caption>
          <View style={styles.forecastRow}>
            {farmWeather.forecast.map((day) => (
              <Card key={day.day} style={styles.forecastCard}>
                <Caption style={styles.forecastDay}>{day.day}</Caption>
                <Ionicons
                  name={day.rainProbabilityPct >= 60 ? 'rainy' : day.rainProbabilityPct >= 30 ? 'partly-sunny' : 'sunny'}
                  size={20}
                  color={day.rainProbabilityPct >= 60 ? colors.info : day.rainProbabilityPct >= 30 ? colors.warning : colors.success}
                  style={{ marginTop: spacing.xs }}
                />
                <Body style={styles.forecastTemp}>{day.temperatureHighC}°</Body>
                <Caption style={styles.forecastRain}>{day.rainProbabilityPct}%</Caption>
              </Card>
            ))}
          </View>
        </View>
      ) : null}

      {farmWeather.enterpriseNotes.length ? (
        <View style={{ marginTop: spacing.md }}>
          <Caption style={styles.sectionLabel}>Enterprise notes</Caption>
          {farmWeather.enterpriseNotes.map((note) => (
            <Card key={note.enterprise} style={{ marginTop: spacing.xs }}>
              <Caption style={{ fontWeight: '800', color: colors.ink }}>{note.enterprise}</Caption>
              <Body style={{ marginTop: spacing.xs }}>{note.note}</Body>
            </Card>
          ))}
        </View>
      ) : null}

      {earlyWarnings.length ? (
        <View style={{ marginTop: spacing.md }}>
          <Caption style={styles.sectionLabel}>Preparedness watches</Caption>
          {earlyWarnings.map((warning) => (
            <AlertCard key={warning.id} alert={warning} onOpen={() => router.push(`/warnings/${warning.id}`)} />
          ))}
        </View>
      ) : null}

      <Card style={styles.disclaimerCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="shield-checkmark-outline" size={14} color={colors.muted} />
          <Caption style={{ color: colors.muted, flex: 1 }}>
            Numerical forecast for farm location. Mkulima never invents official KMD or NDMA warnings. Forecasts can change — always confirm before major decisions.
          </Caption>
        </View>
      </Card>

      <Pressable
        onPress={() => router.push({ pathname: '/farm/map', params: { farmId: farm.id } })}
        style={styles.updatePlaceButton}
        accessibilityRole="button"
      >
        <Text style={styles.updatePlaceText}>Update farm place</Text>
      </Pressable>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  freshnessRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.md },
  todayCard: { marginTop: spacing.sm },
  todayRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  rainBadge: { alignItems: 'center', backgroundColor: colors.brandMist, borderRadius: radius.md, padding: spacing.sm, minWidth: 60 },
  rainPct: { fontSize: 22, fontWeight: '900', color: colors.info },
  sectionLabel: { textTransform: 'uppercase', letterSpacing: 0.6, fontSize: 10, fontWeight: '800', marginBottom: spacing.xs },
  forecastRow: { flexDirection: 'row', gap: spacing.xs },
  forecastCard: { flex: 1, alignItems: 'center', padding: spacing.sm },
  forecastDay: { fontWeight: '800', fontSize: 10, textTransform: 'uppercase' },
  forecastTemp: { fontWeight: '900', fontSize: 15, marginTop: spacing.xs },
  forecastRain: { color: colors.info, marginTop: 2, fontSize: 11 },
  disclaimerCard: { marginTop: spacing.xl, backgroundColor: colors.surfaceAlt },
  updatePlaceButton: { marginTop: spacing.md, minHeight: 46, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  updatePlaceText: { color: colors.muted, fontWeight: '700', fontSize: 14 }
});
