import { AppTheme } from './types';

/**
 * Kanagawa Dragon, transcribed from the official implementation rather than
 * from its tinted-theming port:
 *  - https://github.com/rebelot/kanagawa.nvim/blob/master/lua/kanagawa/colors.lua (hex values)
 *  - https://github.com/rebelot/kanagawa.nvim/blob/master/lua/kanagawa/themes.lua (`dragon`: role of each color)
 *
 * The tinted-theming port (base16/kanagawa-dragon.yaml, spec-0.11) fills the
 * accents in ANSI order, copying the `term` table of themes.lua: types get
 * dragonYellow (ANSI yellow, `syn.identifier`) instead of `syn.type`
 * dragonAqua, keywords dragonPink (ANSI magenta, `syn.number`) instead of
 * `syn.keyword` dragonViolet. It also selects with dragonBlack5 where
 * `ui.bg_visual` is waveBlue1, and puts the nontext grey in base03 and the
 * comment grey in base04. The roles of themes.lua win here.
 *
 * Mapped slot by slot like `kanagawaWave`: base09 takes the numbers, base0F
 * the booleans and constants, base07 repeats `ui.fg`.
 */
export const kanagawaDragon: AppTheme = {
  name: 'Kanagawa Dragon',
  variant: 'dark',
  author: 'Tommaso Laurenzi',
  source: 'https://github.com/rebelot/kanagawa.nvim',
  palette: {
    base00: '#181616', // Default Background          -> ui.bg -> dragonBlack3
    base01: '#282727', // Lighter Background          -> ui.bg_p1 -> dragonBlack4 (gutter, folds)
    base02: '#223249', // Selection Background        -> ui.bg_visual -> waveBlue1
    base03: '#737c73', // Comments, Line Highlighting -> syn.comment -> dragonAsh
    base04: '#7a8382', // Dark Foreground             -> ui.special -> dragonGray3 (inactive tabs, float titles)
    base05: '#c5c9c5', // Default Foreground          -> ui.fg -> dragonWhite
    base06: '#c8c093', // Light Foreground            -> ui.fg_dim -> oldWhite
    base07: '#c5c9c5', // Lightest Foreground         -> ui.fg -> dragonWhite
    base08: '#c4746e', // Variables, Diff Deleted     -> syn.special2 -> dragonRed (@variable.builtin)
    base09: '#a292a3', // Integers, Boolean, Constants-> syn.number -> dragonPink
    base0A: '#8ea4a2', // Classes, Markup Bold        -> syn.type -> dragonAqua
    base0B: '#8a9a7b', // Strings, Diff Inserted      -> syn.string -> dragonGreen2
    base0C: '#949fb5', // Support, Regex, Escape      -> syn.special1 -> dragonTeal (Special, builtins, URLs)
    base0D: '#8ba4b0', // Functions, Methods          -> syn.fun -> dragonBlue2
    base0E: '#8992a7', // Keywords, Storage           -> syn.keyword -> dragonViolet
    base0F: '#b6927b', // Deprecated, Embedded tags   -> syn.constant -> dragonOrange (booleans, constants)
  },
};
