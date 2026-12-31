import { StyleSheet } from 'react-native';

export const collapsibleSectionStyles = StyleSheet.create({
  outer: {
    width: '100%',
    overflow: 'hidden',
  },
  inner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
