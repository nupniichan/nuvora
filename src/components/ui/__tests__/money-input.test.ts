import React from 'react';

import { MoneyInput, MoneyInputProps } from '../money-input';

let mockLocale = 'en-US';

jest.mock('react-native', () => ({
  Platform: { select: (options: { default?: unknown }) => options.default },
  StyleSheet: { create: <T,>(styles: T): T => styles },
  Text: 'Text',
  TextInput: 'TextInput',
  View: 'View',
}));

jest.mock('@/hooks/use-locale', () => ({
  useLocale: () => ({ localeTag: mockLocale }),
}));

jest.mock('@/hooks/use-theme', () => ({ useTheme: () => ({}) }));
jest.mock('@/hooks/use-themed-styles', () => ({ useThemedStyles: () => ({}) }));

interface InputElementProps {
  value: string;
  onChangeText: (value: string) => void;
  children?: React.ReactNode;
}

function findInput(node: React.ReactNode): React.ReactElement<InputElementProps> | undefined {
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<InputElementProps>(child)) continue;
    if ((child.type as unknown) === 'TextInput') return child;
    const input = findInput(child.props.children);
    if (input) return input;
  }
}

function createHarness() {
  let state: unknown;
  let initialized = false;
  jest.spyOn(React, 'useState').mockImplementation(((initial: unknown) => {
    if (!initialized) {
      state = typeof initial === 'function' ? initial() : initial;
      initialized = true;
    }
    return [state, (next: unknown) => { state = next; }];
  }) as typeof React.useState);

  return (props: MoneyInputProps) => {
    const input = findInput(MoneyInput(props));
    if (!input) throw new Error('Money input field not rendered');
    return input.props;
  };
}

afterEach(() => {
  jest.restoreAllMocks();
  mockLocale = 'en-US';
});

it('reformats the same amount immediately when the interface locale changes', () => {
  const render = createHarness();
  const props = { currency: 'USD', valueMinor: 123456, onChangeMinor: jest.fn() };
  expect(render(props).value).toBe('1,234.56');
  mockLocale = 'vi-VN';
  expect(render(props).value).toBe('1.234,56');
  expect(props.onChangeMinor).not.toHaveBeenCalled();
});

it('preserves a trailing decimal while typing and accepts external amount resets', () => {
  const render = createHarness();
  const onChangeMinor = jest.fn();
  const props = { currency: 'USD', valueMinor: 0, onChangeMinor };
  render(props).onChangeText('12.');
  expect(onChangeMinor).toHaveBeenCalledWith(1200);
  expect(render({ ...props, valueMinor: 1200 }).value).toBe('12.');
  expect(render({ ...props, valueMinor: 500 }).value).toBe('5');
});
