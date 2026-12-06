import { type KeyboardEvent, ReactElement, ReactNode, useState } from 'react';
import { CloseOutlined } from '@ant-design/icons';
import { Button, Checkbox, Input, Select } from 'antd';
import { styled } from 'styled-components';
import type { DisplayAfterByTable } from '../../../configuration/columnOrder';
import { useTranslation } from '../../../i18n';
import { type ErrorLike, isErrorLike } from '../../../sql/errorSerializer';
import type { InsertedValue } from '../../../sql/insertRow';
import type { ResultField } from '../../../sql/resultField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import {
  commentForeground,
  emphasisForeground,
  fontSize,
  foreground,
  selection,
  space,
} from '../../theme';
import { KeyboardShortcut, ShortcutModifier } from '../KeyboardShortcut';
import SqlErrorComponent from '../Query/SqlErrorComponent';
import { NoField, PanelTools } from '../RowDetailPanel/RowDetailPanel';
import { ActionButton } from '../Style/ActionButton';
import {
  Region,
  RegionBody,
  RegionFoot,
  RegionGroup,
  RegionHeader,
  RegionMeta,
  RegionName,
  RegionTools,
} from '../Style/Region';
import { useForeignKeyLabels } from '../useForeignKeyLabels';
import {
  DraftMode,
  type FieldDraft,
  type InsertColumn,
  hasDefault,
  initialDraft,
  insertedValues,
  isRequired,
  typed,
  withDefault,
  withNull,
} from './insertDraft';
import { useInsertColumns } from './useInsertColumns';

/** pressed with Ctrl (⌘ on macOS), the key that inserts, as it saves a cell */
const INSERT_KEY = 'Enter';

/** past this pause in the typing, a foreign key is looked up */
const LOOKUP_DELAY_MS = 300;

type Drafts = Readonly<Record<string, FieldDraft>>;

interface InsertRowPanelProps {
  database: string;
  tableName: string;
  /** the fields of the grid, whose order the new row's follow */
  fields: ReadonlyArray<ResultField>;
  /** given, a foreign key shows the label of the row it points at, as in the grid */
  displayAfterByTable?: DisplayAfterByTable;
  /** rejects with what the server answered, which the panel shows */
  onInsert: (values: Array<InsertedValue>) => Promise<void>;
  onClose: () => void;
}

