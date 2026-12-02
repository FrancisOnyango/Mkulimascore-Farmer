import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import type { Farm } from '@/domain/types';
import { Caption } from '@/components/Typography';
import { LiveFarmMap } from '@/components/LiveFarmMap';
import { colors, radius, spacing } from '@/constants/theme';

export type MapStudioMode = 'view' | 'pin' | 'draw' | 'walk';
export type MapPoint = { latitude: number; longitude: number };
export type NearbyPin = {
  name: string;
  latitude: number;
  longitude: number;
  distanceLabel?: string;
  color?: string;
};

type LayerKind = 'map' | 'satellite' | 'hybrid';

type Props = {
  farm: Farm;
  mode?: MapStudioMode;
  nearby?: NearbyPin[];
  path?: MapPoint[];
  height?: number;
  follow?: boolean;
  interactive?: boolean;
  showZoom?: boolean;
  showLayerCtrl?: boolean;
  onPoint?: (point: MapPoint) => void;
  onPolygon?: (points: MapPoint[]) => void;
  onArea?: (hectares: number) => void;
  session?: number;
  basemap?: LayerKind;
  healthFill?: string;
};

function formatArea(ha: number): string {
  if (ha < 0.01) return `${Math.round(ha * 10000)} m²`;
  if (ha < 10) return `${ha.toFixed(2)} ha`;
  return `${ha.toFixed(1)} ha`;
}

