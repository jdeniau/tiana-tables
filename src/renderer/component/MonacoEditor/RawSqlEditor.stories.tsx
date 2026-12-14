import type { Meta, StoryObj } from '@storybook/react-vite';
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
        "SELECT * FROM employe WHERE gender = 'F'"
      )
    );

    editor.setPosition({ lineNumber: 4, column: 3 });
    await expect(onCaretStatementChange).toHaveBeenLastCalledWith(
      '-- count them\nSELECT COUNT(*) FROM employe'
    );

    // a move within the statement reports nothing: the tab picked stays shown
    const reported = onCaretStatementChange.mock.calls.length;
    editor.setPosition({ lineNumber: 4, column: 10 });
    await expect(onCaretStatementChange.mock.calls.length).toBe(reported);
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
