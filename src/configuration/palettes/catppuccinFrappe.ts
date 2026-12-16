import { AppTheme } from './types';

/**
 * Catppuccin Frappé, a native base16 scheme copied verbatim from its tinted-theming spec:
 * https://github.com/tinted-theming/schemes/blob/spec-0.11/base16/catppuccin-frappe.yaml
 * (MIT, Copyright (c) 2022 Tinted Theming).
 */
export const catppuccinFrappe: AppTheme = {
  name: 'Catppuccin Frappé',
  variant: 'dark',
  author: 'Catppuccin',
  source:
    'https://github.com/tinted-theming/schemes/blob/spec-0.11/base16/catppuccin-frappe.yaml',
  palette: {
    base00: '#303446', // Default Background
    base01: '#292c3c', // Lighter Background
    base02: '#414559', // Selection Background
    base03: '#51576d', // Comments, Line Highlighting
    base04: '#626880', // Dark Foreground
    base05: '#c6d0f5', // Default Foreground
    base06: '#f2d5cf', // Light Foreground
    base07: '#babbf1', // Lightest Foreground
    base08: '#e78284', // Variables, Diff Deleted
    base09: '#ef9f76', // Integers, Boolean, Constants
    base0A: '#e5c890', // Classes, Markup Bold
    base0B: '#a6d189', // Strings, Diff Inserted
    base0C: '#81c8be', // Support, Regex, Escape
    base0D: '#8caaee', // Functions, Methods
    base0E: '#ca9ee6', // Keywords, Storage
    base0F: '#eebebe', // Deprecated, Embedded tags
  },
};
