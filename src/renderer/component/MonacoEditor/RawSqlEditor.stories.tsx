import { type ReactNode, useEffect, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useQueryClient } from '@tanstack/react-query';
import type monaco from 'monaco-editor';
import { expect, fn, waitFor } from 'storybook/test';
import { styled } from 'styled-components';
import { AllColumnsContextProvider } from '../../../contexts/AllColumnsContext';
import { ForeignKeysContextProvider } from '../../../contexts/ForeignKeysContext';
import { TableListContextProvider } from '../../../contexts/TableListContext';
import {
  type ColumnDetail,
  type Relation,
  RelationKind,
} from '../../../sql/dialect/metadata';
import { DatabaseEngine } from '../../../sql/engine';
import {
  Clause,
  type QueryHistoryContent,
} from '../../../sql/history/recordedStatement';
import { queryKeys } from '../../queryKeys';
import { size } from '../../theme';
import { RegionBody } from '../Style/Region';
import { RawSqlEditor } from './RawSqlEditor';

/** a region two lines high, as short as the filters of a table page */
const ShortRegion = styled.div`
  height: calc(2 * ${size.line});
`;

/** the tables the completion proposes */
function tables(...names: Array<string>): Array<Relation> {
  return names.map((name) => ({ name, kind: RelationKind.Table }));
}

/** the schema the completion reads: a table and a column */
function column(table: string, name: string): ColumnDetail {
  return {
    table,
    name,
    nullable: true,
    generated: false,
    binary: false,
    hasJsonType: false,
    allowedValues: [],
    multiValued: false,
  };
}

/** the editor of the story, once Monaco has loaded and mounted it */
async function findEditor(): Promise<monaco.editor.ICodeEditor> {
  const { editor } = await import('monaco-editor');

  return waitFor(
    () => {
      const [mounted] = editor.getEditors();

      if (!mounted) {
        throw new Error('Monaco has not mounted yet');
      }

      return mounted;
    },
    // its first load takes a few seconds
    { timeout: 10_000 }
  );
}

const meta: Meta<typeof RawSqlEditor> = {
  component: RawSqlEditor,
  args: {
    engine: DatabaseEngine.MySQL,
    style: { width: '100vw', height: '35vh' },
  },
  decorators: [
    (Story) => (
      <ForeignKeysContextProvider foreignKeys={[]} database="db">
        <TableListContextProvider tableList={tables('employe', 'title')}>
          <AllColumnsContextProvider
            allColumns={[
              column('employe', 'id'),
              column('employe', 'gender'),
              column('employe', 'title_id'),
              column('title', 'id'),
              column('title', 'title'),
            ]}
          >
            <Story />
          </AllColumnsContextProvider>
        </TableListContextProvider>
      </ForeignKeysContextProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof RawSqlEditor>;

/*
 *👇 Render functions are a framework specific feature to allow you control on how the component renders.
 * See https://storybook.js.org/docs/api/csf
 * to learn how to use render functions.
 */
export const Primary: Story = {
  args: {
    defaultValue: `SELECT *
FROM employe e
JOIN title ON e.title_id = title.id
WHERE e.gender = 'F' -- test comment
  AND titles.title = 'Senior Engineer'
LIMIT 10;`,
  },
};

const onCaretStatementChange = fn();

/** several statements: the one the caret sits in is the one Ctrl+Enter runs, and the one whose result the page shows */
export const SeveralStatements: Story = {
  args: {
    defaultValue: `SELECT * FROM employe WHERE gender = 'F';

-- count them
SELECT COUNT(*) FROM employe;

UPDATE title SET title = 'Engineer' WHERE id = 1;`,
    onCaretStatementChange,
  },
  play: async () => {
    onCaretStatementChange.mockClear();
    const editor = await findEditor();

    // reported once the editor listens to its caret, first where it mounts
    await waitFor(() =>
      expect(onCaretStatementChange).toHaveBeenLastCalledWith(
        "0:SELECT * FROM employe WHERE gender = 'F'"
      )
    );

    editor.setPosition({ lineNumber: 4, column: 3 });
    await expect(onCaretStatementChange).toHaveBeenLastCalledWith(
      '0:-- count them\nSELECT COUNT(*) FROM employe'
    );

    // a move within the statement reports nothing: the tab picked stays shown
    const reported = onCaretStatementChange.mock.calls.length;
    editor.setPosition({ lineNumber: 4, column: 10 });
    await expect(onCaretStatementChange.mock.calls.length).toBe(reported);
  },
};

/** a pointer event at the middle of a line, as a mouse sends it */
function pointerAt(
  editor: monaco.editor.ICodeEditor,
  type: string,
  lineNumber: number
): PointerEvent {
  const box = editor.getDomNode()?.getBoundingClientRect();
  const at = editor.getScrolledVisiblePosition({ lineNumber, column: 5 });

  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    clientX: (box?.left ?? 0) + (at?.left ?? 0),
    clientY: (box?.top ?? 0) + (at?.top ?? 0) + (at?.height ?? 0) / 2,
  });
}

const onDraggedCaretChange = fn();

/** a selection dragged across statements reports the one it ends in once the mouse is released, not those it crosses */
export const DraggedSelection: Story = {
  args: {
    ...SeveralStatements.args,
    onCaretStatementChange: onDraggedCaretChange,
  },
  play: async () => {
    onDraggedCaretChange.mockClear();
    const editor = await findEditor();

    await waitFor(() => expect(onDraggedCaretChange).toHaveBeenCalled());
    const reported = onDraggedCaretChange.mock.calls.length;

    // a browser sends the pointer's press, then the mouse's: Monaco reads the second
    const press = pointerAt(editor, 'pointerdown', 1);
    const pressed = document.elementFromPoint(press.clientX, press.clientY);
    pressed?.dispatchEvent(press);
    pressed?.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        detail: 1,
        button: 0,
        buttons: 1,
        clientX: press.clientX,
        clientY: press.clientY,
      })
    );
    // Monaco follows the drag on its lines, or on the window where it cannot capture the pointer
    const lines = editor.getDomNode()?.querySelector('.view-lines');
    lines?.dispatchEvent(pointerAt(editor, 'pointermove', 4));
    await waitFor(() => expect(editor.getPosition()?.lineNumber).toBe(4));
    await expect(onDraggedCaretChange.mock.calls.length).toBe(reported);

    lines?.dispatchEvent(pointerAt(editor, 'pointerup', 4));
    await expect(onDraggedCaretChange).toHaveBeenLastCalledWith(
      '0:-- count them\nSELECT COUNT(*) FROM employe'
    );
  },
};

