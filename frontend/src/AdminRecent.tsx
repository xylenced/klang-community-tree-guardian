import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import { readActivity, recentTrees } from './adminActivity';
import type { Tree } from './api';
import { nearbyTrees, distanceLabel, Point } from './nearby';
import ScanCard from './ScanCard';

type Activity = { tree_id: number; last_activity_at: string | null };

export default function AdminRecent({
  trees,
  userId,
  onScan,
  onAdd,
  onOpen,
  onEdit,
  onRefresh,
  onViewAll,
}: {
  trees: Tree[];
  userId: string;
  onScan: () => void;
  onAdd: () => void;
  onOpen: (t: Tree) => void;
  onEdit: (t: Tree) => void;
  onRefresh: () => void;
  onViewAll: () => void;
}) {
  const [rows, setRows] = useState<Activity[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [all, setAll] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const [origin, setOrigin] = useState<Point | null>(null);
  const [locMessage, setLocMessage] = useState('Finding your location…');
  const [locBusy, setLocBusy] = useState(false);
  const alive = useRef(false);
  const locRequest = useRef(0);

  const locate = async () => {
    const token = ++locRequest.current;
    const active = () => alive.current && token === locRequest.current;
    setLocBusy(true);
    setOrigin(null);
    setLocMessage('Finding your location…');
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (!p.granted) throw Error('Location permission denied. Enable location in your phone settings.');
      if (!(await Location.hasServicesEnabledAsync())) throw Error('Location services are turned off.');
      const pos = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(Error('Location request timed out. Try again.')), 15000);
        }),
      ]);
      if (active()) {
        setOrigin({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setLocMessage('Trees within 1 km of your location.');
      }
    } catch (e) {
      if (active()) setLocMessage(e instanceof Error ? e.message : 'Unable to get location.');
    } finally {
      if (timer) clearTimeout(timer);
      if (active()) setLocBusy(false);
    }
  };

  useEffect(() => {
    alive.current = true;
    void locate();
    return () => {
      alive.current = false;
      locRequest.current++;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    readActivity(userId)
      .then(data => {
        if (active) setRows(data);
      })
      .catch(e => {
        if (active) {
          setRows([]);
          setError(String(e));
        }
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [userId, refresh]);

  const recent = recentTrees(trees, userId, rows);
  const display = all ? trees.map(tree => ({ tree, date: null })) : recent;
  const nearby = nearbyTrees(trees, origin).slice(0, 3);

  return (
    <View style={s.wrap}>
      <ScanCard onScan={onScan} />

      <View style={s.headRow}>
        <Text style={s.heading}>Nearby trees · within 1 km</Text>
        <Pressable accessibilityRole="button" onPress={onViewAll}>
          <Text style={s.action}>View all trees ›</Text>
        </Pressable>
      </View>
      <Text style={s.note}>{locMessage}</Text>
      {locBusy && <ActivityIndicator color="#22583F" />}
      {nearby.map(({ tree, distance }) => (
        <View key={`nearby-${tree.tree_id}`} style={s.card}>
          <Pressable onPress={() => onOpen(tree)}>
            <Text style={s.note}>
              {tree.survey_zone} · {distanceLabel(distance)}
            </Text>
            <Text style={s.heading}>{tree.species || 'Tree species unspecified'}</Text>
            <Text style={s.note}>
              KCTG-{String(tree.tree_id).padStart(3, '0')} · {tree.location_description}
            </Text>
            <Text style={s.action}>View tree</Text>
          </Pressable>
          <Pressable onPress={() => onEdit(tree)}>
            <Text style={s.action}>Edit tree</Text>
          </Pressable>
        </View>
      ))}
      {origin && nearby.length === 0 && (
        <View style={s.card}>
          <Text style={s.heading}>No nearby trees found</Text>
          <Text style={s.note}>No registered trees within 1 km. Tap View all trees to browse all records.</Text>
        </View>
      )}

      <Text style={s.heading}>{all ? 'All registered trees' : 'Tree register'}</Text>
      <Text style={s.note}>{all ? 'Manage all registered trees.' : 'Your 3 most recent trees · edits recorded on this device.'}</Text>
      {busy && !all && <ActivityIndicator color="#22583F" />}
      {error && !all && <Text style={{ color: '#B42318' }}>Unable to load recent activity: {error}</Text>}
      {!busy && !error && !all && !recent.length && <Text style={s.note}>No recorded tree activity yet on this device.</Text>}
      {display.map(({ tree, date }) => (
        <View key={tree.tree_id} style={s.card}>
          <Pressable onPress={() => onOpen(tree)}>
            <Text style={s.heading}>{tree.species || 'Tree species unspecified'}</Text>
            <Text style={s.note}>
              KCTG-{String(tree.tree_id).padStart(3, '0')} · {tree.location_description}
            </Text>
            {date && <Text style={s.note}>Last activity: {new Date(date).toLocaleString()}</Text>}
            <Text style={s.action}>View tree</Text>
          </Pressable>
          <Pressable onPress={() => onEdit(tree)}>
            <Text style={s.action}>Edit tree</Text>
          </Pressable>
        </View>
      ))}
      <Pressable style={s.button} onPress={onAdd}>
        <Text style={s.white}>Add tree</Text>
      </Pressable>
      <Pressable onPress={() => setAll(v => !v)}>
        <Text style={s.action}>{all ? 'Back to my recent trees' : 'Manage all trees'}</Text>
      </Pressable>
      <Pressable
        disabled={locBusy}
        onPress={() => {
          onRefresh();
          setRefresh(v => v + 1);
          void locate();
        }}>
        <Text style={s.action}>Refresh</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 14 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { color: '#17392E', fontSize: 18, fontWeight: '600' },
  note: { color: '#617568', fontSize: 12, lineHeight: 18 },
  card: { backgroundColor: 'white', borderRadius: 16, padding: 16, gap: 12 },
  action: { color: '#22583F', fontWeight: '600', fontSize: 14 },
  button: { backgroundColor: '#22583F', padding: 15, borderRadius: 15 },
  white: { color: 'white', fontWeight: '600', textAlign: 'center' },
});
