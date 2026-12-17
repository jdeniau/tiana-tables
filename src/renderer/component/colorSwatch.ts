import { css } from 'styled-components';
import { commentForeground, fontSize, space } from '../theme';

/** The value when it is a colour and nothing else (`#8a5fa8`), for the `data-color` attribute `colorSwatchStyle` reads. */
export function hexColorOf(value: unknown): string | undefined {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    ? value
    : undefined;
}

/** The colour a value names, drawn before it: first, it stays in view when a narrow column cuts the text. */
export const colorSwatchStyle = css`
  &[data-color]::before {
    content: '';
    display: inline-block;
    box-sizing: border-box;
    width: ${fontSize.sm};
    height: ${fontSize.sm};
    margin-inline-end: ${space.sm};
    vertical-align: -1px;
    /* a colour close to the background of the theme keeps an outline */
    border: 1px solid ${commentForeground};
    background: attr(data-color type(<color>));
  }
`;
