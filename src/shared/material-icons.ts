import type { MaterialIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

export type MaterialIconName = ComponentProps<typeof MaterialIcons>['name'];

export function resolveMaterialIcon(
  icon: string | null | undefined,
  fallback: MaterialIconName
): MaterialIconName {
  return (icon || fallback) as MaterialIconName;
}
