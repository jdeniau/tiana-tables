import { afterEach, describe, expect, it, vi } from 'vitest';
import { isCmdOrCtrlKey } from './isCmdOrCtrlKey';

const pressed = (init: Partial<KeyboardEvent>) => ({
  key: 'd',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...init,
});

describe.each([
  [false, 'Ctrl', { ctrlKey: true }, { metaKey: true }],
  [true, '⌘', { metaKey: true }, { ctrlKey: true }],
])('on macOS: %s', (isMac, modifier, held, other) => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [`${modifier}+D`, true, held],
    [`${modifier}+D under Caps Lock`, true, { ...held, key: 'D' }],
    [
      `${modifier}+Shift+D, whose key reads "D"`,
      false,
      { ...held, key: 'D', shiftKey: true },
    ],
    [`${modifier}+Alt+D`, false, { ...held, altKey: true }],
    ['the other modifier', false, other],
    [`${modifier}+E`, false, { ...held, key: 'e' }],
  ])('%s: %s', (_, expected, init) => {
    vi.stubGlobal('window', { isMac });

    expect(isCmdOrCtrlKey(pressed(init), 'd')).toBe(expected);
  });
});
