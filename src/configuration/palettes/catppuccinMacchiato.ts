import { AppTheme } from './types';

/**
 * Catppuccin Macchiato, a native base16 scheme copied verbatim from its tinted-theming spec:
 * https://github.com/tinted-theming/schemes/blob/spec-0.11/base16/catppuccin-macchiato.yaml
 * (MIT, Copyright (c) 2022 Tinted Theming).
 */
export const catppuccinMacchiato: AppTheme = {
  name: 'Catppuccin Macchiato',
  variant: 'dark',
  author: 'Catppuccin',
  source:
    'https://github.com/tinted-theming/schemes/blob/spec-0.11/base16/catppuccin-macchiato.yaml',
  palette: {
    base00: '#24273a', // Default Background
    base01: '#1e2030', // Lighter Background
    base02: '#363a4f', // Selection Background
    base03: '#494d64', // Comments, Line Highlighting
    base04: '#5b6078', // Dark Foreground
    base05: '#cad3f5', // Default Foreground
    base06: '#f4dbd6', // Light Foreground
    base07: '#b7bdf8', // Lightest Foreground
    base08: '#ed8796', // Variables, Diff Deleted
    base09: '#f5a97f', // Integers, Boolean, Constants
    base0A: '#eed49f', // Classes, Markup Bold
    base0B: '#a6da95', // Strings, Diff Inserted
    base0C: '#8bd5ca', // Support, Regex, Escape
    base0D: '#8aadf4', // Functions, Methods
    base0E: '#c6a0f6', // Keywords, Storage
    base0F: '#f0c6c6', // Deprecated, Embedded tags
  },
};
