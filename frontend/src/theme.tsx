import React, { useEffect, useId, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Polygon, Polyline, Rect, Stop } from 'react-native-svg';

export const USE_NATIVE = Platform.OS !== 'web';

export const T = {
  canvas: '#F6F7F3',
  white: '#FFFFFF',
  heroStart: '#62B894',
  heroEnd: '#2C875F',
  heroDeep: '#143D2B',
  ctaStart: '#62B894',
  ctaEnd: '#00C16C',
  emeraldDark: '#1B4332',
  emeraldMid: '#2C875F',
  sage: '#EAF2EC',
  sageBorder: '#CEE0D2',
  ink: '#12261E',
  muted: '#5B6E64',
  border: '#E6ECE6',
  amberBg: '#FDF3E7',
  amberInk: '#B8692A',
  redFg: '#B42318',
  redBg: '#FEF2F2',
  redBorder: '#FECACA',
};

export const cardShadow: ViewStyle = Platform.select({
  web: { boxShadow: '0px 6px 18px rgba(18, 38, 30, 0.06)' } as unknown as ViewStyle,
  ios: { shadowColor: '#12261E', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.06, shadowRadius: 14 },
  default: { elevation: 2 },
}) as ViewStyle;

export const dockShadow: ViewStyle = Platform.select({
  web: { boxShadow: '0px 8px 24px rgba(18, 38, 30, 0.10)' } as unknown as ViewStyle,
  ios: { shadowColor: '#12261E', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.1, shadowRadius: 18 },
  default: { elevation: 6 },
}) as ViewStyle;

export function LogoEmblem({
  size = 40,
  strokeColor = T.white,
  fillColor = T.white,
  veinColor = T.heroEnd,
  opacity = 1,
}: {
  size?: number;
  strokeColor?: string;
  fillColor?: string;
  veinColor?: string;
  opacity?: number;
}) {
  return (
    <View style={{ opacity }} pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <Path
          d="M60 10C34.6 10 16 28.2 16 52.6C16 79.8 46.8 102.4 56.6 109.2C58.6 110.6 61.4 110.6 63.4 109.2C73.2 102.4 104 79.8 104 52.6C104 28.2 85.4 10 60 10Z"
          stroke={strokeColor}
          strokeWidth="5.5"
          strokeLinejoin="round"
        />
        <Path
          d="M60 27C44.5 27 33 37.8 33 50.8C33 58.6 38.4 64.6 46 66.4C49.8 67.3 53.5 66.6 56.5 65.2V83.5C56.5 85.4 58.1 87 60 87C61.9 87 63.5 85.4 63.5 83.5V65.2C66.5 66.6 70.2 67.3 74 66.4C81.6 64.6 87 58.6 87 50.8C87 37.8 75.5 27 60 27Z"
          fill={fillColor}
        />
        <Path
          d="M60 40V64M60 55L49 46M60 50L71 42"
          stroke={veinColor}
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx="60" cy="34.5" r="3.3" fill={veinColor} />
      </Svg>
    </View>
  );
}

export function BrandLogo({ size = 44 }: { size?: number }) {
  const radius = Math.round(size * 0.28);
  const iconSize = Math.round(size * 0.72);
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: T.white,
          borderWidth: 1,
          borderColor: T.border,
          alignItems: 'center',
          justifyContent: 'center',
        },
        cardShadow,
      ]}>
      <Svg width={iconSize} height={iconSize} viewBox="0 0 120 120" fill="none">
        <Path
          d="M60 10C34.6 10 16 28.2 16 52.6C16 79.8 46.8 102.4 56.6 109.2C58.6 110.6 61.4 110.6 63.4 109.2C73.2 102.4 104 79.8 104 52.6C104 28.2 85.4 10 60 10Z"
          stroke={T.heroEnd}
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <Path
          d="M60 27C44.5 27 33 37.8 33 50.8C33 58.6 38.4 64.6 46 66.4C49.8 67.3 53.5 66.6 56.5 65.2V83.5C56.5 85.4 58.1 87 60 87C61.9 87 63.5 85.4 63.5 83.5V65.2C66.5 66.6 70.2 67.3 74 66.4C81.6 64.6 87 58.6 87 50.8C87 37.8 75.5 27 60 27Z"
          fill={T.heroEnd}
        />
        <Path
          d="M60 40V64M60 55L49 46M60 50L71 42"
          stroke={T.white}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx="60" cy="34.5" r="3.4" fill={T.white} />
      </Svg>
    </View>
  );
}

