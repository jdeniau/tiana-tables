import { describe, expect, test } from 'vitest';
import { menuNavigateOptions, settingsOrigin } from './settingsOrigin';

const at = (pathname: string, search = '', state: unknown = null) => ({
  pathname,
  search,
  state,
  hash: '',
  key: 'default',
});

const FILTERED_TABLE = {
  pathname: '/connections/shop/public/tables/orders',
  search: '?where=id%20%3D%201',
};

describe('menuNavigateOptions', () => {
  test('the settings remember the page they open over, its filter included', () => {
    expect(
      menuNavigateOptions(
        '/settings',
        at('/connections/shop/public/tables/orders', '?where=id%20%3D%201')
      )
    ).toEqual({ state: { from: FILTERED_TABLE } });
  });

  test('asked for again from the settings, they keep that page and add no history entry', () => {
    expect(
      menuNavigateOptions(
        '/settings',
        at('/settings', '', { from: FILTERED_TABLE })
      )
    ).toEqual({ replace: true, state: { from: FILTERED_TABLE } });
  });

  test('another page of the menu remembers nothing', () => {
    expect(menuNavigateOptions('/connect', at('/settings'))).toEqual({});
  });
});

describe('settingsOrigin', () => {
  test('leads back to the page of an open connection', () => {
    expect(settingsOrigin({ from: FILTERED_TABLE }, ['blog', 'shop'])).toEqual({
      to: FILTERED_TABLE,
      connectionSlug: 'shop',
    });
  });

  test.each([
    ['its connection was closed since', { from: FILTERED_TABLE }, ['blog']],
    [
      'opened from the connection list',
      { from: { pathname: '/connect', search: '' } },
      ['shop'],
    ],
    ['opened without a state', null, ['shop']],
  ])('leads nowhere: %s', (_case, state, connectionSlugList) => {
    expect(settingsOrigin(state, connectionSlugList)).toBeNull();
  });
});
