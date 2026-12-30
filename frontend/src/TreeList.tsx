import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Observation, Tree } from './api';
import { GButton, GradientBox, Icon, Pill, T, USE_NATIVE, cardShadow } from './theme';

type Props = {
  trees: Tree[];
  observations: Observation[];
  photoByTree?: Record<number, string>;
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

function ZoneCard({
  title,
  treeCount,
  obsCount,
  active,
  onPress,
}: {
  title: string;
  treeCount: number;
  obsCount: number;
  active: boolean;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const activeAnim = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(activeAnim, {
      toValue: active ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE,
    }).start();
    if (active) {
      scale.setValue(0.96);
      Animated.spring(scale, { toValue: 1, tension: 140, friction: 9, useNativeDriver: USE_NATIVE }).start();
    }
  }, [active, activeAnim, scale]);

  const pressIn = () => Animated.spring(scale, { toValue: 0.96, tension: 180, friction: 12, useNativeDriver: USE_NATIVE }).start();
  const pressOut = () => Animated.spring(scale, { toValue: 1, tension: 140, friction: 10, useNativeDriver: USE_NATIVE }).start();

  return (
    <Animated.View style={[s.zoneWrap, cardShadow, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        style={s.zoneIdle}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: activeAnim }]}>
          <GradientBox variant="cta" style={StyleSheet.absoluteFill} />
        </Animated.View>
        <View style={s.zoneInner}>
          <Text style={[s.zoneTitle, active && { color: 'rgba(255,255,255,0.92)' }]}>{title}</Text>
          <Text style={[s.zoneNum, active && { color: T.white }]}>{treeCount} trees</Text>
          <Text style={[s.zoneSub, active && { color: 'rgba(255,255,255,0.88)' }]}>
            {obsCount} observation{obsCount === 1 ? '' : 's'}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default function TreeList({
  trees,
  observations,
  photoByTree = {},
  onCentreOnMap,
  onOpen,
  onRefresh,
  onBack,
  backLabel = 'Back to map',
}: Props) {
  const [query, setQuery] = useState('');
  const [zone, setZone] = useState<'' | 'Public Park' | 'Wooded Area'>('');

  const listOpacity = useRef(new Animated.Value(1)).current;
  const listShift = useRef(new Animated.Value(0)).current;
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    listOpacity.setValue(0);
    listShift.setValue(10);
    Animated.parallel([
      Animated.timing(listOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE,
      }),
      Animated.timing(listShift, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE,
      }),
    ]).start();
  }, [zone, listOpacity, listShift]);

  const stats = useMemo(() => {
    const obsByTree = new Map<number, number>();
    for (const o of observations) {
      obsByTree.set(o.tree_id, (obsByTree.get(o.tree_id) ?? 0) + 1);
    }
    let parkTrees = 0,
      parkObs = 0,
      woodTrees = 0,
      woodObs = 0;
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
      <View style={[s.searchBar, cardShadow]}>
        <Icon name="search" size={18} color={T.muted} />
        <TextInput
          style={s.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search by tree name, ID or location"
          placeholderTextColor={T.muted}
          autoCapitalize="none"
        />
        {!!query.trim() && (
          <Pressable accessibilityRole="button" onPress={() => setQuery('')} hitSlop={8}>
            <Icon name="close" size={16} color={T.muted} />
          </Pressable>
        )}
      </View>

      <View style={s.headRow}>
        <Text style={s.sectionTitle}>Survey Area Comparison</Text>
        {zone ? (
          <Pressable accessibilityRole="button" onPress={() => setZone('')}>
            <Text style={s.link}>Show all</Text>
          </Pressable>
        ) : (
          <Text style={s.hint}>Tap to filter</Text>
        )}
      </View>

      <View style={s.row}>
        <ZoneCard
          title="Park / Playing Field"
          treeCount={stats.parkTrees}
          obsCount={stats.parkObs}
          active={zone === 'Public Park'}
          onPress={() => setZone(z => (z === 'Public Park' ? '' : 'Public Park'))}
        />
        <ZoneCard
          title="Wooded Area"
          treeCount={stats.woodTrees}
          obsCount={stats.woodObs}
          active={zone === 'Wooded Area'}
          onPress={() => setZone(z => (z === 'Wooded Area' ? '' : 'Wooded Area'))}
        />
      </View>

      <View style={s.headRow}>
        <Text style={s.note}>
          Showing {filtered.length} of {trees.length} registered trees
        </Text>
        <Pressable accessibilityRole="button" onPress={onRefresh}>
          <Text style={s.link}>Refresh</Text>
        </Pressable>
      </View>

      <Animated.View style={{ gap: 14, opacity: listOpacity, transform: [{ translateY: listShift }] }}>
        {filtered.length === 0 && (
          <View style={[s.card, cardShadow]}>
            <Text style={s.treeTitle}>No matching trees</Text>
            <Text style={s.note}>Try another tree name, ID or survey area.</Text>
          </View>
        )}

        {filtered.map(tree => {
          const obsCount = stats.obsByTree.get(tree.tree_id) ?? 0;
          const thumb = photoByTree[tree.tree_id];
          const isPark = tree.survey_zone === 'Public Park';
          return (
            <View key={tree.tree_id} style={[s.card, cardShadow]}>
              <View style={s.cardTop}>
                {thumb ? (
                  <Image source={{ uri: thumb }} style={s.thumb} resizeMode="cover" />
                ) : (
                  <View style={s.thumbPlaceholder}>
                    <Icon name="tree" size={24} color={T.emeraldMid} />
                  </View>
                )}
                <View style={s.treeInfo}>
                  <Pill label={isPark ? 'PUBLIC PARK' : 'WOODED AREA'} tone={isPark ? 'sage' : 'amber'} />
                  <Text style={s.treeTitle} numberOfLines={1}>
                    {tree.species || label(tree)}
                  </Text>
                  <Text style={s.note} numberOfLines={2}>
                    {label(tree)} · {tree.location_description} · {obsCount} observation{obsCount === 1 ? '' : 's'}
                  </Text>
                </View>
              </View>
              <View style={s.row}>
                <GButton
                  label="Centre on map"
                  variant="sage"
                  disabled={!hasValidCoords(tree)}
                  onPress={() => onCentreOnMap(tree)}
                  style={{ flex: 1 }}
                />
                <GButton label="Tree details" variant="primary" onPress={() => onOpen(tree)} style={{ flex: 1 }} />
              </View>
            </View>
          );
        })}
      </Animated.View>

      <Pressable accessibilityRole="button" onPress={onBack} style={s.backBtn}>
        <Text style={s.link}>{backLabel}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 14 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.white,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 16,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    color: T.ink,
    fontSize: 14,
    paddingVertical: 10,
  },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: T.ink, fontSize: 16, fontWeight: '700' },
  hint: { color: T.muted, fontSize: 11, fontWeight: '500' },
  link: { color: T.emeraldMid, fontWeight: '600', fontSize: 13 },
  row: { flexDirection: 'row', gap: 10 },
  zoneWrap: { flex: 1, borderRadius: 20 },
  zoneIdle: {
    backgroundColor: T.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: T.border,
    overflow: 'hidden',
    position: 'relative',
  },
  zoneInner: { padding: 14, gap: 4 },
  zoneTitle: { fontSize: 12, fontWeight: '600', color: T.muted },
  zoneNum: { fontSize: 20, fontWeight: '700', color: T.ink },
  zoneSub: { fontSize: 11, fontWeight: '500', color: T.muted },
  card: {
    backgroundColor: T.white,
    borderRadius: 22,
    padding: 15,
    borderWidth: 1,
    borderColor: T.border,
    gap: 12,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 60, height: 60, borderRadius: 14, backgroundColor: T.sage },
  thumbPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 14,
    backgroundColor: T.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  treeInfo: { flex: 1, gap: 4 },
  treeTitle: { fontSize: 15, fontWeight: '700', color: T.ink },
  note: { fontSize: 12, lineHeight: 17, color: T.muted },
  backBtn: { paddingVertical: 10, alignItems: 'center' },
});