export function GradientBox({
  variant = 'cta',
  style,
  children,
}: {
  variant?: 'cta' | 'hero' | 'richHero' | 'deepForest';
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gradId = `g_${uid}`;
  const start = variant === 'deepForest' || variant === 'richHero' ? '#185F41' : variant === 'cta' ? T.ctaStart : T.heroStart;
  const end =
    variant === 'richHero'
      ? '#1EBC78'
      : variant === 'deepForest'
        ? '#189B63'
        : variant === 'hero'
          ? T.heroEnd
          : T.ctaEnd;
  const stops = [
    { offset: '0%', color: start },
    { offset: '100%', color: end },
  ];
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View
      onLayout={e => {
        const { width, height } = e.nativeEvent.layout;
        if (Math.abs(width - size.w) > 0.5 || Math.abs(height - size.h) > 0.5) {
          setSize({ w: width, h: height });
        }
      }}
      style={[{ overflow: 'hidden', position: 'relative', backgroundColor: end }, style]}>
      {size.w > 0 && size.h > 0 && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`}>
            <Defs>
              <LinearGradient
                id={gradId}
                x1="0%"
                y1="0%"
                x2={variant === 'cta' ? '100%' : '85%'}
                y2={variant === 'cta' ? '0%' : '100%'}>
                {stops.map(st => (
                  <Stop key={st.offset} offset={st.offset} stopColor={st.color} stopOpacity="1" />
                ))}
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${gradId})`} />
          </Svg>
        </View>
      )}
      {children}
    </View>
  );
}

export function PageFade({
  children,
  style,
  dir = 0,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  dir?: -1 | 0 | 1;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(dir * 36)).current;
  const translateY = useRef(new Animated.Value(dir === 0 ? 12 : 0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE,
      }),
      Animated.timing(translateX, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE,
      }),
    ]).start();
  }, [opacity, translateX, translateY]);

  return <Animated.View style={[{ opacity, transform: [{ translateX }, { translateY }] }, style]}>{children}</Animated.View>;
}

export function SpringModalCard({
  visible,
  style,
  children,
}: {
  visible: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const scale = useRef(new Animated.Value(0.9)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      scale.setValue(0.9);
      opacity.setValue(0);
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, tension: 85, friction: 9, useNativeDriver: USE_NATIVE }),
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: USE_NATIVE }),
      ]).start();
    }
  }, [visible, scale, opacity]);

  return <Animated.View style={[style, { opacity, transform: [{ scale }] }]}>{children}</Animated.View>;
}

