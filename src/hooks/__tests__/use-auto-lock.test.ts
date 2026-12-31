import React from 'react';
import { AUTO_LOCK_GRACE_MS, useAutoLock } from '../use-auto-lock';

type AppStateChangeHandler = (state: string) => Promise<void> | void;

let appStateChangeHandlers: AppStateChangeHandler[] = [];

jest.mock('react-native', () => ({
  Platform: { OS: 'web' },
  AppState: {
    currentState: 'active',
    addEventListener: jest.fn((event: string, handler: AppStateChangeHandler) => {
      if (event === 'change') {
        appStateChangeHandlers.push(handler);
      }
      return {
        remove: jest.fn(() => {
          appStateChangeHandlers = appStateChangeHandlers.filter((h) => h !== handler);
        }),
      };
    }),
  },
}));

const mockReplace = jest.fn();
const mockDismissAll = jest.fn();
const mockCanDismiss = jest.fn().mockReturnValue(true);
let mockSegments: string[] = ['(main)'];

jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mockReplace,
    dismissAll: mockDismissAll,
    canDismiss: mockCanDismiss,
  }),
  useSegments: () => mockSegments,
}));

let mockIsUnlocked = false;
const mockLockApp = jest.fn(() => {
  mockIsUnlocked = false;
});

jest.mock('@/services/security/auth-service', () => ({
  isAppUnlocked: () => mockIsUnlocked,
  lockApp: () => mockLockApp(),
}));

let mockEnvelopeInitialized = true;
jest.mock('@/services/security/key-manager', () => ({
  isKeyEnvelopeInitialized: jest.fn(async () => mockEnvelopeInitialized),
}));

function RenderComponent() {
  useAutoLock();
  return null;
}

function renderHook() {
  const effectCleanups: (() => void)[] = [];
  const refMap = new Map<number, { current: unknown }>();
  let refIndex = 0;

  jest.spyOn(React, 'useRef').mockImplementation((initialValue?: unknown) => {
    const idx = refIndex++;
    if (!refMap.has(idx)) {
      refMap.set(idx, { current: initialValue });
    }
    return refMap.get(idx) as React.RefObject<unknown>;
  });

  jest.spyOn(React, 'useEffect').mockImplementation((effect: React.EffectCallback) => {
    const cleanup = effect();
    if (typeof cleanup === 'function') {
      effectCleanups.push(cleanup);
    }
  });

  const render = () => {
    refIndex = 0;
    RenderComponent();
  };

  render();

  return {
    rerender: render,
    cleanup: () => effectCleanups.forEach((c) => c()),
  };
}

describe('useAutoLock hook', () => {
  let hookHarness: { rerender: () => void; cleanup: () => void };

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    appStateChangeHandlers = [];
    mockSegments = ['(main)'];
    mockIsUnlocked = true;
    mockEnvelopeInitialized = true;
    hookHarness = renderHook();
  });

  afterEach(() => {
    if (hookHarness) hookHarness.cleanup();
    jest.restoreAllMocks();
  });

  test('exports a 5-minute auto-lock grace window', () => {
    expect(AUTO_LOCK_GRACE_MS).toBe(5 * 60 * 1000);
  });

  test('does not lock app or redirect when entering background from unlocked state', async () => {
    mockIsUnlocked = true;
    expect(appStateChangeHandlers.length).toBeGreaterThan(0);

    await appStateChangeHandlers[0]('background');

    expect(mockLockApp).not.toHaveBeenCalled();
    expect(mockCanDismiss).not.toHaveBeenCalled();
    expect(mockDismissAll).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('does not redirect if app was already locked when entering background', async () => {
    mockIsUnlocked = false;

    await appStateChangeHandlers[0]('background');

    expect(mockLockApp).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('redirects to lock screen upon becoming active if locked and not in auth group', async () => {
    mockIsUnlocked = false;
    mockSegments = ['(main)'];
    hookHarness.rerender();
    await appStateChangeHandlers[0]('background');
    await appStateChangeHandlers[0]('active');

    expect(mockReplace).toHaveBeenCalledWith('/(auth)/lock');
  });

  test('does not redirect upon becoming active if user is already on auth screen', async () => {
    mockIsUnlocked = false;
    mockSegments = ['(auth)'];
    hookHarness.rerender();
    await appStateChangeHandlers[0]('background');
    await appStateChangeHandlers[0]('active');

    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('does not redirect upon becoming active if app is unlocked', async () => {
    mockIsUnlocked = true;
    mockSegments = ['(main)'];
    hookHarness.rerender();
    await appStateChangeHandlers[0]('background');
    await appStateChangeHandlers[0]('active');

    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('brief background (< 5 min) stays unlocked and does not redirect', async () => {
    let fakeNow = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    mockIsUnlocked = true;
    mockSegments = ['(main)'];
    hookHarness.rerender();

    await appStateChangeHandlers[0]('background');
    fakeNow += AUTO_LOCK_GRACE_MS - 1_000;
    await appStateChangeHandlers[0]('active');

    expect(mockLockApp).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('background >= 5 min locks the app and redirects to lock screen', async () => {
    let fakeNow = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    mockIsUnlocked = true;
    mockSegments = ['(main)'];
    hookHarness.rerender();

    await appStateChangeHandlers[0]('background');
    fakeNow += AUTO_LOCK_GRACE_MS;
    await appStateChangeHandlers[0]('active');

    expect(mockLockApp).toHaveBeenCalledTimes(1);
    expect(mockDismissAll).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/lock');
  });

  test('background -> inactive -> active transition >= 5 min locks and redirects', async () => {
    let fakeNow = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    mockIsUnlocked = true;
    mockSegments = ['(main)'];
    hookHarness.rerender();

    await appStateChangeHandlers[0]('background');
    fakeNow += AUTO_LOCK_GRACE_MS + 10_000;
    await appStateChangeHandlers[0]('inactive');
    await appStateChangeHandlers[0]('active');

    expect(mockLockApp).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/lock');
  });

  test('an expired active session locks even if initialization metadata is unavailable', async () => {
    let fakeNow = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    mockEnvelopeInitialized = false;
    mockIsUnlocked = true;
    mockSegments = ['(main)'];
    hookHarness.rerender();

    await appStateChangeHandlers[0]('background');
    fakeNow += AUTO_LOCK_GRACE_MS + 60_000;
    await appStateChangeHandlers[0]('active');

    expect(mockLockApp).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('expiration invalidates pending authentication even before the session becomes unlocked', async () => {
    let now = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    mockIsUnlocked = false;
    await appStateChangeHandlers[0]('background');
    now += AUTO_LOCK_GRACE_MS;
    await appStateChangeHandlers[0]('active');
    expect(mockLockApp).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/lock');
  });
});
