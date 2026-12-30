import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { GButton, GradientBox, Icon, T, USE_NATIVE, dockShadow } from './theme';

type Props = {
  busy: boolean;
  onScanned: (data: string) => void;
  onBack?: () => void;
  bottomInset?: number;
};

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => {
      detect: (source: HTMLVideoElement | HTMLCanvasElement) => Promise<Array<{ rawValue?: string }>>;
    };
    jsQR?: (data: Uint8ClampedArray, width: number, height: number) => { data?: string } | null;
  }
}

function loadJsQr(): Promise<void> {
  if (typeof window === 'undefined' || window.jsQR) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-jsqr="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load QR decoder')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
    script.async = true;
    script.dataset.jsqr = '1';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load QR decoder'));
    document.head.appendChild(script);
  });
}

export default function TreeQrScanner({ busy, onScanned, onBack, bottomInset = 0 }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scannedRef = useRef(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const onScannedRef = useRef(onScanned);
  onScannedRef.current = onScanned;
  const scanY = useRef(new Animated.Value(0)).current;

  const [status, setStatus] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState('');
  const [manual, setManual] = useState('');

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanY, { toValue: 196, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE }),
        Animated.timing(scanY, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [scanY]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async () => {
    stopCamera();
    scannedRef.current = false;
    setStatus('starting');
    setErrorMsg('');

    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera is not supported in this browser. Use manual entry below.');
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        await video.play();
      }
      setStatus('active');

      if (!window.BarcodeDetector) {
        void loadJsQr().catch(() => {});
      }
    } catch (e) {
      setStatus('error');
      setErrorMsg(
        e instanceof Error
          ? e.message
          : 'Unable to access camera. Allow camera permission in your browser or enter the tree code below.'
      );
    }
  };

  useEffect(() => {
    void startCamera();
    return () => stopCamera();
  }, []);

  useEffect(() => {
    if (status !== 'active') return;
    let rafId = 0;
    let lastTick = 0;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;

    const tick = async (ts: number) => {
      rafId = requestAnimationFrame(tick);
      if (ts - lastTick < 250 || busyRef.current || scannedRef.current) return;
      lastTick = ts;

      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

      try {
        let value = '';
        if (detector) {
          const codes = await detector.detect(video);
          value = codes[0]?.rawValue?.trim() ?? '';
        } else if (window.jsQR && ctx) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          value = window.jsQR(img.data, img.width, img.height)?.data?.trim() ?? '';
        }

        if (value) {
          scannedRef.current = true;
          onScannedRef.current(value);
          setTimeout(() => {
            scannedRef.current = false;
          }, 2000);
        }
      } catch {
        // Ignore single-frame decode errors
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [status]);

  const submitManual = () => {
    const raw = manual.trim();
    if (!raw) return;
    const normalized = /^\d+$/.test(raw)
      ? `klangtree://tree/${raw}`
      : /^KCTG-\d+$/i.test(raw)
        ? `treesguardian://trees/${raw.toUpperCase()}`
        : raw;
    onScanned(normalized);
  };

  return (
    <View style={s.root}>
      {React.createElement('video', {
        ref: videoRef,
        muted: true,
        playsInline: true,
        autoPlay: true,
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: status === 'error' ? 'none' : 'block',
        },
      })}

      <View pointerEvents="none" style={s.dimOverlay} />

      {/* Top Glass Header */}
      <View style={s.topBar}>
        {onBack && (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={s.backBtn}>
            <Icon name="back" size={18} color={T.white} />
          </Pressable>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.topTitle}>Scan Tree QR Code</Text>
          <Text style={s.topSub}>Align QR tag inside the frame</Text>
        </View>
      </View>

      {/* Center Reticle / Status */}
      <View style={s.centerArea} pointerEvents={status === 'error' ? 'auto' : 'none'}>
        {status === 'active' && (
          <View style={s.reticle}>
            <Animated.View style={[s.scanLineWrap, { transform: [{ translateY: scanY }] }]}>
              <GradientBox variant="cta" style={s.scanLine} />
            </Animated.View>
          </View>
        )}
        {status === 'starting' && (
          <View style={s.statusCard}>
            <ActivityIndicator color={T.ctaEnd} />
            <Text style={s.topSub}>Starting camera…</Text>
          </View>
        )}
        {status === 'error' && (
          <View style={s.statusCard}>
            <Icon name="camera" size={24} color={T.white} />
            <Text style={s.errText}>{errorMsg}</Text>
            <GButton label="Retry Camera" onPress={() => void startCamera()} style={{ width: '100%' }} />
          </View>
        )}
      </View>

      {/* Floating Bottom White Sheet (only show scanning state when camera is active) */}
      {status !== 'starting' && (
        <View style={[s.sheetOuter, { paddingBottom: Math.max(20, bottomInset + 14) }]}>
          <View style={[s.sheet, dockShadow]}>
            {status === 'active' ? (
              <>
                <Text style={s.sheetTitle}>{busy ? 'Opening tree record…' : 'Scanning for KCTG tree tags…'}</Text>
                <Text style={s.sheetSub}>Point camera at a QR tag, or enter a tree code manually below.</Text>
              </>
            ) : (
              <>
                <Text style={s.sheetTitle}>Enter tree code manually</Text>
                <Text style={s.sheetSub}>Camera permission is not enabled. Type a tree ID below to open its record.</Text>
              </>
            )}
            <View style={s.manualRow}>
              <TextInput
                style={s.input}
                value={manual}
                onChangeText={setManual}
                placeholder="e.g. KCTG-004"
                placeholderTextColor={T.muted}
                autoCapitalize="characters"
              />
              <GButton label="Open" disabled={busy || !manual.trim()} onPress={submitManual} />
            </View>
            {onBack && <GButton label="Back to Trees" variant="sage" onPress={onBack} />}
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.ink, position: 'relative' },
  dimOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18, 38, 30, 0.32)' },
  topBar: {
    position: 'absolute',
    top: 14,
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    zIndex: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { color: T.white, fontSize: 18, fontWeight: '700' },
  topSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12 },
  centerArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 170,
  },
  reticle: {
    width: 248,
    height: 248,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: T.ctaEnd,
    backgroundColor: 'rgba(255,255,255,0.05)',
    padding: 22,
    overflow: 'hidden',
  },
  scanLineWrap: { width: '100%', height: 3, borderRadius: 999, overflow: 'hidden' },
  scanLine: { width: '100%', height: 3, borderRadius: 999 },
  statusCard: {
    width: '100%',
    maxWidth: 310,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 22,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  errText: { color: T.white, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  sheetOuter: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 0,
    zIndex: 10,
  },
  sheet: {
    backgroundColor: T.white,
    borderRadius: 24,
    padding: 18,
    gap: 10,
  },
  sheetTitle: { color: T.ink, fontSize: 15, fontWeight: '700' },
  sheetSub: { color: T.muted, fontSize: 12, lineHeight: 17 },
  manualRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    borderColor: T.border,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: T.ink,
    backgroundColor: T.canvas,
    minHeight: 46,
    fontSize: 14,
  },
});
