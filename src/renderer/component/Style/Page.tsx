import { styled } from 'styled-components';
import {
  background,
  brand,
  emphasisForeground,
  fontSize,
  selection,
  space,
} from '../../theme';
import { fill } from './fill';

/** The scroller of a page that takes the whole workspace: the connections, the settings. */
export const Page = styled.div`
  ${fill}
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: ${selection} ${background};
`;

export const PageColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${space.lg};
  max-width: 920px;
  margin: 0 auto;
  padding: ${space.xl};
`;

export const PageTitle = styled.h1`
  margin: 0;
  font-family: ${brand};
  font-size: ${fontSize.xxl};
  font-weight: normal;
  line-height: 1;
  color: ${emphasisForeground};
`;
