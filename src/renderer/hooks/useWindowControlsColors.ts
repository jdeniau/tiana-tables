import { useEffect } from 'react';
import { useTheme } from 'styled-components';

/** Paints the system window controls in the colours of the title bar under them. */
export function useWindowControlsColors(): void {
  const { palette } = useTheme();
  const color = palette.base00;
  const symbolColor = palette.base05;

  useEffect(() => {
    window.titleBar.setColors({ color, symbolColor });
  }, [color, symbolColor]);
}
