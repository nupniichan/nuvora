import { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';

import { useAnimationActive } from '@/hooks/use-animation-active';
import { getTimeOfDay, TimeOfDay } from '@/shared/date-utils';
import { DayScenery } from './lock-hero/day-scenery';
import { LockStatusBadge, type LockStatus } from './lock-hero/lock-status-badge';
import { NightScenery } from './lock-hero/night-scenery';

export type { LockStatus };

export interface LockHeroSceneryProps {
  forceTimeOfDay?: TimeOfDay;
  status?: LockStatus;
  onUnlockComplete?: () => void;
}

export function LockHeroScenery({
  forceTimeOfDay,
  status = 'locked',
  onUnlockComplete,
}: LockHeroSceneryProps) {
  const isActive = useAnimationActive();
  const [systemTimeOfDay, setSystemTimeOfDay] = useState<TimeOfDay>(() => getTimeOfDay());
  const [dimensions, setDimensions] = useState({ width: 340, height: 180 });

  useEffect(() => {
    if (!isActive || forceTimeOfDay) {
      return;
    }

    const interval = setInterval(() => {
      setSystemTimeOfDay(getTimeOfDay());
    }, 60000);
    return () => clearInterval(interval);
  }, [isActive, forceTimeOfDay]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width: layoutWidth, height: layoutHeight } = event.nativeEvent.layout;
    if (layoutWidth > 0 && layoutHeight > 0) {
      setDimensions((prev) =>
        prev.width === layoutWidth && prev.height === layoutHeight
          ? prev
          : { width: layoutWidth, height: layoutHeight }
      );
    }
  };

  const currentTimeOfDay = forceTimeOfDay ?? systemTimeOfDay;
  const isNight = currentTimeOfDay === 'night';
  const { width, height } = dimensions;

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {isNight ? (
        <NightScenery width={width} height={height} isActive={isActive} />
      ) : (
        <DayScenery width={width} height={height} isActive={isActive} />
      )}
      <LockStatusBadge
        status={status}
        isNight={isNight}
        onUnlockComplete={onUnlockComplete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: 180,
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    marginVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
});
