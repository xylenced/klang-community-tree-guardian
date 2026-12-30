import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Session } from '@supabase/supabase-js';
import * as ImagePicker from 'expo-image-picker';
import QRCode from 'react-native-qrcode-svg';

import AdminRecent from './src/AdminRecent';
import CalendarField from './src/CalendarField';
import CommunityNearby from './src/CommunityNearby';
import InteractiveTreeMap from './src/InteractiveTreeMap';
import TreeDetailsForm from './src/TreeDetailsForm';
import TreeList from './src/TreeList';
import { FullPhoto, TreePhotoStrip } from './src/TreePhotoViewer';
import TreeQrScanner from './src/TreeQrScanner';
import { api, FAQ, Observation, Photo, Profile, Tree } from './src/api';
import { supabase } from './src/supabase';
import { FloatingNavDock, GButton, GradientBox, Icon, IconName, LogoEmblem, PageFade, Pill, SpringModalCard, T, cardShadow, dockShadow } from './src/theme';

const id = (t: Tree) => `KCTG-${String(t.tree_id).padStart(3, '0')}`;
const area = (t: Tree) => (t.survey_zone === 'Public Park' ? 'Park / playing field' : 'Permitted wooded area');
const isPark = (t: Tree) => t.survey_zone === 'Public Park';

const obsTypes: Array<{ key: string; short: string; label: string; icon: IconName; chips: string[] }> = [
  { key: 'Tree Seen', short: 'Tree seen', label: 'Tree seen', icon: 'leaf', chips: ['Healthy canopy', 'New shoots & leaves', 'Clear & safe path'] },
  { key: 'Disease', short: 'Disease', label: 'Signs of disease', icon: 'alert', chips: ['Leaf spotting noticed', 'Bark damage / fungus', 'Wilting branches'] },
  { key: 'Wildlife', short: 'Wildlife', label: 'Wildlife sighting', icon: 'bird', chips: ['Birds nesting nearby', 'Squirrels spotted', 'Pollinators active'] },
];
const kindLabel = (k: string) => obsTypes.find(x => x.key === k)?.label ?? k;
const kindTone = (k: string): 'sage' | 'amber' | 'danger' =>
  k === 'Disease' ? 'danger' : k === 'Wildlife' ? 'amber' : 'sage';

const dateText = (d: string) =>
  new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const today = () => new Date().toISOString().slice(0, 10);
const initials = (name?: string) =>
  (name || 'KT')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() || '')
    .join('') || 'KT';

function InputBox({
  label,
  value,
  onChangeText,
  placeholder,
  icon,
  secure = false,
  multiline = false,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  icon?: IconName;
  secure?: boolean;
  multiline?: boolean;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.inputLabel}>{label}</Text>
      <View style={[s.inputWrap, multiline && { alignItems: 'flex-start', paddingVertical: 10 }]}>
        {icon && <Icon name={icon} size={16} color={T.muted} />}
        <TextInput
          style={[s.input, multiline && { minHeight: 86, textAlignVertical: 'top' }]}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={secure}
          multiline={multiline}
          autoCapitalize="none"
          placeholder={placeholder ?? label}
          placeholderTextColor={T.muted}
        />
      </View>
    </View>
  );
}

function ArrowStrip({ step, children }: { step: number; children: React.ReactNode }) {
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0),
    viewW = useRef(0),
    contentW = useRef(0);
  const nudge = (dir: number) => {
    const max = Math.max(0, contentW.current - viewW.current);
    const base = Math.round(offset.current / step) * step;
    const next = Math.max(0, Math.min(max, base + dir * step));
    offset.current = next;
    scroll.current?.scrollTo({ x: next, animated: true });
  };
  return (
    <View
      style={{ position: 'relative', justifyContent: 'center' }}
      onLayout={e => {
        viewW.current = e.nativeEvent.layout.width;
      }}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onContentSizeChange={w => {
          contentW.current = w;
        }}
        onScroll={e => {
          offset.current = e.nativeEvent.contentOffset.x;
        }}
        contentContainerStyle={{ gap: 10 }}>
        {children}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Scroll left" onPress={() => nudge(-1)} style={[s.arrowBtn, { left: 6 }]}>
        <Icon name="back" size={14} color={T.ink} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Scroll right" onPress={() => nudge(1)} style={[s.arrowBtn, { right: 6 }]}>
        <Icon name="chevronRight" size={14} color={T.ink} />
      </Pressable>
    </View>
  );
}

