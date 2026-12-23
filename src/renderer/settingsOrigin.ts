import {
  type Location,
  type NavigateOptions,
  type Path,
  matchPath,
} from 'react-router';

const SETTINGS_PATH = '/settings';

/** The page the settings were opened from. */
type OriginPage = Pick<Path, 'pathname' | 'search'>;

interface SettingsOrigin {
  /** where closing the settings leads */
  to: OriginPage;
  connectionSlug: string;
}

/** What a menu item navigates with: the settings remember the page they are opened over. */
export function menuNavigateOptions(
  path: string,
  { pathname, search, state }: Location
): NavigateOptions {
  if (path !== SETTINGS_PATH) {
    return {};
  }

  // asked for again from the settings, they keep the page they were first opened over
  if (pathname === SETTINGS_PATH) {
    return { replace: true, state };
  }

  return { state: { from: { pathname, search } } };
}

/** The connection page to go back to, or `null`: opened from elsewhere, or that connection was closed since. */
export function settingsOrigin(
  state: unknown,
  connectionSlugList: Array<string>
): SettingsOrigin | null {
  const from = (state as { from?: OriginPage } | null)?.from;
  const connectionSlug =
    from &&
    matchPath('/connections/:connectionSlug/*', from.pathname)?.params
      .connectionSlug;

  // going back to a closed connection would open it again
  return connectionSlug && connectionSlugList.includes(connectionSlug)
    ? { to: from, connectionSlug }
    : null;
}