export const WithTablesAnsForeignKeys: Story = {
  args: {
    defaultValue: `SELECT *
FROM employe e
JOIN 
`,
  },
  decorators: [
    (Story) => (
      <ForeignKeysContextProvider
        foreignKeys={[
          {
            constraintName: 'fk_employe_title',
            table: 'employe',
            column: 'title_id',
            referencedDatabase: 'db',
            referencedTable: 'title',
            referencedColumn: 'id',
          },
          {
            constraintName: 'fk_planning_employe',
            table: 'planning',
            column: 'employe_id',
            referencedDatabase: 'db',
            referencedTable: 'employe',
            referencedColumn: 'id',
          },
        ]}
        database="db"
      >
        <TableListContextProvider
          tableList={tables('employe', 'title', 'planning')}
        >
          <Story />
        </TableListContextProvider>
      </ForeignKeysContextProvider>
    ),
  ],
};

/** the table filter: the editor holds the body of a `WHERE` clause, no more */
export const AsATableFilter: Story = {
  args: {
    defaultValue: `e.gender = 'F'`,
    queryPrefix: 'SELECT * FROM `employe` e WHERE ',
    monacoOptions: { lineNumbers: 'off' },
  },
};

/** the suggestions overflow a region shorter than them, over what follows it */
export const SuggestionsOverflowTheRegion: Story = {
  args: {
    autoFocus: true,
    defaultValue: 'SELECT * FROM employe WHERE ',
    style: { height: '100%' },
  },
  decorators: [
    (Story) => (
      <ShortRegion>
        <RegionBody>
          <Story />
        </RegionBody>
      </ShortRegion>
    ),
  ],
  play: async ({ canvas }) => {
    const editor = await findEditor();

    editor.trigger('keyboard', 'editor.action.triggerSuggest', {});

    const list = await canvas.findByRole('listbox');
    const options = await canvas.findAllByRole('option');
    const { x, y, width, height } =
      options[options.length - 1].getBoundingClientRect();

    await expect(options.length).toBeGreaterThan(3);
    await expect(
      list.contains(document.elementFromPoint(x + width / 2, y + height / 2))
    ).toBe(true);
  },
};

