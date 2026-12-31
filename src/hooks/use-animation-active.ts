import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';

/**
 * Returns true only while both the current screen is focused and the app is active.
 * Used to pause infinite ambient animations when switching tabs or backgrounding the app.
 */
export function useAnimationActive(): boolean {
  const isScreenFocused = useIsFocused();
  const [isAppActive, setIsAppActive] = useState<boolean>(
    () => !AppState?.currentState || AppState.currentState === 'active'
  );

  useEffect(() => {
    if (typeof AppState?.addEventListener !== 'function') {
      return;
    }
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      setIsAppActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  return isAppActive && isScreenFocused;
}
