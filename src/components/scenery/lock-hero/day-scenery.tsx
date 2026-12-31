import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

export interface DaySceneryProps {
  width: number;
  height: number;
  isActive: boolean;
}

const DAY_MOUNTAIN_COLOR = '#9EA7E5';
const DAY_MID_HILL = '#8FA4D4';
const DAY_FRONT_HILL = '#7991CA';

export function DayScenery({ width, height, isActive }: DaySceneryProps) {
  const [windowLightPulse] = useState(() => new Animated.Value(0.8));
  const [cloudDrift] = useState(() => new Animated.Value(0));
  const [windmillRotation] = useState(() => new Animated.Value(0));
  const [petalMotion] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const cloudAnimation = Animated.loop(
      Animated.timing(cloudDrift, {
        toValue: 1,
        duration: 38000,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
        isInteraction: false,
      })
    );

    const windmillAnimation = Animated.loop(
      Animated.timing(windmillRotation, {
        toValue: 1,
        duration: 9000,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
        isInteraction: false,
      })
    );

    const petalAnimation = Animated.loop(
      Animated.timing(petalMotion, {
        toValue: 1,
        duration: 4500,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
        isInteraction: false,
      })
    );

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

    cloudAnimation.start();
    windmillAnimation.start();
    petalAnimation.start();
    windowAnimation.start();

    return () => {
      cloudAnimation.stop();
      windmillAnimation.stop();
      petalAnimation.stop();
      windowAnimation.stop();
    };
  }, [isActive, cloudDrift, windmillRotation, petalMotion, windowLightPulse]);

  const cloudTranslateX = cloudDrift.interpolate({
    inputRange: [0, 1],
    outputRange: [-60, width + 40],
  });

  const windmillSpin = windmillRotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const petalTranslateX = petalMotion.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, width * 0.18, width * 0.24, width * 0.43, width * 0.55],
  });
  const petalTranslateY = petalMotion.interpolate({
    inputRange: [0, 1],
    outputRange: [-24, height + 24],
  });
  const petalRotation = petalMotion.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '240deg'],
  });

  const windmillTowerX = Math.max(180, width - 85);
  const windmillBaseY = height - 42;
  const windmillTopY = windmillBaseY - 40;

  return (
    <>
      <Svg viewBox={`0 0 ${width} ${height}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="lockSkyGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#9EB5FF" />
            <Stop offset="55%" stopColor="#C7CAFC" />
            <Stop offset="100%" stopColor="#FFE8D6" />
          </LinearGradient>

          <RadialGradient
            id="lockSunHalo"
            cx="50%"
            cy="50%"
            rx="50%"
            ry="50%"
            fx="50%"
            fy="50%"
          >
            <Stop offset="0%" stopColor="#FFFEE8" stopOpacity="0.85" />
            <Stop offset="45%" stopColor="#FFF5CC" stopOpacity="0.4" />
            <Stop offset="80%" stopColor="#FFEAA8" stopOpacity="0.1" />
            <Stop offset="100%" stopColor="#FFEAA8" stopOpacity="0" />
          </RadialGradient>

          <LinearGradient id="lockSunbeam" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF8DC" stopOpacity="0.25" />
            <Stop offset="35%" stopColor="#FFF2CC" stopOpacity="0.10" />
            <Stop offset="70%" stopColor="#FFEBB0" stopOpacity="0.03" />
            <Stop offset="100%" stopColor="#FFEBB0" stopOpacity="0" />
          </LinearGradient>

          <LinearGradient id="lockMountainGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={DAY_MOUNTAIN_COLOR} />
            <Stop offset="100%" stopColor={DAY_MID_HILL} />
          </LinearGradient>
        </Defs>

        <Rect x="0" y="0" width={width} height={height} fill="url(#lockSkyGradient)" />

        <Path
          d={`M0,0 L${width * 0.28},0 L${width * 0.58},${height} L0,${height} Z`}
          fill="url(#lockSunbeam)"
          opacity={0.45}
        />
        <Path
          d={`M${width * 0.12},0 L${width * 0.38},0 L${width * 0.76},${height} L${width * 0.32},${height} Z`}
          fill="url(#lockSunbeam)"
          opacity={0.22}
        />
        <Path
          d={`M0,${height * 0.72} Q${width * 0.2},${height * 0.42} ${width * 0.42},${height * 0.58} T${width * 0.82},${height * 0.52} Q${width * 0.92},${height * 0.55} ${width},${height * 0.64} L${width},${height} L0,${height} Z`}
          fill="url(#lockMountainGrad)"
          opacity={0.7}
        />
        <Path
          d={`M0,${height * 0.8} Q${width * 0.3},${height * 0.62} ${width * 0.6},${height * 0.75} T${width},${height * 0.7} L${width},${height} L0,${height} Z`}
          fill={DAY_MID_HILL}
        />
        <Path
          d={`M${windmillTowerX - 9},${windmillBaseY} L${windmillTowerX - 5},${windmillTopY} L${windmillTowerX + 5},${windmillTopY} L${windmillTowerX + 9},${windmillBaseY} Z`}
          fill="#F5F5FC"
        />
        <Path
          d={`M${windmillTowerX - 7},${windmillTopY} Q${windmillTowerX},${windmillTopY - 10} ${windmillTowerX + 7},${windmillTopY} Z`}
          fill="#6A68A5"
        />
        <Rect
          x={windmillTowerX - 2}
          y={windmillBaseY - 12}
          width="4"
          height="8"
          fill="#454580"
          rx="1"
        />
        <Path
          d={`M0,${height * 0.9} Q${width * 0.35},${height * 0.78} ${width * 0.7},${height * 0.88} T${width},${height * 0.84} L${width},${height} L0,${height} Z`}
          fill={DAY_FRONT_HILL}
        />
        <Rect x="48" y={height - 40} width="26" height="18" fill="#FFFFFF" rx="2" />
        <Path d={`M45,${height - 40} L61,${height - 55} L77,${height - 40} Z`} fill="#7873B8" />
        <Rect x="58" y={height - 35} width="6" height="6" fill="#FFEAA7" rx="1" />
        <Circle cx="45" cy="38" r="28" fill="url(#lockSunHalo)" />
        <Circle cx="45" cy="38" r="14" fill="#FFFFF0" opacity={0.92} />
      </Svg>

      <Animated.View
        style={[
          styles.dayCloud,
          {
            top: 20,
            transform: [{ translateX: cloudTranslateX }],
          },
        ]}
      >
        <Svg width="90" height="32" viewBox="0 0 90 32">
          <Path
            d="M10,24 Q18,24 24,18 Q32,8 48,12 Q60,6 72,14 Q82,14 85,20 Q88,24 76,24 Z"
            fill="rgba(255, 255, 255, 0.85)"
          />
        </Svg>
      </Animated.View>

      <View
        style={[
          styles.windmillAxis,
          {
            left: windmillTowerX - 28,
            top: windmillTopY - 28,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.bladesGroup,
            { transform: [{ rotate: windmillSpin }] },
          ]}
        >
          <Svg width="56" height="56" viewBox="0 0 56 56">
            <G transform="translate(28, 28)">
              <Circle cx="0" cy="0" r="2.5" fill="#454580" />
              <Path d="M-1.5,0 L-3,-22 L3,-22 L1.5,0 Z" fill="#FFFFFF" opacity={0.92} />
              <Path d="M-1.5,0 L-3,22 L3,22 L1.5,0 Z" fill="#FFFFFF" opacity={0.92} />
              <Path d="M0,-1.5 L-22,-3 L-22,3 L0,1.5 Z" fill="#FFFFFF" opacity={0.92} />
              <Path d="M0,-1.5 L22,-3 L22,3 L0,1.5 Z" fill="#FFFFFF" opacity={0.92} />
            </G>
          </Svg>
        </Animated.View>
      </View>

      <Animated.View
        style={[
          styles.petalWrapper,
          {
            top: 0,
            transform: [
              { translateX: petalTranslateX },
              { translateY: petalTranslateY },
              { rotate: petalRotation },
            ],
          },
        ]}
      >
        <View style={styles.petalGraphic} />
      </Animated.View>

      <Animated.View
        style={[
          styles.cottageWindow,
          {
            left: 68,
            bottom: 13,
            backgroundColor: '#FFEAA7',
            opacity: windowLightPulse,
          },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  dayCloud: {
    position: 'absolute',
    left: 0,
  },
  windmillAxis: {
    position: 'absolute',
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bladesGroup: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    transformOrigin: 'center',
  },
  petalWrapper: {
    position: 'absolute',
    left: 30,
  },
  petalGraphic: {
    width: 6,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FFD4E2',
    opacity: 0.85,
    transform: [{ rotate: '45deg' }],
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