/** The side panel in which a new row is written, before it is inserted into the table. */
export function InsertRowPanel({
  database,
  tableName,
  fields,
  displayAfterByTable,
  onInsert,
  onClose,
}: InsertRowPanelProps): ReactElement {
  const { t } = useTranslation();
  const { columns, error: structureError } = useInsertColumns(
    database,
    tableName,
    fields.map(({ name }) => name)
  );
  const [drafts, setDrafts] = useState<Drafts>({});
  const [query, setQuery] = useState('');
  const [isInserting, setIsInserting] = useState(false);
  const [insertError, setInsertError] = useState<ErrorLike | null>(null);

  // the label of the row a typed key points at, asked as the grid asks it
  const settled = useDebouncedValue(drafts, LOOKUP_DELAY_MS);
  const labels = useForeignKeyLabels(
    [typedRow(settled)],
    fields,
    false,
    displayAfterByTable
  );

  const draftOf = (column: InsertColumn): FieldDraft =>
    drafts[column.name] ?? initialDraft(column);
  const setDraft = (name: string, draft: FieldDraft): void =>
    setDrafts({ ...drafts, [name]: draft });

  const required = columns?.filter(isRequired) ?? [];
  const firstToFill =
    required[0] ?? columns?.find((column) => !column.generated);
  const needle = query.trim().toLowerCase();
  const shown =
    columns?.filter(
      (column) =>
        column.name.toLowerCase().includes(needle) ||
        draftOf(column).text.toLowerCase().includes(needle)
    ) ?? [];

  const insert = async (): Promise<void> => {
    if (!columns || isInserting) {
      return;
    }

    setIsInserting(true);
    setInsertError(null);

    try {
      await onInsert(insertedValues(columns, drafts));
    } catch (error) {
      setIsInserting(false);

      if (!isErrorLike(error)) {
        throw error;
      }

      // the draft stays, to be fixed
      setInsertError(error);
    }
  };

  // in the capture phase, so that the panel claims the key before a Select does
  const handleKeyDownCapture = (event: KeyboardEvent): void => {
    if (
      event.key === INSERT_KEY &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey
    ) {
      event.preventDefault();
      event.stopPropagation();
      void insert();
    }
  };

  // an open list stops the Escape that closes it
  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  const meta = [
    tableName,
    required.length > 0 &&
      t('table.insert.required', { count: required.length }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Region
      as="aside"
      aria-label={t('table.insert.title')}
      onKeyDownCapture={handleKeyDownCapture}
      onKeyDown={handleKeyDown}
    >
      <RegionHeader>
        <RegionGroup>
          <RegionName>{t('table.insert.title')}</RegionName>
          <RegionMeta>{meta}</RegionMeta>
        </RegionGroup>

        <RegionTools>
          <Button
            type="text"
            size="small"
            icon={<CloseOutlined />}
            aria-label={t('table.insert.close')}
            title={t('table.insert.close')}
            onClick={onClose}
          />
        </RegionTools>
      </RegionHeader>

      <PanelTools>
        <Input
          size="small"
          allowClear
          value={query}
          placeholder={t('table.rowDetail.filter')}
          aria-label={t('table.rowDetail.filter')}
          onChange={(event) => setQuery(event.target.value)}
        />
      </PanelTools>

      <RegionBody>
        {structureError && <PanelError error={structureError} />}
        {insertError && <PanelError error={insertError} />}

        {columns && shown.length === 0 && (
          <NoField>{t('table.rowDetail.noField')}</NoField>
        )}

        {shown.map((column) => {
          const draft = draftOf(column);
          const label =
            draft.mode === DraftMode.Value
              ? labels.get(column.name)?.(typedRow(settled))
              : undefined;

          return (
            <InsertField
              key={column.name}
              column={column}
              draft={draft}
              // a label is shown once its key has stopped changing
              label={settled[column.name] === draft ? label : undefined}
              autoFocus={column === firstToFill}
              disabled={isInserting}
              onChange={(next) => setDraft(column.name, next)}
            />
          );
        })}
      </RegionBody>

      <RegionFoot>
        <FootHint>{t('table.insert.hint')}</FootHint>
        <ActionButton
          size="small"
          loading={isInserting}
          disabled={!columns}
          onClick={() => void insert()}
        >
          {t('table.insert.submit')}
          <KeyboardShortcut
            modifier={ShortcutModifier.CmdOrCtrl}
            pressedKey={INSERT_KEY}
          />
        </ActionButton>
      </RegionFoot>
    </Region>
  );
}

/** The values typed, by column: what the label of a foreign key is looked up by. */
function typedRow(drafts: Drafts): Record<string, string> {
  return Object.fromEntries(
    Object.entries(drafts).flatMap(([name, { mode, text }]) =>
      mode === DraftMode.Value && text !== '' ? [[name, text]] : []
    )
  );
}

/** One column of the new row: its name and type, its two checkboxes, then the field. */
function InsertField({
  column,
  draft,
  label,
  autoFocus,
  disabled,
  onChange,
}: {
  column: InsertColumn;
  draft: FieldDraft;
  /** the label of the row a foreign key points at */
  label: string | undefined;
  autoFocus: boolean;
  disabled: boolean;
  onChange: (draft: FieldDraft) => void;
}): ReactElement {
  const { t } = useTranslation();
  const required = isRequired(column);

  const typeText = [
    required && t('table.insert.type.required'),
    column.unique && t('table.insert.type.unique'),
    column.references
      ? `→ ${column.references}`
      : column.allowedValues.length > 0
        ? t('table.insert.type.enum', { count: column.allowedValues.length })
        : column.type,
    column.autoIncrement && t('table.insert.type.autoIncrement'),
    column.generated && t('table.insert.type.generated'),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <FieldBox>
      <FieldHead>
        <FieldName>{column.name}</FieldName>
        <FieldType data-required={required || undefined} title={column.type}>
          {typeText}
        </FieldType>

        {!column.generated && (
          <FieldChecks>
            {hasDefault(column) && (
              <SmallCheckbox
                checked={draft.mode === DraftMode.Default}
                disabled={disabled}
                onChange={(event) =>
                  onChange(withDefault(event.target.checked))
                }
              >
                {t('table.insert.default')}
              </SmallCheckbox>
            )}
            {column.nullable && (
              <SmallCheckbox
                checked={draft.mode === DraftMode.Null}
                disabled={disabled}
                onChange={(event) =>
                  onChange(withNull(draft, event.target.checked))
                }
              >
                {t('cell.detail.setNull')}
              </SmallCheckbox>
            )}
          </FieldChecks>
        )}
      </FieldHead>

      <FieldEditor
        column={column}
        draft={draft}
        label={label}
        autoFocus={autoFocus}
        disabled={disabled}
        onChange={onChange}
      />
    </FieldBox>
  );
}

/** The field a column is typed in: a list for a closed set, a line for a key, a text otherwise. */
function FieldEditor({
  column,
  draft,
  label,
  autoFocus,
  disabled,
  onChange,
}: {
  column: InsertColumn;
  draft: FieldDraft;
  label: string | undefined;
  autoFocus: boolean;
  disabled: boolean;
  onChange: (draft: FieldDraft) => void;
}): ReactNode {
  const { t } = useTranslation();
  const isNull = draft.mode === DraftMode.Null;

  if (column.generated) {
    return (
      <Input
        size="small"
        disabled
        aria-label={column.name}
        placeholder={t('table.insert.type.generated')}
      />
    );
  }

  const placeholder = placeholderOf(column, draft, t);
  const text = isNull ? '' : draft.text;

  if (column.allowedValues.length > 0) {
    const options = column.allowedValues.map((value) => ({
      value,
      label: value === '' ? "''" : value,
    }));

    return column.multiValued ? (
      <Select
        size="small"
        mode="multiple"
        aria-label={column.name}
        autoFocus={autoFocus}
        disabled={disabled || isNull}
        placeholder={placeholder}
        options={options}
        // a SET is stored as its members joined by commas, which a member cannot hold
        value={text === '' ? [] : text.split(',')}
        onChange={(values: Array<string>) => onChange(typed(values.join(',')))}
      />
    ) : (
      <Select
        size="small"
        showSearch
        aria-label={column.name}
        autoFocus={autoFocus}
        disabled={disabled || isNull}
        placeholder={placeholder}
        options={options}
        value={draft.mode === DraftMode.Value ? draft.text : undefined}
        onChange={(value: string) => onChange(typed(value))}
      />
    );
  }

  // a key is one line, its label after it as in the grid
  if (column.references) {
    return (
      <Input
        size="small"
        aria-label={column.name}
        autoFocus={autoFocus}
        disabled={disabled || isNull}
        placeholder={placeholder}
        value={text}
        // always there: antd rebuilds a focused Input whose suffix comes and goes, and the focus is lost
        suffix={<KeyLabel>{label}</KeyLabel>}
        onChange={(event) => onChange(typed(event.target.value))}
      />
    );
  }

  return (
    <Input.TextArea
      size="small"
      aria-label={column.name}
      autoFocus={autoFocus}
      disabled={disabled || isNull}
      placeholder={placeholder}
      autoSize={{ minRows: 1, maxRows: 6 }}
      value={text}
      onChange={(event) => onChange(typed(event.target.value))}
    />
  );
}

/** What the server will write, read in the empty field. */
function placeholderOf(
  column: InsertColumn,
  { mode }: FieldDraft,
  t: ReturnType<typeof useTranslation>['t']
): string {
  switch (mode) {
    case DraftMode.Default:
      return column.autoIncrement
        ? t('table.insert.auto')
        : (column.defaultValue ?? 'NULL');
    case DraftMode.Null:
      return 'NULL';
    case DraftMode.Value:
      return t('table.insert.emptyString');
  }
}

const PanelError = styled(SqlErrorComponent)`
  && {
    flex: none;
    margin: ${space.sm} ${space.md};
  }
`;

const FieldBox = styled.div`
  display: flex;
  flex: none;
  flex-direction: column;
  gap: ${space.xs};
  padding: ${space.xs} ${space.md} ${space.sm};
  border-bottom: 1px solid ${selection};
`;

const FieldHead = styled.div`
  display: flex;
  align-items: baseline;
  gap: ${space.sm};
  min-width: 0;
  white-space: nowrap;
`;

const FieldName = styled.span`
  flex: none;
  font-size: ${fontSize.sm};
  color: ${foreground};
`;

const FieldType = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: ${fontSize.sm};
  color: ${commentForeground};

  &[data-required] {
    color: ${emphasisForeground};
  }
`;

const FieldChecks = styled.span`
  display: flex;
  flex: none;
  gap: ${space.md};
  margin-left: auto;
`;

const SmallCheckbox = styled(Checkbox)`
  && {
    font-size: ${fontSize.sm};
  }
`;

const KeyLabel = styled.span`
  color: ${commentForeground};
`;

const FootHint = styled.span`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;
