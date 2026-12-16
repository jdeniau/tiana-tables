import { AppTheme } from './types';

/**
 * Kanagawa Wave, transcribed from the official implementation rather than from
 * its tinted-theming port:
 *  - https://github.com/rebelot/kanagawa.nvim/blob/master/lua/kanagawa/colors.lua (hex values)
 *  - https://github.com/rebelot/kanagawa.nvim/blob/master/lua/kanagawa/themes.lua (`wave`: role of each color)
 *
 * The tinted-theming port (base16/kanagawa.yaml, spec-0.11) fills the accents in
 * ANSI order, copying the `term` table of themes.lua: strings get autumnGreen
 * (ANSI green) instead of `syn.string` springGreen, types boatYellow2 (ANSI
 * yellow) instead of `syn.type` waveAqua2, numbers surimiOrange (`syn.constant`)
 * instead of `syn.number` sakuraPink. It also puts the nontext grey in base03
 * and the comment grey in base04, and katanaGray in base07. The roles of
 * themes.lua win here.
 *
 * Kanagawa colors numbers (sakuraPink) apart from booleans and constants
 * (surimiOrange): base09 takes the numbers, and surimiOrange goes to base0F,
 * since `syn.deprecated` is a grey next to the comment one. Kanagawa has no
 * foreground lighter than `ui.fg`, so base07 repeats it.
 */
export const kanagawaWave: AppTheme = {
  name: 'Kanagawa Wave',
  variant: 'dark',
  author: 'Tommaso Laurenzi',
  source: 'https://github.com/rebelot/kanagawa.nvim',
  palette: {
    base00: '#1f1f28', // Default Background          -> ui.bg -> sumiInk3
    base01: '#2a2a37', // Lighter Background          -> ui.bg_p1 -> sumiInk4 (gutter, folds)
    base02: '#223249', // Selection Background        -> ui.bg_visual -> waveBlue1
    base03: '#727169', // Comments, Line Highlighting -> syn.comment -> fujiGray
    base04: '#938aa9', // Dark Foreground             -> ui.special -> springViolet1 (inactive tabs, float titles)
    base05: '#dcd7ba', // Default Foreground          -> ui.fg -> fujiWhite
    base06: '#c8c093', // Light Foreground            -> ui.fg_dim -> oldWhite
    base07: '#dcd7ba', // Lightest Foreground         -> ui.fg -> fujiWhite
    base08: '#e46876', // Variables, Diff Deleted     -> syn.special2 -> waveRed (@variable.builtin)
    base09: '#d27e99', // Integers, Boolean, Constants-> syn.number -> sakuraPink
    base0A: '#7aa89f', // Classes, Markup Bold        -> syn.type -> waveAqua2
    base0B: '#98bb6c', // Strings, Diff Inserted      -> syn.string -> springGreen
    base0C: '#7fb4ca', // Support, Regex, Escape      -> syn.special1 -> springBlue (Special, builtins, URLs)
    base0D: '#7e9cd8', // Functions, Methods          -> syn.fun -> crystalBlue
    base0E: '#957fb8', // Keywords, Storage           -> syn.keyword -> oniViolet
    base0F: '#ffa066', // Deprecated, Embedded tags   -> syn.constant -> surimiOrange (booleans, constants)
  },
};
