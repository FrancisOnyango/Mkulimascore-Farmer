import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FarmPlaceMap, type MapPoint, type MapStudioMode } from '@/components/FarmPlaceMap';
import { FarmerAppService } from '@/application/FarmerAppService';
import { useAppData } from '@/context/AppDataContext';
import { getDeviceFix, watchDeviceFixes } from '@/lib/geo/deviceLocation';
import { GPS_AREA_ACCURACY_M } from '@/lib/geo/geo';
import { closeWalkRing, shouldKeepWalkFix, walkStats, type WalkFix } from '@/lib/geo/walk';
import { computeEoReadiness } from '@/lib/geo/eoReadiness';
import { EoReadinessCard } from '@/components/EoReadinessCard';
import type { Farm } from '@/domain/types';
import { colors, radius, spacing } from '@/constants/theme';

type Method = 'claim' | 'walk' | 'corners' | 'request';

type PolygonQuality = {
  tier: 'EXCELLENT' | 'GOOD' | 'MODERATE' | 'APPROXIMATE' | 'POINT_ONLY';
  label: string;
  medianAccuracyM: number | null;
  areaAcres: number | null;
  pointCount: number;
  eoNote: string;
};

function assessPolygonQuality(
  kind: 'GPS_WALK' | 'DRAWN' | 'POINT' | 'CLAIMED',
  points: number,
  medianAccuracyM: number | null,
  acres: number | null,
): PolygonQuality {
  if (kind === 'POINT' || kind === 'CLAIMED') {
    return {
      tier: 'POINT_ONLY',
      label: 'Point only — no boundary captured',
      medianAccuracyM,
      areaAcres: null,
      pointCount: 1,
      eoNote: 'Location-based weather and market intelligence available. Crop monitoring needs a boundary.',
    };
  }
  if (kind === 'GPS_WALK' && medianAccuracyM != null && medianAccuracyM <= 5 && points >= 10) {
    return { tier: 'EXCELLENT', label: 'Excellent GPS boundary', medianAccuracyM, areaAcres: acres, pointCount: points, eoNote: 'Suitable for detailed crop monitoring, vegetation indices and area measurement.' };
  }
  if (kind === 'GPS_WALK' && medianAccuracyM != null && medianAccuracyM <= 15) {
    return { tier: 'GOOD', label: 'Good GPS boundary', medianAccuracyM, areaAcres: acres, pointCount: points, eoNote: 'Suitable for crop monitoring and area estimation. Some edge uncertainty near boundaries.' };
  }
  if (kind === 'GPS_WALK' && medianAccuracyM != null && medianAccuracyM <= 25) {
    return { tier: 'MODERATE', label: 'Moderate GPS boundary', medianAccuracyM, areaAcres: acres, pointCount: points, eoNote: 'Area estimation and weather intelligence available. Edge accuracy may affect crop monitoring.' };
  }
  if (kind === 'DRAWN') {
    return { tier: 'APPROXIMATE', label: 'Drawn boundary', medianAccuracyM: null, areaAcres: acres, pointCount: points, eoNote: 'Approximate boundary — suitable for location intelligence. Accuracy depends on how carefully it was drawn.' };
  }
  return { tier: 'MODERATE', label: 'Recorded boundary', medianAccuracyM, areaAcres: acres, pointCount: points, eoNote: 'Basic location intelligence available.' };
}

function qualityColor(tier: PolygonQuality['tier']): string {
  switch (tier) {
    case 'EXCELLENT': return colors.success;
    case 'GOOD': return colors.success;
    case 'MODERATE': return colors.warning;
    case 'APPROXIMATE': return colors.warning;
    case 'POINT_ONLY': return colors.muted;
  }
}

function gpsLabel(accuracyM: number): { label: string; sublabel: string; color: string } {
  if (accuracyM <= 5)  return { label: 'Excellent',  sublabel: `±${Math.round(accuracyM)} m`, color: colors.success };
  if (accuracyM <= 10) return { label: 'Good',       sublabel: `±${Math.round(accuracyM)} m`, color: colors.success };
  if (accuracyM <= 20) return { label: 'Moderate',   sublabel: `±${Math.round(accuracyM)} m`, color: colors.warning };
  if (accuracyM <= 40) return { label: 'Wide',       sublabel: `±${Math.round(accuracyM)} m`, color: '#E8720C' };
  return { label: 'Poor GPS', sublabel: `±${Math.round(accuracyM)} m`, color: colors.danger };
}

