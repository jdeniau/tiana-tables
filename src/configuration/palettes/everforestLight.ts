import { AppTheme } from './types';

/**
 * Everforest Light, medium contrast. The ramp base00–base07 is copied from the
 * tinted-theming spec, whose values are the vim palette's:
 *  - https://github.com/tinted-theming/schemes/blob/spec-0.11/base16/everforest-light-medium.yaml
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
export const everforestLight: AppTheme = {
  name: 'Everforest Light',
  variant: 'light',
  author: 'Sainnhe Park',
  source: 'https://github.com/sainnhe/everforest-vscode',
  palette: {
    base00: '#fdf6e3', // Default Background          -> bg0 (`editor.background`)
    base01: '#f4f0d9', // Lighter Background          -> bg1 (vim `CursorLine`, `Folded`)
    base02: '#e6e2cc', // Selection Background        -> bg3 (`editor.selectionBackground`)
    base03: '#939f91', // Comments, Line Highlighting -> grey1 (`comment`)
    base04: '#829181', // Dark Foreground             -> grey2 (`statusBar.foreground`)
    base05: '#5c6a72', // Default Foreground          -> fg (`editor.foreground`)
    base06: '#475258', // Light Foreground            -> dark bg3 (tinted yaml, no light counterpart)
    base07: '#2d353b', // Lightest Foreground         -> dark bg0 (tinted yaml, no light counterpart)
    base08: '#f85552', // Variables, Diff Deleted     -> red (`markup.deleted.diff`, vim `Error`)
    base09: '#df69ba', // Integers, Boolean, Constants-> purple (`constant.numeric`, `constant.language`)
    base0A: '#3a94c5', // Classes, Markup Bold        -> blue (`entity.name.type.class`, `storage.type`)
    base0B: '#8da101', // Strings, Diff Inserted      -> green (`string.quoted.single.sql`, `markup.inserted.diff`)
    base0C: '#35a77c', // Support, Regex, Escape      -> aqua (`support.module`, `support.other.module`)
    base0D: '#8da101', // Functions, Methods          -> green (`entity.name.function`, `support.function`)
    base0E: '#f85552', // Keywords, Storage           -> red (`keyword`)
    base0F: '#829181', // Deprecated, Embedded tags   -> grey2 (tinted yaml, no upstream scope)
  },
};
