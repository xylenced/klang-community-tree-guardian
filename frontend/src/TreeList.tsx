import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Tree } from './api';

type Props = {
  trees: Tree[];
  onCentreOnMap: (tree: Tree) => void;
  onOpen: (tree: Tree) => void;
  onBack: () => void;
  backLabel?: string;
};

const label = (t: Tree) => `KCTG-${String(t.tree_id).padStart(3, '0')}`;
const hasValidCoords = (t: Tree) =>
  t.latitude != null &&
  t.longitude != null &&
  Number.isFinite(Number(t.latitude)) &&
  Number.isFinite(Number(t.longitude)) &&
  Math.abs(Number(t.latitude)) <= 90 &&
  Math.abs(Number(t.longitude)) <= 180;

export default function TreeList({ trees, onCentreOnMap, onOpen, onBack, backLabel = 'Back to map' }: Props) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return trees;
    return trees.filter(t => {
      const hay = `${t.species || ''} ${label(t)} ${t.location_description || ''} ${t.survey_zone || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [trees, query]);

  return (
    <View style={s.wrap}>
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

      <Text style={s.note}>
        Showing {filtered.length} of {trees.length} registered trees
      </Text>

      {filtered.length === 0 && (
        <View style={s.card}>
          <Text style={s.heading}>No matching trees</Text>
          <Text style={s.note}>Try another tree name, ID or location.</Text>
        </View>
      )}

      {filtered.map(tree => (
        <View key={tree.tree_id} style={s.card}>
          <Text style={s.heading}>{tree.species || label(tree)}</Text>
          <Text style={s.note}>
            {label(tree)} · {tree.location_description}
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
      ))}

      <Pressable accessibilityRole="button" onPress={onBack} style={s.backBtn}>
        <Text style={s.backText}>{backLabel}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 12 },
  card: { backgroundColor: 'white', borderRadius: 16, padding: 16, gap: 10 },
  heading: { fontSize: 16, fontWeight: '600', color: '#17392E' },
  note: { fontSize: 12, lineHeight: 18, color: '#617568' },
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
