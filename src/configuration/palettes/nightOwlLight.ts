import { AppTheme } from './types';

/**
 * Night Owl Light, transcribed from the official theme with the slot -> scope
 * mapping of `nightOwl.ts`, so that the pair reads as one family:
 * https://github.com/sdras/night-owl-vscode-theme/blob/master/themes/Night%20Owl-Light-color-theme.json
 *
 * Where the light theme gives no usable colour for the scope the dark one cites:
 * - base01: the dark #0b2942 is `tab.activeBackground`; the light one (#f6f6f6)
 *   barely differs from the editor, so `panel.background` is used, as the slot
 *   comment of `nightOwl.ts` says (the light gutter has no colour of its own).
 * - base06 / base07: nothing in the light theme sits between the foreground
 *   (#403f53) and the class name colour (#111111), its darkest one, used for both.
 * - base08: `variable` is #4876d6, the same as `support.function` (base0D, the
 *   accent); `variable.interpolation` is the light theme's other variable colour.
 * - base0B: `string` is #4876d6 too, but `string.quoted` (#c96765) is the more
 *   specific rule, so it is what quoted strings, SQL ones included, show.
 * - base0F: `errorForeground` is the plain foreground in the light theme, so
 *   `editorError.foreground` is used.
 */
export const nightOwlLight: AppTheme = {
  name: 'Night Owl Light',
  variant: 'light',
  author: 'Sarah Drasner',
  source: 'https://github.com/sdras/night-owl-vscode-theme',
  palette: {
    base00: '#fbfbfb', // Default Background          -> editor.background
    base01: '#f0f0f0', // Lighter Background          -> panel.background, sideBar.background
    base02: '#e0e0e0', // Selection Background        -> editor.selectionBackground
    base03: '#989fb1', // Comments, Line Highlighting -> comment
    base04: '#90a7b2', // Dark Foreground             -> editorLineNumber.foreground
    base05: '#403f53', // Default Foreground          -> editor.foreground
    base06: '#111111', // Light Foreground            -> entity.name.class
    base07: '#111111', // Lightest Foreground         -> entity.name.class
    base08: '#ec5f67', // Variables                   -> variable.interpolation
    base09: '#aa0982', // Integers, Boolean, Constants-> constant.numeric
    base0A: '#111111', // Classes, Markup Bold        -> entity.name.class
    base0B: '#c96765', // Strings, Diff Inserted      -> string.quoted
    base0C: '#0c969b', // Support, Regex, Escape      -> keyword.operator, support.constant
    base0D: '#4876d6', // Functions, Methods          -> support.function
    base0E: '#994cc3', // Keywords, Storage           -> keyword, storage
    base0F: '#e64d49', // Deprecated, errors          -> editorError.foreground
  },
};