export function FloatingNavDock({
  items,
  activeKey,
  bottomInset,
  progress,
  onSelect,
}: {
  items: Array<{ label: string; key: string; icon: IconName }>;
  activeKey: string;
  bottomInset: number;
  progress?: Animated.Value | null;
  onSelect: (key: string) => void;
}) {
  const activeIdx = Math.max(0, items.findIndex(it => it.key === activeKey));
  const [innerWidth, setInnerWidth] = useState(0);
  const tabWidth = items.length > 0 ? innerWidth / items.length : 0;

  const slideX = useRef(new Animated.Value(0)).current;
  const initialized = useRef(false);
  const bounce = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (tabWidth <= 0) return;
    const target = activeIdx * tabWidth;
    if (!initialized.current) {
      initialized.current = true;
      slideX.setValue(target);
      return;
    }
    if (!progress) {
      Animated.spring(slideX, {
        toValue: target,
        tension: 82,
        friction: 11,
        useNativeDriver: USE_NATIVE,
      }).start();
    }
    bounce.setValue(0.9);
    Animated.spring(bounce, {
      toValue: 1,
      tension: 120,
      friction: 8,
      useNativeDriver: USE_NATIVE,
    }).start();
  }, [activeIdx, tabWidth, slideX, bounce, progress]);

  const sliderTranslateX =
    progress && tabWidth > 0
      ? progress.interpolate({
          inputRange: [0, Math.max(1, items.length - 1)],
          outputRange: [0, Math.max(1, items.length - 1) * tabWidth],
          extrapolate: 'clamp',
        })
      : slideX;

  return (
    <View style={[styles.dockOuter, { paddingBottom: Math.max(16, bottomInset + 10) }]} pointerEvents="box-none">
      <View style={[styles.dock, dockShadow]}>
        <View
          style={styles.dockTrack}
          onLayout={e => {
            const w = e.nativeEvent.layout.width;
            if (Math.abs(w - innerWidth) > 0.5) setInnerWidth(w);
          }}>
          {tabWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[styles.dockSliderWrap, { width: tabWidth, transform: [{ translateX: sliderTranslateX }] }]}>
              <GradientBox variant="cta" style={styles.dockSliderPill} />
            </Animated.View>
          )}
          {items.map((item, idx) => {
            const active = idx === activeIdx;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={styles.dockTab}
                onPress={() => onSelect(item.key)}>
                <Animated.View style={[styles.dockTabInner, active && { transform: [{ scale: bounce }] }]}>
                  <Icon name={item.icon} size={16} color={active ? T.white : T.muted} />
                  <Text style={[styles.dockLabel, active && { color: T.white, fontWeight: '700' }]}>{item.label}</Text>
                </Animated.View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export type IconName =
  | 'tree'
  | 'map'
  | 'user'
  | 'qr'
  | 'search'
  | 'plus'
  | 'edit'
  | 'trash'
  | 'camera'
  | 'photo'
  | 'back'
  | 'chevronRight'
  | 'globe'
  | 'external'
  | 'calendar'
  | 'leaf'
  | 'alert'
  | 'bird'
  | 'star'
  | 'help'
  | 'logout'
  | 'locate'
  | 'list'
  | 'info'
  | 'close'
  | 'mail'
  | 'lock';

export function Icon({ name, size = 18, color = T.ink }: { name: IconName; size?: number; color?: string }) {
  const common = { fill: 'none', stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'tree' && (
        <>
          <Path d="M12 22v-7" {...common} />
          <Path d="M7 15h10l-3-6h2l-4-7-4 7h2l-3 6z" {...common} />
        </>
      )}
      {name === 'map' && (
        <>
          <Polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" {...common} />
          <Line x1="9" y1="3" x2="9" y2="18" {...common} />
          <Line x1="15" y1="6" x2="15" y2="21" {...common} />
        </>
      )}
      {name === 'user' && (
        <>
          <Circle cx="12" cy="8" r="4" {...common} />
          <Path d="M4 20c1.8-3.6 5-5 8-5s6.2 1.4 8 5" {...common} />
        </>
      )}
      {name === 'qr' && (
        <>
          <Rect x="3" y="3" width="7" height="7" {...common} />
          <Rect x="14" y="3" width="7" height="7" {...common} />
          <Rect x="3" y="14" width="7" height="7" {...common} />
          <Path d="M14 14h3v3h-3zM20 14v6h-6" {...common} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx="11" cy="11" r="7" {...common} />
          <Line x1="21" y1="21" x2="16.65" y2="16.65" {...common} />
        </>
      )}
      {name === 'plus' && (
        <>
          <Line x1="12" y1="5" x2="12" y2="19" {...common} />
          <Line x1="5" y1="12" x2="19" y2="12" {...common} />
        </>
      )}
      {name === 'edit' && (
        <>
          <Path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" {...common} />
          <Path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" {...common} />
        </>
      )}
      {name === 'trash' && (
        <>
          <Polyline points="3 6 5 6 21 6" {...common} />
          <Path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" {...common} />
          <Line x1="10" y1="11" x2="10" y2="17" {...common} />
          <Line x1="14" y1="11" x2="14" y2="17" {...common} />
          <Path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" {...common} />
        </>
      )}
      {name === 'camera' && (
        <>
          <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" {...common} />
          <Circle cx="12" cy="13" r="4" {...common} />
        </>
      )}
      {name === 'photo' && (
        <>
          <Rect x="3" y="3" width="18" height="18" rx="2" {...common} />
          <Circle cx="8.5" cy="8.5" r="1.5" {...common} />
          <Polyline points="21 15 16 10 5 21" {...common} />
        </>
      )}
      {name === 'back' && <Polyline points="15 18 9 12 15 6" {...common} />}
      {name === 'chevronRight' && <Polyline points="9 18 15 12 9 6" {...common} />}
      {name === 'globe' && (
        <>
          <Circle cx="12" cy="12" r="10" {...common} />
          <Line x1="2" y1="12" x2="22" y2="12" {...common} />
          <Path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" {...common} />
        </>
      )}
      {name === 'external' && (
        <>
          <Path d="M7 17L17 7" {...common} />
          <Path d="M7 7h10v10" {...common} />
        </>
      )}
      {name === 'calendar' && (
        <>
          <Rect x="3" y="4" width="18" height="18" rx="2" {...common} />
          <Line x1="16" y1="2" x2="16" y2="6" {...common} />
          <Line x1="8" y1="2" x2="8" y2="6" {...common} />
          <Line x1="3" y1="10" x2="21" y2="10" {...common} />
        </>
      )}
      {name === 'leaf' && (
        <>
          <Path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z" {...common} />
          <Path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" {...common} />
        </>
      )}
      {name === 'alert' && (
        <>
          <Path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" {...common} />
          <Line x1="12" y1="9" x2="12" y2="13" {...common} />
          <Line x1="12" y1="17" x2="12.01" y2="17" {...common} />
        </>
      )}
      {name === 'bird' && (
        <>
          <Path d="M16 7h.01" {...common} />
          <Path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20" {...common} />
          <Path d="M20 7l2 .5-2 .5" {...common} />
        </>
      )}
      {name === 'star' && (
        <Polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" {...common} />
      )}
      {name === 'help' && (
        <>
          <Circle cx="12" cy="12" r="10" {...common} />
          <Path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" {...common} />
          <Line x1="12" y1="17" x2="12.01" y2="17" {...common} />
        </>
      )}
      {name === 'logout' && (
        <>
          <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" {...common} />
          <Polyline points="16 17 21 12 16 7" {...common} />
          <Line x1="21" y1="12" x2="9" y2="12" {...common} />
        </>
      )}
      {name === 'locate' && (
        <>
          <Circle cx="12" cy="12" r="3" {...common} />
          <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" {...common} />
        </>
      )}
      {name === 'list' && (
        <>
          <Line x1="8" y1="6" x2="21" y2="6" {...common} />
          <Line x1="8" y1="12" x2="21" y2="12" {...common} />
          <Line x1="8" y1="18" x2="21" y2="18" {...common} />
          <Circle cx="4" cy="6" r="1" {...common} />
          <Circle cx="4" cy="12" r="1" {...common} />
          <Circle cx="4" cy="18" r="1" {...common} />
        </>
      )}
      {name === 'info' && (
        <>
          <Circle cx="12" cy="12" r="10" {...common} />
          <Line x1="12" y1="16" x2="12" y2="12" {...common} />
          <Line x1="12" y1="8" x2="12.01" y2="8" {...common} />
        </>
      )}
      {name === 'close' && (
        <>
          <Line x1="18" y1="6" x2="6" y2="18" {...common} />
          <Line x1="6" y1="6" x2="18" y2="18" {...common} />
        </>
      )}
      {name === 'mail' && (
        <>
          <Rect x="2" y="4" width="20" height="16" rx="2" {...common} />
          <Path d="M22 6l-10 7L2 6" {...common} />
        </>
      )}
      {name === 'lock' && (
        <>
          <Rect x="3" y="11" width="18" height="11" rx="2" {...common} />
          <Path d="M7 11V7a5 5 0 0 1 10 0v4" {...common} />
        </>
      )}
    </Svg>
  );
}

export function Pill({
  label,
  tone = 'sage',
}: {
  label: string;
  tone?: 'sage' | 'amber' | 'danger' | 'white';
}) {
  const bg = tone === 'amber' ? T.amberBg : tone === 'danger' ? T.redBg : tone === 'white' ? T.white : T.sage;
  const fg = tone === 'amber' ? T.amberInk : tone === 'danger' ? T.redFg : T.emeraldDark;
  const border = tone === 'danger' ? T.redBorder : tone === 'white' ? T.redBorder : 'transparent';
  return (
    <View style={[styles.pill, { backgroundColor: bg, borderColor: border, borderWidth: border === 'transparent' ? 0 : 1 }]}>
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function GButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'sage' | 'outline' | 'danger' | 'dangerSoft';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const pressIn = () => {
    Animated.spring(scale, { toValue: 0.97, tension: 180, friction: 12, useNativeDriver: USE_NATIVE }).start();
  };
  const pressOut = () => {
    Animated.spring(scale, { toValue: 1, tension: 140, friction: 10, useNativeDriver: USE_NATIVE }).start();
  };

  const fg =
    variant === 'primary' || variant === 'danger'
      ? T.white
      : variant === 'dangerSoft'
        ? T.redFg
        : variant === 'sage'
          ? T.emeraldDark
          : T.ink;

  const inner = (
    <View style={styles.btnInner}>
      {icon && <Icon name={icon} size={16} color={fg} />}
      <Text style={[styles.btnText, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );

  if (variant === 'primary') {
    return (
      <Animated.View style={[{ transform: [{ scale }] }, style]}>
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={onPress}
          onPressIn={pressIn}
          onPressOut={pressOut}
          style={[styles.btnBase, disabled && { opacity: 0.5 }]}>
          <GradientBox variant="cta" style={styles.btnGrad}>
            {inner}
          </GradientBox>
        </Pressable>
      </Animated.View>
    );
  }

  const bg =
    variant === 'danger'
      ? T.redFg
      : variant === 'dangerSoft'
        ? T.redBg
        : variant === 'sage'
          ? T.sage
          : T.white;
  const border =
    variant === 'danger'
      ? T.redFg
      : variant === 'dangerSoft'
        ? T.redBorder
        : variant === 'sage'
          ? T.sageBorder
          : T.border;

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        style={[styles.btnBase, styles.btnSolid, { backgroundColor: bg, borderColor: border }, disabled && { opacity: 0.5 }]}>
        {inner}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  btnBase: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  btnGrad: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  btnSolid: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  btnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  dockOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 6,
  },
  dock: {
    backgroundColor: T.white,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.border,
    padding: 6,
  },
  dockTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  dockSliderWrap: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  dockSliderPill: {
    flex: 1,
    borderRadius: 999,
  },
  dockTab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    zIndex: 1,
  },
  dockTabInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dockLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: T.muted,
  },
});
