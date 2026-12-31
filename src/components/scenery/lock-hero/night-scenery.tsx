import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export interface NightSceneryProps {
  width: number;
  height: number;
  isActive: boolean;
}

const HOUSE_LEFT = 46;
const HOUSE_BOTTOM = 28;

export function NightScenery({ width, height, isActive }: NightSceneryProps) {
  const [starTwinkleFast] = useState(() => new Animated.Value(0.3));
  const [starTwinkleSlow] = useState(() => new Animated.Value(0.9));
  const [meteorStreak] = useState(() => new Animated.Value(0));
  const [windowLightPulse] = useState(() => new Animated.Value(0.8));

  useEffect(() => {
    if (!isActive) {
      return;
    }

    let isCancelled = false;
    let meteorComposite: Animated.CompositeAnimation | null = null;

    const starFastAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(starTwinkleFast, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        }),
        Animated.timing(starTwinkleFast, {
          toValue: 0.2,
          duration: 1200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        }),
      ])
    );

    const starSlowAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(starTwinkleSlow, {
          toValue: 0.15,
          duration: 1700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        }),
        Animated.timing(starTwinkleSlow, {
          toValue: 1,
          duration: 1700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        }),
      ])
    );

    const runMeteor = () => {
      if (isCancelled) return;
      meteorStreak.setValue(0);
      meteorComposite = Animated.sequence([
        Animated.delay(1800),
        Animated.timing(meteorStreak, {
          toValue: 1,
          duration: 1500,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        }),
        Animated.delay(4200),
      ]);
      meteorComposite.start(({ finished }) => {
        if (finished && !isCancelled) {
          runMeteor();
        }
      });
    };

    const windowAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(windowLightPulse, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        }),
        Animated.timing(windowLightPulse, {
          toValue: 0.7,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        }),
      ])
    );

    starFastAnimation.start();
    starSlowAnimation.start();
    windowAnimation.start();
    runMeteor();

    return () => {
      isCancelled = true;
      meteorComposite?.stop();
      starFastAnimation.stop();
      starSlowAnimation.stop();
      windowAnimation.stop();
    };
  }, [isActive, starTwinkleFast, starTwinkleSlow, meteorStreak, windowLightPulse]);

  const meteorStartX = -30;
  const meteorEndX = Math.min(220, width * 0.65);
  const meteorDistanceX = meteorEndX - meteorStartX;
  const meteorStartY = 14;
  const meteorEndY = meteorStartY + meteorDistanceX * 0.364;

  const meteorTranslateX = meteorStreak.interpolate({
    inputRange: [0, 1],
    outputRange: [meteorStartX, meteorEndX],
  });
  const meteorTranslateY = meteorStreak.interpolate({
    inputRange: [0, 1],
    outputRange: [meteorStartY, meteorEndY],
  });
  const meteorOpacity = meteorStreak.interpolate({
    inputRange: [0, 0.15, 0.75, 1],
    outputRange: [0, 1, 0.9, 0],
  });

  return (
    <>
      <Svg viewBox={`0 0 ${width} ${height}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="lockSkyGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#111224" />
            <Stop offset="50%" stopColor="#1F2044" />
            <Stop offset="100%" stopColor="#323363" />
          </LinearGradient>
          <LinearGradient id="lockHillBack" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#222340" />
            <Stop offset="100%" stopColor="#18192E" />
          </LinearGradient>
          <LinearGradient id="lockHillFront" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#1C1D33" />
            <Stop offset="100%" stopColor="#131424" />
          </LinearGradient>
        </Defs>

        <Rect x="0" y="0" width={width} height={height} fill="url(#lockSkyGradient)" />

        <Path
          d={`M${width - 51},24 A 14 14 0 1 0 ${width - 42},46 A 11 11 0 1 1 ${width - 51},24 Z`}
          fill="#FFF9E6"
        />
        <Path
          d={`M0,${height * 0.72} Q${width * 0.25},${height * 0.48} ${width * 0.5},${height * 0.65} T${width},${height * 0.6} L${width},${height} L0,${height} Z`}
          fill="url(#lockHillBack)"
          opacity={0.85}
        />
        <Path
          d={`M0,${height * 0.82} Q${width * 0.35},${height * 0.68} ${width * 0.65},${height * 0.8} T${width},${height * 0.74} L${width},${height} L0,${height} Z`}
          fill="url(#lockHillFront)"
        />
        <Rect
          x={HOUSE_LEFT}
          y={height - HOUSE_BOTTOM - 20}
          width="28"
          height="20"
          fill="#2A2B45"
          rx="2"
        />
        <Path
          d={`M${HOUSE_LEFT - 4},${height - HOUSE_BOTTOM - 20} L${HOUSE_LEFT + 14},${height - HOUSE_BOTTOM - 35} L${HOUSE_LEFT + 32},${height - HOUSE_BOTTOM - 20} Z`}
          fill="#3D3B5C"
        />
        <Rect
          x={HOUSE_LEFT + 20}
          y={height - HOUSE_BOTTOM - 31}
          width="4"
          height="10"
          fill="#33314D"
          rx="1"
        />
        <Rect
          x={HOUSE_LEFT + 38}
          y={height - HOUSE_BOTTOM - 16}
          width="2"
          height="16"
          fill="#4B4B6E"
        />
        <Circle
          cx={HOUSE_LEFT + 39}
          cy={height - HOUSE_BOTTOM - 16}
          r="3.5"
          fill="#FFEAA7"
          opacity={0.9}
        />
      </Svg>

      <Animated.View style={[styles.absoluteFillStyle, { opacity: starTwinkleFast }]}>
        <View style={[styles.starDot, { top: 22, left: Math.max(30, width * 0.1) }]} />
        <View style={[styles.starDot, { top: 58, left: Math.max(70, width * 0.22) }]} />
        <View style={[styles.starDot, { top: 32, left: width * 0.48 }]} />
        <View style={[styles.starDot, { top: 68, left: width * 0.65 }]} />
        <View style={[styles.starDot, { top: 38, right: 85 }]} />
      </Animated.View>

      <Animated.View style={[styles.absoluteFillStyle, { opacity: starTwinkleSlow }]}>
        <View style={[styles.starDot, { top: 42, left: width * 0.32 }]} />
        <View style={[styles.starDot, { top: 18, left: width * 0.62 }]} />
        <View style={[styles.starDot, { top: 52, right: 120 }]} />
        <View style={[styles.starDot, { top: 80, left: width * 0.4 }]} />
      </Animated.View>

      <Animated.View
        style={[
          styles.meteorBox,
          {
            transform: [
              { translateX: meteorTranslateX },
              { translateY: meteorTranslateY },
              { rotate: '20deg' },
            ],
            opacity: meteorOpacity,
          },
        ]}
      >
        <Svg width="56" height="12" viewBox="0 0 56 12">
          <Defs>
            <LinearGradient id="meteorTailGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <Stop offset="65%" stopColor="#FFFFFF" stopOpacity="0.35" />
              <Stop offset="90%" stopColor="#FFFFFF" stopOpacity="0.8" />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Path d="M0,6 L48,4.5 L48,7.5 Z" fill="url(#meteorTailGrad)" />
          <Circle cx="48" cy="6" r="4.5" fill="#FFFFFF" opacity={0.35} />
          <Circle cx="48" cy="6" r="2.2" fill="#FFFFFF" />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[
          styles.cottageWindow,
          {
            left: HOUSE_LEFT + 10,
            bottom: HOUSE_BOTTOM + 7,
            backgroundColor: '#FFD166',
            opacity: windowLightPulse,
          },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  absoluteFillStyle: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  starDot: {
    position: 'absolute',
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#FFFFFF',
    ...Platform.select({
      web: { boxShadow: '0 0 4px rgba(255, 255, 255, 0.9)' },
      default: {
        shadowColor: '#FFFFFF',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.9,
        shadowRadius: 2,
      },
    }),
  },
  meteorBox: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  cottageWindow: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 1.5,
    ...Platform.select({
      web: { boxShadow: '0 0 6px rgba(255, 209, 102, 0.9)' },
      default: {
        shadowColor: '#FFD369',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.9,
        shadowRadius: 4,
      },
    }),
  },
});
