import { AppTheme } from './types';

/**
 * Ayu Dark, transcribed from the official VS Code theme and the `ayu` npm
 * package it is generated from (ayu 9.1.0, `dist/generated/dark.js`):
 *  - https://github.com/ayu-theme/vscode-ayu/blob/master/ayu-dark.json
 *  - https://github.com/ayu-theme/ayu-colors/blob/master/themes/dark.yaml
 *
 * Note: the tinted-theming yaml fills base08–base0F in rainbow order and
 * dates from ayu 8 (https://github.com/tinted-theming/schemes/blob/spec-0.11/base16/ayu-dark.yaml).
 * Ayu colors keywords orange, numbers and constants purple, functions yellow
 * and types blue, so base09, base0A, base0D and base0E are taken from those
 * scopes, and the ramp from the current editor colors.
 *
 * Upstream selections are translucent, and ayu has no foreground lighter than
 * the editor's: base02, base06 and base07 are the tinted yaml's. So is base0F,
 * ayu's accent (`focusBorder`), since ayu colors no deprecated scope.
 */
export const ayuDark: AppTheme = {
  name: 'Ayu Dark',
  variant: 'dark',
  author: 'Konstantin Pschera',
  source: 'https://github.com/ayu-theme/vscode-ayu',
  palette: {
    base00: '#0d1017', // Default Background          -> ui.bg (`sideBar.background`, `panel.background`)
    base01: '#161a24', // Lighter Background          -> editor.line (`editor.lineHighlightBackground`)
    base02: '#202229', // Selection Background        -> tinted yaml (upstream selection is translucent)
    base03: '#5a6673', // Comments, Line Highlighting -> syntax.comment (`comment`)
    base04: '#5a6378', // Dark Foreground             -> ui.fg (`foreground`, `statusBar.foreground`)
    base05: '#bfbdb6', // Default Foreground          -> editor.fg (`editor.foreground`)
    base06: '#ece8db', // Light Foreground            -> tinted yaml
    base07: '#f2f0e7', // Lightest Foreground         -> tinted yaml
    base08: '#f07178', // Variables, Diff Deleted     -> syntax.markup (`variable.member`)
    base09: '#d2a6ff', // Integers, Boolean, Constants-> syntax.constant (`constant.numeric`, `constant.language`)
    base0A: '#59c2ff', // Classes, Markup Bold        -> syntax.entity (`entity.name`, semantic `type`)
    base0B: '#aad94c', // Strings, Diff Inserted      -> syntax.string (`string`)
    base0C: '#95e6cb', // Support, Regex, Escape      -> syntax.regexp (`string.regexp`, `constant.character`)
    base0D: '#ffb454', // Functions, Methods          -> syntax.func (`entity.name.function`, `variable.function`)
    base0E: '#ff8f40', // Keywords, Storage           -> syntax.keyword (`keyword`, `storage`)
    base0F: '#e6b450', // Deprecated, Embedded tags   -> tinted yaml (common.accent, `focusBorder`)
  },
};