export function FarmPlaceMap({
  farm,
  mode = 'view',
  nearby = [],
  path,
  height = 220,
  follow = false,
  interactive = true,
  showZoom = true,
  showLayerCtrl = true,
  onPoint,
  onPolygon,
  onArea,
  session = 0,
  basemap = 'map',
  healthFill
}: Props) {
  const webRef = useRef<WebView>(null);
  const ready = useRef(false);
  const fitted = useRef(false);
  const [activeLayer, setActiveLayerState] = useState<LayerKind>(basemap);
  const [areaHa, setAreaHa] = useState(0);
  const html = useMemo(() => MAP_HTML, []);

  function send(script: string) {
    webRef.current?.injectJavaScript(`${script}; true;`);
  }

  function pushFarm() {
    const payload = {
      mode,
      latitude: farm.latitude,
      longitude: farm.longitude,
      boundary: farm.boundary ?? [],
      nearby,
      fit: !fitted.current,
      healthFill: healthFill ?? null
    };
    send(`window.__mkulima && window.__mkulima.setFarm(${JSON.stringify(payload)})`);
    fitted.current = true;
  }

  function pushPath() {
    send(`window.__mkulima && window.__mkulima.setPath(${JSON.stringify(path ?? [])}, ${follow ? 'true' : 'false'})`);
  }

  function setLayer(kind: LayerKind) {
    setActiveLayerState(kind);
    send(`window.__mkulima && window.__mkulima.setLayer('${kind}')`);
  }

  useEffect(() => {
    fitted.current = false;
  }, [farm.id, session]);

  useEffect(() => {
    if (ready.current) pushFarm();
  }, [mode, farm.id, farm.latitude, farm.longitude, farm.boundary, nearby, healthFill]);

  useEffect(() => {
    if (ready.current) send(`window.__mkulima && window.__mkulima.setLayer('${activeLayer}')`);
  }, []);

  useEffect(() => {
    if (ready.current && mode !== 'walk' && mode !== 'draw') {
      send('window.__mkulima && window.__mkulima.clearDraft()');
    }
  }, [session, mode]);

  useEffect(() => {
    if (ready.current) pushPath();
  }, [path, follow]);

  if (Platform.OS === 'web') {
    return <LiveFarmMap farm={farm} />;
  }

  return (
    <View style={[styles.wrap, { height }]} accessibilityLabel={`Farm map for ${farm.name}`}>
      <WebView
        ref={webRef}
        originWhitelist={['*']}
        source={{ html }}
        style={styles.web}
        javaScriptEnabled
        domStorageEnabled
        geolocationEnabled={mode === 'walk'}
        setSupportMultipleWindows={false}
        androidLayerType="hardware"
        nestedScrollEnabled
        overScrollMode="never"
        scalesPageToFit={false}
        pointerEvents={interactive ? 'auto' : 'none'}
        onMessage={(event) => {
          try {
            const msg = JSON.parse(event.nativeEvent.data) as {
              type?: string;
              latitude?: number;
              longitude?: number;
              points?: MapPoint[];
              hectares?: number;
            };
            if (msg.type === 'ready') {
              ready.current = true;
              pushFarm();
              pushPath();
              send(`window.__mkulima && window.__mkulima.setLayer('${activeLayer}')`);
              if (healthFill) send(`window.__mkulima && window.__mkulima.setHealthFill('${healthFill}')`);
              return;
            }
            if (msg.type === 'point' && msg.latitude != null && msg.longitude != null) {
              onPoint?.({ latitude: msg.latitude, longitude: msg.longitude });
            }
            if (msg.type === 'polygon' && msg.points?.length) {
              onPolygon?.(msg.points);
            }
            if (msg.type === 'area' && msg.hectares != null) {
              setAreaHa(msg.hectares);
              onArea?.(msg.hectares);
            }
          } catch {
            // Ignore malformed map messages.
          }
        }}
      />

      {/* Zoom controls */}
      {showZoom && interactive ? (
        <View style={styles.zoomCtrl} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom in"
            onPress={() => send('window.__mkulima && window.__mkulima.zoom("in")')}
            style={styles.ctrlBtn}
          >
            <Ionicons name="add" size={22} color={colors.brandDark} />
          </Pressable>
          <View style={styles.ctrlDivider} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom out"
            onPress={() => send('window.__mkulima && window.__mkulima.zoom("out")')}
            style={styles.ctrlBtn}
          >
            <Ionicons name="remove" size={22} color={colors.brandDark} />
          </Pressable>
        </View>
      ) : null}

      {/* Layer switcher */}
      {showLayerCtrl && interactive ? (
        <View style={styles.layerCtrl} pointerEvents="box-none">
          {(['map', 'satellite', 'hybrid'] as LayerKind[]).map((kind) => (
            <Pressable
              key={kind}
              onPress={() => setLayer(kind)}
              style={[styles.layerBtn, activeLayer === kind && styles.layerBtnActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: activeLayer === kind }}
            >
              <Caption style={[styles.layerBtnText, activeLayer === kind && styles.layerBtnTextActive]}>
                {kind === 'map' ? 'Map' : kind === 'satellite' ? 'Sat' : 'Hybrid'}
              </Caption>
            </Pressable>
          ))}
        </View>
      ) : null}

      {/* Draw controls — shown in draw mode */}
      {mode === 'draw' && interactive ? (
        <View style={styles.drawCtrl} pointerEvents="box-none">
          <Pressable
            style={styles.ctrlBtn}
            onPress={() => send('window.__mkulima && window.__mkulima.undoPoint()')}
            accessibilityRole="button"
            accessibilityLabel="Undo last point"
          >
            <Ionicons name="arrow-undo" size={18} color={colors.brandDark} />
          </Pressable>
          <Pressable
            style={styles.ctrlBtn}
            onPress={() => send('window.__mkulima && window.__mkulima.closePolygon()')}
            accessibilityRole="button"
            accessibilityLabel="Close polygon"
          >
            <Ionicons name="checkmark" size={18} color={colors.success} />
          </Pressable>
          <Pressable
            style={styles.ctrlBtn}
            onPress={() => {
              send('window.__mkulima && window.__mkulima.clearDraft()');
              setAreaHa(0);
            }}
            accessibilityRole="button"
            accessibilityLabel="Clear drawing"
          >
            <Ionicons name="trash-outline" size={18} color={colors.clay} />
          </Pressable>
        </View>
      ) : null}

      {/* Walk mode GPS button */}
      {mode === 'walk' && interactive ? (
        <Pressable
          style={[styles.ctrlBtnFloat, styles.gpsBtn]}
          onPress={() => send('window.__mkulima && window.__mkulima.centerOnGPS()')}
          accessibilityRole="button"
          accessibilityLabel="Center on my location"
        >
          <Ionicons name="locate" size={18} color={colors.info} />
        </Pressable>
      ) : null}

      {/* Live area badge */}
      {areaHa > 0 && (mode === 'draw' || mode === 'view') ? (
        <View style={styles.areaBadge} pointerEvents="none">
          <Caption style={styles.areaBadgeText}>{formatArea(areaHa)}</Caption>
        </View>
      ) : null}
    </View>
  );
}

