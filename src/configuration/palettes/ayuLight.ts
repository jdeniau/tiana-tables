import { AppTheme } from './types';

/**
 * Ayu Light, transcribed from the official VS Code theme and the `ayu` npm
 * package it is generated from (ayu 9.1.0, `dist/generated/light.js`):
 *  - https://github.com/ayu-theme/vscode-ayu/blob/master/ayu-light.json
 *  - https://github.com/ayu-theme/ayu-colors/blob/master/themes/light.yaml
 *
 * Note: the tinted-theming yaml fills base08–base0F in rainbow order and
 * dates from ayu 8 (https://github.com/tinted-theming/schemes/blob/spec-0.11/base16/ayu-light.yaml).
 * Ayu colors keywords orange, numbers and constants purple, functions yellow,
 * types blue and strings #86b300 (the yaml's #6cbf49 is in no ayu release),
 * so base09–base0B, base0D and base0E are taken from those scopes, and the
 * ramp from the current editor colors.
 *
 * Upstream selections are translucent, and ayu has no foreground darker than
 * the editor's: base02, base06 and base07 are the tinted yaml's. So is base0F,
 * ayu 8's `special` (decorators), since ayu colors no deprecated scope.
 */
export const ayuLight: AppTheme = {
  name: 'Ayu Light',
  variant: 'light',
  author: 'Konstantin Pschera',
  source: 'https://github.com/ayu-theme/vscode-ayu',
  palette: {
    base00: '#f8f9fa', // Default Background          -> ui.bg (`sideBar.background`, `panel.background`)
    base01: '#ebeef0', // Lighter Background          -> surface.sunk (`statusBar.background`)
    base02: '#d2d4d8', // Selection Background        -> tinted yaml (upstream selection is translucent)
    base03: '#adaeb1', // Comments, Line Highlighting -> syntax.comment (`comment`)
    base04: '#828e9f', // Dark Foreground             -> ui.fg (`foreground`, `statusBar.foreground`)
    base05: '#5c6166', // Default Foreground          -> editor.fg (`editor.foreground`)
    base06: '#4e5257', // Light Foreground            -> tinted yaml
    base07: '#404447', // Lightest Foreground         -> tinted yaml
    base08: '#f07171', // Variables, Diff Deleted     -> syntax.markup (`variable.member`)
    base09: '#a37acc', // Integers, Boolean, Constants-> syntax.constant (`constant.numeric`, `constant.language`)
    base0A: '#22a4e6', // Classes, Markup Bold        -> syntax.entity (`entity.name`, semantic `type`)
    base0B: '#86b300', // Strings, Diff Inserted      -> syntax.string (`string`)
    base0C: '#4cbf99', // Support, Regex, Escape      -> syntax.regexp (`string.regexp`, `constant.character`)
    base0D: '#eba400', // Functions, Methods          -> syntax.func (`entity.name.function`, `variable.function`)
    base0E: '#fa8532', // Keywords, Storage           -> syntax.keyword (`keyword`, `storage`)
    base0F: '#e6ba7e', // Deprecated, Embedded tags   -> tinted yaml (ayu 8 syntax.special)
  },
};