export default function FarmMapStudio() {
  const { farmId } = useLocalSearchParams<{ farmId?: string }>();
  const { farms, refresh } = useAppData();
  const [farm, setFarm] = useState<Farm | null>(null);
  const [method, setMethod] = useState<Method | null>(null);
  const [basemap, setBasemap] = useState<'map' | 'satellite'>('satellite');
  const [draftPoint, setDraftPoint] = useState<MapPoint | null>(null);
  const [claimPoint, setClaimPoint] = useState<MapPoint | null>(null);
  const [path, setPath] = useState<WalkFix[]>([]);
  const [drawShape, setDrawShape] = useState<MapPoint[]>([]);
  const [accuracyM, setAccuracyM] = useState<number | null>(null);
  const [walking, setWalking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [session, setSession] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedQuality, setSavedQuality] = useState<PolygonQuality | null>(null);
  const stopWalk = useRef<(() => void) | null>(null);
  const pathRef = useRef<WalkFix[]>([]);

  useEffect(() => {
    const id = farmId || farms[0]?.id;
    if (!id) return;
    void FarmerAppService.getFarm(id).then(setFarm);
    return () => { stopWalk.current?.(); };
  }, [farmId, farms]);

  useEffect(() => {
    pathRef.current = path;
  }, [path]);

  const mapMode: MapStudioMode =
    method === 'walk' ? 'walk' :
    method === 'corners' ? 'draw' :
    method === 'claim' ? 'pin' :
    'view';

  const stats = useMemo(() => walkStats(path), [path]);
  const livePath = method === 'walk' ? path : drawShape;

  function clearPath() {
    stopWalk.current?.();
    stopWalk.current = null;
    setWalking(false);
    setPaused(false);
    setPath([]);
    pathRef.current = [];
    setDrawShape([]);
    setDraftPoint(null);
    setClaimPoint(null);
    setAccuracyM(null);
    setSession((v) => v + 1);
    setNote(null);
    setError(null);
    setSavedQuality(null);
  }

  async function useGpsPoint() {
    setError(null);
    const result = await getDeviceFix();
    if (!result.ok) {
      setError(result.reason === 'denied'
        ? 'Location permission is needed to mark this farm.'
        : 'GPS is not available on this phone.');
      return;
    }
    setDraftPoint(result.fix);
    setAccuracyM(result.fix.accuracy);
    setNote(result.fix.accuracy > GPS_AREA_ACCURACY_M
      ? `GPS is about ${Math.round(result.fix.accuracy)} m wide. We will save the point, not acres.`
      : `GPS found you within ${Math.round(result.fix.accuracy)} m.`);
    if (!farm) return;
    await FarmerAppService.saveFarmPlace({
      farmId: farm.id,
      kind: 'point',
      latitude: result.fix.latitude,
      longitude: result.fix.longitude,
      accuracyM: result.fix.accuracy,
    });
    await refresh();
    const next = await FarmerAppService.getFarm(farm.id);
    if (next) setFarm(next);
  }

  function onWalkFix(fix: WalkFix) {
    setAccuracyM(fix.accuracy);
    const verdict = shouldKeepWalkFix(pathRef.current, fix);
    if (!verdict.keep) {
      if (verdict.reason === 'wide') setNote('GPS signal is wide. Stand still for a moment, then walk slowly.');
      return;
    }
    const next = [...pathRef.current, fix];
    pathRef.current = next;
    setPath(next);
    const nextStats = walkStats(next);
    if (nextStats.canClose) setNote('You are back near the start. You can close the boundary now.');
    else if (next.length === 1) setNote('Start recorded. Walk the edge slowly — stay on the cultivated side.');
    else setNote(`${nextStats.metres} m captured so far. Keep walking the edge.`);
  }

  async function startWalk() {
    setError(null);
    setMethod('walk');
    setPaused(false);
    setNote('Finding your position...');
    if (!pathRef.current.length) {
      const first = await getDeviceFix();
      if (first.ok) {
        const seed = shouldKeepWalkFix([], first.fix);
        setAccuracyM(first.fix.accuracy);
        if (seed.keep) {
          pathRef.current = [first.fix];
          setPath([first.fix]);
          setNote('Start recorded. Walk slowly along the farm edge.');
        } else {
          setNote('GPS is wide. Stand at a corner until it tightens, then start walking.');
        }
      }
    }
    const watch = await watchDeviceFixes((fix) => onWalkFix(fix));
    if ('ok' in watch) {
      setError(watch.reason === 'denied'
        ? 'Location permission is needed to walk the boundary.'
        : 'GPS is not available. Use Mark corners instead.');
      return;
    }
    stopWalk.current = watch.stop;
    setWalking(true);
  }

  function pauseWalk() {
    stopWalk.current?.();
    stopWalk.current = null;
    setWalking(false);
    setPaused(true);
    setNote('Walking paused. Your shape is saved on this phone.');
  }

  async function resumeWalk() {
    setPaused(false);
    const watch = await watchDeviceFixes((fix) => onWalkFix(fix));
    if ('ok' in watch) {
      setError('Could not resume GPS. Try again.');
      return;
    }
    stopWalk.current = watch.stop;
    setWalking(true);
    setNote('Walking resumed. Stay on the edge.');
  }

  function undoPoint() {
    setPath((current) => {
      const next = current.slice(0, -1);
      pathRef.current = next;
      return next;
    });
  }

  async function saveShape(source: 'GPS_WALK' | 'DRAWN', points: MapPoint[], accuracy?: number | null) {
    if (!farm) return;
    if (points.length < 3) {
      setError('Add at least three points around the farm.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await FarmerAppService.saveFarmPlace({
        farmId: farm.id,
        kind: 'polygon',
        latitude: points[0]?.latitude ?? farm.latitude ?? 0,
        longitude: points[0]?.longitude ?? farm.longitude ?? 0,
        boundary: points,
        boundarySource: source,
        accuracyM: accuracy,
      });
      const quality = assessPolygonQuality(source, points.length, accuracy ?? null, stats.acres ?? null);
      setSavedQuality(quality);
      await refresh();
    } catch {
      setError('Could not save this boundary. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function finishWalk() {
    stopWalk.current?.();
    stopWalk.current = null;
    setWalking(false);
    if (!stats.canSave) {
      setNote('Keep walking to capture at least three points.');
      return;
    }
    const closed = closeWalkRing(path);
    const closing = walkStats(closed);
    const acresLine = closing.acres != null
      ? `About ${closing.acres} acres.`
      : 'GPS is too wide to measure acres reliably, but the shape will be saved.';
    Alert.alert(
      stats.canClose ? 'Close this boundary?' : 'Save this walk?',
      stats.canClose
        ? `You returned near the start after ${stats.metres} m. ${acresLine}`
        : `The walk has not returned to the start (${stats.gapM ?? '—'} m away). ${acresLine}`,
      [
        { text: 'Keep walking', style: 'cancel', onPress: () => void resumeWalk() },
        { text: 'Save boundary', onPress: () => void saveShape('GPS_WALK', closed, closing.medianAccuracy) },
      ],
    );
  }

  async function saveClaimPoint() {
    if (!farm || !claimPoint) return;
    setBusy(true);
    setError(null);
    try {
      await FarmerAppService.saveFarmPlace({
        farmId: farm.id,
        kind: 'point',
        latitude: claimPoint.latitude,
        longitude: claimPoint.longitude,
        accuracyM: null,
      });
      const quality = assessPolygonQuality('CLAIMED', 1, null, null);
      setSavedQuality(quality);
      await refresh();
    } catch {
      setError('Could not save this location. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function askVisit() {
    if (!farm) return;
    setBusy(true);
    try {
      await FarmerAppService.requestBoundaryVerification(farm.id);
      await refresh();
      router.back();
    } catch {
      setError('Could not save the visit request. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!farm) {
    return <AppShell><Body>Loading farm...</Body></AppShell>;
  }

  // Saved quality confirmation screen
  if (savedQuality) {
    const qColor = qualityColor(savedQuality.tier);
    return (
      <AppShell>
        <Eyebrow>Boundary saved</Eyebrow>
        <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
        <Card style={{ marginTop: spacing.lg }}>
          <View style={[styles.qualityHeader, { borderLeftColor: qColor }]}>
            <Ionicons
              name={savedQuality.tier === 'EXCELLENT' || savedQuality.tier === 'GOOD' ? 'checkmark-circle' : 'information-circle'}
              size={22}
              color={qColor}
            />
            <H3 style={{ marginLeft: spacing.sm, color: qColor }}>{savedQuality.label}</H3>
          </View>
          {savedQuality.areaAcres != null && (
            <View style={styles.qualityRow}>
              <Caption>Estimated area</Caption>
              <Body style={styles.qualityVal}>{savedQuality.areaAcres} acres</Body>
            </View>
          )}
          {savedQuality.medianAccuracyM != null && (
            <View style={styles.qualityRow}>
              <Caption>GPS accuracy</Caption>
              <Body style={styles.qualityVal}>±{Math.round(savedQuality.medianAccuracyM)} m (median)</Body>
            </View>
          )}
          {savedQuality.pointCount > 1 && (
            <View style={styles.qualityRow}>
              <Caption>Boundary points</Caption>
              <Body style={styles.qualityVal}>{savedQuality.pointCount}</Body>
            </View>
          )}
        </Card>

        {/* EO readiness matrix — computed from the boundary we just saved */}
        <EoReadinessCard
          farm={{
            ...farm,
            boundary: savedQuality.tier !== 'POINT_ONLY' ? (livePath as any) : undefined,
            lastAccuracyM: savedQuality.medianAccuracyM,
            boundarySource: savedQuality.tier === 'APPROXIMATE' ? 'DRAWN' : savedQuality.tier !== 'POINT_ONLY' ? 'GPS_WALK' : undefined,
          }}
          matrix={computeEoReadiness(
            savedQuality.tier !== 'POINT_ONLY' ? livePath : null,
            savedQuality.medianAccuracyM,
            savedQuality.tier === 'APPROXIMATE' ? 'DRAWN' : savedQuality.tier !== 'POINT_ONLY' ? 'GPS_WALK' : null,
          )}
        />

        {savedQuality.tier === 'POINT_ONLY' && (
          <Caption style={{ marginTop: spacing.md, color: colors.muted }}>
            Walk the boundary or mark corners to unlock crop monitoring for this farm.
          </Caption>
        )}
        <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
          <PrimaryButton label="Done" onPress={() => router.back()} />
          {savedQuality.tier === 'POINT_ONLY' && (
            <PrimaryButton
              label="Walk the boundary now"
              variant="secondary"
              onPress={() => { setSavedQuality(null); void startWalk(); }}
            />
          )}
        </View>
      </AppShell>
    );
  }

  // Method selector
  if (!method) {
    return (
      <AppShell>
        <Eyebrow>Map this farm</Eyebrow>
        <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
        <Caption style={{ marginTop: spacing.xs }}>
          A better boundary means better crop monitoring and weather intelligence.
        </Caption>

        <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
          <MethodCard
            icon="walk-outline"
            title="Walk the boundary"
            detail="Stand at a corner and walk the farm edge slowly. Best accuracy."
            badge="Recommended"
            badgeColor={colors.success}
            onPress={() => void startWalk()}
          />
          <MethodCard
            icon="map-outline"
            title="Mark corners"
            detail="Zoom into satellite imagery and tap around the farm edge."
            onPress={() => setMethod('corners')}
          />
          <MethodCard
            icon="pin-outline"
            title="Tap your farm"
            detail="Place a marker on your farm location on the map to get started."
            onPress={() => setMethod('claim')}
          />
          <MethodCard
            icon="people-outline"
            title="Request assistance"
            detail="A field officer can help map or verify your boundary at a convenient time."
            onPress={() => void askVisit()}
          />
        </View>

        <Pressable
          onPress={() => void useGpsPoint()}
          style={styles.gpsFallback}
          accessibilityRole="button"
        >
          <Caption style={{ color: colors.muted }}>Use GPS for a point only (no boundary)</Caption>
        </Pressable>

        {error ? <Caption style={styles.error}>{error}</Caption> : null}
        {note ? <Caption style={{ marginTop: spacing.sm }}>{note}</Caption> : null}
      </AppShell>
    );
  }

  const accInfo = accuracyM != null ? gpsLabel(accuracyM) : null;

  // Basemap and back row (shared by walk and corners modes)
  const MapControls = (
    <View style={styles.mapControls}>
      <MapToggle label="Satellite" active={basemap === 'satellite'} onPress={() => setBasemap('satellite')} />
      <MapToggle label="Map" active={basemap === 'map'} onPress={() => setBasemap('map')} />
      <MapToggle label="Back" active={false} onPress={() => { clearPath(); setMethod(null); }} />
    </View>
  );

  // ── Claim (Tap your farm) mode ───────────────────────────────────────────
  if (method === 'claim') {
    return (
      <AppShell scroll={false} contentStyle={styles.studio}>
        <Eyebrow>Tap your farm</Eyebrow>
        <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
        <Caption>Zoom into the satellite image and tap the centre of your farm to place a marker.</Caption>
        {MapControls}
        <FarmPlaceMap
          farm={farm}
          mode="pin"
          height={340}
          session={session}
          basemap={basemap}
          onPoint={(pt) => setClaimPoint(pt)}
        />
        <Card style={styles.panel}>
          {claimPoint ? (
            <>
              <Body style={{ fontWeight: '700' }}>Marker placed</Body>
              <Caption style={{ marginTop: spacing.xs, color: colors.muted }}>
                This saves a point. Walk the boundary or mark corners later for better accuracy.
              </Caption>
              {error ? <Caption style={styles.error}>{error}</Caption> : null}
              <View style={{ marginTop: spacing.lg }}>
                <PrimaryButton
                  label={busy ? 'Saving...' : 'Confirm this location'}
                  disabled={busy}
                  onPress={() => void saveClaimPoint()}
                />
              </View>
            </>
          ) : (
            <Caption style={{ color: colors.muted }}>
              Tap on the map to place a marker on your farm.
            </Caption>
          )}
        </Card>
      </AppShell>
    );
  }

  // ── Walk mode ────────────────────────────────────────────────────────────
  if (method === 'walk') {
    return (
      <AppShell scroll={false} contentStyle={styles.studio}>
        <Eyebrow>Walk the boundary</Eyebrow>
        <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
        <Caption>Walk slowly along the cultivated edge. Stay on the farm side of the boundary.</Caption>
        {MapControls}
        <FarmPlaceMap
          farm={farm}
          mode="walk"
          height={340}
          session={session}
          path={livePath}
          follow={walking}
          basemap={basemap}
        />
        <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
          <Card style={styles.panel}>
            {/* GPS quality row */}
            <View style={styles.hud}>
              <HudCell
                label="GPS"
                value={accInfo?.sublabel ?? '—'}
                sub={accInfo?.label ?? 'Waiting'}
                color={accInfo?.color ?? colors.muted}
              />
              <HudCell label="Points" value={`${stats.points}`} sub="recorded" color={colors.ink} />
              <HudCell label="Walked" value={`${stats.metres} m`} sub={stats.acres != null ? `${stats.acres} ac` : 'area pending'} color={colors.ink} />
            </View>

            {/* GPS quality bar */}
            {accuracyM != null && (
              <View style={styles.accuracyBar}>
                <View style={[
                  styles.accuracyFill,
                  {
                    width: `${Math.min(100, Math.max(10, 100 - (accuracyM / 40) * 90))}%`,
                    backgroundColor: accInfo?.color ?? colors.muted,
                  },
                ]} />
              </View>
            )}

            {stats.canClose && (
              <Caption style={[styles.closeBadge]}>
                Back at the start — you can close the boundary
              </Caption>
            )}
            {note ? <Caption style={{ marginTop: spacing.sm, color: colors.muted }}>{note}</Caption> : null}
            {error ? <Caption style={styles.error}>{error}</Caption> : null}

            <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
              <PrimaryButton
                label={walking ? 'Finish boundary' : paused ? 'Resume walking' : 'Start walking'}
                onPress={() => {
                  if (walking) finishWalk();
                  else if (paused) void resumeWalk();
                  else void startWalk();
                }}
              />
              <View style={styles.row}>
                <SmallButton label="Pause" disabled={!walking} onPress={pauseWalk} />
                <SmallButton label="Undo" disabled={path.length === 0} onPress={undoPoint} />
                <SmallButton label="Start over" onPress={clearPath} />
              </View>
            </View>
          </Card>
        </ScrollView>
      </AppShell>
    );
  }

  // ── Mark corners mode ────────────────────────────────────────────────────
  return (
    <AppShell scroll={false} contentStyle={styles.studio}>
      <Eyebrow>Mark corners</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>{farm.name}</H2>
      <Caption>Zoom into the satellite image, then tap around the edge of your farm.</Caption>
      {MapControls}
      <FarmPlaceMap
        farm={farm}
        mode="draw"
        height={340}
        session={session}
        path={livePath}
        basemap={basemap}
        onPoint={setDraftPoint}
        onPolygon={setDrawShape}
      />
      <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
        <Card style={styles.panel}>
          <H3>Draw the edge</H3>
          <Body style={{ marginTop: spacing.sm }}>
            Tap around the farm. {drawShape.length} {drawShape.length === 1 ? 'point' : 'points'} placed.
            {drawShape.length >= 3 ? ' Ready to save.' : ' Need at least 3.'}
          </Body>
          {error ? <Caption style={styles.error}>{error}</Caption> : null}
          <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
            <PrimaryButton
              label={busy ? 'Saving...' : 'Save boundary'}
              disabled={busy || drawShape.length < 3}
              onPress={() => void saveShape('DRAWN', drawShape, null)}
            />
            <SmallButton
              label="Undo last point"
              onPress={() => setDrawShape((s) => s.slice(0, -1))}
              fullWidth
            />
          </View>
        </Card>
      </ScrollView>
    </AppShell>
  );
}

// ── Sub-components ───────────────────────────────────────────────────────────

function MethodCard({
  icon, title, detail, badge, badgeColor, onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  detail: string;
  badge?: string;
  badgeColor?: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.methodCard} accessibilityRole="button" accessibilityLabel={title}>
      <View style={styles.methodIcon}>
        <Ionicons name={icon} size={22} color={colors.brand} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.methodTitleRow}>
          <H3 style={{ flex: 1 }}>{title}</H3>
          {badge ? (
            <View style={[styles.badge, { backgroundColor: badgeColor ? `${badgeColor}20` : colors.brandSoft }]}>
              <Caption style={{ color: badgeColor ?? colors.brand, fontWeight: '700' }}>{badge}</Caption>
            </View>
          ) : null}
        </View>
        <Caption style={{ marginTop: 2, color: colors.muted }}>{detail}</Caption>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

function HudCell({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <View style={styles.hudBox}>
      <Caption style={{ marginBottom: 2 }}>{label}</Caption>
      <Body style={[styles.hudValue, { color }]}>{value}</Body>
      <Caption style={{ marginTop: 2, color: colors.muted }}>{sub}</Caption>
    </View>
  );
}

function MapToggle({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.mapToggle, active && styles.mapToggleOn]}
      accessibilityRole="button"
    >
      <Caption style={[styles.mapToggleText, active && styles.mapToggleTextOn]}>{label}</Caption>
    </Pressable>
  );
}

function SmallButton({ label, disabled, onPress, fullWidth }: { label: string; disabled?: boolean; onPress: () => void; fullWidth?: boolean }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      style={[styles.small, disabled && styles.smallOff, fullWidth && { flex: undefined, width: '100%' }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Caption style={styles.smallText}>{label}</Caption>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  studio: { flex: 1, paddingBottom: spacing.md },
  sheet: { flex: 1 },
  sheetContent: { paddingBottom: spacing.xl },

  // Method selector
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  methodIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: { borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 2 },

  gpsFallback: {
    marginTop: spacing.xl,
    alignItems: 'center',
    padding: spacing.sm,
  },

  // Map controls
  mapControls: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.sm },
  mapToggle: { flex: 1, minHeight: 36, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  mapToggleOn: { backgroundColor: colors.brandDark, borderColor: colors.brandDark },
  mapToggleText: { color: colors.muted, fontWeight: '700', fontSize: 12 },
  mapToggleTextOn: { color: '#fff' },

  // Walk / corners panel
  panel: { marginTop: spacing.sm, flexGrow: 1 },
  hud: { flexDirection: 'row', gap: spacing.sm },
  hudBox: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.sm },
  hudValue: { fontWeight: '800', fontSize: 15, marginTop: 2 },

  accuracyBar: { height: 4, backgroundColor: colors.line, borderRadius: 2, marginTop: spacing.sm, overflow: 'hidden' },
  accuracyFill: { height: 4, borderRadius: 2 },

  closeBadge: { marginTop: spacing.sm, color: colors.success, fontWeight: '800' },

  row: { flexDirection: 'row', gap: spacing.sm },
  small: { flex: 1, minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  smallOff: { opacity: 0.4 },
  smallText: { color: colors.ink, fontWeight: '700', fontSize: 12 },

  // Quality screen
  qualityHeader: { flexDirection: 'row', alignItems: 'center', borderLeftWidth: 3, paddingLeft: spacing.sm, marginBottom: spacing.md },
  qualityRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm },
  qualityVal: { fontWeight: '700' },
  eoNote: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, color: colors.muted },

  error: { marginTop: spacing.sm, color: colors.danger, fontWeight: '700' },
});