const MAP_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5, user-scalable=yes" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { height: 100%; margin: 0; background: #1A2744; overflow: hidden; }
    .leaflet-control-attribution { font-size: 9px; opacity: 0.55; background: rgba(16,20,43,0.65) !important; color: #ccc !important; }
    .leaflet-control-attribution a { color: #9BA5D4 !important; }
    .leaflet-control-scale-line { background: rgba(255,255,255,0.72); border: 1.5px solid rgba(26,107,64,0.4) !important; color: #0E3B22; font-weight: 700; font-size: 10px; }
    .leaflet-control-zoom { display: none !important; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
(function() {
  'use strict';

  function post(payload) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(payload));
  }

  // Accurate spherical polygon area in hectares (Shoelace + Haversine)
  function computeAreaHa(pts) {
    if (!pts || pts.length < 3) return 0;
    var R = 6371008.8;
    var toRad = Math.PI / 180;
    var total = 0;
    for (var i = 0; i < pts.length; i++) {
      var j = (i + 1) % pts.length;
      var lat1 = pts[i].latitude * toRad;
      var lat2 = pts[j].latitude * toRad;
      var dLng = (pts[j].longitude - pts[i].longitude) * toRad;
      total += dLng * (2 + Math.sin(lat1) + Math.sin(lat2));
    }
    return Math.abs(total) * R * R / 2 / 10000;
  }

  var map, farmLayer, draftLayer, gpsLayer, startLayer;
  var osmLayer, satLayer, hybridLabels;
  var currentMode = 'view';
  var draft = [];
  var healthFillColor = '#17643B';

  function boot() {
    if (!window.L) { setTimeout(boot, 150); return; }

    map = L.map('map', {
      zoomControl: false,
      attributionControl: true,
      zoomSnap: 0.25,
      zoomDelta: 0.75,
      minZoom: 4,
      maxZoom: 21,
      tap: true,
      bounceAtZoomLimits: false,
      preferCanvas: true
    }).setView([-0.23, 37.6], 6);

    L.control.scale({ position: 'bottomright', metric: true, imperial: false, maxWidth: 80 }).addTo(map);

    osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    });

    satLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 21, attribution: 'Imagery &copy; Esri' }
    );

    hybridLabels = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 21, attribution: '', opacity: 0.9 }
    );

    satLayer.addTo(map);

    farmLayer = L.layerGroup().addTo(map);
    draftLayer = L.layerGroup().addTo(map);
    startLayer = L.layerGroup().addTo(map);
    gpsLayer = L.layerGroup().addTo(map);

    map.on('click', function(e) {
      if (currentMode === 'pin') {
        draft = [{ latitude: e.latlng.lat, longitude: e.latlng.lng }];
        redrawDraft(false);
        post({ type: 'point', latitude: e.latlng.lat, longitude: e.latlng.lng });
      }
      if (currentMode === 'draw') {
        draft.push({ latitude: e.latlng.lat, longitude: e.latlng.lng });
        redrawDraft(false);
        var ha = computeAreaHa(draft);
        post({ type: 'polygon', points: draft });
        post({ type: 'area', hectares: ha });
      }
    });

    post({ type: 'ready' });
  }

  function farmMarker(lat, lng, label, color, r) {
    var ico = L.divIcon({
      className: '',
      html: '<div style="width:' + (r*2) + 'px;height:' + (r*2) + 'px;border-radius:50%;background:' + color + ';border:2.5px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.5)"></div>',
      iconSize: [r*2, r*2],
      iconAnchor: [r, r]
    });
    return L.marker([lat, lng], { icon: ico }).bindTooltip(label, { permanent: false, className: 'custom-tip' });
  }

  function drawFarm(state) {
    farmLayer.clearLayers();
    if (state.healthFill) healthFillColor = state.healthFill;
    var bounds = [];

    if (state.boundary && state.boundary.length >= 3) {
      var ring = state.boundary.map(function(p) { return [p.latitude, p.longitude]; });
      var ha = computeAreaHa(state.boundary);

      L.polygon(ring, {
        color: healthFillColor,
        weight: 2.5,
        fillColor: healthFillColor,
        fillOpacity: 0.22,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(farmLayer);

      ring.forEach(function(ll) { bounds.push(ll); });

      if (ha > 0) post({ type: 'area', hectares: ha });
    } else if (state.latitude != null && state.longitude != null) {
      farmMarker(state.latitude, state.longitude, state.name || 'Farm', '#1E5C3A', 7).addTo(farmLayer);
      bounds.push([state.latitude, state.longitude]);
    }

    (state.nearby || []).forEach(function(item) {
      farmMarker(item.latitude, item.longitude, item.name + (item.distanceLabel ? ' · ' + item.distanceLabel : ''), item.color || '#3B6DC4', 6).addTo(farmLayer);
      bounds.push([item.latitude, item.longitude]);
    });

    if (state.fit) {
      if (bounds.length > 1) map.fitBounds(bounds, { padding: [44, 44], maxZoom: 18 });
      else if (bounds.length === 1) map.setView(bounds[0], 16);
    }
  }

  function redrawDraft(follow) {
    draftLayer.clearLayers();
    startLayer.clearLayers();
    if (!draft.length) return;

    var line = draft.map(function(p) { return [p.latitude, p.longitude]; });

    if (draft.length >= 3) {
      L.polygon(line, {
        color: '#C9A227', weight: 2.5,
        fillColor: '#F3E4C0', fillOpacity: 0.3,
        lineCap: 'round', lineJoin: 'round',
        dashArray: '6, 4'
      }).addTo(draftLayer);
    } else if (draft.length >= 2) {
      L.polyline(line, { color: '#C9A227', weight: 3, lineCap: 'round', dashArray: '6, 4' }).addTo(draftLayer);
    }

    var start = draft[0];
    var last = draft[draft.length - 1];
    if (start) {
      var sIco = L.divIcon({ className: '', html: '<div style="width:14px;height:14px;border-radius:50%;background:#17643B;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>', iconSize: [14,14], iconAnchor: [7,7] });
      L.marker([start.latitude, start.longitude], { icon: sIco }).bindTooltip('Start', { permanent: false }).addTo(startLayer);
    }
    if (last && draft.length > 1) {
      var lIco = L.divIcon({ className: '', html: '<div style="width:12px;height:12px;border-radius:50%;background:#C9A227;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>', iconSize: [12,12], iconAnchor: [6,6] });
      L.marker([last.latitude, last.longitude], { icon: lIco }).addTo(draftLayer);
    }

    if (follow && last) map.setView([last.latitude, last.longitude], Math.max(map.getZoom(), 17));
  }

  var watchId = null;

  function startGPS() {
    if (!navigator.geolocation) return;
    watchId = navigator.geolocation.watchPosition(
      function(pos) {
        var lat = pos.coords.latitude, lng = pos.coords.longitude, acc = pos.coords.accuracy;
        gpsLayer.clearLayers();
        L.circle([lat, lng], {
          radius: acc,
          color: '#3B82F6', weight: 1,
          fillColor: '#3B82F6', fillOpacity: 0.1
        }).addTo(gpsLayer);
        var gIco = L.divIcon({ className: '', html: '<div style="width:16px;height:16px;border-radius:50%;background:#3B82F6;border:3px solid #fff;box-shadow:0 2px 8px rgba(59,130,246,0.6)"></div>', iconSize: [16,16], iconAnchor: [8,8] });
        L.marker([lat, lng], { icon: gIco }).addTo(gpsLayer);
        post({ type: 'gps', latitude: lat, longitude: lng, accuracy: acc });
      },
      function() {},
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );
  }

  function stopGPS() {
    if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
    gpsLayer.clearLayers();
  }

  window.__mkulima = {
    setFarm: function(state) {
      currentMode = state.mode || 'view';
      drawFarm(state);
      if (currentMode === 'view') {
        draft = [];
        draftLayer.clearLayers();
        startLayer.clearLayers();
      }
      if (currentMode === 'walk') startGPS();
      else stopGPS();
    },
    setPath: function(points, follow) {
      draft = points || [];
      redrawDraft(!!follow);
    },
    clearDraft: function() {
      draft = [];
      draftLayer.clearLayers();
      startLayer.clearLayers();
      post({ type: 'area', hectares: 0 });
    },
    undoPoint: function() {
      if (!draft.length) return;
      draft.pop();
      redrawDraft(false);
      var ha = computeAreaHa(draft);
      post({ type: 'area', hectares: ha });
      if (draft.length > 0) post({ type: 'polygon', points: draft });
    },
    closePolygon: function() {
      if (draft.length < 3) return;
      post({ type: 'polygon', points: draft });
      post({ type: 'area', hectares: computeAreaHa(draft) });
    },
    setHealthFill: function(color) {
      healthFillColor = color;
    },
    setLayer: function(kind) {
      if (!map) return;
      if (kind === 'map') {
        if (map.hasLayer(satLayer)) map.removeLayer(satLayer);
        if (map.hasLayer(hybridLabels)) map.removeLayer(hybridLabels);
        if (!map.hasLayer(osmLayer)) osmLayer.addTo(map);
      } else if (kind === 'satellite') {
        if (map.hasLayer(osmLayer)) map.removeLayer(osmLayer);
        if (map.hasLayer(hybridLabels)) map.removeLayer(hybridLabels);
        if (!map.hasLayer(satLayer)) satLayer.addTo(map);
      } else {
        if (map.hasLayer(osmLayer)) map.removeLayer(osmLayer);
        if (!map.hasLayer(satLayer)) satLayer.addTo(map);
        if (!map.hasLayer(hybridLabels)) hybridLabels.addTo(map);
      }
    },
    zoom: function(dir) {
      if (!map) return;
      if (dir === 'in') map.zoomIn(1); else map.zoomOut(1);
    },
    centerOnGPS: function() {
      var layers = [];
      gpsLayer.eachLayer(function(l) { layers.push(l); });
      if (layers.length && layers[0].getLatLng) {
        map.setView(layers[0].getLatLng(), Math.max(map.getZoom(), 17));
      }
    }
  };

  boot();
})();
  </script>
