import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { GradientBox, Icon, T, USE_NATIVE, cardShadow } from './theme';

export default function ScanCard({ onScan, subtitle = 'Open any tree record instantly' }: { onScan: () => void; subtitle?: string }) {
  const scale = useRef(new Animated.Value(1)).current;
  const pressIn = () => Animated.spring(scale, { toValue: 0.97, tension: 180, friction: 12, useNativeDriver: USE_NATIVE }).start();
  const pressOut = () => Animated.spring(scale, { toValue: 1, tension: 140, friction: 10, useNativeDriver: USE_NATIVE }).start();

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scan tree QR code to view tree details"
        onPress={onScan}
        onPressIn={pressIn}
        onPressOut={pressOut}
        style={[s.wrap, cardShadow]}>
        <GradientBox variant="cta" style={s.card}>
          <View style={s.iconWrap}>
            <Icon name="qr" size={24} color={T.white} />
          </View>
          <View style={s.textWrap}>
            <Text style={s.title}>Scan Tree QR Code</Text>
            <Text style={s.sub}>{subtitle}</Text>
          </View>
          <Icon name="chevronRight" size={20} color={T.white} />
        </GradientBox>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: {
    borderRadius: 22,
    backgroundColor: T.ctaEnd,
  },
  card: {
    borderRadius: 22,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 3,
  },
  title: {
    color: T.white,
    fontSize: 16,
    fontWeight: '700',
  },
  sub: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    lineHeight: 17,
  },
});