/** the right-click menu, painted as the grid's though Monaco mounts it outside its own element */
export const ContextMenu: Story = {
  args: Primary.args,
  play: async ({ canvasElement }) => {
    const editor = await findEditor();

    editor.trigger('mouse', 'editor.action.showContextMenu', {});

    // in a shadow root, which the queries of `canvas` do not enter; its scroller holds the background
    const menu = await waitFor(() => {
      const opened = canvasElement
        .querySelector('.shadow-root-host')
        ?.shadowRoot?.querySelector('.monaco-scrollable-element');

      if (!opened) {
        throw new Error('the menu has not opened yet');
      }

      return opened;
    });

    await expect(menu).toHaveTextContent('Command Palette');
    await expect(getComputedStyle(menu).backgroundColor).toBe(
      getComputedStyle(editor.getDomNode()!).backgroundColor
    );
    // the hairline of the app's popups, in place of Monaco's blurred shadow
    await expect(getComputedStyle(menu.parentElement!).boxShadow).toContain(
      ' 0px 0px 0px 1px'
    );
  },
};

/** the SQL page: focused once mounted, the caret after the last character and scrolled into view */
export const AutoFocus: Story = {
  args: {
    autoFocus: true,
    defaultValue: `${'SELECT * FROM employe;\n'.repeat(40)}SELECT * FROM title;`,
  },
  play: async () => {
    const editor = await findEditor();

    await expect(editor.hasTextFocus()).toBe(true);
    await expect(editor.getPosition()).toEqual({ lineNumber: 41, column: 21 });
    await expect(editor.getScrollTop()).toBeGreaterThan(0);
  },
};

/** a history whose most run select list on `employe` alone is its id and gender */
const HISTORY: QueryHistoryContent = {
  runs: [],
  blocks: [
    {
      clause: Clause.Select,
      sql: 'SELECT e.id, e.gender',
      shape: 'SELECT employe . id , employe . gender',
      aliases: { e: 'employe' },
      runCount: 4,
    },
  ],
};

/** the history, loaded before the editor mounts */
function WithHistory({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  useState(() =>
    queryClient.setQueryData(queryKeys.queryHistory('', ''), HISTORY)
  );

  return children;
}

/** the history, loaded once the editor has the focus */
function WithLateHistory({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const loading = setTimeout(
      () => queryClient.setQueryData(queryKeys.queryHistory('', ''), HISTORY),
      500
    );

    return () => clearTimeout(loading);
  }, [queryClient]);

  return children;
}

/** the ghost text the editor shows: Monaco draws its first line on the caret's, those below it in a zone of their own */
function ghostText(canvasElement: HTMLElement): string {
  const textOf = (selector: string) =>
    [...canvasElement.querySelectorAll(selector)]
      .map((element) => element.textContent)
      .join('')
      // Monaco draws a space as a non-breaking one
      .replaceAll('\u00a0', ' ');

  return [textOf('.ghost-text-decoration'), textOf('.ghost-text')]
    .filter(Boolean)
    .join('\n');
}

/**
 * Waits out the 50 ms Monaco gives a ghost text before announcing it to screen readers:
 * a ghost text that changes sooner rejects that wait, and nothing catches it.
 */
function announced(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 100));
}

/** the SQL page reached from a table: the ghost text starts a query on it, its usual columns first, before anything is typed */
export const StartingQuery: Story = {
  args: { autoFocus: true, defaultValue: '', startingTable: 'employe' },
  decorators: [
    (Story) => (
      <WithHistory>
        <Story />
      </WithHistory>
    ),
  ],
  play: async ({ canvasElement }) => {
    const editor = await findEditor();

    await waitFor(() =>
      expect(ghostText(canvasElement)).toBe(
        'SELECT e.id, e.gender\nFROM employe e'
      )
    );
    await announced();

    editor.trigger('keyboard', 'editor.action.inlineSuggest.showNext', {});
    await waitFor(() =>
      expect(ghostText(canvasElement)).toBe('SELECT *\nFROM employe e')
    );
    await announced();

    editor.trigger('keyboard', 'type', { text: 'select *' });
    await waitFor(() =>
      expect(ghostText(canvasElement)).toBe('FROM employe e')
    );
    await announced();

    editor.trigger('keyboard', 'editor.action.inlineSuggest.commit', {});
    await expect(editor.getValue()).toBe('select *\nFROM employe e');
  },
};

/** the history loading after the editor took the focus: the ghost text waits for it, with nothing typed */
export const StartingQueryOnceHistoryLoads: Story = {
  args: StartingQuery.args,
  decorators: [
    (Story) => (
      <WithLateHistory>
        <Story />
      </WithLateHistory>
    ),
  ],
  play: async ({ canvasElement }) => {
    const editor = await findEditor();

    await waitFor(() => expect(editor.hasTextFocus()).toBe(true));
    await expect(ghostText(canvasElement)).toBe('');
    await waitFor(
      () =>
        expect(ghostText(canvasElement)).toBe(
          'SELECT e.id, e.gender\nFROM employe e'
        ),
      { timeout: 3_000 }
    );
    await announced();
  },
};