</body>
</html>`;

const styles = StyleSheet.create({
  wrap: {
    marginTop: spacing.lg,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.line
  },
  web: { flex: 1, backgroundColor: '#1A2744' },

  // Zoom controls — right side, pill-shaped
  zoomCtrl: {
    position: 'absolute',
    right: 10,
    top: '50%',
    transform: [{ translateY: -44 }],
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(80,93,195,0.18)',
    shadowColor: '#10142B',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6
  },
  ctrlDivider: { height: 1, backgroundColor: 'rgba(80,93,195,0.14)' },
  ctrlBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
  },

  // Layer switcher — bottom left, pill row
  layerCtrl: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    flexDirection: 'row',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderRadius: radius.pill,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(80,93,195,0.18)',
    shadowColor: '#10142B',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4
  },
  layerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill
  },
  layerBtnActive: { backgroundColor: colors.brandDark },
  layerBtnText: { fontSize: 11, fontWeight: '800', color: colors.muted },
  layerBtnTextActive: { color: '#fff' },

  // Draw toolbar — top left column
  drawCtrl: {
    position: 'absolute',
    top: 10,
    left: 10,
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 24,
    overflow: 'hidden',
    padding: 2,
    borderWidth: 1,
    borderColor: 'rgba(80,93,195,0.18)',
    shadowColor: '#10142B',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6
  },

  // GPS center button — bottom right above zoom
  ctrlBtnFloat: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(59,130,246,0.25)',
    shadowColor: '#10142B',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4
  },
  gpsBtn: {
    position: 'absolute',
    bottom: 60,
    right: 10
  },

  // Live area badge
  areaBadge: {
    position: 'absolute',
    top: 10,
    left: '50%',
    transform: [{ translateX: -40 }],
    backgroundColor: 'rgba(16,20,43,0.78)',
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
    minWidth: 80,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 }
  },
  areaBadgeText: { color: '#fff', fontSize: 12, fontWeight: '900', letterSpacing: 0.3 }
});
