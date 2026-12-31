import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type AppTheme = typeof Colors.light | typeof Colors.dark;

const styleCache = new WeakMap<
  (theme: typeof Colors.light) => unknown,
  WeakMap<object, unknown>
>();

/**
 * Memoizes StyleSheet factories per theme reference so StyleSheet.create()
 * is executed once per theme rather than on every component render.
 */
export function useThemedStyles<T>(factory: (theme: typeof Colors.light) => T): T {
  const theme = useTheme();
  let perTheme = styleCache.get(factory);
  if (!perTheme) {
    perTheme = new WeakMap<object, unknown>();
    styleCache.set(factory, perTheme);
  }
  let cached = perTheme.get(theme) as T | undefined;
  if (!cached) {
    cached = factory(theme);
    perTheme.set(theme, cached);
  }
  return cached;
}
