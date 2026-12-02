import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { StatusPill } from '@/components/StatusPill';
import { AskBar } from '@/components/AskBar';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FarmPlaceMap } from '@/components/FarmPlaceMap';
import { FarmerAppService } from '@/application/FarmerAppService';
import { useAppData } from '@/context/AppDataContext';
import { FarmerRow, FarmerSection } from '@/components/FarmerUX';
import type { Farm, FieldLook, LivestockIndicator, SoilProfile, WaterIndicator } from '@/domain/types';
import { PLACE_PIN_COLORS } from '@/domain/places';
import { listNearbyPlaces } from '@/lib/places/nearby';
import { locationEvidence } from '@/lib/geo/locationLevel';
import { advancedFieldInsights } from '@/lib/eo/farmerCopy';
import { buildFarmTwin } from '@/lib/intelligence/twin';
import { colors, radius, spacing } from '@/constants/theme';
import { formatDate, formatFarmArea, freshnessLabel } from '@/lib/utils/format';

export default function FarmDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [farm, setFarm] = useState<Farm | null>(null);
  const { enterprises, records, weather, climate, farms, consents, passport, activity, markets, soilProfiles, cropIndicators, livestockIndicators, waterIndicators, refresh } = useAppData();
  const [basemap, setBasemap] = useState<'map' | 'satellite'>('satellite');
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    const fromContext = farms.find((item) => item.id === id);
    if (fromContext) setFarm(fromContext);
    else if (id) void FarmerAppService.getFarm(id).then(setFarm);
  }, [id, farms]);

  if (!farm) return <AppShell><Body>Loading farm...</Body></AppShell>;

  const farmEnterprises = enterprises.filter((enterprise) => enterprise.farmId === farm.id);
  const farmRecords = records.filter((record) => record.associatedFarmId === farm.id || (!record.associatedFarmId && farmEnterprises.some((enterprise) => record.associatedEnterpriseId === enterprise.id)));
  const farmWeather = weather.find((item) => item.farmId === farm.id);
  const nearby = listNearbyPlaces({
    farm,
    enterprises: farmEnterprises,
    liveMarkets: markets,
    limit: 4
  });
  const nearest = nearby[0];
  const place = locationEvidence(farm);
  const advanced = advancedFieldInsights(farm, climate);
  const twin = buildFarmTwin({
    passport,
    farm,
    farms,
    enterprises: farmEnterprises,
    records: farmRecords,
    consents,
    weather: farmWeather,
    climate,
    markets,
    activity
  });

  async function saveLook(look: FieldLook) {
    if (!farm) return;
    const next = await FarmerAppService.saveFieldLook(farm.id, look);
    setFarm(next);
    await refresh();
  }

  return (
    <AppShell>
      <Eyebrow>My Farm</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
      <Caption>{farm.location}</Caption>
      <View style={{ marginTop: spacing.lg }}>
        <AskBar
          hint="Ask about this mapped farm"
          onPress={() => router.push({ pathname: '/ask', params: { screen: 'farm_map', farmId: farm.id } })}
        />
      </View>

      <View style={styles.modes}>
        <Pressable onPress={() => setBasemap('satellite')} style={[styles.mode, basemap === 'satellite' && styles.modeOn]}><Caption style={[styles.modeText, basemap === 'satellite' && styles.modeTextOn]}>Satellite</Caption></Pressable>
        <Pressable onPress={() => setBasemap('map')} style={[styles.mode, basemap === 'map' && styles.modeOn]}><Caption style={[styles.modeText, basemap === 'map' && styles.modeTextOn]}>Map</Caption></Pressable>
      </View>
      <FarmPlaceMap
        farm={farm}
        basemap={basemap}
        nearby={nearby.map((place) => ({
          name: place.name,
          latitude: place.latitude,
          longitude: place.longitude,
          distanceLabel: place.distanceLabel,
          color: PLACE_PIN_COLORS[place.category]
        }))}
        height={260}
      />

      <View style={{ marginTop: spacing.md }}>
        <PrimaryButton
          label={farm.mapped ? 'Edit farm place' : farm.latitude ? 'Draw or walk the edge' : 'Mark farm place'}
          onPress={() => router.push({ pathname: '/farm/map', params: { farmId: farm.id } })}
        />
      </View>

      <View style={styles.pills}>
        <StatusPill label={place.label} tone={place.level >= 2 ? 'verified' : 'neutral'} />
        <StatusPill label={farm.verification === 'verified' ? 'Verified during farm visit' : farm.verification === 'supported' ? 'Confirmed by your cooperative' : 'Added by you'} tone={farm.verification === 'verified' || farm.verification === 'supported' ? 'verified' : 'neutral'} />
        {farm.lastAccuracyM != null ? <StatusPill label={`GPS ${Math.round(farm.lastAccuracyM)} m`} tone={farm.lastAccuracyM <= 30 ? 'verified' : 'attention'} /> : null}
      </View>
      <Caption style={{ marginTop: spacing.sm }}>{place.detail}</Caption>

      <Card style={{ marginTop: spacing.xl }}>
        <Caption>This farm today</Caption>
        <View style={styles.pills}>
          <StatusPill
            label={twin.health.label}
            tone={twin.health.level === 'attention' ? 'attention' : twin.health.level === 'watch' ? 'attention' : 'good'}
          />
          <StatusPill label={twin.cycle.label} tone="neutral" />
        </View>
        <Body style={{ marginTop: spacing.sm }}>{twin.health.line}</Body>
        <Caption style={{ marginTop: spacing.sm }}>{twin.cycle.line}</Caption>
        {twin.income.line ? <Caption style={{ marginTop: spacing.sm }}>{twin.income.line}</Caption> : null}
      </Card>

      <Card style={{ marginTop: spacing.md }}>
        <Metric label="Area you entered" value={farm.reportedArea ? formatFarmArea({ ...farm, measuredArea: null }) : 'Farm area not added yet'} />
        <Metric label="Measured area" value={farm.measuredArea ? formatFarmArea({ ...farm, reportedArea: 0 }) : 'Not measured yet'} />
        <Metric label="Boundary" value={farm.mapped ? boundarySourceLabel(farm.boundarySource) : 'Detailed boundary not yet mapped'} />
        <Metric label="Enterprises" value={farm.enterprises.join(' · ') || 'None yet'} last />
      </Card>

      {farm.measuredArea != null && farm.reportedArea > 0 && Math.abs(farm.measuredArea - farm.reportedArea) >= 0.1 ? (
        <Card style={{ marginTop: spacing.md, backgroundColor: colors.warm }}>
          <H3>Farm size needs review</H3>
          <Body style={{ marginTop: spacing.sm }}>You entered: {farm.reportedArea} {farm.areaUnit}</Body>
          <Body>Field measurement: {farm.measuredArea} {farm.areaUnit}</Body>
          <View style={{ marginTop: spacing.lg }}>
            <PrimaryButton label="Request review" variant="secondary" onPress={() => router.push('/add/correction')} />
          </View>
        </Card>
      ) : null}

      <FarmerSection title="Around this farm" detail="Weather and places ranked for this farm — from the saved place, not the phone." action="Nearby places" onAction={() => router.push({ pathname: '/places', params: { farmId: farm.id } })}>
        <FarmerRow
          value={farmWeather ? farmWeather.condition : 'Weather needs a farm place'}
          label={farmWeather ? `${farmWeather.rainProbabilityPct}% rain · ${farmWeather.temperatureLowC}–${farmWeather.temperatureHighC}°C` : 'Mark a point to use live weather.'}
          detail={farmWeather?.fieldActivityNote}
          status={farmWeather ? freshnessLabel(farmWeather.updatedAt) : undefined}
          tone={farmWeather && farmWeather.rainProbabilityPct >= 60 ? 'attention' : 'neutral'}
          onPress={() => router.push('/insights/weather')}
          last={!nearest}
        />
        {nearest ? (
          <FarmerRow
            value={nearest.name}
            label={`${nearest.distanceLabel}${nearest.town ? ` · ${nearest.town}` : ''}`}
            detail={nearest.recommendedLine ?? nearest.priceLabel ?? nearest.services.slice(0, 3).join(' · ')}
            status={nearest.recommended ? 'For this farm' : nearest.verificationLabel}
            tone={nearest.recommended ? 'good' : 'neutral'}
            onPress={() => router.push({ pathname: '/places/[id]', params: { id: nearest.placeId, farmId: farm.id } })}
            last
          />
        ) : null}
      </FarmerSection>

      {farm.mapped && !farm.fieldLook ? (
        <Card style={{ marginTop: spacing.md, backgroundColor: colors.brandSoft }}>
          <H3>Does this land look planted now?</H3>
          <Body style={{ marginTop: spacing.sm }}>Your eye checks what a satellite can only guess. One tap. Added by you.</Body>
          <View style={styles.looks}>
            {([
              ['planted', 'Planted'],
              ['mixed', 'Mixed'],
              ['bare', 'Bare']
            ] as const).map(([value, label]) => (
              <Pressable key={value} onPress={() => void saveLook(value)} style={styles.look} accessibilityRole="button" accessibilityLabel={label}>
                <Body style={styles.lookText}>{label}</Body>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : farm.fieldLook ? (
        <Caption style={{ marginTop: spacing.md }}>Field look: {lookLabel(farm.fieldLook)}. Added by you.</Caption>
      ) : null}

      {advanced.length ? (
        <Card style={{ marginTop: spacing.md }}>
          <Pressable onPress={() => setShowAdvanced((value) => !value)} accessibilityRole="button">
            <H3>Advanced field insights</H3>
            <Caption style={{ marginTop: spacing.xs }}>{showAdvanced ? 'Hide' : 'For agronomists and field officers'}</Caption>
          </Pressable>
          {showAdvanced ? advanced.map((item) => (
            <View key={item.title} style={{ marginTop: spacing.md }}>
              <Body style={{ fontWeight: '800' }}>{item.title}</Body>
              <Caption>{item.period} · {item.sourceLabel}</Caption>
              <Body style={{ marginTop: spacing.xs }}>{item.interpretation}</Body>
            </View>
          )) : null}
        </Card>
      ) : null}

      <GeoIntelPanel
        farmId={farm.id}
        soilProfile={soilProfiles.find((p) => p.farmId === farm.id)}
        cropCount={cropIndicators.filter((c) => c.farmId === farm.id).length}
        livestockIndicator={livestockIndicators.find((l) => l.farmId === farm.id)}
        waterIndicator={waterIndicators.find((w) => w.farmId === farm.id)}
      />

      <FarmerSection title="Enterprises on this farm" detail="Activities connected to this farm profile." action="Add update" onAction={() => router.push({ pathname: '/add', params: { context: 'farm', farmId: farm.id } })}>
        {farmEnterprises.length ? farmEnterprises.map((enterprise, index) => (
          <FarmerRow
            key={enterprise.id}
            value={`${enterprise.sector}: ${enterprise.name}`}
            label={enterprise.productionValue}
            detail={enterprise.summary}
            status={enterprise.primary ? 'Primary' : 'Active'}
            tone={enterprise.primary ? 'verified' : 'good'}
            onPress={() => router.push(`/enterprise/${enterprise.id}`)}
            last={index === farmEnterprises.length - 1}
          />
        )) : (
          <FarmerRow value="No enterprise linked" label="Add your main crop or livestock activity to make this farm profile useful." onPress={() => router.push({ pathname: '/add', params: { context: 'farm', farmId: farm.id } })} last />
        )}
      </FarmerSection>

      {farmRecords.length ? (
        <FarmerSection title="Recent records" detail="Evidence tied to this farm.">
          {farmRecords.slice(0, 3).map((record, index) => (
            <FarmerRow
              key={record.id}
              value={record.title}
              label={`${record.source} / ${formatDate(record.documentDate)}`}
              status={record.status === 'verified' ? 'Verified' : 'Saved'}
              tone={record.status === 'verified' ? 'verified' : 'neutral'}
              onPress={() => router.push(`/records/${record.id}`)}
              last={index === Math.min(farmRecords.length, 3) - 1}
            />
          ))}
        </FarmerSection>
      ) : null}

      <Card style={{ marginTop: spacing.md, backgroundColor: colors.warm }}>
        <H3>Something incorrect?</H3>
        <Body style={{ marginTop: spacing.sm }}>Ask for a review. Confirmed details are not changed quietly.</Body>
        <View style={{ marginTop: spacing.lg }}>
          <PrimaryButton label="Request a correction" variant="secondary" onPress={() => router.push('/add/correction')} />
        </View>
      </Card>
    </AppShell>
  );
}

function GeoIntelPanel({ farmId, soilProfile, cropCount, livestockIndicator, waterIndicator }: {
  farmId: string;
  soilProfile?: SoilProfile;
  cropCount: number;
  livestockIndicator?: LivestockIndicator;
  waterIndicator?: WaterIndicator;
}) {
  const tiles = [
    {
      route: '/insights/soil',
      icon: 'layers-outline' as const,
      color: colors.brand,
      label: 'Soil',
      value: soilProfile
        ? soilProfile.estimatedPh != null ? `pH ${soilProfile.estimatedPh.toFixed(1)}` : soilProfile.estimatedTexture ?? 'Available'
        : 'Not available',
      sub: soilProfile ? (soilProfile.measurementType === 'LABORATORY_TEST' ? 'Lab test' : 'Modelled') : undefined
    },
    {
      route: '/insights/crop',
      icon: 'leaf-outline' as const,
      color: colors.success,
      label: 'Crops',
      value: cropCount ? `${cropCount} monitored` : 'Not available',
      sub: cropCount ? 'Satellite' : undefined
    },
    {
      route: '/insights/livestock',
      icon: 'paw-outline' as const,
      color: colors.warning,
      label: 'Livestock',
      value: livestockIndicator ? livestockIndicator.healthLabel.split(' — ')[0] : 'Not available',
      sub: livestockIndicator ? capitalize(livestockIndicator.healthClass) : undefined
    },
    {
      route: '/insights/water',
      icon: 'water-outline' as const,
      color: colors.info,
      label: 'Water',
      value: waterIndicator ? capitalize(waterIndicator.availabilityClass) : 'Not available',
      sub: waterIndicator ? capitalize(waterIndicator.irrigationNeedClass ?? 'unknown') + ' need' : undefined
    }
  ];

  return (
    <View style={geoStyles.panel}>
      <Caption style={geoStyles.heading}>Farm intelligence</Caption>
      <View style={geoStyles.tiles}>
        {tiles.map((tile) => (
          <Pressable
            key={tile.label}
            onPress={() => router.push({ pathname: tile.route, params: { farmId } } as never)}
            style={geoStyles.tile}
            accessibilityRole="button"
          >
            <View style={[geoStyles.tileIcon, { backgroundColor: colors.brandMist }]}>
              <Ionicons name={tile.icon} size={18} color={tile.color} />
            </View>
            <Caption style={geoStyles.tileLabel}>{tile.label}</Caption>
            <Body style={geoStyles.tileValue}>{tile.value}</Body>
            {tile.sub ? <Caption style={geoStyles.tileSub}>{tile.sub}</Caption> : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function capitalize(str: string) {
  return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, ' ');
}

const geoStyles = StyleSheet.create({
  panel: { marginTop: spacing.xl },
  heading: { marginBottom: spacing.sm },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: colors.surfaceGlass,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs
  },
  tileIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  tileLabel: { textTransform: 'uppercase', letterSpacing: 0.4, fontSize: 10 },
  tileValue: { fontWeight: '800', fontSize: 14, lineHeight: 20, color: colors.ink },
  tileSub: { color: colors.muted, fontSize: 11 }
});

function lookLabel(look: FieldLook) {
  if (look === 'planted') return 'looks planted';
  if (look === 'mixed') return 'mixed planted and open';
  return 'looks bare';
}

function boundarySourceLabel(source?: Farm['boundarySource']) {
  if (source === 'GPS_WALK') return 'GPS walk';
  if (source === 'DRAWN') return 'Drawn by farmer';
  if (source === 'IMPORT') return 'Imported boundary';
  if (source === 'DEMO') return 'Demo boundary';
  return 'Not captured';
}

function Metric({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return <View style={[styles.metric, !last && styles.border]}><Caption>{label}</Caption><Body style={{ fontWeight: '800' }}>{value}</Body></View>;
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  metric: { paddingVertical: spacing.md, flexDirection: 'row', justifyContent: 'space-between', gap: spacing.lg },
  border: { borderBottomColor: colors.line, borderBottomWidth: 1 },
  modes: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  mode: { minHeight: 36, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  modeOn: { backgroundColor: colors.brandDark, borderColor: colors.brandDark },
  modeText: { color: colors.muted, fontWeight: '800', fontSize: 12 },
  modeTextOn: { color: '#fff' },
  looks: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  look: { flex: 1, minHeight: 46, borderRadius: radius.md, backgroundColor: colors.brandDark, alignItems: 'center', justifyContent: 'center' },
  lookText: { color: '#fff', fontWeight: '800' }
});
