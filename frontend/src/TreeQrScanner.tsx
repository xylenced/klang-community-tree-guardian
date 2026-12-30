import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { GButton, GradientBox, Icon, T, USE_NATIVE, dockShadow } from './theme';

type Props = {
  busy: boolean;
  onScanned: (data: string) => void;
  onBack?: () => void;
  bottomInset?: number;
};

export default function TreeQrScanner({ busy, onScanned, onBack, bottomInset = 0 }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const scanY = useRef(new Animated.Value(0)).current;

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

  return (
    <View style={s.root}>
      {permission?.granted ? (
        <>
          <CameraView
            style={StyleSheet.absoluteFill}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={busy ? undefined : ({ data }) => onScanned(data)}
          />
          <View pointerEvents="none" style={s.dimOverlay} />
        </>
      ) : (
        <View style={s.permWrap}>
          <View style={[s.permCard, dockShadow]}>
            <View style={s.permIcon}>
              <Icon name="camera" size={26} color={T.emeraldDark} />
            </View>
            <Text style={s.permTitle}>Camera Access Needed</Text>
            <Text style={s.permSub}>Allow camera permission to scan KCTG tree QR plaques directly in the park.</Text>
            <GButton label="Allow Camera Access" onPress={() => void requestPermission()} style={{ width: '100%' }} />
            {onBack && <GButton label="Back to Trees" variant="sage" onPress={onBack} style={{ width: '100%' }} />}
          </View>
        </View>
      )}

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

      {/* Center Reticle + Animated Scan Line */}
      {permission?.granted && (
        <View pointerEvents="none" style={s.centerArea}>
          <View style={s.reticle}>
            <Animated.View style={[s.scanLineWrap, { transform: [{ translateY: scanY }] }]}>
              <GradientBox variant="cta" style={s.scanLine} />
            </Animated.View>
          </View>
        </View>
      )}

      {/* Floating Bottom White Tip Card (only shown once camera permission is granted) */}
      {permission?.granted && (
        <View style={[s.sheetOuter, { paddingBottom: Math.max(20, bottomInset + 14) }]}>
          <View style={[s.sheet, dockShadow]}>
            <Text style={s.sheetTitle}>{busy ? 'Opening tree record…' : 'Scanning for KCTG tree tags…'}</Text>
            <Text style={s.sheetSub}>
              Once detected, the tree’s full record, map pin and observations will open automatically.
            </Text>
            {onBack && <GButton label="Back to Trees" variant="sage" onPress={onBack} />}
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.ink, position: 'relative' },
  dimOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18, 38, 30, 0.28)' },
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
    paddingBottom: 120,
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
    padding: 20,
    gap: 10,
  },
  sheetTitle: { color: T.ink, fontSize: 15, fontWeight: '700' },
  sheetSub: { color: T.muted, fontSize: 12, lineHeight: 18 },
  permWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  permCard: {
    width: '100%',
    maxWidth: 330,
    backgroundColor: T.white,
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  permIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: T.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permTitle: { color: T.ink, fontSize: 19, fontWeight: '700', textAlign: 'center' },
  permSub: { color: T.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
