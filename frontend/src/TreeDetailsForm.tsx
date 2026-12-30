import React, { useRef, useState, useEffect } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { WebView } from 'react-native-webview';
import CalendarField from './CalendarField';
import * as Location from 'expo-location';
import { api, type Tree } from './api';

type LatLng = { latitude: number; longitude: number };
type Fields = Record<string, string>;
type Props = { initial: Fields; editing?: number; onSaved: (tree: Tree) => Promise<void>; onCancel: () => void; scrollTo: (y: number) => void };

import { GButton, T, cardShadow } from './theme';
const green = T.emeraldMid, red = T.redFg;
const required = ['survey_zone', 'location_description', 'location'];
const order = ['species', 'probable_age', 'survey_zone', 'location_description', 'location', 'size', 'planting_date', 'planted_by', 'adoption_status', 'adopted_by', 'notes'];

function validDate(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function coords(f: Fields): LatLng | null {
  if (!f.latitude?.trim() || !f.longitude?.trim() || ![f.latitude, f.longitude].every(v => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim()))) return null;
  const latitude = Number(f.latitude), longitude = Number(f.longitude);
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

function validate(f: Fields) {
  const e: Fields = {};
  for (const k of required) if (k !== 'location' && !f[k]?.trim()) e[k] = 'This field is required.';
  if (!coords(f)) e.location = 'Select a tree location on the map or use your current location.';
  if (f.probable_age?.trim() && (!/^\d+$/.test(f.probable_age.trim()) || !Number.isSafeInteger(Number(f.probable_age)) || Number(f.probable_age) > 2147483647))
    e.probable_age = 'Enter a valid whole number of years (0 or greater).';
  if (f.planting_date?.trim() && !validDate(f.planting_date.trim())) e.planting_date = 'Enter a valid date in YYYY-MM-DD format.';
  if (f.survey_zone && !['Public Park', 'Wooded Area'].includes(f.survey_zone)) e.survey_zone = 'Select a survey area.';
  if (!['Available', 'Adopted'].includes(f.adoption_status)) e.adoption_status = 'Select an adoption status.';
  return e;
}

function Button({ label, onPress, disabled = false, secondary = false }: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return <GButton label={label} onPress={onPress} disabled={disabled} variant={secondary ? 'sage' : 'primary'} />;
}

const PICKER_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #E2EDDA; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    function post(obj) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(obj));
      }
    }
    const map = L.map('map', { zoomControl: true }).setView([3.0449, 101.4456], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    let marker = null;
    function setPin(lat, lng, notify) {
      if (!marker) {
        marker = L.marker([lat, lng], { draggable: true }).addTo(map);
        marker.on('dragend', function() {
          const p = marker.getLatLng();
          post({ source: 'kctg-picker', type: 'pin', latitude: p.lat, longitude: p.lng });
        });
      } else {
        marker.setLatLng([lat, lng]);
      }
      if (notify) {
        post({ source: 'kctg-picker', type: 'pin', latitude: lat, longitude: lng });
      }
    }

    map.on('click', function(e) {
      setPin(e.latlng.lat, e.latlng.lng, true);
    });

    window.__kctgPickerHandle = function(msg) {
      if (!msg) return;
      if (msg.type === 'setPin' && msg.latitude != null && msg.longitude != null) {
        setPin(msg.latitude, msg.longitude, false);
        map.setView([msg.latitude, msg.longitude], msg.zoom || 16, { animate: true });
      }
    };

    post({ source: 'kctg-picker', type: 'ready' });
  </script>
</body>
</html>`;

export default function TreeDetailsForm({ initial, editing, onSaved, onCancel, scrollTo }: Props) {
  const [f, setF] = useState<Fields>(() => ({ ...initial, adoption_status: initial.adoption_status || 'Available' }));
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [picker, setPicker] = useState(false);
  const [pin, setPin] = useState<LatLng | null>(null);
  const [saved, setSaved] = useState<Tree | null>(null);
  const [showOptional, setShowOptional] = useState(() => editing !== undefined);

  const inputs = useRef<Record<string, TextInput | null>>({});
  const positions = useRef<Record<string, number>>({});
  const rootY = useRef(0);
  const webRef = useRef<WebView>(null);
  const alive = useRef(true);
  const lock = useRef(false);
  const locToken = useRef(0);
  const pinRef = useRef<LatLng | null>(null);
  pinRef.current = pin;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      locToken.current++;
    };
  }, []);

  const sendToPicker = (payload: Record<string, unknown>) => {
    webRef.current?.injectJavaScript(`window.__kctgPickerHandle && window.__kctgPickerHandle(${JSON.stringify(payload)}); true;`);
  };

  const errors = attempted ? validate(f) : {};
  const set = (k: string, v: string) => {
    setF(old => ({ ...old, [k]: v, ...(k === 'adoption_status' && v === 'Available' ? { adopted_by: '' } : {}) }));
    setSaveError('');
  };
  const apply = (p: LatLng) => {
    setF(old => ({ ...old, latitude: p.latitude.toFixed(6), longitude: p.longitude.toFixed(6) }));
    setLocationError('');
  };

  const locate = async (inPicker = false) => {
    const token = ++locToken.current;
    const active = () => alive.current && token === locToken.current;
    setLocating(true);
    setLocationError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw new Error('Location permission denied. Allow location in phone settings or select a point on the map.');
      if (!(await Location.hasServicesEnabledAsync())) throw new Error('Turn on location services or select a point on the map.');
      const p = await new Promise<Location.LocationObject>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('GPS timed out. Try again or select a point on the map.')), 15000);
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).then(
          v => {
            clearTimeout(timer);
            resolve(v);
          },
          e => {
            clearTimeout(timer);
            reject(e);
          }
        );
      });
      if (!active()) return;
      const c: LatLng = { latitude: p.coords.latitude, longitude: p.coords.longitude };
      if (inPicker) {
        setPin(c);
        sendToPicker({ type: 'setPin', latitude: c.latitude, longitude: c.longitude, zoom: 16 });
      } else {
        apply(c);
      }
    } catch (e) {
      if (active()) setLocationError(e instanceof Error ? e.message : String(e));
    } finally {
      if (active()) setLocating(false);
    }
  };

  const layout = (k: string) => (e: LayoutChangeEvent) => {
    positions.current[k] = e.nativeEvent.layout.y;
  };
  const label = (k: string, text: string) => (
    <Text style={s.label}>
      {text}
      {required.includes(k) && <Text style={s.error}> *</Text>}
    </Text>
  );
  const err = (k: string) => (errors[k] ? <Text accessibilityLiveRegion="polite" style={s.error}>{errors[k]}</Text> : null);
  const field = (k: string, text: string, placeholder = 'Unspecified') => (
    <View key={k} onLayout={layout(k)} style={s.field}>
      {label(k, text)}
      <TextInput
        ref={r => {
          inputs.current[k] = r;
        }}
        editable={!busy && !saved}
        value={f[k] ?? ''}
        onChangeText={v => set(k, v)}
        placeholder={placeholder}
        placeholderTextColor="#718077"
        autoCapitalize="none"
        style={[s.input, errors[k] && s.invalid]}
        keyboardType={['latitude', 'longitude', 'probable_age'].includes(k) ? 'numbers-and-punctuation' : 'default'}
      />
      {err(k)}
    </View>
  );
  const options = (k: string, text: string, choices: string[][]) => (
    <View onLayout={layout(k)} style={s.field}>
      {label(k, text)}
      <View style={[s.options, errors[k] && s.invalid]}>
        {choices.map(([value, name]) => (
          <Pressable
            disabled={busy || !!saved}
            key={value}
            onPress={() => set(k, value)}
            style={[s.option, f[k] === value && s.chosen]}
            accessibilityRole="radio"
            accessibilityState={{ checked: f[k] === value }}>
            <Text style={s.body}>{name}</Text>
          </Pressable>
        ))}
      </View>
      {err(k)}
    </View>
  );

  const submit = async () => {
    if (lock.current) return;
    setAttempted(true);
    const e = validate(f);
    const first = order.find(k => e[k]);
    if (first && !saved) {
      if (['probable_age', 'size', 'planting_date', 'planted_by', 'adoption_status', 'adopted_by', 'notes'].includes(first)) {
        setShowOptional(true);
      }
      requestAnimationFrame(() => {
        scrollTo(Math.max(0, rootY.current + (positions.current[first] ?? 0) - 20));
        inputs.current[first]?.focus();
      });
      return;
    }
    lock.current = true;
    setBusy(true);
    setSaveError('');
    try {
      const t =
        saved ??
        (await api.saveTree(
          {
            species: f.species?.trim() || 'Tree species unspecified',
            location_description: f.location_description.trim(),
            latitude: Number(f.latitude),
            longitude: Number(f.longitude),
            probable_age: f.probable_age?.trim() ? Number(f.probable_age) : null,
            survey_zone: f.survey_zone,
            adoption_status: f.adoption_status,
            size: f.size?.trim() || null,
            planting_date: f.planting_date?.trim() || null,
            planted_by: f.planted_by?.trim() || null,
            adopted_by: f.adoption_status === 'Adopted' ? f.adopted_by?.trim() || null : null,
            notes: f.notes?.trim() || null,
          },
          editing
        ));
      setSaved(t);
      await onSaved(t);
    } catch (e) {
      if (alive.current) setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const closePicker = () => {
    locToken.current++;
    setLocating(false);
    setPicker(false);
    setLocationError('');
  };

  return (
    <View
      onLayout={e => {
        rootY.current = e.nativeEvent.layout.y;
      }}
      style={s.root}>
      <Text style={s.heading}>Essential tree details</Text>
      <Text style={s.body}>Tree ID · {editing ? `KCTG-${String(editing).padStart(3, '0')}` : 'Assigned when saved'}</Text>
      {field('species', 'Type / species')}
      {options('survey_zone', 'Survey area', [['Public Park', 'Park / playing field'], ['Wooded Area', 'Permitted wooded area']])}
      {field('location_description', 'Location description', 'Enter location')}
      <View onLayout={layout('location')} style={s.field}>
        {label('location', 'Tree location')}
        <View style={[s.options, errors.location && s.invalid, { padding: 8 }]}>
          <Button
            label="Select location on map"
            secondary
            disabled={busy || locating || !!saved}
            onPress={() => {
              setPin(coords(f));
              setLocationError('');
              setPicker(true);
            }}
          />
          <Button label={locating ? 'Getting current location…' : 'Use my current location'} disabled={busy || locating || !!saved} onPress={() => void locate()} />
          {!picker && locationError ? <Text style={s.error}>{locationError}</Text> : null}
          <Text style={s.body}>{coords(f) ? 'Tree location selected' : 'No location selected'}</Text>
        </View>
        {err('location')}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => setShowOptional(v => !v)}
        style={s.optToggle}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.optTitle}>Optional details</Text>
          <Text style={s.optSub}>Age, size, planting date, adoption & notes</Text>
        </View>
        <Text style={s.optChevron}>{showOptional ? 'Hide ▲' : 'Add ▼'}</Text>
      </Pressable>

      {showOptional && (
        <View style={{ gap: 14 }}>
          {field('probable_age', 'Probable age (years)')}
          {field('size', 'Size')}
          <View onLayout={layout('planting_date')}>
            <CalendarField value={f.planting_date ?? ''} onChange={v => set('planting_date', v)} disabled={busy || !!saved} error={errors.planting_date} />
          </View>
          {field('planted_by', 'Planted by')}
          {options('adoption_status', 'Adoption status', [['Available', 'Not adopted'], ['Adopted', 'Adopted']])}
          {f.adoption_status === 'Adopted' && field('adopted_by', 'Adopted by')}
          {field('notes', 'Text notes', 'Add notes (optional)')}
        </View>
      )}
      {saveError ? <Text style={s.error}>{saveError}</Text> : null}
      {busy && <ActivityIndicator color={green} />}
      <Button label={saved ? 'Retry opening saved tree' : editing ? 'Save changes' : 'Save tree'} disabled={busy || locating} onPress={() => void submit()} />
      <Button secondary label="Cancel" disabled={busy} onPress={onCancel} />
      <Modal visible={picker} animationType="slide" onRequestClose={closePicker}>
        <View style={s.modal}>
          <Text style={s.heading}>Select tree location</Text>
          <Text style={s.body}>Tap the map to place a pin. Drag the pin to adjust the position.</Text>
          {picker && (
            <View style={{ flex: 1, minHeight: 220, borderRadius: 12, overflow: 'hidden', backgroundColor: '#E2EDDA' }}>
              <WebView
                ref={webRef}
                originWhitelist={['*']}
                source={{ html: PICKER_HTML, baseUrl: 'https://unpkg.com' }}
                style={StyleSheet.absoluteFillObject}
                javaScriptEnabled
                domStorageEnabled
                onMessage={e => {
                  try {
                    const data = JSON.parse(e.nativeEvent.data);
                    if (!data || data.source !== 'kctg-picker') return;
                    if (data.type === 'ready' && pinRef.current) {
                      sendToPicker({ type: 'setPin', latitude: pinRef.current.latitude, longitude: pinRef.current.longitude, zoom: 15 });
                    } else if (data.type === 'pin') {
                      setPin({ latitude: data.latitude, longitude: data.longitude });
                    }
                  } catch {
                    // Ignore malformed messages
                  }
                }}
              />
            </View>
          )}
          {pin && <Text style={s.body}>Location selected. Confirm to use this point.</Text>}
          {locationError ? <Text style={s.error}>{locationError}</Text> : null}
          <Button secondary label={locating ? 'Getting current location…' : 'Use my current location'} disabled={locating} onPress={() => void locate(true)} />
          <Button
            label="Confirm location"
            disabled={!pin || locating}
            onPress={() => {
              if (pin) {
                apply(pin);
                closePicker();
              }
            }}
          />
          <Button secondary label="Cancel" onPress={closePicker} />
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { gap: 14, backgroundColor: T.white, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: T.border, ...cardShadow },
  heading: { fontSize: 16, fontWeight: '700', color: T.ink, marginTop: 4 },
  body: { fontSize: 13, color: T.ink },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', color: T.ink },
  input: { borderWidth: 1, borderColor: T.border, borderRadius: 14, backgroundColor: T.canvas, paddingHorizontal: 14, paddingVertical: 12, minHeight: 48, color: T.ink, fontSize: 14 },
  invalid: { borderColor: red, borderWidth: 1.5 },
  error: { color: red, fontSize: 12 },
  options: { gap: 8, borderWidth: 1, borderColor: 'transparent', borderRadius: 14 },
  option: { padding: 13, borderWidth: 1, borderColor: T.border, borderRadius: 14, backgroundColor: T.canvas },
  chosen: { backgroundColor: T.sage, borderColor: T.ctaEnd, borderWidth: 1.5 },
  button: { padding: 14, backgroundColor: green, borderRadius: 14 },
  secondary: { backgroundColor: T.sage },
  btnText: { color: 'white', fontWeight: '600', textAlign: 'center' },
  modal: { flex: 1, padding: 20, paddingTop: 50, gap: 12, backgroundColor: T.canvas },
  optToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: T.sage,
    borderWidth: 1,
    borderColor: T.sageBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  optTitle: { fontSize: 13, fontWeight: '700', color: T.emeraldDark },
  optSub: { fontSize: 11, color: T.muted },
  optChevron: { fontSize: 12, fontWeight: '700', color: T.emeraldDark },
});
