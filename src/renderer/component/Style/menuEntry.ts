import { css, styled } from 'styled-components';
import { accent, fontSize, foreground, size, space } from '../../theme';

/** the square before an active item — the one selection motif of the frame */
const PIP = '6px';

/**
 * A row of a dropdown menu. The menu item has no padding of its own (see the
 * `Menu` tokens): the row owns it, so that the whole width of it is clickable.
 */
export const menuEntry = css`
  display: flex;
  align-items: center;
  gap: ${PIP};
  height: ${size.control};
  padding: 0 ${space.sm};
  font-size: ${fontSize.sm};
  color: ${foreground};

  &:hover {
    color: ${foreground};
  }
`;

/** The square before the entry of a menu that is in use. */
export const Pip = styled.span`
  flex: none;
  width: ${PIP};
  height: ${PIP};
  background: ${accent};
`;
