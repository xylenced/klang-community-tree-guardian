import React from 'react';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import type { Tree } from './api';
import ScanCard from './ScanCard';

const area = (t: Tree) => (t.survey_zone === 'Public Park' ? 'Park / playing field' : 'Permitted wooded area');

export default function AdminRecent({
  trees,
  onScan,
  onAdd,
  onOpen,
  onEdit,
  onRefresh,
  onViewAll,
}: {
  trees: Tree[];
  userId?: string;
  onScan: () => void;
  onAdd: () => void;
  onOpen: (t: Tree) => void;
  onEdit: (t: Tree) => void;
  onRefresh: () => void;
  onViewAll: () => void;
}) {
  return (
    <View style={s.wrap}>
      <ScanCard onScan={onScan} />
      <View style={s.headRow}>
        <Text style={s.heading}>Tree register</Text>
        <Pressable accessibilityRole="button" onPress={onViewAll}>
          <Text style={s.action}>View tree list ›</Text>
        </Pressable>
      </View>
      <Text style={s.note}>{trees.length} registered trees in the Klang register.</Text>
      {trees.length === 0 ? (
        <View style={s.card}>
          <Text style={s.heading}>No trees registered yet</Text>
          <Text style={s.note}>Add a tree record to start the register.</Text>
        </View>
      ) : (
        trees.slice(0, 5).map(tree => (
          <View key={tree.tree_id} style={s.card}>
            <Pressable onPress={() => onOpen(tree)}>
              <Text style={s.note}>{area(tree).toUpperCase()}</Text>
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
        ))
      )}
      <Pressable style={s.button} onPress={onAdd}>
        <Text style={s.white}>Add tree</Text>
      </Pressable>
      <Pressable onPress={onRefresh}>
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
  card: { backgroundColor: 'white', borderRadius: 16, padding: 16, gap: 10 },
  action: { color: '#22583F', fontWeight: '600', fontSize: 14 },
  button: { backgroundColor: '#22583F', padding: 15, borderRadius: 15 },
  white: { color: 'white', fontWeight: '600', textAlign: 'center' },
});
