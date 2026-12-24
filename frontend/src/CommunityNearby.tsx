import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Tree } from './api';
import ScanCard from './ScanCard';

const area = (t: Tree) => (t.survey_zone === 'Public Park' ? 'Park / playing field' : 'Permitted wooded area');

export default function CommunityNearby({
  trees,
  onOpen,
  onScan,
  onRefresh,
  onViewAll,
}: {
  trees: Tree[];
  onOpen: (t: Tree) => void;
  onScan: () => void;
  onRefresh: () => void;
  onViewAll: () => void;
}) {
  return (
    <View style={s.wrap}>
      <ScanCard onScan={onScan} />
      <View style={s.headRow}>
        <Text style={s.heading}>Registered trees</Text>
        <Pressable accessibilityRole="button" onPress={onViewAll}>
          <Text style={s.action}>View tree list ›</Text>
        </Pressable>
      </View>
      <Text style={s.note}>{trees.length} registered trees across survey areas.</Text>
      {trees.length === 0 ? (
        <View style={s.card}>
          <Text style={s.heading}>No trees yet</Text>
          <Text style={s.note}>Registered community trees will appear here.</Text>
        </View>
      ) : (
        trees.slice(0, 5).map(tree => (
          <Pressable key={tree.tree_id} style={s.card} onPress={() => onOpen(tree)}>
            <Text style={s.note}>{area(tree).toUpperCase()}</Text>
            <Text style={s.heading}>{tree.species || 'Tree species unspecified'}</Text>
            <Text style={s.note}>
              KCTG-{String(tree.tree_id).padStart(3, '0')} · {tree.location_description}
            </Text>
            <Text style={s.action}>View tree</Text>
          </Pressable>
        ))
      )}
      <Pressable onPress={onRefresh}>
        <Text style={s.action}>Refresh trees</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 14 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { color: '#17392E', fontSize: 18, fontWeight: '600' },
  note: { color: '#617568', fontSize: 12, lineHeight: 18 },
  card: { backgroundColor: 'white', borderRadius: 16, padding: 16, gap: 7 },
  action: { color: '#22583F', fontWeight: '600', fontSize: 14 },
});
