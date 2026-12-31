import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';

const isNative = Platform.OS !== 'web';

export type LockStatus = 'locked' | 'unlocked' | 'error';

export interface LockStatusBadgeProps {
  status: LockStatus;
  isNight: boolean;
  onUnlockComplete?: () => void;
}

export function LockStatusBadge({
  status,
  isNight,
  onUnlockComplete,
}: LockStatusBadgeProps) {
  const [shakeTranslateX] = useState(() => new Animated.Value(0));
  const [unlockBadgeScale] = useState(() => new Animated.Value(1));
  const [burstScale] = useState(() => new Animated.Value(0.9));
  const [burstOpacity] = useState(() => new Animated.Value(0));

  const onUnlockCompleteRef = useRef(onUnlockComplete);

  useEffect(() => {
    onUnlockCompleteRef.current = onUnlockComplete;
  }, [onUnlockComplete]);

  useEffect(() => {
    if (status !== 'error') {
      return;
    }

    const shakeAnimation = Animated.sequence([
      Animated.timing(shakeTranslateX, { toValue: -6, duration: 35, useNativeDriver: isNative }),
      Animated.timing(shakeTranslateX, { toValue: 6, duration: 40, useNativeDriver: isNative }),
      Animated.timing(shakeTranslateX, { toValue: -4, duration: 40, useNativeDriver: isNative }),
      Animated.timing(shakeTranslateX, { toValue: 4, duration: 40, useNativeDriver: isNative }),
      Animated.timing(shakeTranslateX, { toValue: -2, duration: 35, useNativeDriver: isNative }),
      Animated.timing(shakeTranslateX, { toValue: 2, duration: 35, useNativeDriver: isNative }),
      Animated.timing(shakeTranslateX, { toValue: 0, duration: 30, useNativeDriver: isNative }),
    ]);

    shakeAnimation.start();
    return () => {
      shakeAnimation.stop();
    };
  }, [status, shakeTranslateX]);

  useEffect(() => {
    if (status !== 'unlocked') {
      return;
    }

    unlockBadgeScale.setValue(1);
    burstScale.setValue(0.9);
    burstOpacity.setValue(0);

    const unlockAnimation = Animated.parallel([
      Animated.sequence([
        Animated.timing(unlockBadgeScale, {
          toValue: 1.16,
          duration: 180,
          easing: Easing.out(Easing.back(1.5)),
          useNativeDriver: isNative,
        }),
        Animated.timing(unlockBadgeScale, {
          toValue: 1.0,
          duration: 150,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: isNative,
        }),
      ]),
      Animated.sequence([
        Animated.timing(burstOpacity, { toValue: 0.75, duration: 60, useNativeDriver: isNative }),
        Animated.parallel([
          Animated.timing(burstScale, {
            toValue: 1.45,
            duration: 320,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: isNative,
          }),
          Animated.timing(burstOpacity, {
            toValue: 0,
            duration: 320,
            easing: Easing.out(Easing.quad),
            useNativeDriver: isNative,
          }),
        ]),
      ]),
    ]);

    unlockAnimation.start(({ finished }) => {
      if (finished) {
        onUnlockCompleteRef.current?.();
      }
    });

    return () => {
      unlockAnimation.stop();
    };
  }, [status, unlockBadgeScale, burstScale, burstOpacity]);

  const isError = status === 'error';
  const isUnlocked = status === 'unlocked';

  const badgeBgColor = isUnlocked
    ? '#EAF7EE'
    : isError
      ? '#FDE8EB'
      : isNight
        ? Colors.primaryLight
        : Colors.light.surface;

  const badgeIconColor = isUnlocked
    ? Colors.income
    : isError
      ? '#C62828'
      : Colors.primaryStrong;

  const auraColor = isUnlocked
    ? 'rgba(40, 116, 91, 0.28)'
    : isError
      ? 'rgba(198, 40, 40, 0.32)'
      : isNight
        ? 'rgba(204, 204, 255, 0.22)'
        : 'rgba(255, 255, 255, 0.35)';

  return (
    <Animated.View
      style={[
        styles.bottomRightBadgeWrapper,
        {
          transform: [
            { translateX: shakeTranslateX },
            { scale: unlockBadgeScale },
          ],
        },
      ]}
    >
      <Animated.View
        style={[
          styles.burstRing,
          {
            backgroundColor: auraColor,
            transform: [{ scale: burstScale }],
            opacity: burstOpacity,
          },
        ]}
      />

      <View
        style={[
          styles.badgeAura,
          {
            backgroundColor: auraColor,
          },
        ]}
      />

      <View
        style={[
          styles.securityBadge,
          {
            backgroundColor: badgeBgColor,
            borderColor: isUnlocked
              ? 'rgba(40, 116, 91, 0.5)'
              : isError
                ? 'rgba(198, 40, 40, 0.5)'
                : 'rgba(255, 255, 255, 0.45)',
          },
        ]}
      >
        <MaterialIcons
          name={isUnlocked ? 'lock-open' : 'lock-outline'}
          size={24}
          color={badgeIconColor}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bottomRightBadgeWrapper: {
    position: 'absolute',
    right: 18,
    bottom: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  burstRing: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  badgeAura: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  securityBadge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    ...Platform.select({
      web: { boxShadow: '0 3px 10px rgba(0, 0, 0, 0.16)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
      },
    }),
  },
});
