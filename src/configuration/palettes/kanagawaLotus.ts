import { AppTheme } from './types';

/**
 * Kanagawa Lotus, the light theme of Kanagawa, transcribed from the official
 * implementation (tinted-theming has no base16 port of it):
 *  - https://github.com/rebelot/kanagawa.nvim/blob/master/lua/kanagawa/colors.lua (hex values)
 *  - https://github.com/rebelot/kanagawa.nvim/blob/master/lua/kanagawa/themes.lua (`lotus`: role of each color)
 *
 * Mapped slot by slot like `kanagawaWave`, so that the three read as one
 * family: base09 takes the numbers, base0F the booleans and constants, base07
 * repeats `ui.fg`. The ramp stays inverted, base00 being the lightest.
 */
export const kanagawaLotus: AppTheme = {
  name: 'Kanagawa Lotus',
  variant: 'light',
  author: 'Tommaso Laurenzi',
  source: 'https://github.com/rebelot/kanagawa.nvim',
  palette: {
    base00: '#f2ecbc', // Default Background          -> ui.bg -> lotusWhite3
    base01: '#e7dba0', // Lighter Background          -> ui.bg_p1 -> lotusWhite4 (gutter, folds)
    base02: '#c9cbd1', // Selection Background        -> ui.bg_visual -> lotusViolet3
    base03: '#8a8980', // Comments, Line Highlighting -> syn.comment -> lotusGray3
    base04: '#766b90', // Dark Foreground             -> ui.special -> lotusViolet2 (inactive tabs, float titles)
    base05: '#545464', // Default Foreground          -> ui.fg -> lotusInk1
    base06: '#43436c', // Light Foreground            -> ui.fg_dim -> lotusInk2
    base07: '#545464', // Lightest Foreground         -> ui.fg -> lotusInk1
    base08: '#c84053', // Variables, Diff Deleted     -> syn.special2 -> lotusRed (@variable.builtin)
    base09: '#b35b79', // Integers, Boolean, Constants-> syn.number -> lotusPink
    base0A: '#597b75', // Classes, Markup Bold        -> syn.type -> lotusAqua
    base0B: '#6f894e', // Strings, Diff Inserted      -> syn.string -> lotusGreen
    base0C: '#6693bf', // Support, Regex, Escape      -> syn.special1 -> lotusTeal2 (Special, builtins, URLs)
    base0D: '#4d699b', // Functions, Methods          -> syn.fun -> lotusBlue4
    base0E: '#624c83', // Keywords, Storage           -> syn.keyword -> lotusViolet4
    base0F: '#cc6d00', // Deprecated, Embedded tags   -> syn.constant -> lotusOrange (booleans, constants)
  },
};
