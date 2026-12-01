import type { ReactElement } from 'react';
import { styled } from 'styled-components';
import { space } from '../theme';

const Svg = styled.svg`
  display: block;
  width: ${space.lg};
  height: ${space.lg};
`;

/** An arrow leaving the cell, stroked in the text colour. */
export default function ForeignKeyIcon(): ReactElement {
  return (
    <Svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <path d="M7 17L17 7M9 7h8v8" />
    </Svg>
  );
}

/** Three arrows forking out of one stem: rows of other tables point at this one. */
export function ReferencingRowsIcon(): ReactElement {
  return (
    <Svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      {/* without the stem, the fork reads as an arrow pointing left */}
      <path d="M3 12H8M8 12L15 5M11.5 5.3L15 5L14.7 8.5M8 12L20 12M17.3 9.8L20 12L17.3 14.2M8 12L15 19M14.7 15.5L15 19L11.5 18.7" />
    </Svg>
  );
}
