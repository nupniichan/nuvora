import { MaterialIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, Platform, StyleProp, ViewStyle } from 'react-native';

import { collapsibleSectionStyles as styles } from './collapsible-section.styles';

const isNative = Platform.OS !== 'web';

export interface CollapsibleSectionProps {
  isOpen: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

export function CollapsibleSection({ isOpen, style, children }: CollapsibleSectionProps) {
  const [rendered, setRendered] = useState(isOpen);
  const [contentHeight, setContentHeight] = useState(0);
  const [heightAnim] = useState(() => new Animated.Value(0));
  const [progressAnim] = useState(() => new Animated.Value(isOpen ? 1 : 0));
  const [translateY] = useState(() =>
    progressAnim.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] })
  );
  const initiallyOpenRef = useRef(isOpen);
  const hasMeasuredInitialRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    if (isOpen) {
      if (contentHeight <= 0) return;

      if (initiallyOpenRef.current && !hasMeasuredInitialRef.current) {
        hasMeasuredInitialRef.current = true;
        heightAnim.setValue(contentHeight);
        progressAnim.setValue(1);
        return;
      }

      hasMeasuredInitialRef.current = true;
      const animation = Animated.parallel([
        Animated.timing(heightAnim, {
          toValue: contentHeight,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(progressAnim, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]);
      animation.start();
      return () => {
        cancelled = true;
        animation.stop();
      };
    }

    if (!rendered) return;

    const animation = Animated.parallel([
      Animated.timing(heightAnim, {
        toValue: 0,
        duration: 200,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(progressAnim, {
        toValue: 0,
        duration: 200,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);
    animation.start(({ finished }) => {
      if (finished && !cancelled) {
        setRendered(false);
      }
    });
    return () => {
      cancelled = true;
      animation.stop();
    };
  }, [isOpen, contentHeight, rendered, heightAnim, progressAnim]);

  const handleLayout = (event: LayoutChangeEvent) => {
    if (isOpen) setRendered(true);
    const h = event.nativeEvent.layout.height;
    if (h > 0 && Math.abs(h - contentHeight) > 0.5) {
      setContentHeight(h);
    }
  };

  if (!isOpen && !rendered) return null;

  return (
    <Animated.View
      collapsable={false}
      style={[
        styles.outer,
        {
          height: heightAnim,
          opacity: progressAnim,
        },
      ]}
    >
      <Animated.View
        collapsable={false}
        style={[
          styles.inner,
          style,
          {
            transform: [{ translateY }],
          },
        ]}
        onLayout={handleLayout}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}

export interface AnimatedChevronProps {
  expanded: boolean;
  color: string;
  size?: number;
}

export function AnimatedChevron({ expanded, color, size = 18 }: AnimatedChevronProps) {
  const [rotation] = useState(() => new Animated.Value(expanded ? 1 : 0));
  const [rotate] = useState(() =>
    rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] })
  );

  useEffect(() => {
    const animation = Animated.timing(rotation, {
      toValue: expanded ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: isNative,
    });
    animation.start();
    return () => animation.stop();
  }, [expanded, rotation]);

  return (
    <Animated.View
      style={{
        transform: [{ rotate }],
      }}
    >
      <MaterialIcons name="expand-more" size={size} color={color} />
    </Animated.View>
  );
}
