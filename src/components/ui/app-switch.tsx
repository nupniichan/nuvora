import React from 'react';
import { Platform, Switch, SwitchProps } from 'react-native';

import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function AppSwitch({ value, trackColor, thumbColor, ios_backgroundColor, ...props }: SwitchProps) {
  const theme = useTheme();
  const resolvedTrackColor = trackColor ?? { false: theme.border, true: Colors.primary };
  const resolvedThumbColor = thumbColor ?? (value ? Colors.primaryDark : '#FFFFFF');
  const webProps =
    Platform.OS === 'web'
      ? ({ activeThumbColor: Colors.primaryDark } as Partial<SwitchProps>)
      : undefined;

  return (
    <Switch
      value={value}
      trackColor={resolvedTrackColor}
      thumbColor={resolvedThumbColor}
      ios_backgroundColor={ios_backgroundColor ?? theme.border}
      {...webProps}
      {...props}
    />
  );
}
