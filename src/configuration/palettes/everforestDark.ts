import { AppTheme } from './types';

/**
 * Everforest Dark, medium contrast. The ramp base00–base07 is copied from the
 * tinted-theming spec, whose values are the vim palette's:
 *  - https://github.com/tinted-theming/schemes/blob/spec-0.11/base16/everforest.yaml
 *  - https://github.com/sainnhe/everforest/blob/755cfac99d7390ca5c23de120a5145267e73f496/autoload/everforest.vim
 * The accents are transcribed from the token mapping of the official VS Code theme:
 *  - https://github.com/sainnhe/everforest-vscode/blob/b17f8affe9096f18d209caf2fc26322490e55857/src/syntax/default.ts
 *
 * Note: the tinted yaml fills base08–base0F in rainbow order (red, orange,
 * yellow, green, aqua, blue, purple, grey), while Everforest colors keywords
 * red, numbers and constants purple, types and classes blue and functions
 * green. base09, base0A, base0D and base0E are taken from those scopes.
 *
 * Everforest uses green for both SQL strings (`string.quoted.single.sql`, and
 * vim's `String`) and functions, and red for both keywords and deletions:
 * base0B === base0D and base08 === base0E, as upstream renders them.
 */
export const everforestDark: AppTheme = {
  name: 'Everforest Dark',
  variant: 'dark',
  author: 'Sainnhe Park',
  source: 'https://github.com/sainnhe/everforest-vscode',
  palette: {
    base00: '#2d353b', // Default Background          -> bg0 (`editor.background`)
    base01: '#343f44', // Lighter Background          -> bg1 (vim `CursorLine`, `Folded`)
    base02: '#475258', // Selection Background        -> bg3 (`editor.selectionBackground`)
    base03: '#859289', // Comments, Line Highlighting -> grey1 (`comment`)
    base04: '#9da9a0', // Dark Foreground             -> grey2 (`statusBar.foreground`)
    base05: '#d3c6aa', // Default Foreground          -> fg (`editor.foreground`)
    base06: '#e6e2cc', // Light Foreground            -> light bg3 (tinted yaml, no dark counterpart)
    base07: '#fdf6e3', // Lightest Foreground         -> light bg0 (tinted yaml, no dark counterpart)
    base08: '#e67e80', // Variables, Diff Deleted     -> red (`markup.deleted.diff`, vim `Error`)
    base09: '#d699b6', // Integers, Boolean, Constants-> purple (`constant.numeric`, `constant.language`)
    base0A: '#7fbbb3', // Classes, Markup Bold        -> blue (`entity.name.type.class`, `storage.type`)
    base0B: '#a7c080', // Strings, Diff Inserted      -> green (`string.quoted.single.sql`, `markup.inserted.diff`)
    base0C: '#83c092', // Support, Regex, Escape      -> aqua (`support.module`, `support.other.module`)
    base0D: '#a7c080', // Functions, Methods          -> green (`entity.name.function`, `support.function`)
    base0E: '#e67e80', // Keywords, Storage           -> red (`keyword`)
    base0F: '#9da9a0', // Deprecated, Embedded tags   -> grey2 (tinted yaml, no upstream scope)
  },
};
