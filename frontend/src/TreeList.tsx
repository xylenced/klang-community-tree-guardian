import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Observation, Tree } from './api';

type Props = {
  trees: Tree[];
  observations: Observation[];
  onCentreOnMap: (tree: Tree) => void;
  onOpen: (tree: Tree) => void;
  onRefresh: () => void;
  onBack: () => void;
  backLabel?: string;
};

const label = (t: Tree) => `KCTG-${String(t.tree_id).padStart(3, '0')}`;
const areaLabel = (zone: string) => (zone === 'Public Park' ? 'Park / playing field' : 'Permitted wooded area');
const hasValidCoords = (t: Tree) =>
  t.latitude != null &&
  t.longitude != null &&
  Number.isFinite(Number(t.latitude)) &&
  Number.isFinite(Number(t.longitude)) &&
  Math.abs(Number(t.latitude)) <= 90 &&
  Math.abs(Number(t.longitude)) <= 180;

export default function TreeList({
  trees,
  observations,
  onCentreOnMap,
  onOpen,
  onRefresh,
  onBack,
  backLabel = 'Back to map',
}: Props) {
  const [query, setQuery] = useState('');
  const [zone, setZone] = useState<'' | 'Public Park' | 'Wooded Area'>('');

  const stats = useMemo(() => {
    const obsByTree = new Map<number, number>();
    for (const o of observations) {
      obsByTree.set(o.tree_id, (obsByTree.get(o.tree_id) ?? 0) + 1);
    }
    let parkTrees = 0, parkObs = 0, woodTrees = 0, woodObs = 0;
    for (const t of trees) {
      const count = obsByTree.get(t.tree_id) ?? 0;
      if (t.survey_zone === 'Public Park') {
        parkTrees++;
        parkObs += count;
      } else {
        woodTrees++;
        woodObs += count;
      }
    }
    return { obsByTree, parkTrees, parkObs, woodTrees, woodObs };
  }, [trees, observations]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trees.filter(t => {
      if (zone && t.survey_zone !== zone) return false;
      if (!q) return true;
      const hay = `${t.species || ''} ${label(t)} ${t.location_description || ''} ${t.survey_zone || ''} ${areaLabel(t.survey_zone)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [trees, query, zone]);

  return (
    <View style={s.wrap}>
      <View style={s.card}>
        <View style={s.headRow}>
          <Text style={s.heading}>Survey area comparison</Text>
          {!!zone && (
            <Pressable accessibilityRole="button" onPress={() => setZone('')}>
              <Text style={s.resetText}>Show all</Text>
            </Pressable>
          )}
        </View>
        <View style={s.row}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setZone(z => (z === 'Public Park' ? '' : 'Public Park'))}
            style={[s.statBox, zone === 'Public Park' && s.statBoxActive]}>
            <Text style={s.statTitle}>Park / playing field</Text>
            <Text style={s.statNum}>{stats.parkTrees} trees</Text>
            <Text style={s.note}>{stats.parkObs} observations</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setZone(z => (z === 'Wooded Area' ? '' : 'Wooded Area'))}
            style={[s.statBox, zone === 'Wooded Area' && s.statBoxActive]}>
            <Text style={s.statTitle}>Permitted wooded area</Text>
            <Text style={s.statNum}>{stats.woodTrees} trees</Text>
            <Text style={s.note}>{stats.woodObs} observations</Text>
          </Pressable>
        </View>
      </View>

      <View style={s.card}>
        <Text style={s.heading}>Search trees</Text>
        <TextInput
          style={s.input}
          value={query}
          onChangeText={setQuery}
          placeholder="Search by tree name, ID or location"
          placeholderTextColor="#718077"
          autoCapitalize="none"
        />
        {!!query.trim() && (
          <Pressable accessibilityRole="button" style={s.resetBtn} onPress={() => setQuery('')}>
            <Text style={s.resetText}>Clear search</Text>
          </Pressable>
        )}
      </View>

      <View style={s.headRow}>
        <Text style={s.note}>
          Showing {filtered.length} of {trees.length} registered trees
        </Text>
        <Pressable accessibilityRole="button" onPress={onRefresh}>
          <Text style={s.resetText}>Refresh</Text>
        </Pressable>
      </View>

      {filtered.length === 0 && (
        <View style={s.card}>
          <Text style={s.heading}>No matching trees</Text>
          <Text style={s.note}>Try another tree name, ID or survey area.</Text>
        </View>
      )}

      {filtered.map(tree => {
        const obsCount = stats.obsByTree.get(tree.tree_id) ?? 0;
        return (
          <View key={tree.tree_id} style={s.card}>
            <Text style={s.tag}>{areaLabel(tree.survey_zone).toUpperCase()}</Text>
            <Text style={s.heading}>{tree.species || label(tree)}</Text>
            <Text style={s.note}>
              {label(tree)} · {tree.location_description} · {obsCount} observation{obsCount === 1 ? '' : 's'}
            </Text>
            <View style={s.row}>
              <Pressable
                accessibilityRole="button"
                disabled={!hasValidCoords(tree)}
                onPress={() => onCentreOnMap(tree)}
                style={[s.button, s.flexButton, !hasValidCoords(tree) && { opacity: 0.5 }]}>
                <Text style={s.buttonText}>Centre on map</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => onOpen(tree)} style={[s.button, s.flexButton]}>
                <Text style={s.buttonText}>Tree details</Text>
              </Pressable>
            </View>
          </View>
        );
      })}

      <Pressable accessibilityRole="button" onPress={onBack} style={s.backBtn}>
        <Text style={s.backText}>{backLabel}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 12 },
  card: { backgroundColor: 'white', borderRadius: 16, padding: 16, gap: 10 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tag: { fontSize: 11, fontWeight: '600', color: '#22583F' },
  heading: { fontSize: 16, fontWeight: '600', color: '#17392E' },
  note: { fontSize: 12, lineHeight: 18, color: '#617568' },
  statBox: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D4DDD2',
    backgroundColor: '#FAFBF9',
    gap: 4,
  },
  statBoxActive: { backgroundColor: '#E2EDDA', borderColor: '#22583F', borderWidth: 2 },
  statTitle: { fontSize: 12, fontWeight: '600', color: '#17392E' },
  statNum: { fontSize: 18, fontWeight: '700', color: '#22583F' },
  input: {
    borderWidth: 1,
    borderColor: '#9B9C9A',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: '#17392E',
    backgroundColor: '#FAFBF9',
    minHeight: 46,
  },
  resetBtn: { alignSelf: 'flex-start', paddingVertical: 4 },
  resetText: { color: '#22583F', fontWeight: '600', fontSize: 13 },
  row: { flexDirection: 'row', gap: 10 },
  button: { backgroundColor: '#22583F', padding: 13, borderRadius: 12 },
  flexButton: { flex: 1 },
  buttonText: { color: 'white', fontWeight: '600', textAlign: 'center' },
  backBtn: { paddingVertical: 14, alignItems: 'center' },
  backText: { color: '#22583F', fontWeight: '600', fontSize: 14 },
});
