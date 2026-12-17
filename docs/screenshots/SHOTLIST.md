# README screenshots

All four are captured from the Electron app in dev mode, on the sample database it ships. The Screenshots workflow retakes them at every release and commits them to `main` when they changed. To see them after a change:

```sh
yarn screenshots   # Node 26, Python with Pillow and, on Linux, xvfb-run; no other Tiana instance running
```

The script starts the app on a throwaway profile, opens the sample with the welcome page's "Explore" button, stages the rest through the app's own `window.config` calls (column order and widths, filter, dates in local time, theme, panel size), then drives it over the devtools protocol and quits.

| File              | What                                                                                                                                                                                                     | Theme                                                                                                                     | Note                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `hero.webp`       | The whole window on `article`, filtered on `statut <> 'archive'`, columns reordered to show a status, a foreign key and the label of its row, a datetime and its NULLs, numbers, a decimal and a boolean | Dracula                                                                                                                   | 1200 × 760 css px at 1.5×.                                   |
| `sql-editor.webp` | The SQL page, typed up to `WHERE a.` so the suggest widget lists `article`'s columns                                                                                                                     | Dracula                                                                                                                   | Cropped to the Query region.                                 |
| `chart.webp`      | Monthly reads from `vue_audience_mensuelle`, flipped to a chart on the axes it picks itself                                                                                                              | Dracula                                                                                                                   | Cropped to the Result region, with the editor shrunk to 28%. |
| `themes.webp`     | The top-left corner of the hero window in nine themes, a checkerboard of five dark and four light                                                                                                        | Dracula, Unikitty Light, Tokyo Night Dark / Solarized Light, Nord, Catppuccin Latte / Monokai, Gruvbox Light, Outrun Dark | Nine 400 × 270 css px crops at 1.5×, in a 3 × 3 grid.        |

The window is emulated at 1200 css px and a 1.5 scale factor, the 1800 px the README shows at 900, so nothing is upscaled. The two dev-only marks are hidden before each capture: the path bar through its View › Developer tools menu item, the "(dev mode)" label of the title bar with an inline style.

**Two runs on one machine write the same bytes**, or every release would commit new images. What would change is pinned in the script: the hover of the fourth row of `hero.webp`, the time zone (Europe/Paris), the duration of the query in `chart.webp` (4 ms), the caret and the scrollbar in `sql-editor.webp`. The monospace font is the system's and each machine draws its text its own way, so the committed images are the workflow's: run by hand to look at a change, not to commit it. The workflow can also be started by hand, on the branch it is given.

On Linux the app runs on a virtual screen (`xvfb-run`: `xorg-x11-server-Xvfb` on Fedora, `xvfb` on Debian), so no window shows up, the real mouse and keyboard cannot reach it, and the colours are the theme's own, whatever the colour profile of the display. On macOS and Windows the window opens, so leave it alone until it closes.

The images are in Git LFS (`.gitattributes`): without git-lfs, a clone holds small text files in their place.
