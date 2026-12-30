import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Tree } from './api';
import { GButton, Icon, Pill, T, cardShadow } from './theme';

type Point = { latitude: number; longitude: number };

type Candidate = { key: number; scientificName: string; canonicalName?: string; rank?: string; taxonomicStatus?: string };
type Props = { trees: Tree[]; selected: Tree | null; photoByTree?: Record<number, string>; focusSelected?: boolean; onSelect: (tree: Tree) => void; onOpen: (tree: Tree) => void; onMapTouch: (active: boolean) => void; onScrollToMap?: () => void; onViewAll?: () => void };
type Region = { latitude: number; longitude: number; zoom: number };

const fallback: Region = { latitude: 3.0449, longitude: 101.4456, zoom: 13 };
const coordinates = (t: Tree) => ({ latitude: Number(t.latitude), longitude: Number(t.longitude) });
const valid = (t: Tree) =>
  t.latitude != null &&
  t.longitude != null &&
  String(t.latitude).trim() !== '' &&
  String(t.longitude).trim() !== '' &&
  Number.isFinite(Number(t.latitude)) &&
  Number.isFinite(Number(t.longitude)) &&
  Math.abs(Number(t.latitude)) <= 90 &&
  Math.abs(Number(t.longitude)) <= 180;
const label = (t: Tree) => `KCTG-${String(t.tree_id).padStart(3, '0')}`;

function Button({ title, onPress, disabled = false, flex = false }: { title: string; onPress: () => void; disabled?: boolean; flex?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, flex && styles.flexButton, disabled && { opacity: 0.5 }]}>
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

