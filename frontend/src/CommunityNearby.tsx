import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Tree } from './api';
import ScanCard from './ScanCard';
import { GradientBox, Icon, LogoEmblem, Pill, T, cardShadow, dockShadow } from './theme';

const isPark = (t: Tree) => t.survey_zone === 'Public Park';

export default function CommunityNearby({
  trees,
  userName,
  points = 0,
  myObsCount = 0,
  photoByTree = {},
  onOpen,
  onScan,
  onOpenPoints,
  onRefresh,
  onViewAll,
}: {
  trees: Tree[];
  userName?: string;
  points?: number;
  myObsCount?: number;
  photoByTree?: Record<number, string>;
  onOpen: (t: Tree) => void;
  onScan: () => void;
  onOpenPoints?: () => void;
  onRefresh: () => void;
  onViewAll: () => void;
}) {
  return (
    <View style={s.wrap}>
      {/* Deep Forest Hero Welcome + Frosted-Glass Loyalty Points Card (no star icon) */}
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
        <Pressable
          accessibilityRole="button"
          disabled={!onOpenPoints}
          onPress={onOpenPoints}
          style={({ pressed }) => [s.ptsGlass, pressed && { opacity: 0.88 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={s.ptsNumRow}>
              <Text style={s.ptsNum}>{points}</Text>
              <Text style={s.ptsLabel}>Loyalty Points</Text>
            </View>
            <Text style={s.ptsSub}>
              {myObsCount} community observation{myObsCount === 1 ? '' : 's'} logged
            </Text>
          </View>
          {onOpenPoints && (
            <View style={s.viewPill}>
              <Text style={s.viewPillText}>View</Text>
              <Icon name="chevronRight" size={13} color={T.white} />
            </View>
          )}
        </Pressable>
      </GradientBox>

      <ScanCard onScan={onScan} subtitle="Open any tree record instantly" />

      <View style={s.headRow}>
        <Text style={s.sectionTitle}>Our Survey Areas</Text>
        <Pressable accessibilityRole="button" onPress={onViewAll}>
          <Text style={s.link}>View tree list ›</Text>
        </Pressable>
      </View>

      {trees.length === 0 ? (
        <View style={[s.emptyCard, cardShadow]}>
          <Text style={s.treeTitle}>No trees yet</Text>
          <Text style={s.note}>Registered community trees will appear here.</Text>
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
                  <Icon name="tree" size={24} color={T.emeraldMid} />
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
              </View>
              <Icon name="chevronRight" size={18} color={T.muted} />
            </Pressable>
          );
        })
      )}

      <Pressable accessibilityRole="button" onPress={onRefresh} style={s.refreshBtn}>
        <Text style={s.link}>Refresh trees</Text>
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
  ptsGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  ptsNumRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  ptsNum: { color: T.white, fontSize: 26, fontWeight: '700' },
  ptsLabel: { color: 'rgba(204, 250, 224, 0.95)', fontSize: 13, fontWeight: '600' },
  ptsSub: { color: 'rgba(224, 247, 235, 0.85)', fontSize: 11 },
  viewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  viewPillText: { color: T.white, fontSize: 12, fontWeight: '600' },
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
  thumb: { width: 64, height: 64, borderRadius: 14, backgroundColor: T.sage },
  thumbPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 14,
    backgroundColor: T.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  treeInfo: { flex: 1, gap: 4 },
  treeTitle: { color: T.ink, fontSize: 15, fontWeight: '700' },
  note: { color: T.muted, fontSize: 12, lineHeight: 17 },
  refreshBtn: { alignSelf: 'center', paddingVertical: 6 },
});
