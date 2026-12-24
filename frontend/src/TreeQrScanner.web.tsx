import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

type Props = {
  busy: boolean;
  onScanned: (data: string) => void;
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

export default function TreeQrScanner({ busy, onScanned }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scannedRef = useRef(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const onScannedRef = useRef(onScanned);
  onScannedRef.current = onScanned;

  const [status, setStatus] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState('');
  const [manual, setManual] = useState('');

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
    <View style={styles.wrap}>
      <View style={styles.cameraBox}>
        {React.createElement('video', {
          ref: videoRef,
          muted: true,
          playsInline: true,
          autoPlay: true,
          style: {
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: status === 'error' ? 'none' : 'block',
          },
        })}
        {status === 'starting' && (
          <View style={styles.overlay}>
            <ActivityIndicator color="#22583F" />
            <Text style={styles.note}>Starting camera…</Text>
          </View>
        )}
        {status === 'error' && (
          <View style={styles.overlay}>
            <Text style={styles.errorText}>{errorMsg}</Text>
            <Pressable accessibilityRole="button" style={styles.button} onPress={() => void startCamera()}>
              <Text style={styles.buttonText}>Retry camera</Text>
            </Pressable>
          </View>
        )}
      </View>
      <Text style={styles.note}>Point your camera at a tree QR code, or enter a tree ID below.</Text>
      <View style={styles.manualRow}>
        <TextInput
          style={styles.input}
          value={manual}
          onChangeText={setManual}
          placeholder="e.g. KCTG-004 or QR payload"
          placeholderTextColor="#718077"
          autoCapitalize="characters"
        />
        <Pressable accessibilityRole="button" disabled={busy || !manual.trim()} style={[styles.button, (busy || !manual.trim()) && { opacity: 0.5 }]} onPress={submitManual}>
          <Text style={styles.buttonText}>Open</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  cameraBox: { height: 320, width: '100%', borderRadius: 16, overflow: 'hidden', backgroundColor: '#17392E', position: 'relative' },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: 16, gap: 12, backgroundColor: '#E2EDDA' },
  note: { fontSize: 12, lineHeight: 18, color: '#617568' },
  errorText: { fontSize: 13, lineHeight: 20, color: '#A12D26', textAlign: 'center' },
  manualRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: { flex: 1, borderColor: '#9B9C9A', borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12, color: '#17392E', backgroundColor: 'white', minHeight: 48 },
  button: { backgroundColor: '#22583F', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18 },
  buttonText: { color: 'white', textAlign: 'center', fontSize: 14, fontWeight: '600' },
});