const MAP_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #E2EDDA; font-family: system-ui, -apple-system, sans-serif; }
    .popup-btn { margin-top: 6px; padding: 6px 10px; border: 0; border-radius: 8px; background: #22583F; color: #fff; font-weight: 600; cursor: pointer; width: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const map = L.map('map', { zoomControl: true }).setView([3.0449, 101.4456], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    const markerLayer = L.layerGroup().addTo(map);
    let userLayer = null;
    let gbifLayer = null;
    let currentGbifKey = null;

    function esc(s) {
      return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function makeIcon(selected) {
      const color = selected ? '#22583F' : '#6B9C55';
      const size = selected ? 18 : 14;
      return L.divIcon({
        className: '',
        html: '<div style="width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:' + color + ';border:2.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45);"></div>',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2]
      });
    }

    window.openTree = function(id) {
      window.parent.postMessage({ source: 'kctg-map', type: 'open', tree_id: id }, '*');
    };

    window.addEventListener('message', function(event) {
      const msg = event.data;
      if (!msg || msg.target !== 'kctg-map') return;

      if (msg.type === 'sync') {
        markerLayer.clearLayers();
        (msg.trees || []).forEach(function(t) {
          const m = L.marker([t.lat, t.lng], { icon: makeIcon(t.tree_id === msg.selectedId) });
          m.bindPopup(
            '<div style="min-width:140px">' +
            '<div style="font-weight:600;color:#17392E">' + esc(t.title) + '</div>' +
            '<div style="font-size:12px;color:#617568">' + esc(t.code) + '</div>' +
            '<button class="popup-btn" onclick="window.openTree(' + JSON.stringify(t.tree_id) + ')">Open tree details</button>' +
            '</div>'
          );
          m.on('click', function() {
            window.parent.postMessage({ source: 'kctg-map', type: 'select', tree_id: t.tree_id }, '*');
          });
          m.addTo(markerLayer);
        });

        if (userLayer) { map.removeLayer(userLayer); userLayer = null; }
        if (msg.origin) {
          userLayer = L.circleMarker([msg.origin.latitude, msg.origin.longitude], {
            radius: 7, fillColor: '#2563EB', color: '#fff', weight: 2.5, fillOpacity: 1
          }).bindTooltip('Your location').addTo(map);
        }

        const nextKey = msg.gbifTaxonKey || null;
        if (nextKey !== currentGbifKey) {
          if (gbifLayer) { map.removeLayer(gbifLayer); gbifLayer = null; }
          currentGbifKey = nextKey;
          if (nextKey) {
            gbifLayer = L.tileLayer(
              'https://api.gbif.org/v2/map/occurrence/density/{z}/{x}/{y}@1x.png?srs=EPSG:3857&taxonKey=' + encodeURIComponent(nextKey) + '&style=classic.point',
              { maxZoom: 20, opacity: 0.8 }
            ).addTo(map);
          }
        }
      } else if (msg.type === 'flyTo' && msg.lat != null && msg.lng != null) {
        map.setView([msg.lat, msg.lng], msg.zoom || 15, { animate: true });
      } else if (msg.type === 'fitAll' && Array.isArray(msg.points) && msg.points.length) {
        if (msg.points.length === 1) {
          map.setView(msg.points[0], 15, { animate: true });
        } else {
          map.fitBounds(L.latLngBounds(msg.points), { padding: [40, 40], animate: true });
        }
      }
    });

    window.parent.postMessage({ source: 'kctg-map', type: 'ready' }, '*');
  </script>
</body>
</html>`;

export default function InteractiveTreeMap({ trees, selected, photoByTree = {}, focusSelected = false, onSelect, onOpen, onMapTouch, onScrollToMap, onViewAll }: Props) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const mapReady = useRef(false);
  const alive = useRef(false);
  const request = useRef(0);
  const searchRequest = useRef(0);
  const touchCallback = useRef(onMapTouch);
  touchCallback.current = onMapTouch;

  const [initial, setInitial] = useState<Region | null>(() => (focusSelected && selected && valid(selected) ? { ...coordinates(selected), zoom: 16 } : null));
  const [origin, setOrigin] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState(() => (focusSelected && selected && valid(selected) ? 'Map centred on selected tree.' : 'Requesting your location…'));
  const [locationError, setLocationError] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [gbifMessage, setGbifMessage] = useState('');

  const mapped = trees.filter(valid);
  const chosen = selected ?? null;

  const mappedRef = useRef(mapped);
  mappedRef.current = mapped;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  const postToMap = (payload: Record<string, unknown>) => {
    iframeRef.current?.contentWindow?.postMessage({ target: 'kctg-map', ...payload }, '*');
  };

  const scrollToMap = () => {
    const el = iframeRef.current;
    if (!el || typeof window === 'undefined') {
      onScrollToMap?.();
      return;
    }
    let scroller: HTMLElement | null = el.parentElement;
    while (scroller && scroller !== document.body) {
      const style = window.getComputedStyle(scroller);
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && scroller.scrollHeight > scroller.clientHeight + 2) {
        break;
      }
      scroller = scroller.parentElement;
    }
    const targetScroller =
      scroller && scroller !== document.body
        ? scroller
        : ((document.scrollingElement as HTMLElement | null) ?? document.documentElement);

    const startY = targetScroller.scrollTop;
    const scrollerTop = targetScroller === document.documentElement || targetScroller === document.body
      ? 0
      : targetScroller.getBoundingClientRect().top;
    const targetY = Math.max(0, startY + (el.getBoundingClientRect().top - scrollerTop) - 16);
    const distance = targetY - startY;
    if (Math.abs(distance) < 2) return;

    const duration = 420;
    const startTime = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      targetScroller.scrollTop = startY + distance * eased;
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const syncMap = () => {
    if (!mapReady.current) return;
    postToMap({
      type: 'sync',
      trees: mapped.map(t => ({
        tree_id: t.tree_id,
        lat: Number(t.latitude),
        lng: Number(t.longitude),
        title: t.species || label(t),
        code: label(t),
      })),
      selectedId: chosen?.tree_id ?? null,
      origin,
      gbifTaxonKey: null,
    });
  };

  const locate = async (centerMap = true) => {
    const token = ++request.current;
    const active = () => alive.current && token === request.current;
    setLocating(true);
    setOrigin(null);
    if (centerMap) {
      setLocationError(false);
      setLocationMessage('Requesting your location…');
    }
    try {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        throw new Error('Browser geolocation is unavailable.');
      }
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 30000,
        });
      });
      if (!active()) return;
      const r: Region = { latitude: position.coords.latitude, longitude: position.coords.longitude, zoom: 15 };
      setOrigin({ latitude: r.latitude, longitude: r.longitude });
      setInitial(old => old ?? r);
      if (centerMap) {
        postToMap({ type: 'flyTo', lat: r.latitude, lng: r.longitude, zoom: r.zoom });
        setLocationError(false);
        setLocationMessage('Map centred on your location.');
      }
    } catch (e) {
      if (!active()) return;
      const fb = chosen && valid(chosen) ? { ...coordinates(chosen), zoom: 14 } : fallback;
      setInitial(old => old ?? fb);
      if (centerMap) {
        const msg =
          e && typeof e === 'object' && 'code' in e && (e as { code: number }).code === 1
            ? 'Location permission denied. Enable location access in your browser to use My location.'
            : e instanceof Error
              ? e.message
              : 'Unable to get location.';
        setLocationError(true);
        setLocationMessage(msg);
      }
    } finally {
      if (active()) setLocating(false);
    }
  };

  useEffect(() => {
    alive.current = true;
    void locate(!(focusSelected && chosen && valid(chosen)));
    return () => {
      alive.current = false;
      request.current++;
      searchRequest.current++;
      touchCallback.current(false);
    };
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.source !== 'kctg-map') return;
      if (data.type === 'ready') {
        mapReady.current = true;
        syncMap();
        if (initial) {
          postToMap({ type: 'flyTo', lat: initial.latitude, lng: initial.longitude, zoom: initial.zoom });
        }
      } else if (data.type === 'select') {
        const tree = mappedRef.current.find(t => t.tree_id === data.tree_id);
        if (tree) onSelectRef.current(tree);
      } else if (data.type === 'open') {
        const tree = mappedRef.current.find(t => t.tree_id === data.tree_id);
        if (tree) onOpenRef.current(tree);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [initial]);

  useEffect(() => {
    syncMap();
  }, [trees, chosen?.tree_id, origin]);

  const lookup = async (target: Tree | null) => {
    const name = target?.species?.trim();
    if (!name || /unspecified|unknown/i.test(name)) {
      setGbifMessage('No species name recorded for this tree.');
      return;
    }
    const token = ++searchRequest.current;
    setSearching(true);
    setGbifMessage('');
    setCandidates([]);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(`https://api.gbif.org/v1/species/search?q=${encodeURIComponent(name)}&rank=SPECIES&limit=20`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`GBIF request failed (${response.status})`);
      const result = await response.json();
      if (!alive.current || token !== searchRequest.current) return;
      const rows: Candidate[] = Array.isArray(result.results)
        ? result.results.filter((r: Candidate) => Number.isInteger(r.key) && r.scientificName && r.rank === 'SPECIES')
        : [];
      const unique = [...new Map(rows.map(r => [r.key, r])).values()];
      setCandidates(unique.slice(0, 8));
      setGbifMessage(
        unique.length
          ? 'Select a species record to open it on GBIF.'
          : 'No species match found. Try checking the scientific name in the tree record.'
      );
    } catch {
      if (alive.current && token === searchRequest.current) {
        setGbifMessage('GBIF lookup failed. Check your connection and try again.');
      }
    } finally {
      clearTimeout(timer);
      if (alive.current && token === searchRequest.current) setSearching(false);
    }
  };

  useEffect(() => {
    searchRequest.current++;
    setCandidates([]);
    setSearching(false);
    setGbifMessage('');
    if (chosen) void lookup(chosen);
  }, [chosen?.tree_id, chosen?.species]);

  const openTaxon = (candidate: Candidate) => {
    void Linking.openURL(`https://www.gbif.org/species/${candidate.key}`).catch(() => setGbifMessage('Unable to open browser.'));
  };

  return (
    <View style={styles.wrap}>
      {!initial ? (
        <View style={styles.loading}>
          <ActivityIndicator color="#22583F" />
          <Text style={[styles.note, locationError && styles.locError]}>{locationMessage}</Text>
        </View>
      ) : (
        <View style={styles.mapWrap}>
          {React.createElement('iframe', {
            ref: iframeRef,
            title: 'Interactive Tree Map',
            srcDoc: MAP_HTML,
            style: { width: '100%', height: '100%', border: 0, display: 'block' },
          })}
        </View>
      )}
      <Text style={[styles.note, locationError && styles.locError]}>{locationMessage}</Text>
      <View style={styles.row}>
        <GButton label={locating ? 'Finding…' : 'My location'} icon="locate" variant="outline" disabled={locating} onPress={() => void locate(true)} style={{ flex: 1 }} />
        {onViewAll && <GButton label="View all trees" icon="list" variant="primary" onPress={onViewAll} style={{ flex: 1 }} />}
      </View>
      <Text style={styles.sectionCap}>SELECTED TREE</Text>
      {!chosen ? (
        <View style={[styles.card, cardShadow]}>
          <Text style={styles.note}>No tree selected. Tap a tree marker on the map to view its details.</Text>
        </View>
      ) : (
        <>
          <View style={[styles.card, cardShadow]}>
            <View style={styles.selTop}>
              {photoByTree[chosen.tree_id] ? (
                <Image source={{ uri: photoByTree[chosen.tree_id] }} style={styles.thumb} resizeMode="cover" />
              ) : (
                <View style={styles.thumbPlaceholder}>
                  <Icon name="tree" size={24} color={T.emeraldMid} />
                </View>
              )}
              <View style={{ flex: 1, gap: 4 }}>
                <Pill label={chosen.survey_zone === 'Public Park' ? 'PUBLIC PARK' : 'WOODED AREA'} tone={chosen.survey_zone === 'Public Park' ? 'sage' : 'amber'} />
                <Text style={styles.heading} numberOfLines={1}>
                  {chosen.species || 'Tree species unspecified'}
                </Text>
                <Text style={styles.note} numberOfLines={1}>
                  {label(chosen)} · {chosen.location_description}
                </Text>
                {valid(chosen) && (
                  <Text style={styles.coordText}>
                    {Number(chosen.latitude).toFixed(4)}° N, {Number(chosen.longitude).toFixed(4)}° E
                  </Text>
                )}
              </View>
            </View>
            <View style={styles.row}>
              <GButton
                label="Centre on map"
                variant="sage"
                disabled={!initial || !valid(chosen)}
                onPress={() => {
                  const c = coordinates(chosen);
                  postToMap({ type: 'flyTo', lat: c.latitude, lng: c.longitude, zoom: 16 });
                  scrollToMap();
                }}
                style={{ flex: 1 }}
              />
              <GButton label="Tree details" variant="primary" onPress={() => onOpen(chosen)} style={{ flex: 1 }} />
            </View>
          </View>

          <View style={[styles.card, cardShadow]}>
            <View style={styles.gbifHead}>
              <View style={styles.gbifIcon}>
                <Icon name="globe" size={18} color={T.emeraldDark} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.gbifTitle}>GBIF Species Distribution</Text>
                <Text style={styles.note}>{gbifMessage || 'Published global biodiversity records'}</Text>
              </View>
            </View>
            {searching && <ActivityIndicator color={T.emeraldMid} />}
            {candidates.map(c => (
              <Pressable key={c.key} style={styles.candidate} onPress={() => openTaxon(c)}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.candTitle}>{c.canonicalName ?? c.scientificName}</Text>
                  <Text style={styles.note}>
                    {c.scientificName} · {c.taxonomicStatus ?? 'Check taxonomy'}
                  </Text>
                </View>
                <Icon name="external" size={16} color={T.emeraldMid} />
              </Pressable>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  mapWrap: { height: 340, borderRadius: 24, overflow: 'hidden', backgroundColor: T.sage, borderWidth: 1, borderColor: T.border, ...cardShadow },
  loading: { height: 240, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: T.sage, borderRadius: 24, padding: 16 },
  sectionCap: { fontSize: 11, fontWeight: '700', color: T.muted, letterSpacing: 1.1, marginTop: 4 },
  note: { fontSize: 12, lineHeight: 17, color: T.muted },
  locError: { color: T.redFg, fontWeight: '600' },
  coordText: { fontSize: 11, color: T.muted },
  heading: { fontSize: 16, fontWeight: '700', color: T.ink },
  card: { backgroundColor: T.white, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: T.border, gap: 12 },
  selTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 58, height: 58, borderRadius: 14, backgroundColor: T.sage },
  thumbPlaceholder: { width: 58, height: 58, borderRadius: 14, backgroundColor: T.sage, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  gbifHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  gbifIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: T.sage, alignItems: 'center', justifyContent: 'center' },
  gbifTitle: { fontSize: 14, fontWeight: '700', color: T.ink },
  candTitle: { fontSize: 13, fontWeight: '600', color: T.ink },
  button: { backgroundColor: T.emeraldMid, padding: 13, borderRadius: 14 },
  flexButton: { flex: 1 },
  buttonText: { color: T.white, fontWeight: '600', textAlign: 'center' },
  candidate: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: T.border, backgroundColor: T.canvas, borderRadius: 14, padding: 12 },
});
