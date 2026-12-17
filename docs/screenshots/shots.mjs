// The README screenshots, from the Electron app in dev mode on the sample database it ships.
// A throwaway profile opens it, then every shot is driven through the devtools protocol.
//
//   yarn screenshots
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const PAGE_PORT = 9222;
const MAIN_PORT = 9229;
const CONNECTION = 'le-fil-sample';
const DATABASE = 'main';
const TABLE = 'article';
// 1200 css px at 1.5 gives the 1800 px the README shows at 900
const VIEWPORT = { width: 1200, height: 760, deviceScaleFactor: 1.5 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function isListening(port) {
  try {
    await fetch(`http://localhost:${port}/json/list`);
    return true;
  } catch {
    return false;
  }
}

async function until(what, check, timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs;

  while (Date.now() < end) {
    const value = await check().catch(() => null);

    if (value) {
      return value;
    }

    await sleep(250);
  }

  throw new Error(`timed out waiting for ${what}`);
}

async function connect(port, isTarget) {
  const targets = await (
    await fetch(`http://localhost:${port}/json/list`)
  ).json();
  const ws = new WebSocket(targets.find(isTarget).webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
  });
  await new Promise((r) => ws.addEventListener('open', r));
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, (msg) =>
        msg.error
          ? reject(new Error(`${method}: ${msg.error.message}`))
          : resolve(msg.result)
      );
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });

    if (exceptionDetails) {
      throw new Error(
        exceptionDetails.exception?.description ?? exceptionDetails.text
      );
    }

    return result.value;
  };

  return { send, evaluate, close: () => ws.close() };
}

if ((await isListening(PAGE_PORT)) || (await isListening(MAIN_PORT))) {
  throw new Error(
    `ports ${PAGE_PORT}/${MAIN_PORT} are taken: quit the other Tiana instance first`
  );
}

