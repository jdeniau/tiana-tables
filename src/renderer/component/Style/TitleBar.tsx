import { Layout } from 'antd';
import { Link } from 'react-router-dom';
import { styled } from 'styled-components';
import { brand, fontSize, frame, space } from '../../theme';

/**
 * The title bar of the shell: its height comes from the antd `Layout` tokens,
 * the rule under it is the one structural device. The brand, the menu and the
 * connections sit left, the SQL toggle right, nothing in the middle.
 *
 * `$ruleColor` is the colour of the current connection, if it has one: the
 * rule thickens and takes it, under the tab that the colour fills.
 */
export const TitleBar = styled(Layout.Header)<{ $ruleColor?: string }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${space.lg};
  border-bottom: ${({ $ruleColor }) =>
    $ruleColor ? `2px solid ${$ruleColor}` : `1px solid ${frame.muted}`};

  /* The doubled class outweighs antd's header padding. */
  && {
    /* the window controls sit over the bar: left on macOS, right elsewhere */
    padding-inline-start: calc(${space.md} + env(titlebar-area-x, 0px));
    padding-inline-end: calc(
      ${space.md} +
        100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw)
    );
  }

  /* the bar moves the window, what can be clicked in it does not */
  -webkit-app-region: drag;

  & a,
  & button {
    -webkit-app-region: no-drag;
  }
`;

/** a group spans the bar's height, so a filled tab in it meets the rule under the bar */
export const TitleGroup = styled.div`
  display: flex;
  align-self: stretch;
  align-items: center;
  gap: ${space.md};
  min-width: 0;
`;

/** The software name and the mark that rides on it, tight against each other. */
export const BrandGroup = styled.div`
  display: flex;
  flex: none;
  align-items: center;
  gap: ${space.xs};
`;

/** the software name, in its own face, mixed case */
export const Brand = styled(Link)`
  flex: none;
  font-family: ${brand};
  font-size: 17px;
  line-height: 1;
  color: ${frame.emphasis};
  text-decoration: none;

  &:hover {
    color: ${frame.emphasis};
  }
`;

/** says the app runs from the sources, next to the software name */
export const DevModeMark = styled.span`
  flex: none;
  font-size: ${fontSize.sm};
  color: ${frame.muted};
  white-space: nowrap;
`;
