import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';

type Props = {
  busy: boolean;
  onScanned: (data: string) => void;
};

export default function TreeQrScanner({ busy, onScanned }: Props) {
  const [permission, requestPermission] = useCameraPermissions();

  if (permission?.granted) {
    return (
      <CameraView
        style={styles.camera}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={busy ? undefined : ({ data }) => onScanned(data)}
      />
    );
  }

  return (
    <Pressable accessibilityRole="button" style={styles.button} onPress={() => void requestPermission()}>
      <Text style={styles.buttonText}>Allow camera access</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  camera: { height: 320, borderRadius: 16, overflow: 'hidden' },
  button: { backgroundColor: '#22583F', borderRadius: 15, paddingVertical: 16, paddingHorizontal: 12 },
  buttonText: { color: 'white', textAlign: 'center', fontSize: 14, fontWeight: '600' },
});
