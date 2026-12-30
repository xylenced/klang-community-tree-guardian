import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Photo } from './api';
import { Icon, T } from './theme';

function Preview({ photo, width, onOpen }: { photo: Photo; width: number; onOpen: (p: Photo) => void }) {
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel="Open full tree photo"
      onPress={() => onOpen(photo)}
      style={[s.preview, { width, height: Math.max(210, width * 0.64) }]}>
      {failed ? (
        <View style={s.empty}>
          <Text style={s.muted}>Photo could not load</Text>
          <Pressable
            accessibilityRole="button"
            onPress={e => {
              e.stopPropagation();
              setFailed(false);
              setRetry(x => x + 1);
            }}>
            <Text style={s.action}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <Image key={retry} source={{ uri: photo.image_reference }} style={s.image} resizeMode="cover" onError={() => setFailed(true)} />
      )}
    </Pressable>
  );
}

export function TreePhotoStrip({ photos, onOpen }: { photos: Photo[]; onOpen: (p: Photo) => void }) {
  const images = photos.filter(p => p.observation_id == null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const current = useRef(0);
  const signature = images.map(p => p.photo_id).join(',');

  useEffect(() => {
    current.current = 0;
    setIndex(0);
    scroll.current?.scrollTo({ x: 0, animated: false });
  }, [signature]);

  useEffect(() => {
    if (width > 0) scroll.current?.scrollTo({ x: Math.min(current.current, Math.max(0, images.length - 1)) * width, animated: false });
  }, [width, images.length]);

  if (!images.length) {
    return (
      <View style={s.empty}>
        <Icon name="tree" size={32} color={T.emeraldMid} />
        <Text style={s.muted}>No tree photo yet</Text>
      </View>
    );
  }

  const stepTo = (delta: number) => {
    const next = Math.max(0, Math.min(images.length - 1, index + delta));
    current.current = next;
    setIndex(next);
    scroll.current?.scrollTo({ x: next * width, animated: true });
  };

  return (
    <View style={s.strip} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        images.length === 1 ? (
          <Preview key={images[0].photo_id} photo={images[0]} width={width} onOpen={onOpen} />
        ) : (
          <View style={{ position: 'relative', width, justifyContent: 'center' }}>
            <ScrollView
              ref={scroll}
              horizontal
              pagingEnabled
              nestedScrollEnabled
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              style={{ width, flexGrow: 0 }}
              onMomentumScrollEnd={e => {
                const i = Math.max(0, Math.min(images.length - 1, Math.round(e.nativeEvent.contentOffset.x / width)));
                current.current = i;
                setIndex(i);
              }}>
              {images.map(p => (
                <Preview key={p.photo_id} photo={p} width={width} onOpen={onOpen} />
              ))}
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous photo"
              disabled={index <= 0}
              onPress={() => stepTo(-1)}
              style={[s.arrow, { left: 10, opacity: index <= 0 ? 0.35 : 1 }]}>
              <Icon name="back" size={16} color={T.ink} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next photo"
              disabled={index >= images.length - 1}
              onPress={() => stepTo(1)}
              style={[s.arrow, { right: 10, opacity: index >= images.length - 1 ? 0.35 : 1 }]}>
              <Icon name="chevronRight" size={16} color={T.ink} />
            </Pressable>
            <View style={s.counterPill}>
              <Text style={s.counterText}>
                {Math.min(index + 1, images.length)} / {images.length}
              </Text>
            </View>
          </View>
        )
      ) : (
        <ActivityIndicator color={T.emeraldMid} />
      )}
    </View>
  );
}

export function FullPhoto({ photo, title, onClose }: { photo: Photo; title?: string; onClose: () => void }) {
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const uploaded = photo.uploaded_at
    ? new Date(photo.uploaded_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={s.full}>
        <View style={s.fullHeader}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.fullTitle} numberOfLines={1}>
              {title || 'Tree Photograph'}
            </Text>
            {!!uploaded && <Text style={s.fullSub}>Uploaded {uploaded}</Text>}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={onClose} style={s.closeBtn}>
            <Icon name="close" size={18} color={T.white} />
          </Pressable>
        </View>
        {failed ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 }}>
            <Text style={s.fullTitle}>Photo could not load.</Text>
            <Pressable
              onPress={() => {
                setFailed(false);
                setRetry(v => v + 1);
              }}
              style={s.retryBtn}>
              <Text style={s.fullTitle}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <Image key={retry} source={{ uri: photo.image_reference }} resizeMode="contain" style={{ flex: 1, width: '100%' }} onError={() => setFailed(true)} />
        )}
        <View style={s.fullFooter}>
          <Text style={s.fullSub}>Tap close to return to tree details</Text>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  strip: { width: '100%', alignSelf: 'stretch', alignItems: 'center' },
  preview: { borderRadius: 22, overflow: 'hidden', backgroundColor: T.sage },
  image: { width: '100%', height: '100%' },
  counterPill: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    backgroundColor: 'rgba(18, 38, 30, 0.68)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  counterText: { color: T.white, fontSize: 11, fontWeight: '600' },
  muted: { color: T.muted, fontSize: 13 },
  action: { color: T.emeraldMid, fontWeight: '600', padding: 8 },
  empty: {
    minHeight: 160,
    width: '100%',
    backgroundColor: T.sage,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  arrow: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  full: { flex: 1, backgroundColor: '#0D1712', paddingTop: 48, paddingBottom: 24 },
  fullHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
    gap: 12,
  },
  fullTitle: { color: T.white, fontSize: 15, fontWeight: '600' },
  fullSub: { color: 'rgba(255,255,255,0.72)', fontSize: 12 },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  fullFooter: {
    marginHorizontal: 20,
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.09)',
    alignItems: 'center',
  },
});