const profile = mkdtempSync(join(tmpdir(), 'tiana-shots-'));
// a virtual screen: no window shows up, and the real mouse and keyboard cannot reach the app
const virtualScreen = process.platform === 'linux';
const [command, ...args] = [
  ...(virtualScreen
    ? ['xvfb-run', '--auto-servernum', '--server-args=-screen 0 1920x1200x24']
    : []),
  'yarn',
  'electron-forge',
  'start',
  '--inspect-electron',
  '--',
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${PAGE_PORT}`,
  ...(virtualScreen ? ['--ozone-platform=x11'] : []),
];
// electron-forge quits as soon as its stdin closes, hence the pipe kept open
const app = spawn(command, args, {
  cwd: ROOT,
  env: {
    ...process.env,
    // killed, xvfb-run leaves its temporary directory behind: it goes with the profile
    TMPDIR: profile,
    // the zone `hero` shows its dates in, whatever the machine's
    TZ: 'Europe/Paris',
  },
  stdio: ['pipe', 'ignore', 'inherit'],
  detached: true,
});
const exited = new Promise((r) => app.once('exit', r));

let page;

try {
  await Promise.race([
    until(
      'the app window',
      async () => {
        const targets = await (
          await fetch(`http://localhost:${PAGE_PORT}/json/list`)
        ).json();
        return targets.some(
          (t) => t.type === 'page' && t.url.startsWith('http://localhost:517')
        );
      },
      180_000
    ),
    exited.then((code) => {
      throw new Error(`the app exited with ${code} before its window opened`);
    }),
  ]);

  page = await connect(
    PAGE_PORT,
    (t) => t.type === 'page' && t.url.startsWith('http://localhost:517')
  );
  const main = await connect(MAIN_PORT, (t) => t.type === 'node');
  const { send, evaluate } = page;

  await send('Page.enable');
  await send('Page.bringToFront');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Emulation.setDeviceMetricsOverride', {
    ...VIEWPORT,
    mobile: false,
  });

  const waitFor = (what, expression, timeoutMs) =>
    until(what, () => evaluate(expression), timeoutMs);
  const clickText = (selector, text) =>
    evaluate(`(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.trim() === ${JSON.stringify(text)});
      if (!el) throw new Error('no ${selector} reading ${text}');
      el.click();
    })()`);
  const key = async (key, code, keyCode, { modifiers = 0, text } = {}) => {
    await send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      modifiers,
      text,
    });
    await send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      modifiers,
    });
  };

  const reload = async () => {
    await send('Page.reload');
    await sleep(500);
    await waitFor(
      'the app to render',
      `document.readyState === 'complete' && !!document.querySelector('#App *')`
    );
  };

  const navigate = async (path, readyExpression) => {
    await evaluate(`location.hash = ${JSON.stringify(path)}`);
    await waitFor(path, readyExpression);
  };

  // the path bar comes back on every reload (it starts from `isDev`), and the menu item toggles: check it, then click it off
  const hideDevMarks = async () => {
    await main.evaluate(`(() => {
      const { Menu } = process.mainModule.require('electron');
      const find = (items) => {
        for (const item of items) {
          if (item.label === 'Toggle path bar') return item;
          const inSubmenu = item.submenu && find(item.submenu.items);
          if (inSubmenu) return inSubmenu;
        }
      };
      const item = find(Menu.getApplicationMenu().items);
      item.checked = true;
      item.click();
    })()`);
    await evaluate(`(() => {
      const mark = [...document.querySelectorAll('body *')].find((e) => e.children.length === 0 && e.textContent === '(dev mode)');
      if (mark) mark.style.display = 'none';
    })()`);
    await waitFor(
      'the path bar to hide',
      `![...document.querySelectorAll('body *')].some((e) => e.children.length === 0 && e.textContent === location.hash.slice(1))`
    );
  };

  // forced until the next reload, as `Page.captureScreenshot` can move a pointer's hover to another row
  const forceHover = async (selector) => {
    await send('DOM.enable');
    await send('CSS.enable');
    const { root } = await send('DOM.getDocument');
    const { nodeId } = await send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector,
    });
    await send('CSS.forcePseudoState', {
      nodeId,
      forcedPseudoClasses: ['hover'],
    });
  };

  // `getClip` runs once the marks are hidden: the path bar shifts everything below it
  const capture = async (name, getClip) => {
    await hideDevMarks();
    // the window's corner: the virtual screen starts its pointer in the middle, over the grid or the chart
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
    await sleep(300);
    await evaluate('document.fonts.ready.then(() => true)');
    const clip = await getClip?.();
    const { data } = await send('Page.captureScreenshot', {
      format: 'png',
      ...(clip && { clip: { ...clip, scale: 1 } }),
    });
    writeFileSync(join(profile, `${name}.png`), Buffer.from(data, 'base64'));
    console.log('captured', name);
  };

  // from a region's name to the bottom right of the window, or `height` css px down
  const regionClip = (name, height) =>
    evaluate(`(() => {
      const title = [...document.querySelectorAll('body *')].find((e) => e.children.length === 0 && e.textContent.trim() === ${JSON.stringify(name)});
      const r = title.getBoundingClientRect();
      const x = r.x - 18, y = r.y - 12;
      return { x, y, width: innerWidth - x, height: ${height ?? 'innerHeight - y'} };
    })()`);

  const typeInEditor = async (text) => {
    await waitFor(
      'the SQL editor',
      `!!document.querySelector('.monaco-editor .native-edit-context')`
    );
    await evaluate(
      `document.querySelector('.monaco-editor .native-edit-context').focus()`
    );
    await key('a', 'KeyA', 65, { modifiers: 2 });
    await send('Input.insertText', { text });
  };

  // a new profile opens on the welcome page, in English
  await waitFor(
    'the welcome page',
    `[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Explore')`
  );
  await clickText('button', 'Explore');
  await waitFor(
    'the connection',
    `location.hash.startsWith('#/connections/${CONNECTION}/')`
  );

  // what each type looks like, side by side: a status, a foreign key and its label, a datetime and its NULLs, numbers, a decimal, a boolean, JSON
  const order = [
    'id',
    'titre',
    'statut',
    'auteur_id',
    'publie_le',
    'vues',
    'note_moyenne',
    'en_une',
    'metadonnees',
  ];
  const displayAfter = Object.fromEntries(
    order.slice(1).map((column, index) => [column, order[index]])
  );
  const widths = {
    id: 56,
    titre: 160,
    statut: 96,
    auteur_id: 128,
    vues: 65,
    note_moyenne: 125,
    en_une: 75,
  };
  await evaluate(`(async () => {
    await window.config.setColumnsDisplayAfter('${CONNECTION}', '${DATABASE}', '${TABLE}', ${JSON.stringify(displayAfter)});
    for (const [column, width] of Object.entries(${JSON.stringify(widths)})) {
      await window.config.setColumnWidth('${CONNECTION}', '${DATABASE}', '${TABLE}', column, width);
    }
    await window.config.setTableFilter('${CONNECTION}', '${DATABASE}', '${TABLE}', "statut <> 'archive'");
    await window.config.setDateDisplay('local');
  })()`);

  const tablePath = `#/connections/${CONNECTION}/${DATABASE}/tables/${TABLE}`;
  // the rows, then what comes after them: the labels of the foreign keys, and the colors of the filter
  const gridReady = `document.querySelectorAll('tbody tr').length > 10
    && !!document.querySelector('.tg-row [data-label]')
    && new Set([...document.querySelectorAll('.view-line span span')].map((e) => e.className)).size > 1`;
  const showTable = async (theme) => {
    await evaluate(`window.config.changeTheme(${JSON.stringify(theme)})`);
    await evaluate(`location.hash = ${JSON.stringify(tablePath)}`);
    await reload();
    await waitFor(`the ${TABLE} grid`, gridReady);
  };

  // hero: the whole window, as if the mouse were on the fourth row
  await showTable('Dracula');
  await forceHover('.tg-row:nth-child(4)');
  await capture('hero');

  // themes: the top-left corner of the same window in nine themes, a checkerboard of five dark and four light
  const THEMES = [
    ['Dracula', 'Unikitty Light', 'Tokyo Night Dark'],
    ['Solarized Light', 'Nord', 'Catppuccin Latte'],
    ['Monokai', 'Gruvbox Light', 'Outrun Dark'],
  ];
  const corner = { x: 0, y: 0, width: 400, height: 270 };
  for (const [index, theme] of THEMES.flat().entries()) {
    await showTable(theme);
    await capture(`theme-${index}`, () => corner);
  }

  // sql-editor: retyped up to `WHERE a.` so the suggest widget opens on the alias
  await evaluate(`window.config.changeTheme('Dracula')`);
  await reload();
  const sqlPath = `#/connections/${CONNECTION}/${DATABASE}/sql`;
  const sqlReady = `[...document.querySelectorAll('button')].some((b) => b.textContent.trim().startsWith('Run'))`;
  await navigate(sqlPath, sqlReady);
  await typeInEditor(
    'SELECT a.titre, au.nom, au.prenom\nFROM article a\nJOIN auteur au ON a.auteur_id = au.id\nWHERE a'
  );
  await sleep(300);
  await key('.', 'Period', 190, { text: '.' });
  await waitFor(
    'the suggest widget and the italic of the aliases',
    `!!document.querySelector('.monaco-editor .suggest-widget.visible') && !!document.querySelector('.view-line .mtki')`
  );
  await sleep(500);
  // what moves on its own: the caret blinks, and the widget's scrollbar fades away once it opened
  await evaluate(`(() => {
    const style = document.createElement('style');
    style.textContent = '.monaco-editor .cursor { visibility: visible !important; } .suggest-widget .scrollbar { display: none !important; }';
    document.head.append(style);
  })()`);
  await capture('sql-editor', () => regionClip('Query', 322));

  // chart: a raw SQL result flipped to a chart, on the axes it picks itself, with the editor shrunk to leave the result the room
  await evaluate(`window.config.setPanelSize('sqlEditor', '28%')`);
  await reload();
  await navigate(sqlPath, sqlReady);
  await typeInEditor(
    'SELECT mois, SUM(lectures) AS lectures, SUM(lecteurs_identifies) AS lecteurs_identifies\nFROM vue_audience_mensuelle\nGROUP BY mois\nORDER BY mois'
  );
  await key('Escape', 'Escape', 27);
  await evaluate(
    `[...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('Run')).click()`
  );
  await waitFor(
    'the result',
    `[...document.querySelectorAll('label, .ant-segmented-item')].some((e) => e.textContent.trim() === 'Chart')`
  );
  await clickText('.ant-segmented-item', 'Chart');
  // the chart alone holds the role: the svg of an icon has none
  await waitFor('the chart', `!!document.querySelector('svg[role="img"]')`);
  await sleep(1500);
  // the duration of the query, the one thing a run changes from the last
  await evaluate(`(() => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (!/ \\d+ ms$/.test(texts.nextNode().data));
    texts.currentNode.data = texts.currentNode.data.replace(/\\d+ ms$/, '4 ms');
  })()`);
  await capture('chart', () => regionClip('Result'));

  // lossless WebP: the very pixels of the captures, at 40 % of their weight
  execFileSync(
    'python3',
    [
      '-c',
      `
import sys
from PIL import Image
captures, columns, count = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
def read(name):
    return Image.open(f'{captures}/{name}.png').convert('RGB')
tiles = [read(f'theme-{i}') for i in range(count)]
w, h = tiles[0].size
themes = Image.new('RGB', (columns * w, -(-count // columns) * h))
for i, tile in enumerate(tiles):
    themes.paste(tile, ((i % columns) * w, (i // columns) * h))
shots = {name: read(name) for name in ('hero', 'sql-editor', 'chart')}
for name, shot in {**shots, 'themes': themes}.items():
    shot.save(f'{name}.webp', lossless=True, method=6)
    print('wrote', f'{name}.webp', shot.size)
`,
      profile,
      String(THEMES[0].length),
      String(THEMES.flat().length),
    ],
    { cwd: HERE, stdio: 'inherit' }
  );

  page.close();
  main.close();
} catch (error) {
  if (page) {
    const failure = join(tmpdir(), 'tiana-shots-failure.png');
    const { data } = await page.send('Page.captureScreenshot', {
      format: 'png',
    });
    writeFileSync(failure, Buffer.from(data, 'base64'));
    console.error(
      `failed on ${await page.evaluate('location.href')}, the window is in ${failure}`
    );
  }
  throw error;
} finally {
  if (app.exitCode === null) {
    process.kill(-app.pid, 'SIGTERM');
    await exited;
  }

  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
