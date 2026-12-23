import { useEffect, useEffectEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { menuNavigateOptions } from '../settingsOrigin';

/** Follows the application menu. It renders nothing, so that reading the location re-renders nothing else. */
export default function MenuNavigation(): null {
  const navigate = useNavigate();
  const location = useLocation();

  const followMenu = useEffectEvent((path: string) => {
    navigate(path, menuNavigateOptions(path, location));
  });

  useEffect(
    () => window.navigationListener.onNavigate((path) => followMenu(path)),
    []
  );

  return null;
}
