import { AppTheme } from './types';

/**
 * Ayu Mirage, transcribed from the official VS Code theme and the `ayu` npm
 * package it is generated from (ayu 9.1.0, `dist/generated/mirage.js`):
 *  - https://github.com/ayu-theme/vscode-ayu/blob/master/ayu-mirage.json
 *  - https://github.com/ayu-theme/ayu-colors/blob/master/themes/mirage.yaml
 *
 * Note: the tinted-theming yaml fills base08–base0F in rainbow order and
 * dates from ayu 8 (https://github.com/tinted-theming/schemes/blob/spec-0.11/base16/ayu-mirage.yaml).
 * Ayu colors keywords orange, numbers and constants purple, functions yellow
 * and types blue, so base09, base0A, base0D and base0E are taken from those
 * scopes, and base03 from the comment color.
 *
 * Upstream selections are translucent, and ayu has no foreground lighter than
 * the editor's: base02, base06 and base07 are the tinted yaml's. So is base0F,
 * ayu's `markup.deleted`, since ayu colors no deprecated scope.
 */
export const ayuMirage: AppTheme = {
  name: 'Ayu Mirage',
  variant: 'dark',
  author: 'Konstantin Pschera',
  source: 'https://github.com/ayu-theme/vscode-ayu',
  palette: {
    base00: '#1f2430', // Default Background          -> ui.bg (`sideBar.background`, `panel.background`)
    base01: '#242936', // Lighter Background          -> editor.bg (`editor.background`)
    base02: '#323844', // Selection Background        -> tinted yaml (upstream selection is translucent)
    base03: '#6e7c8f', // Comments, Line Highlighting -> syntax.comment (`comment`)
    base04: '#707a8c', // Dark Foreground             -> ui.fg (`foreground`, `statusBar.foreground`)
    base05: '#cccac2', // Default Foreground          -> editor.fg (`editor.foreground`)
    base06: '#d9d7ce', // Light Foreground            -> tinted yaml
    base07: '#f3f4f5', // Lightest Foreground         -> tinted yaml
    base08: '#f28779', // Variables, Diff Deleted     -> syntax.markup (`variable.member`)
    base09: '#dfbfff', // Integers, Boolean, Constants-> syntax.constant (`constant.numeric`, `constant.language`)
    base0A: '#73d0ff', // Classes, Markup Bold        -> syntax.entity (`entity.name`, semantic `type`)
    base0B: '#d5ff80', // Strings, Diff Inserted      -> syntax.string (`string`)
    base0C: '#95e6cb', // Support, Regex, Escape      -> syntax.regexp (`string.regexp`, `constant.character`)
    base0D: '#ffcd66', // Functions, Methods          -> syntax.func (`entity.name.function`, `variable.function`)
    base0E: '#ffa659', // Keywords, Storage           -> syntax.keyword (`keyword`, `storage`)
    base0F: '#f27983', // Deprecated, Embedded tags   -> tinted yaml (vcs.removed, `markup.deleted`)
  },
};
