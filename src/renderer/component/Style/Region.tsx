import { styled } from 'styled-components';
import {
  background,
  commentForeground,
  display,
  displayWeight,
  emphasisForeground,
  fontSize,
  foreground,
  selection,
  size,
  space,
} from '../../theme';
import { fill } from './fill';

/**
 * A region of the workspace, as DESIGN.md rule 3 has it: named in condensed
 * caps inside its own header row, with no fill of its own. The rule between
 * two regions is drawn by whatever stacks them — the `Splitter` bar on the SQL
 * and table pages — so that it is never doubled.
 */
export const Region = styled.section`
  ${fill}
  display: flex;
  flex-direction: column;
`;

export const RegionHeader = styled.header`
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: ${space.md};
  height: ${size.regionHeader};
  padding: 0 ${space.md};
`;

/** the name and its meta on one side, the controls on the other */
export const RegionGroup = styled.div`
  display: flex;
  align-items: center;
  gap: ${space.sm};
  min-width: 0;
`;

/** the controls' side, its meta and switches farther apart than a name and its meta */
export const RegionTools = styled(RegionGroup)`
  gap: ${space.md};
`;

export const RegionName = styled.h2`
  flex: none;
  margin: 0;
  font-family: ${display};
  font-weight: ${displayWeight};
  font-size: ${fontSize.lg};
  line-height: 1;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${emphasisForeground};
`;

/** The meta text of a header row: a statement count, `14 rows · 42 ms` */
export const RegionMeta = styled.span`
  flex: none;
  font-size: ${fontSize.sm};
  color: ${commentForeground};
  white-space: nowrap;
`;

/** The meta while it counts a selection, read as body text */
export const SelectionRegionMeta = styled(RegionMeta)`
  color: ${foreground};
`;

/**
 * The same text, verbatim and on as many lines as it needs: what a server
 * answered, a driver's message. A header's meta must never wrap, this must.
 */
export const RegionDetail = styled(RegionMeta)`
  display: block;
  white-space: pre-wrap;
  word-break: break-word;
`;

/** The body holds one thing, and that thing fills it — a grid included. */
export const RegionBody = styled.div`
  ${fill}
  display: flex;
  flex-direction: column;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: ${selection} ${background};
`;

/** A 24px row under the body: a row count, a "load more" */
export const RegionFoot = styled.footer`
  display: flex;
  flex: none;
  align-items: center;
  gap: ${space.sm};
  height: ${size.control};
  padding: 0 ${space.md};
  border-top: 1px solid ${commentForeground};
  font-size: ${fontSize.sm};
  color: ${commentForeground};
`;

/** The layout of a screen with no data: one region alone on the background. */
export const Centered = styled.div`
  ${fill}
  display: flex;
  align-items: center;
  justify-content: center;
  padding: ${space.xl};
  overflow: auto;
`;

/**
 * The body of a framed region: text and controls, so it carries the padding a
 * `Menu` or a grid provides for itself.
 */
export const FramedRegionBody = styled(RegionBody)`
  padding: ${space.lg};
`;

/** A region standing alone gets its frame: the rule on all four sides, and under its header. */
export const FramedRegion = styled(Region)`
  /* it sizes itself: Centered is a flex row, and a region grows by default */
  flex: none;
  width: 480px;
  max-width: 100%;
  height: auto;
  max-height: 100%;
  border: 1px solid ${commentForeground};

  > ${RegionHeader} {
    border-bottom: 1px solid ${commentForeground};
  }
`;

/** A framed region wide enough for two columns of fields: the connection form. */
export const WideFramedRegion = styled(FramedRegion)`
  width: 880px;
`;