function Main() {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const formScroll = useRef<ScrollView>(null);
  const mapScroll = useRef<ScrollView>(null);
  const pagerRef = useRef<ScrollView>(null);
  const pagerProgress = useRef(new Animated.Value(0)).current;
  const [pagerW, setPagerW] = useState(winW);
  const [mapMounted, setMapMounted] = useState(false);
  const mapY = useRef(0);
  const detailFrom = useRef<'Home' | 'Map' | 'TreeList'>('Home');
  const treeListFrom = useRef<'Home' | 'Map'>('Map');
  const pendingTreeQr = useRef<string | null>(
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('tree')
      : null
  );

  const [mapGesture, setMapGesture] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState('Login');
  const [slideDir, setSlideDir] = useState<-1 | 0 | 1>(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [mapTree, setMapTree] = useState<Tree | null>(null);
  const [focusMapTree, setFocusMapTree] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [trees, setTrees] = useState<Tree[]>([]);
  const [selected, setSelected] = useState<Tree | null>(null);
  const [obs, setObs] = useState<Observation[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [allTreePhotos, setAllTreePhotos] = useState<Photo[]>([]);
  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [allObs, setAllObs] = useState<Observation[]>([]);
  const [faq, setFaq] = useState<FAQ | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [deleteModal, setDeleteModal] = useState(false);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState('Tree Seen');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(today);
  const [assets, setAssets] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [observationSaved, setObservationSaved] = useState<number | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<number | undefined>();

  const admin = profile?.role === 'Administrator';
  const home = admin ? 'Admin' : 'Trees';
  const authPage = page === 'Login' || page === 'Register';
  const treeSubtitle = selected ? `${selected.species} · ${id(selected)}` : '';

  const photoByTree = useMemo(() => {
    const map: Record<number, string> = {};
    for (const p of allTreePhotos) {
      if (p.tree_id != null && !map[p.tree_id]) map[p.tree_id] = p.image_reference;
    }
    return map;
  }, [allTreePhotos]);

  const go = (p: string, dir: -1 | 0 | 1 = 0) => {
    setPhoto(null);
    setDeleteModal(false);
    setError('');
    setMessage('');
    setSlideDir(dir);
    setPage(p);
  };

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const load = async () => {
    const [t, f, o, tp] = await Promise.all([api.trees(), api.faqs(), api.observations(), api.allTreePhotos()]);
    setTrees(t);
    setFaqs(f);
    setAllObs(o);
    setAllTreePhotos(tp);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, v) => {
      setSession(v);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!session) {
      setProfile(null);
      setSelected(null);
      setMapTree(null);
      setObs([]);
      setPhotos([]);
      go('Login');
      return;
    }
    let live = true;
    api
      .profile()
      .then(async p => {
        if (!live) return;
        setProfile(p);
        const queued = pendingTreeQr.current;
        if (queued) {
          pendingTreeQr.current = null;
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('tree');
            window.history.replaceState({}, '', url.toString());
          }
          try {
            await openQR(queued);
            return;
          } catch (e) {
            if (live) setError(e instanceof Error ? e.message : String(e));
          }
        }
        if (live) go(p.role === 'Administrator' ? 'Admin' : 'Trees');
      })
      .catch(e => setError(String(e)));
    load().catch(e => setError(String(e)));
    return () => {
      live = false;
    };
  }, [ready, session?.user.id]);

  const detail = async (tid: number, dest = 'Detail') => {
    const [t, o, p] = await Promise.all([api.tree(tid), api.observations(tid), api.photos(tid)]);
    setSelected(t);
    setObs(o);
    setPhotos(p);
    go(dest);
  };

  const openQR = async (payload: string) => {
    const raw = payload.trim();
    let code = raw;
    try {
      const parsed = new URL(raw);
      const qTree = parsed.searchParams.get('tree');
      if (qTree) code = qTree.trim();
    } catch {
      // Not a standard URL; match raw payload directly below
    }
    const upper = code.toUpperCase();
    const numericId = /^\d+$/.test(code) ? Number(code) : /^KCTG-(\d+)$/i.test(code) ? Number(code.replace(/^KCTG-/i, '')) : null;
    const t = (await api.trees()).find(
      tr =>
        tr.qr_code_payload === raw ||
        raw === `treesguardian://trees/${id(tr)}` ||
        raw === `klangtree://tree/${tr.tree_id}` ||
        upper === id(tr) ||
        (numericId !== null && tr.tree_id === numericId)
    );
    if (!t) throw new Error('Tree QR code not found');
    await detail(t.tree_id);
  };

  useEffect(() => {
    if (!session) return;
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (url?.includes('://trees/') || url?.includes('://tree/') || url?.includes('tree=')) void run(() => openQR(url));
    });
    Linking.getInitialURL().then(url => {
      if (url?.includes('://trees/') || url?.includes('://tree/') || url?.includes('tree=')) void run(() => openQR(url));
    });
    return () => sub.remove();
  }, [session?.user.id]);

  const edit = (t?: Tree) => {
    setEditing(t?.tree_id);
    setForm(t ? Object.fromEntries(Object.entries(t).map(([k, v]) => [k, String(v ?? '')])) : { survey_zone: '', adoption_status: 'Available' });
    go('Edit');
  };

  const validatePhoto = (a: ImagePicker.ImagePickerAsset) => {
    const mime = (a.mimeType || '').toLowerCase();
    const okMime = !mime || ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime);
    if (!okMime) throw new Error('Unsupported photo format. Use JPG, PNG or WebP.');
    if (a.fileSize && a.fileSize > 5 * 1024 * 1024) throw new Error('Photo exceeds the 5 MB size limit.');
  };

  const pick = async () => {
    const p = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.85 });
    if (!p.canceled && p.assets?.length) {
      p.assets.forEach(validatePhoto);
      setAssets(old => {
        const seen = new Set(old.map(a => a.uri));
        return [...old, ...p.assets.filter(a => !seen.has(a.uri))];
      });
    }
  };

  const capture = async () => {
    if (Platform.OS !== 'web') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) throw new Error('Camera permission denied. Allow camera access in your device settings.');
    }
    const p = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (!p.canceled && p.assets?.length) {
      p.assets.forEach(validatePhoto);
      setAssets(old => {
        const seen = new Set(old.map(a => a.uri));
        return [...old, ...p.assets.filter(a => !seen.has(a.uri))];
      });
    }
  };

  const uploadTreePhotos = async (source: 'gallery' | 'camera') => {
    if (!selected) return;
    let p: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) throw new Error('Camera permission denied. Allow camera access in your device settings.');
      }
      p = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    } else {
      p = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.85 });
    }
    if (p.canceled || !p.assets?.length) return;
    p.assets.forEach(validatePhoto);
    for (const a of p.assets) {
      await api.photo(selected.tree_id, a.uri, a.mimeType ?? 'image/jpeg');
    }
    await load();
    await detail(selected.tree_id);
    setMessage(p.assets.length > 1 ? `${p.assets.length} tree photos uploaded.` : 'Tree photo uploaded.');
  };

  const confirmDeleteTree = async () => {
    if (!selected || !admin) return;
    const deletedId = selected.tree_id;
    const deletedCode = id(selected);
    await api.deleteTree(deletedId);
    setDeleteModal(false);
    setSelected(null);
    if (mapTree?.tree_id === deletedId) setMapTree(null);
    setObs([]);
    setPhotos([]);
    await load();
    const dest = detailFrom.current === 'TreeList' ? 'TreeList' : detailFrom.current === 'Map' ? 'Map' : home;
    go(dest);
    setMessage(`Tree record ${deletedCode} deleted.`);
  };

  const addObs = () => {
    setKind('Tree Seen');
    setNotes('');
    setDate(today());
    setAssets([]);
    setObservationSaved(null);
    go('Observe');
  };

  const renderObsPhotos = (oid: number) => {
    const list = photos.filter(p => p.observation_id === oid);
    if (!list.length) return null;
    if (list.length === 1) {
      return (
        <Pressable onPress={() => setPhoto(list[0])}>
          <Image source={{ uri: list[0].image_reference }} style={s.obsSingleImg} />
        </Pressable>
      );
    }
    return (
      <ArrowStrip step={128}>
        {list.map(p => (
          <Pressable key={p.photo_id} onPress={() => setPhoto(p)}>
            <Image source={{ uri: p.image_reference }} style={s.obsThumbImg} />
          </Pressable>
        ))}
      </ArrowStrip>
    );
  };

  const goBack = () => {
    if (page === 'Register') return go('Login');
    if (page === 'Answer') return go('FAQ');
    if (page === 'FAQ' || page === 'Points') return go('Account');
    if (page === 'TreeList') return go(treeListFrom.current === 'Home' ? home : 'Map');
    if (page === 'History' || page === 'QR' || page === 'Observe') return go('Detail');
    if (page === 'Edit') return go(editing ? 'Detail' : home);
    if (page === 'Detail') return go(detailFrom.current === 'Map' ? 'Map' : detailFrom.current === 'TreeList' ? 'TreeList' : home);
    if (page === 'Scan') return go(home);
    if (page === 'Map') {
      if (focusMapTree && selected) {
        setFocusMapTree(false);
        return go('Detail');
      }
      return go(home);
    }
    return go(home);
  };

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (deleteModal) {
        setDeleteModal(false);
        return true;
      }
      if (photo) {
        setPhoto(null);
        return true;
      }
      if (page === 'Login' || page === home) return false;
      goBack();
      return true;
    });
    return () => sub.remove();
  }, [page, photo, deleteModal, home, editing, focusMapTree, selected]);

  const showBack = ['Detail', 'Edit', 'Observe', 'History', 'QR', 'Scan', 'Points', 'FAQ', 'Answer', 'TreeList'].includes(page);
  const myObs = useMemo(() => allObs.filter(o => o.contributor_id === session?.user.id), [allObs, session?.user.id]);

  const activeNavKey = page === 'Map' ? 'Map' : ['Account', 'Points', 'FAQ', 'Answer'].includes(page) ? 'Account' : home;
  const showNav = !authPage && page !== 'Observe' && page !== 'Scan';

  const eyebrow: Record<string, string> = {
    Admin: 'KLANG TREE GUARDIAN',
    Trees: 'KLANG TREE GUARDIAN',
    TreeList: 'DIRECTORY & ANALYTICS',
    Map: 'INTERACTIVE MAP',
    Detail: 'TREE RECORD',
    Edit: 'ADMINISTRATOR',
    Observe: 'ADD OBSERVATION',
    History: 'OBSERVATION HISTORY',
    QR: 'TREE TAG',
    Scan: 'QR SCANNER',
    Account: 'PROFILE & SETTINGS',
    Points: 'MY POINTS',
    FAQ: 'HELP CENTRE',
    Answer: 'FAQ ANSWER',
  };

  const titleMap: Record<string, string> = {
    Admin: 'Tree Register',
    Trees: 'Community Trees',
    TreeList: 'Tree List',
    Map: 'Tree Map',
    Detail: selected?.species || 'Tree Details',
    Edit: editing && selected ? `Edit Tree · ${id(selected)}` : 'Add New Tree',
    Observe: treeSubtitle || 'Add Observation',
    History: selected ? `${selected.species} · ${obs.length} Logs` : 'Observation History',
    QR: 'Tree QR Code',
    Scan: 'Scan Tree QR Code',
    Account: 'My Account',
    Points: 'My Loyalty Points',
    FAQ: 'Frequently Asked Questions',
    Answer: 'Help Guide',
  };

  const subtitleMap: Record<string, string> = {
    Map: 'Tap a marker to inspect tree details and GBIF records.',
    Edit: '* Required fields for the Klang tree register.',
    Observe: 'Log a field check and earn +10 loyalty points.',
    History: 'Sorted by most recent observation first.',
    QR: 'One code, one verified tree record.',
    Scan: 'Align a KCTG tree QR plaque inside the frame.',
    FAQ: 'Guides for caring for Klang’s community trees.',
  };

  const navItems: Array<{ label: string; key: string; icon: IconName }> = [
    { label: admin ? 'Home' : 'Trees', key: home, icon: 'tree' },
    { label: 'Map', key: 'Map', icon: 'map' },
    { label: 'Account', key: 'Account', icon: 'user' },
  ];

  const rootTabs = [home, 'Map', 'Account'];
  const isRootTab = rootTabs.includes(page);
  const rootIdx = rootTabs.indexOf(page);

  useEffect(() => {
    if (page === 'Map' && !mapMounted) setMapMounted(true);
  }, [page, mapMounted]);

  useEffect(() => {
    if (!isRootTab || rootIdx < 0) return;
    pagerProgress.setValue(rootIdx);
    requestAnimationFrame(() => {
      pagerRef.current?.scrollTo({ x: rootIdx * pagerW, animated: false });
    });
  }, [isRootTab, pagerW]);

  const switchTab = (key: string, fromPager = false) => {
    const nextIdx = rootTabs.indexOf(key);
    if (key === 'Map') {
      setFocusMapTree(false);
      if (!mapMounted) setMapMounted(true);
    }
    if (isRootTab && nextIdx >= 0 && !fromPager) {
      pagerRef.current?.scrollTo({ x: nextIdx * pagerW, animated: true });
    }
    if (key !== page) {
      setPhoto(null);
      setDeleteModal(false);
      setError('');
      setSlideDir(0);
      setPage(key);
      if (key === home) void run(load);
      if (key === 'Account') void run(async () => setProfile(await api.profile()));
    }
  };

  return (
    <SafeAreaView style={[s.safe, authPage && { backgroundColor: '#185F41' }, page === 'Scan' && { backgroundColor: T.ink }]} edges={['top', 'left', 'right']}>
      <StatusBar
        barStyle={authPage || page === 'Scan' ? 'light-content' : 'dark-content'}
        backgroundColor={page === 'Scan' ? T.ink : authPage ? '#185F41' : T.canvas}
      />

      {!ready ? (
        <View style={s.centerLoad}>
          <ActivityIndicator size="large" color={T.emeraldMid} />
        </View>
      ) : (
        <View
          style={{ flex: 1 }}
          onLayout={e => {
            const w = e.nativeEvent.layout.width;
            if (w > 0 && Math.abs(w - pagerW) > 1) setPagerW(w);
          }}>
          {page === 'Scan' ? (
            <TreeQrScanner busy={busy} onScanned={data => void run(() => openQR(data))} onBack={() => go(home)} bottomInset={insets.bottom} />
          ) : isRootTab ? (
            <ScrollView
              ref={pagerRef}
              horizontal
              pagingEnabled
              directionalLockEnabled
              bounces={false}
              nestedScrollEnabled
              scrollEnabled={!mapGesture}
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={e => {
                if (pagerW <= 0) return;
                const p = e.nativeEvent.contentOffset.x / pagerW;
                pagerProgress.setValue(p);
                if (p > 0.15 && !mapMounted) setMapMounted(true);
              }}
              onMomentumScrollEnd={e => {
                if (pagerW <= 0) return;
                const idx = Math.max(0, Math.min(rootTabs.length - 1, Math.round(e.nativeEvent.contentOffset.x / pagerW)));
                pagerProgress.setValue(idx);
                const nextKey = rootTabs[idx];
                if (nextKey && nextKey !== page) switchTab(nextKey, true);
              }}
              style={{ flex: 1 }}>
              {/* PANE 0: HOME (ADMIN OR COMMUNITY) */}
              <ScrollView
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                style={{ width: pagerW }}
                contentContainerStyle={[s.scrollContent, { paddingBottom: 108 + insets.bottom }]}>
                {busy && page === home && <ActivityIndicator color={T.emeraldMid} />}
                {!admin ? (
                  <CommunityNearby
                    trees={trees}
                    userName={profile?.full_name}
                    points={profile?.loyalty_points ?? 0}
                    myObsCount={myObs.length}
                    photoByTree={photoByTree}
                    onOpen={t =>
                      void run(async () => {
                        detailFrom.current = 'Home';
                        await detail(t.tree_id);
                      })
                    }
                    onScan={() => go('Scan')}
                    onOpenPoints={() =>
                      void run(async () => {
                        setProfile(await api.profile());
                        setAllObs(await api.observations());
                        go('Points');
                      })
                    }
                    onRefresh={() => void run(load)}
                    onViewAll={() => {
                      treeListFrom.current = 'Home';
                      go('TreeList');
                    }}
                  />
                ) : (
                  session && (
                    <AdminRecent
                      trees={trees}
                      userName={profile?.full_name}
                      observationCount={allObs.length}
                      photoByTree={photoByTree}
                      userId={session.user.id}
                      onScan={() => go('Scan')}
                      onAdd={() => edit()}
                      onOpen={t =>
                        void run(async () => {
                          detailFrom.current = 'Home';
                          await detail(t.tree_id);
                        })
                      }
                      onEdit={t => {
                        setSelected(t);
                        edit(t);
                      }}
                      onRefresh={() => void run(load)}
                      onViewAll={() => {
                        treeListFrom.current = 'Home';
                        go('TreeList');
                      }}
                    />
                  )
                )}
              </ScrollView>

              {/* PANE 1: INTERACTIVE TREE MAP */}
              <ScrollView
                ref={mapScroll}
                nestedScrollEnabled
                scrollEnabled={!mapGesture}
                keyboardShouldPersistTaps="handled"
                style={{ width: pagerW }}
                contentContainerStyle={[s.scrollContent, { paddingBottom: 108 + insets.bottom }]}>
                <View style={s.pageHeader}>
                  <Text style={s.eyebrow}>INTERACTIVE MAP</Text>
                  <Text style={s.h1}>Tree Map</Text>
                  <Text style={s.muted}>Tap a marker to inspect tree details and GBIF records.</Text>
                </View>
                {mapMounted ? (
                  <View
                    onLayout={e => {
                      mapY.current = e.nativeEvent.layout.y;
                    }}>
                    <InteractiveTreeMap
                      trees={trees}
                      selected={mapTree ?? selected ?? null}
                      photoByTree={photoByTree}
                      focusSelected={focusMapTree}
                      onSelect={setMapTree}
                      onOpen={t =>
                        void run(async () => {
                          detailFrom.current = 'Map';
                          await detail(t.tree_id);
                        })
                      }
                      onMapTouch={setMapGesture}
                      onViewAll={() => {
                        treeListFrom.current = 'Map';
                        go('TreeList');
                      }}
                      onScrollToMap={() => {
                        setMapGesture(false);
                        setTimeout(() => {
                          mapScroll.current?.scrollTo({ y: Math.max(0, mapY.current - 12), animated: true });
                        }, 80);
                      }}
                    />
                  </View>
                ) : (
                  <View style={[s.card, cardShadow, { alignItems: 'center', paddingVertical: 40 }]}>
                    <ActivityIndicator color={T.emeraldMid} />
                  </View>
                )}
              </ScrollView>

              {/* PANE 2: MY ACCOUNT */}
              <ScrollView
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                style={{ width: pagerW }}
                contentContainerStyle={[s.scrollContent, { paddingBottom: 108 + insets.bottom }]}>
                <View style={s.pageHeader}>
                  <Text style={s.eyebrow}>PROFILE & SETTINGS</Text>
                  <Text style={s.h1}>My Account</Text>
                </View>
                <View style={[s.card, cardShadow]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <GradientBox variant="cta" style={s.avatar}>
                      <Text style={s.avatarText}>{initials(profile?.full_name)}</Text>
                    </GradientBox>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.cardHeading}>{profile?.full_name ?? 'Account'}</Text>
                      <Text style={s.muted}>{profile?.email}</Text>
                      <Pill label={admin ? 'ADMINISTRATOR' : 'GENERAL COMMUNITY'} tone={admin ? 'amber' : 'sage'} />
                    </View>
                  </View>
                  <View style={s.permBox}>
                    <Text style={s.muted}>
                      {admin
                        ? 'You can create, update, and delete tree records, and upload tree photographs.'
                        : 'You can view trees, interactive maps, QR codes, and submit community observations.'}
                    </Text>
                  </View>
                </View>

                <View style={[s.card, cardShadow, { padding: 12, gap: 10 }]}>
                  <Pressable
                    accessibilityRole="button"
                    style={s.menuRow}
                    onPress={() =>
                      void run(async () => {
                        setProfile(await api.profile());
                        setAllObs(await api.observations());
                        go('Points');
                      })
                    }>
                    <View style={[s.menuIcon, { backgroundColor: T.amberBg }]}>
                      <Icon name="star" size={18} color={T.amberInk} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.menuTitle}>My Loyalty Points</Text>
                      <Text style={s.muted}>{profile?.loyalty_points ?? 0} points earned · View history</Text>
                    </View>
                    <Icon name="chevronRight" size={16} color={T.muted} />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    style={s.menuRow}
                    onPress={() =>
                      void run(async () => {
                        setFaqs(await api.faqs());
                        go('FAQ');
                      })
                    }>
                    <View style={[s.menuIcon, { backgroundColor: T.sage }]}>
                      <Icon name="help" size={18} color={T.emeraldDark} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.menuTitle}>Frequently Asked Questions</Text>
                      <Text style={s.muted}>Guides on maps, QR scanning & observations</Text>
                    </View>
                    <Icon name="chevronRight" size={16} color={T.muted} />
                  </Pressable>
                </View>


                <GButton
                  label="Log out"
                  icon="logout"
                  variant="dangerSoft"
                  onPress={() =>
                    void run(async () => {
                      await api.logout();
                      setPassword('');
                      setConfirm('');
                      setAssets([]);
                      go('Login');
                    })
                  }
                />
              </ScrollView>
            </ScrollView>
          ) : (
            <ScrollView
              ref={formScroll}
              key={page}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[s.scrollContent, authPage && { padding: 0, paddingBottom: 0, flexGrow: 1 }, showNav && { paddingBottom: 108 + insets.bottom }]}>
              <PageFade dir={slideDir} style={authPage ? { flexGrow: 1 } : { gap: 14 }}>
            {/* AUTH PAGES (01 Login & 07 Register · Bold Editorial Redesign) */}
            {authPage && (
              <GradientBox variant="richHero" style={s.authCanvas}>
                {/* Ambient botanical glow orbs + giant angled transparent watermark */}
                <View pointerEvents="none" style={s.authOrbTop} />
                <View pointerEvents="none" style={s.authOrbLeft} />
                <View pointerEvents="none" style={s.authWatermark}>
                  <LogoEmblem size={235} strokeColor={T.white} fillColor={T.white} veinColor="#185F41" opacity={0.11} />
                </View>

                <View style={s.authHeroInner}>
                  <View style={s.authBrandRow}>
                    <View style={s.authLogoHalo}>
                      <LogoEmblem size={38} strokeColor={T.white} fillColor={T.white} veinColor="#185F41" />
                    </View>
                    <View style={{ gap: 2 }}>
                      <Text style={s.authBrandEyebrow}>KLANG</Text>
                      <Text style={s.authBrandTitle}>Tree Guardian</Text>
                    </View>
                  </View>
                  <Text style={s.authHeroTitle}>
                    {page === 'Login' ? 'Small observations.\nStronger roots.' : 'Join the community.'}
                  </Text>
                  <Text style={s.authHeroSub}>
                    {page === 'Login'
                      ? 'Discover, map and protect community trees across Klang, Selangor.'
                      : 'Create a free account to map trees and log field observations.'}
                  </Text>
                </View>

                {/* Overlapping curved-top luxury white sheet */}
                <View style={[s.authSheet, dockShadow, { paddingBottom: Math.max(32, insets.bottom + 24) }]}>
                  {busy && <ActivityIndicator color={T.emeraldMid} />}

                  <View style={{ gap: 4 }}>
                    <Text style={s.sheetTitle}>{page === 'Login' ? 'Welcome back' : 'Create account'}</Text>
                    <Text style={s.muted}>
                      {page === 'Login' ? 'Sign in to continue caring for local trees.' : 'Join your local tree community in Klang.'}
                    </Text>
                  </View>

                  {page === 'Register' && (
                    <InputBox label="Display name" value={name} onChangeText={setName} placeholder="Your full name" icon="user" />
                  )}
                  <InputBox label="Email address" value={email} onChangeText={setEmail} placeholder="you@example.com" icon="mail" />
                  <InputBox
                    label="Password"
                    value={password}
                    onChangeText={setPassword}
                    placeholder={page === 'Login' ? 'Enter your password' : 'Create a password'}
                    icon="lock"
                    secure
                  />
                  {page === 'Register' && (
                    <>
                      <InputBox label="Confirm password" value={confirm} onChangeText={setConfirm} placeholder="Re-enter password" icon="lock" secure />
                      <View style={s.roleBanner}>
                        <Icon name="info" size={16} color={T.emeraldDark} />
                        <Text style={s.roleBannerText}>
                          New accounts join as General Community. Administrator access is assigned separately.
                        </Text>
                      </View>
                    </>
                  )}

                  <GButton
                    disabled={busy}
                    label={page === 'Login' ? 'Sign in' : 'Create account'}
                    onPress={() =>
                      void run(async () => {
                        if (!email.trim() || !password) throw new Error('Enter email and password');
                        if (page === 'Login') {
                          await api.login(email, password);
                        } else {
                          if (!name.trim() || password !== confirm) throw new Error('Enter your name and matching passwords');
                          const result = await api.register(name.trim(), email, password);
                          if (result.user?.identities?.length === 0) throw new Error('Account already exists');
                          if (!result.session) {
                            go('Login');
                            setMessage('Check your email to confirm your account, then sign in.');
                          }
                        }
                      })
                    }
                  />
                  <GButton
                    variant="sage"
                    label={page === 'Login' ? 'Create a community account' : 'Already have an account? Sign in'}
                    onPress={() => go(page === 'Login' ? 'Register' : 'Login')}
                  />
                </View>
              </GradientBox>
            )}

            {/* NON-AUTH HEADER */}
            {!authPage && (
              <View style={s.pageHeader}>
                {page === 'Admin' || page === 'Trees' ? (
                  <View style={s.homeHeaderRow}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.eyebrow}>KLANG TREE GUARDIAN</Text>
                      <Text style={s.homeWelcome} numberOfLines={1}>
                        Welcome{profile?.full_name?.trim() ? `, ${profile.full_name.trim()}` : ''}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <>
                    <View style={s.headerTopRow}>
                      <View style={s.headerLeft}>
                        {showBack && (
                          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={[s.backCircle, cardShadow]}>
                            <Icon name="back" size={16} color={T.ink} />
                          </Pressable>
                        )}
                        <Text style={s.eyebrow}>{eyebrow[page] ?? 'KLANG TREE GUARDIAN'}</Text>
                      </View>
                    </View>
                    {page !== 'Detail' && <Text style={s.h1}>{titleMap[page] ?? page}</Text>}
                    {!!subtitleMap[page] && <Text style={s.muted}>{subtitleMap[page]}</Text>}
                  </>
                )}
              </View>
            )}

            {!authPage && busy && <ActivityIndicator color={T.emeraldMid} />}

            {/* 08 HOME · COMMUNITY */}
            {page === 'Trees' && !admin && (
              <CommunityNearby
                trees={trees}
                points={profile?.loyalty_points ?? 0}
                myObsCount={myObs.length}
                photoByTree={photoByTree}
                onOpen={t =>
                  void run(async () => {
                    detailFrom.current = 'Home';
                    await detail(t.tree_id);
                  })
                }
                onScan={() => go('Scan')}
                onOpenPoints={() =>
                  void run(async () => {
                    setProfile(await api.profile());
                    setAllObs(await api.observations());
                    go('Points');
                  })
                }
                onRefresh={() => void run(load)}
                onViewAll={() => {
                  treeListFrom.current = 'Home';
                  go('TreeList');
                }}
              />
            )}

            {/* 02 HOME · ADMINISTRATOR */}
            {page === 'Admin' && admin && session && (
              <AdminRecent
                trees={trees}
                observationCount={allObs.length}
                photoByTree={photoByTree}
                userId={session.user.id}
                onScan={() => go('Scan')}
                onAdd={() => edit()}
                onOpen={t =>
                  void run(async () => {
                    detailFrom.current = 'Home';
                    await detail(t.tree_id);
                  })
                }
                onEdit={t => {
                  setSelected(t);
                  edit(t);
                }}
                onRefresh={() => void run(load)}
                onViewAll={() => {
                  treeListFrom.current = 'Home';
                  go('TreeList');
                }}
              />
            )}

            {/* 05 TREE DETAILS */}
            {page === 'Detail' && selected && (
              <>
                <TreePhotoStrip photos={photos} onOpen={p => setPhoto(p)} />

                {/* Elevated Title + Quick Actions Card */}
                <View style={[s.card, cardShadow]}>
                  <View style={s.rowWrap}>
                    <Pill label={isPark(selected) ? 'PUBLIC PARK' : 'WOODED AREA'} tone={isPark(selected) ? 'sage' : 'amber'} />
                    {admin && <Pill label="ADMIN VIEW" tone="sage" />}
                  </View>
                  <View style={{ gap: 3 }}>
                    <Text style={s.detailTitle}>{selected.species || 'Tree species unspecified'}</Text>
                    <Text style={s.muted}>
                      {id(selected)} · {selected.location_description}
                    </Text>
                  </View>
                  <View style={s.qaRow}>
                    {!admin && (
                      <Pressable accessibilityRole="button" style={[s.qaBtn, s.qaBtnPrimary]} onPress={addObs}>
                        <Icon name="plus" size={18} color={T.white} />
                        <Text style={[s.qaLabel, { color: T.white }]}>Observe</Text>
                      </Pressable>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      style={s.qaBtn}
                      onPress={() => {
                        setMapTree(selected);
                        setFocusMapTree(true);
                        go('Map');
                      }}>
                      <Icon name="map" size={18} color={T.emeraldDark} />
                      <Text style={s.qaLabel}>On Map</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" style={s.qaBtn} onPress={() => go('QR')}>
                      <Icon name="qr" size={18} color={T.emeraldDark} />
                      <Text style={s.qaLabel}>QR Code</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={!selected.species || selected.species.toLowerCase().includes('unspecified')}
                      style={[s.qaBtn, (!selected.species || selected.species.toLowerCase().includes('unspecified')) && { opacity: 0.45 }]}
                      onPress={() =>
                        void run(async () => {
                          await Linking.openURL(`https://www.gbif.org/species/search?q=${encodeURIComponent(selected.species)}`);
                        })
                      }>
                      <Icon name="globe" size={18} color={T.emeraldDark} />
                      <Text style={s.qaLabel}>GBIF Info</Text>
                    </Pressable>
                  </View>
                </View>

                {/* 2-Column Attribute Grid Card */}
                <View style={[s.card, cardShadow]}>
                  <View style={s.attrRow}>
                    <View style={s.attrCell}>
                      <Text style={s.attrKey}>PROBABLE AGE</Text>
                      <Text style={s.attrVal}>
                        {selected.probable_age == null ? 'Unspecified' : `${selected.probable_age} years`}
                      </Text>
                    </View>
                    <View style={s.attrCell}>
                      <Text style={s.attrKey}>CANOPY SIZE</Text>
                      <Text style={s.attrVal}>{selected.size || 'Unspecified'}</Text>
                    </View>
                  </View>
                  <View style={s.attrRow}>
                    <View style={s.attrCell}>
                      <Text style={s.attrKey}>PLANTING DATE</Text>
                      <Text style={s.attrVal}>{selected.planting_date || 'Unspecified'}</Text>
                    </View>
                    <View style={s.attrCell}>
                      <Text style={s.attrKey}>ADOPTION STATUS</Text>
                      <Text style={s.attrVal}>
                        {selected.adoption_status === 'Available' ? 'Not adopted' : selected.adoption_status || 'Unspecified'}
                      </Text>
                    </View>
                  </View>
                  <View style={s.attrRow}>
                    <View style={s.attrCell}>
                      <Text style={s.attrKey}>PLANTED BY</Text>
                      <Text style={s.attrVal}>{selected.planted_by || 'Unspecified'}</Text>
                    </View>
                    <View style={s.attrCell}>
                      <Text style={s.attrKey}>ADOPTED BY</Text>
                      <Text style={s.attrVal}>{selected.adopted_by || 'Unspecified'}</Text>
                    </View>
                  </View>
                  {!!selected.notes && (
                    <View style={{ gap: 4, paddingTop: 4, borderTopWidth: 1, borderTopColor: T.border }}>
                      <Text style={s.attrKey}>NOTES</Text>
                      <Text style={s.body}>{selected.notes}</Text>
                    </View>
                  )}
                </View>

                {/* Observations Preview */}
                <View style={s.sectionRow}>
                  <Text style={s.sectionTitle}>Observations</Text>
                  <Pressable accessibilityRole="button" onPress={() => void run(() => detail(selected.tree_id, 'History'))}>
                    <Text style={s.link}>{obs.length ? `View all (${obs.length}) ›` : 'View all ›'}</Text>
                  </Pressable>
                </View>

                {obs.length === 0 ? (
                  <View style={[s.card, cardShadow]}>
                    <Text style={s.cardHeading}>No observations yet</Text>
                    <Text style={s.muted}>Be the first to add an observation for this tree.</Text>
                  </View>
                ) : (
                  obs.slice(0, 2).map(o => (
                    <View key={o.observation_id} style={[s.card, cardShadow]}>
                      <View style={s.sectionRow}>
                        <Pill label={kindLabel(o.observation_type).toUpperCase()} tone={kindTone(o.observation_type)} />
                        <Text style={s.muted}>{dateText(o.observation_date)} · Community</Text>
                      </View>
                      <Text style={s.body}>{o.notes}</Text>
                      {renderObsPhotos(o.observation_id)}
                    </View>
                  ))
                )}

                {!admin && <GButton label="Add Observation" icon="plus" onPress={addObs} />}

                {/* Administrator Controls + Danger Zone (Delete Tree) */}
                {admin && (
                  <>
                    <View style={[s.card, cardShadow]}>
                      <Text style={s.sectionCap}>ADMINISTRATOR CONTROLS</Text>
                      <GButton label="Edit Tree Details" icon="edit" variant="sage" onPress={() => edit(selected)} />
                      <View style={s.twoCol}>
                        <GButton
                          label="Upload photo"
                          icon="photo"
                          variant="outline"
                          disabled={busy}
                          onPress={() => void run(() => uploadTreePhotos('gallery'))}
                          style={{ flex: 1 }}
                        />
                        <GButton
                          label="Take photo"
                          icon="camera"
                          variant="outline"
                          disabled={busy}
                          onPress={() => void run(() => uploadTreePhotos('camera'))}
                          style={{ flex: 1 }}
                        />
                      </View>
                    </View>

                    <View style={s.dangerCard}>
                      <Text style={s.dangerTitle}>Danger Zone</Text>
                      <Text style={s.dangerDesc}>
                        Permanently delete this tree record along with all linked observations and photos.
                      </Text>
                      <GButton
                        label="Delete Tree Record"
                        icon="trash"
                        variant="danger"
                        disabled={busy}
                        onPress={() => {
                          setError('');
                          setDeleteModal(true);
                        }}
                      />
                    </View>
                  </>
                )}
              </>
            )}

            {/* 09 ADD / EDIT TREE */}
            {page === 'Edit' && admin && (
              <TreeDetailsForm
                key={editing ?? 'new'}
                initial={form}
                editing={editing}
                scrollTo={y => formScroll.current?.scrollTo({ y, animated: true })}
                onSaved={async t => {
                  const wasEdit = editing !== undefined;
                  await load();
                  await detail(t.tree_id);
                  setMessage(wasEdit ? 'Tree record updated.' : 'Tree record created.');
                }}
                onCancel={() => go(editing ? 'Detail' : home)}
              />
            )}

            {/* 04 TREE MAP */}
            {page === 'Map' && (
              <View
                onLayout={e => {
                  mapY.current = e.nativeEvent.layout.y;
                }}>
                <InteractiveTreeMap
                  trees={trees}
                  selected={mapTree ?? selected ?? null}
                  photoByTree={photoByTree}
                  focusSelected={focusMapTree}
                  onSelect={setMapTree}
                  onOpen={t =>
                    void run(async () => {
                      detailFrom.current = 'Map';
                      await detail(t.tree_id);
                    })
                  }
                  onMapTouch={setMapGesture}
                  onViewAll={() => {
                    treeListFrom.current = 'Map';
                    go('TreeList');
                  }}
                  onScrollToMap={() => {
                    setMapGesture(false);
                    setTimeout(() => {
                      formScroll.current?.scrollTo({ y: Math.max(0, mapY.current - 12), animated: true });
                    }, 80);
                  }}
                />
              </View>
            )}

            {/* 03 TREE LIST & COMPARISON */}
            {page === 'TreeList' && (
              <TreeList
                trees={trees}
                observations={allObs}
                photoByTree={photoByTree}
                onCentreOnMap={t => {
                  setMapTree(t);
                  setFocusMapTree(true);
                  go('Map');
                }}
                onOpen={t =>
                  void run(async () => {
                    detailFrom.current = 'TreeList';
                    await detail(t.tree_id);
                  })
                }
                onRefresh={() => void run(load)}
                onBack={() => go(treeListFrom.current === 'Home' ? home : 'Map')}
                backLabel={treeListFrom.current === 'Home' ? 'Back to home' : 'Back to map'}
              />
            )}

            {/* 11 TREE QR CODE */}
            {page === 'QR' && selected && (
              <>
                <View style={[s.card, cardShadow, { alignItems: 'center', padding: 24, gap: 16 }]}>
                  <View style={{ alignSelf: 'center' }}>
                    <Pill label={isPark(selected) ? 'PUBLIC PARK' : 'WOODED AREA'} tone={isPark(selected) ? 'sage' : 'amber'} />
                  </View>
                  <View style={s.qrFrame}>
                    <QRCode
                      value={`https://xylenced.github.io/klang-community-tree-guardian/?tree=${id(selected)}`}
                      size={184}
                      color={T.ink}
                      backgroundColor={T.canvas}
                    />
                  </View>
                  <View style={{ alignItems: 'center', gap: 4 }}>
                    <Text style={s.detailTitle}>{id(selected)}</Text>
                    <Text style={s.muted}>
                      {selected.species} · {selected.location_description}
                    </Text>
                  </View>
                  <Text style={[s.muted, { textAlign: 'center' }]}>
                    Scan this code with Klang Tree Guardian to open this tree’s live record.
                  </Text>
                </View>
                <GButton label="Open Tree Details" onPress={() => go('Detail')} />
              </>
            )}

            {/* 12 SCAN TREE QR CODE handled full-screen above */}

            {/* 06 ADD OBSERVATION */}
            {page === 'Observe' && selected && !admin && (
              <>
                <Text style={s.sectionCap}>OBSERVATION TYPE</Text>
                <View style={s.obsTypeRow}>
                  {obsTypes.map(tp => {
                    const active = kind === tp.key;
                    return (
                      <Pressable
                        key={tp.key}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active }}
                        onPress={() => setKind(tp.key)}
                        style={[s.obsTypeCard, active && s.obsTypeActive]}>
                        <Icon name={tp.icon} size={20} color={active ? T.emeraldDark : T.muted} />
                        <Text style={[s.obsTypeLabel, active && { color: T.emeraldDark, fontWeight: '700' }]}>{tp.short}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={[s.card, cardShadow]}>
                  <CalendarField
                    label="Observation date"
                    title="Select observation date"
                    value={date}
                    onChange={setDate}
                    disabled={busy}
                    allowClear={false}
                  />
                  <View style={{ gap: 6 }}>
                    <Text style={s.sectionCap}>QUICK NOTES</Text>
                    <View style={s.chipWrap}>
                      {(obsTypes.find(t => t.key === kind)?.chips ?? []).map(chip => {
                        const chosen = notes.trim() === chip;
                        return (
                          <Pressable
                            key={chip}
                            accessibilityRole="button"
                            onPress={() => setNotes(prev => (prev.trim() === chip ? '' : prev.trim() ? `${prev.trim()}. ${chip}` : chip))}
                            style={[s.chip, chosen && s.chipActive]}>
                            <Text style={[s.chipText, chosen && { color: T.white }]}>{chip}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                  <InputBox
                    label="Field notes"
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Describe tree health, canopy, or wildlife noticed..."
                    multiline
                  />
                </View>

                <View style={[s.card, cardShadow]}>
                  <View style={s.sectionRow}>
                    <Text style={s.sectionCap}>PHOTOS {assets.length ? `(${assets.length} SELECTED)` : ''}</Text>
                    <Text style={s.linkSmall}>Multi-photo supported</Text>
                  </View>
                  <View style={s.twoCol}>
                    <GButton
                      label={assets.length ? `Add photos (${assets.length})` : 'Add photos'}
                      icon="photo"
                      variant="sage"
                      disabled={busy}
                      onPress={() => void run(pick)}
                      style={{ flex: 1 }}
                    />
                    <GButton
                      label="Take photo"
                      icon="camera"
                      variant="sage"
                      disabled={busy}
                      onPress={() => void run(capture)}
                      style={{ flex: 1 }}
                    />
                  </View>

                  {assets.length === 1 && (
                    <View style={{ flexDirection: 'row' }}>
                      <View style={{ position: 'relative' }}>
                        <Image source={{ uri: assets[0].uri }} style={s.pickThumb} />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Remove photo"
                          onPress={() => setAssets([])}
                          style={s.removeBadge}>
                          <Icon name="close" size={11} color={T.white} />
                        </Pressable>
                      </View>
                    </View>
                  )}
                  {assets.length > 1 && (
                    <ArrowStrip step={94}>
                      {assets.map((a, i) => (
                        <View key={a.uri + i} style={{ position: 'relative' }}>
                          <Image source={{ uri: a.uri }} style={s.pickThumb} />
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Remove photo"
                            onPress={() => setAssets(old => old.filter((_, idx) => idx !== i))}
                            style={s.removeBadge}>
                            <Icon name="close" size={11} color={T.white} />
                          </Pressable>
                        </View>
                      ))}
                    </ArrowStrip>
                  )}
                </View>

                <GButton
                  disabled={busy}
                  label={observationSaved ? 'Retry photo upload' : 'Submit Observation'}
                  onPress={() =>
                    void run(async () => {
                      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || !notes.trim()) {
                        throw new Error('Enter a valid date and notes');
                      }
                      let oid = observationSaved;
                      if (oid === null) {
                        const o = await api.observe(selected.tree_id, kind, notes.trim(), new Date(date + 'T12:00:00').toISOString());
                        oid = o.observation_id;
                        setObservationSaved(oid);
                      }
                      const queue = [...assets];
                      while (queue.length) {
                        const next = queue[0];
                        await api.photo(selected.tree_id, next.uri, next.mimeType ?? 'image/jpeg', oid);
                        queue.shift();
                        setAssets([...queue]);
                      }
                      await detail(selected.tree_id, 'History');
                      setAssets([]);
                      setObservationSaved(null);
                      setMessage('Observation submitted.');
                      setProfile(await api.profile());
                      await load();
                    })
                  }
                />
                <GButton label="Cancel" variant="outline" onPress={() => go('Detail')} />
              </>
            )}

            {/* 10 OBSERVATION HISTORY */}
            {page === 'History' && selected && (
              <>
                {obs.length === 0 && (
                  <View style={[s.card, cardShadow]}>
                    <Text style={s.cardHeading}>No observations yet</Text>
                    <Text style={s.muted}>Be the first to add an observation.</Text>
                  </View>
                )}
                {obs.map(o => (
                  <View key={o.observation_id} style={[s.card, cardShadow]}>
                    <View style={s.sectionRow}>
                      <Pill label={kindLabel(o.observation_type).toUpperCase()} tone={kindTone(o.observation_type)} />
                      <Text style={s.muted}>{dateText(o.observation_date)} · Community</Text>
                    </View>
                    <Text style={s.body}>{o.notes}</Text>
                    {renderObsPhotos(o.observation_id)}
                  </View>
                ))}
                {!admin && <GButton label="Add Observation" icon="plus" onPress={addObs} />}
                <GButton label="Back to Tree" variant="outline" onPress={() => go('Detail')} />
              </>
            )}

            {/* 14 MY ACCOUNT */}
            {page === 'Account' && (
              <>
                <View style={[s.card, cardShadow]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <GradientBox variant="cta" style={s.avatar}>
                      <Text style={s.avatarText}>{initials(profile?.full_name)}</Text>
                    </GradientBox>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.cardHeading}>{profile?.full_name ?? 'Account'}</Text>
                      <Text style={s.muted}>{profile?.email}</Text>
                      <Pill label={admin ? 'ADMINISTRATOR' : 'GENERAL COMMUNITY'} tone={admin ? 'amber' : 'sage'} />
                    </View>
                  </View>
                  <View style={s.permBox}>
                    <Text style={s.muted}>
                      {admin
                        ? 'You can create, update, and delete tree records, and upload tree photographs.'
                        : 'You can view trees, interactive maps, QR codes, and submit community observations.'}
                    </Text>
                  </View>
                </View>

                <View style={[s.card, cardShadow, { padding: 12, gap: 10 }]}>
                  <Pressable
                    accessibilityRole="button"
                    style={s.menuRow}
                    onPress={() =>
                      void run(async () => {
                        setProfile(await api.profile());
                        setAllObs(await api.observations());
                        go('Points');
                      })
                    }>
                    <View style={[s.menuIcon, { backgroundColor: T.amberBg }]}>
                      <Icon name="star" size={18} color={T.amberInk} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.menuTitle}>My Loyalty Points</Text>
                      <Text style={s.muted}>{profile?.loyalty_points ?? 0} points earned · View history</Text>
                    </View>
                    <Icon name="chevronRight" size={16} color={T.muted} />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    style={s.menuRow}
                    onPress={() =>
                      void run(async () => {
                        setFaqs(await api.faqs());
                        go('FAQ');
                      })
                    }>
                    <View style={[s.menuIcon, { backgroundColor: T.sage }]}>
                      <Icon name="help" size={18} color={T.emeraldDark} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.menuTitle}>Frequently Asked Questions</Text>
                      <Text style={s.muted}>Guides on maps, QR scanning & observations</Text>
                    </View>
                    <Icon name="chevronRight" size={16} color={T.muted} />
                  </Pressable>
                </View>


                <GButton
                  label="Log out"
                  icon="logout"
                  variant="dangerSoft"
                  onPress={() =>
                    void run(async () => {
                      await api.logout();
                      setPassword('');
                      setConfirm('');
                      setAssets([]);
                      go('Login');
                    })
                  }
                />
              </>
            )}

            {/* 15 MY POINTS */}
            {page === 'Points' && (
              <>
                <GradientBox variant="cta" style={[s.pointsHero, cardShadow]}>
                  <Text style={s.pointsEyebrow}>CURRENT BALANCE</Text>
                  <Text style={s.pointsBig}>{profile?.loyalty_points ?? 0} Points</Text>
                  <Text style={s.pointsSub}>Earn +10 points every time you log a verified tree observation.</Text>
                </GradientBox>

                <Text style={s.sectionTitle}>Contribution History</Text>
                {myObs.length === 0 ? (
                  <View style={[s.card, cardShadow]}>
                    <Text style={s.muted}>No observations logged yet. Submit an observation to earn points!</Text>
                  </View>
                ) : (
                  myObs.map(o => (
                    <View key={o.observation_id} style={[s.card, cardShadow, { flexDirection: 'row', alignItems: 'center' }]}>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={s.menuTitle}>{kindLabel(o.observation_type)}</Text>
                        <Text style={s.muted}>
                          KCTG-{String(o.tree_id).padStart(3, '0')} · {dateText(o.observation_date)}
                        </Text>
                      </View>
                      <Pill label="+10 PTS" tone="sage" />
                    </View>
                  ))
                )}
              </>
            )}

            {/* 16 FAQ LIST */}
            {page === 'FAQ' && (
              <>
                {faqs.map(f => (
                  <Pressable
                    key={f.faq_id}
                    accessibilityRole="button"
                    style={[s.card, cardShadow, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}
                    onPress={() => {
                      setFaq(f);
                      go('Answer');
                    }}>
                    <Text style={[s.menuTitle, { flex: 1 }]}>{f.question}</Text>
                    <Icon name="chevronRight" size={16} color={T.emeraldMid} />
                  </Pressable>
                ))}
              </>
            )}

            {/* 16b FAQ ANSWER */}
            {page === 'Answer' && faq && (
              <>
                <View style={[s.card, cardShadow, { padding: 20, gap: 14 }]}>
                  <Pill label="HELP GUIDE" tone="sage" />
                  <Text style={s.detailTitle}>{faq.question}</Text>
                  <Text style={s.body}>{faq.answer}</Text>
                </View>
                <GButton label="Back to FAQ" variant="sage" onPress={() => go('FAQ')} />
              </>
            )}
            </PageFade>
          </ScrollView>
          )}

          {/* FLOATING TOP TOAST FOR ERRORS & SUCCESS MESSAGES (ALWAYS VISIBLE REGARDLESS OF SCROLL) */}
          {(!!error || !!message) && !deleteModal && (
            <View style={s.toastOverlay} pointerEvents="box-none">
              {!!error && (
                <View style={[s.toastCard, s.toastError, dockShadow]}>
                  <Icon name="alert" size={18} color={T.redFg} />
                  <Text accessibilityRole="alert" style={[s.errorText, { flex: 1 }]}>
                    {error}
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Dismiss error" onPress={() => setError('')} hitSlop={8}>
                    <Icon name="close" size={16} color={T.redFg} />
                  </Pressable>
                </View>
              )}
              {!!message && (
                <View style={[s.toastCard, s.toastSuccess, dockShadow]}>
                  <Icon name="info" size={18} color={T.emeraldDark} />
                  <Text style={[s.noticeText, { flex: 1 }]}>{message}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Dismiss message" onPress={() => setMessage('')} hitSlop={8}>
                    <Icon name="close" size={16} color={T.emeraldDark} />
                  </Pressable>
                </View>
              )}
            </View>
          )}

          {/* UNIFIED WHITE FLOATING PILL BOTTOM NAV DOCK WITH LIVE-SYNCED SLIDING PILL */}
          {showNav && (
            <FloatingNavDock
              items={navItems}
              activeKey={activeNavKey}
              bottomInset={insets.bottom}
              progress={isRootTab ? pagerProgress : null}
              onSelect={key => switchTab(key)}
            />
          )}
        </View>
      )}

      {/* 05b DELETE TREE CONFIRMATION MODAL (ADMIN) */}
      <Modal visible={deleteModal && !!selected} transparent animationType="fade" onRequestClose={() => setDeleteModal(false)}>
        <View style={s.modalScrim}>
          <SpringModalCard visible={deleteModal && !!selected} style={[s.modalCard, dockShadow]}>
            <View style={s.trashCircle}>
              <Icon name="trash" size={26} color={T.redFg} />
            </View>
            <Text style={s.modalTitle}>Delete {selected ? id(selected) : ''}?</Text>
            <Text style={s.modalBody}>
              This will permanently remove {selected?.species || 'this tree'} along with its {obs.length} observation
              {obs.length === 1 ? '' : 's'} and {photos.length} photo{photos.length === 1 ? '' : 's'}. This action cannot be undone.
            </Text>
            {selected && (
              <View style={s.modalSummary}>
                {photoByTree[selected.tree_id] ? (
                  <Image source={{ uri: photoByTree[selected.tree_id] }} style={s.modalThumb} />
                ) : (
                  <View style={[s.modalThumb, { alignItems: 'center', justifyContent: 'center' }]}>
                    <Icon name="tree" size={20} color={T.emeraldMid} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.menuTitle} numberOfLines={1}>
                    {selected.species || 'Tree species unspecified'}
                  </Text>
                  <Text style={s.muted} numberOfLines={1}>
                    {id(selected)} · {selected.location_description}
                  </Text>
                </View>
              </View>
            )}
            {!!error && (
              <View style={[s.errorBox, { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                <Icon name="alert" size={16} color={T.redFg} />
                <Text accessibilityRole="alert" style={[s.errorText, { flex: 1 }]}>
                  {error}
                </Text>
              </View>
            )}
            <View style={s.twoCol}>
              <GButton
                label="Cancel"
                variant="outline"
                disabled={busy}
                onPress={() => {
                  setError('');
                  setDeleteModal(false);
                }}
                style={{ flex: 1 }}
              />
              <GButton
                label={busy ? 'Deleting…' : 'Delete Tree'}
                variant="danger"
                disabled={busy}
                onPress={() => void run(confirmDeleteTree)}
                style={{ flex: 1 }}
              />
            </View>
          </SpringModalCard>
        </View>
      </Modal>

      {/* 13 FULL PHOTO VIEWER */}
      {photo && session && <FullPhoto key={photo.photo_id} photo={photo} title={treeSubtitle || 'Tree Photograph'} onClose={() => setPhoto(null)} />}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: T.canvas },
  centerLoad: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { padding: 20, gap: 14, paddingBottom: 40 },
  authCanvas: { flexGrow: 1, position: 'relative' },
  authOrbTop: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    right: -85,
    top: -75,
    backgroundColor: 'rgba(166, 245, 204, 0.14)',
  },
  authOrbLeft: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    left: -85,
    top: 130,
    backgroundColor: 'rgba(0, 193, 108, 0.18)',
  },
  authWatermark: {
    position: 'absolute',
    right: -42,
    top: 32,
    transform: [{ rotate: '-12deg' }],
  },
  authHeroInner: { paddingHorizontal: 28, paddingTop: 28, paddingBottom: 30, gap: 14 },
  authBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  authLogoHalo: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  authBrandEyebrow: { color: 'rgba(204, 250, 224, 0.95)', fontSize: 11, fontWeight: '700', letterSpacing: 2.2 },
  authBrandTitle: { color: T.white, fontSize: 18, fontWeight: '700' },
  authHeroTitle: { color: T.white, fontSize: 30, fontWeight: '700', lineHeight: 37 },
  authHeroSub: { color: 'rgba(224, 247, 235, 0.92)', fontSize: 13, lineHeight: 20 },
  authSheet: {
    backgroundColor: T.white,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingHorizontal: 24,
    paddingTop: 28,
    gap: 15,
    flexGrow: 1,
  },
  sheetTitle: { color: T.ink, fontSize: 23, fontWeight: '700' },
  homeHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  homeWelcome: { color: T.ink, fontSize: 21, fontWeight: '700' },
  authFootnote: { color: T.muted, fontSize: 11, lineHeight: 16, textAlign: 'center', paddingHorizontal: 12 },
  pageHeader: { gap: 4, marginBottom: 2 },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: T.white,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { color: T.emeraldMid, fontSize: 10, fontWeight: '700', letterSpacing: 1.3 },
  h1: { color: T.ink, fontSize: 25, fontWeight: '700' },
  detailTitle: { color: T.ink, fontSize: 21, fontWeight: '700', lineHeight: 28 },
  cardHeading: { color: T.ink, fontSize: 18, fontWeight: '700' },
  sectionTitle: { color: T.ink, fontSize: 17, fontWeight: '700' },
  sectionCap: { color: T.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.1 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  twoCol: { flexDirection: 'row', gap: 10, width: '100%' },
  muted: { color: T.muted, fontSize: 12, lineHeight: 18 },
  body: { color: T.ink, fontSize: 14, lineHeight: 21 },
  link: { color: T.emeraldMid, fontSize: 13, fontWeight: '600' },
  linkSmall: { color: T.emeraldMid, fontSize: 11, fontWeight: '600' },
  card: {
    backgroundColor: T.white,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: T.border,
    gap: 12,
  },
  errorBox: { backgroundColor: T.redBg, borderWidth: 1, borderColor: T.redBorder, padding: 12, borderRadius: 14 },
  errorText: { color: T.redFg, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  noticeBox: { backgroundColor: T.sage, borderWidth: 1, borderColor: T.sageBorder, padding: 12, borderRadius: 14 },
  noticeText: { color: T.emeraldDark, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  toastOverlay: {
    position: 'absolute',
    top: 12,
    left: 16,
    right: 16,
    gap: 8,
    zIndex: 99,
  },
  toastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  toastError: { backgroundColor: T.redBg, borderColor: T.redBorder },
  toastSuccess: { backgroundColor: T.sage, borderColor: T.sageBorder },
  roleBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: T.sage, padding: 12, borderRadius: 14 },
  roleBannerText: { flex: 1, color: T.emeraldDark, fontSize: 11, lineHeight: 16, fontWeight: '500' },
  inputLabel: { color: T.ink, fontSize: 12, fontWeight: '600' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.canvas,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  input: { flex: 1, color: T.ink, fontSize: 14, paddingVertical: 10 },
  qaRow: { flexDirection: 'row', gap: 8 },
  qaBtn: {
    flex: 1,
    backgroundColor: T.sage,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 4,
  },
  qaBtnPrimary: {
    backgroundColor: T.heroEnd,
  },
  qaLabel: { color: T.emeraldDark, fontSize: 11, fontWeight: '600' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: T.sage,
    borderWidth: 1,
    borderColor: T.sageBorder,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: T.heroEnd,
    borderColor: T.heroEnd,
  },
  chipText: { color: T.emeraldDark, fontSize: 12, fontWeight: '600' },
  attrRow: { flexDirection: 'row', gap: 12 },
  attrCell: { flex: 1, gap: 3 },
  attrKey: { color: T.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.8 },
  attrVal: { color: T.ink, fontSize: 13, fontWeight: '600' },
  obsSingleImg: { width: '100%', height: 210, borderRadius: 16, backgroundColor: T.sage },
  obsThumbImg: { width: 118, height: 84, borderRadius: 12, backgroundColor: T.sage },
  dangerCard: {
    backgroundColor: T.redBg,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: T.redBorder,
    gap: 10,
  },
  dangerTitle: { color: T.redFg, fontSize: 14, fontWeight: '700' },
  dangerDesc: { color: '#7D2824', fontSize: 12, lineHeight: 18 },
  qrFrame: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: T.canvas,
    borderWidth: 1.5,
    borderColor: T.sageBorder,
  },
  obsTypeRow: { flexDirection: 'row', gap: 8 },
  obsTypeCard: {
    flex: 1,
    backgroundColor: T.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.border,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 6,
  },
  obsTypeActive: {
    backgroundColor: T.sage,
    borderColor: T.ctaEnd,
    borderWidth: 2,
  },
  obsTypeLabel: { color: T.muted, fontSize: 12, fontWeight: '500' },
  pickThumb: { width: 84, height: 84, borderRadius: 14, backgroundColor: T.sage },
  removeBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(18,38,30,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: T.white, fontSize: 20, fontWeight: '700' },
  permBox: { backgroundColor: T.canvas, borderRadius: 14, padding: 12 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.canvas,
    borderRadius: 16,
    padding: 12,
  },
  menuIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  menuTitle: { color: T.ink, fontSize: 14, fontWeight: '700' },
  pointsHero: { borderRadius: 24, padding: 22, gap: 6 },
  pointsEyebrow: { color: 'rgba(255,255,255,0.88)', fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  pointsBig: { color: T.white, fontSize: 34, fontWeight: '700' },
  pointsSub: { color: 'rgba(255,255,255,0.92)', fontSize: 12, lineHeight: 18 },
  dockOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingBottom: 16,
    paddingTop: 6,
  },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.white,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.border,
    padding: 6,
    gap: 4,
  },
  dockTab: { flex: 1 },
  dockActivePill: { borderRadius: 999, paddingVertical: 10, paddingHorizontal: 10 },
  dockIdlePill: { borderRadius: 999, paddingVertical: 10, paddingHorizontal: 10 },
  dockTabInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  dockLabel: { fontSize: 12, fontWeight: '600', color: T.muted },
  arrowBtn: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  modalScrim: {
    flex: 1,
    backgroundColor: 'rgba(18, 38, 30, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: T.white,
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    gap: 14,
  },
  trashCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: T.redBg,
    borderWidth: 1.5,
    borderColor: T.redBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { color: T.ink, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  modalBody: { color: T.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  modalSummary: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.canvas,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.border,
    padding: 10,
  },
  modalThumb: { width: 42, height: 42, borderRadius: 10, backgroundColor: T.sage },
});
