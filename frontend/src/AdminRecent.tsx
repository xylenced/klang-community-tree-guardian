import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Tree } from './api';
import ScanCard from './ScanCard';
import { GButton, GradientBox, Icon, LogoEmblem, Pill, T, cardShadow, dockShadow } from './theme';

const isPark = (t: Tree) => t.survey_zone === 'Public Park';

export default function AdminRecent({
  trees,
  userName,
  observationCount = 0,
  photoByTree = {},
  onScan,
  onAdd,
  onOpen,
  onEdit,
  onRefresh,
  onViewAll,
}: {
  trees: Tree[];
  userName?: string;
  observationCount?: number;
  photoByTree?: Record<number, string>;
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
      {/* Deep Forest Hero Welcome + 2-KPI Card */}
      <GradientBox variant="deepForest" style={[s.heroCard, dockShadow]}>
        <View pointerEvents="none" style={s.watermark}>
          <LogoEmblem size={156} strokeColor={T.white} fillColor={T.white} veinColor="#1B4332" opacity={0.11} />
        </View>
        <View style={{ gap: 4 }}>
          <Text style={s.eyebrow}>KLANG TREE GUARDIAN</Text>
          <Text style={s.welcome} numberOfLines={1}>
            Welcome{userName?.trim() ? `, ${userName.trim()}` : ''}
          </Text>
        </View>
        <View style={s.kpiRow}>
          <View style={s.kpiGlass}>
            <Text style={s.kpiNum}>{trees.length}</Text>
            <Text style={s.kpiLabel}>Registered Trees</Text>
          </View>
          <View style={s.kpiGlass}>
            <Text style={s.kpiNum}>{observationCount}</Text>
            <Text style={s.kpiLabel}>Observations</Text>
          </View>
        </View>
      </GradientBox>

      <ScanCard onScan={onScan} subtitle="Open any tree record instantly" />

      <View style={s.headRow}>
        <Text style={s.sectionTitle}>Registered Trees</Text>
        <Pressable accessibilityRole="button" onPress={onViewAll}>
          <Text style={s.link}>View all ›</Text>
        </Pressable>
      </View>

      {trees.length === 0 ? (
        <View style={[s.emptyCard, cardShadow]}>
          <Text style={s.treeTitle}>No trees registered yet</Text>
          <Text style={s.note}>Add a tree record to start the Klang register.</Text>
        </View>
      ) : (
        trees.slice(0, 5).map(tree => {
          const thumb = photoByTree[tree.tree_id];
          return (
            <Pressable key={tree.tree_id} style={[s.treeCard, cardShadow]} onPress={() => onOpen(tree)}>
              {thumb ? (
                <Image source={{ uri: thumb }} style={s.thumb} resizeMode="cover" />
              ) : (
                <View style={s.thumbPlaceholder}>
                  <Icon name="tree" size={26} color={T.emeraldMid} />
                </View>
              )}
              <View style={s.treeInfo}>
                <Pill label={isPark(tree) ? 'PUBLIC PARK' : 'WOODED AREA'} tone={isPark(tree) ? 'sage' : 'amber'} />
                <Text style={s.treeTitle} numberOfLines={1}>
                  {tree.species || 'Tree species unspecified'}
                </Text>
                <Text style={s.note} numberOfLines={1}>
                  KCTG-{String(tree.tree_id).padStart(3, '0')} · {tree.location_description}
                </Text>
                <View style={s.actionRow}>
                  <Pressable accessibilityRole="button" onPress={() => onOpen(tree)}>
                    <Text style={s.actionPrimary}>View details</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => onEdit(tree)}>
                    <Text style={s.actionEdit}>Edit</Text>
                  </Pressable>
                </View>
              </View>
            </Pressable>
          );
        })
      )}

      <GButton label="Add New Tree Record" icon="plus" onPress={onAdd} />

      <Pressable accessibilityRole="button" onPress={onRefresh} style={s.refreshBtn}>
        <Text style={s.link}>Refresh register</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 14 },
  heroCard: {
    borderRadius: 26,
    padding: 20,
    gap: 16,
    position: 'relative',
  },
  watermark: {
    position: 'absolute',
    right: -18,
    top: -18,
    transform: [{ rotate: '-14deg' }],
  },
  eyebrow: {
    color: 'rgba(204, 250, 224, 0.9)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  welcome: {
    color: T.white,
    fontSize: 24,
    fontWeight: '700',
  },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiGlass: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 18,
    paddingVertical: 13,
    paddingHorizontal: 15,
    gap: 2,
  },
  kpiNum: { color: T.white, fontSize: 24, fontWeight: '700' },
  kpiLabel: { color: 'rgba(216, 248, 230, 0.92)', fontSize: 11, fontWeight: '500' },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  sectionTitle: { color: T.ink, fontSize: 17, fontWeight: '700' },
  link: { color: T.emeraldMid, fontWeight: '600', fontSize: 13 },
  emptyCard: {
    backgroundColor: T.white,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: T.border,
    gap: 6,
  },
  treeCard: {
    backgroundColor: T.white,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: T.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumb: { width: 68, height: 68, borderRadius: 14, backgroundColor: T.sage },
  thumbPlaceholder: {
    width: 68,
    height: 68,
    borderRadius: 14,
    backgroundColor: T.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  treeInfo: { flex: 1, gap: 4 },
  treeTitle: { color: T.ink, fontSize: 15, fontWeight: '700' },
  note: { color: T.muted, fontSize: 12, lineHeight: 17 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 2 },
  actionPrimary: { color: T.emeraldMid, fontSize: 13, fontWeight: '600' },
  actionEdit: { color: T.amberInk, fontSize: 13, fontWeight: '600' },
  refreshBtn: { alignSelf: 'center', paddingVertical: 6 },
});
