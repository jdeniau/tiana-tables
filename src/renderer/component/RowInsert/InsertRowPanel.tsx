import { type KeyboardEvent, ReactElement, ReactNode, useState } from 'react';
import { CloseOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Input } from 'antd';
import { styled } from 'styled-components';
import type { DisplayAfterByTable } from '../../../configuration/columnOrder';
import { useDateDisplay } from '../../../contexts/DateDisplayContext';
import { useTranslation } from '../../../i18n';
import { type ErrorLike, isErrorLike } from '../../../sql/errorSerializer';
import type { InsertedValue } from '../../../sql/insertRow';
import { FieldKind, type ResultField } from '../../../sql/resultField';
import type { ResultRow } from '../../../sql/types';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import {
  commentForeground,
  emphasisForeground,
  fontSize,
  foreground,
  selection,
  space,
} from '../../theme';
import CellEditor from '../CellEditor/CellEditor';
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
  clashesWhenCopied,
  copiedDrafts,
  hasDefault,
  initialDraft,
  insertedValues,
  isCopyable,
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
  /** the row whose values the new one opens on, when it duplicates it */
  source?: ResultRow;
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
  source,
  onInsert,
  onClose,
}: InsertRowPanelProps): ReactElement {
  const { t } = useTranslation();
  const { serverZone } = useDateDisplay();
  const { columns, error: structureError } = useInsertColumns(
    database,
    tableName,
    fields.map(({ name }) => name)
  );
  const [drafts, setDrafts] = useState<Drafts>({});
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState('');
  const [isInserting, setIsInserting] = useState(false);
  const [insertError, setInsertError] = useState<ErrorLike | null>(null);

  // in the state, where the foreign key labels and the INSERT read the fields
  if (source && columns && !copied) {
    setCopied(true);
    setDrafts(copiedDrafts(columns, source));
  }

  // the label of the row a typed key points at, asked as the grid asks it
  const settled = useDebouncedValue(drafts, LOOKUP_DELAY_MS);
  const labels = useForeignKeyLabels(
    [typedRow(settled)],
    fields,
    false,
    displayAfterByTable
  );

  const kindOf = (column: InsertColumn): FieldKind =>
    fields.find(({ name }) => name === column.name)?.kind ?? FieldKind.String;
  const writesDateTime = columns?.some(
    (column) => !column.generated && kindOf(column) === FieldKind.DateTime
  );

  const draftOf = (column: InsertColumn): FieldDraft =>
    drafts[column.name] ?? initialDraft(column);
  const setDraft = (name: string, draft: FieldDraft): void =>
    setDrafts({ ...drafts, [name]: draft });

  const required = columns?.filter(isRequired) ?? [];
  // in a copy, the value the server would refuse comes first
  const firstToFill =
    columns?.find(
      (column) =>
        clashesWhenCopied(column) &&
        drafts[column.name]?.mode === DraftMode.Value
    ) ??
    required[0] ??
    columns?.find((column) => !column.generated);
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

        {writesDateTime && (
          <Alert
            banner
            type="info"
            title={t('cell.detail.serverTime', {
              zone: serverZone?.label ?? 'none',
            })}
          />
        )}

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
              fieldKind={kindOf(column)}
              draft={draft}
              // a label is shown once its key has stopped changing
              label={settled[column.name] === draft ? label : undefined}
              notCopied={
                source !== undefined &&
                !column.generated &&
                !isCopyable(source[column.name])
              }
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
  fieldKind,
  draft,
  label,
  notCopied,
  autoFocus,
  disabled,
  onChange,
}: {
  column: InsertColumn;
  fieldKind: FieldKind;
  draft: FieldDraft;
  /** the label of the row a foreign key points at */
  label: string | undefined;
  /** a value of the row duplicated that cannot be written back */
  notCopied: boolean;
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
    notCopied && t('table.insert.type.notCopied'),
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
        fieldKind={fieldKind}
        draft={draft}
        label={label}
        autoFocus={autoFocus}
        disabled={disabled}
        onChange={onChange}
      />
    </FieldBox>
  );
}

/** The field a column is typed in: a line for a key, the editor of a cell otherwise. */
function FieldEditor({
  column,
  fieldKind,
  draft,
  label,
  autoFocus,
  disabled,
  onChange,
}: {
  column: InsertColumn;
  fieldKind: FieldKind;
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

  // a key is one line, its label after it as in the grid; a closed set keeps its list
  if (column.references && column.allowedValues.length === 0) {
    return (
      <Input
        size="small"
        aria-label={column.name}
        autoFocus={autoFocus}
        disabled={disabled || isNull}
        placeholder={placeholder}
        value={isNull ? '' : draft.text}
        // always there: antd rebuilds a focused Input whose suffix comes and goes, and the focus is lost
        suffix={<KeyLabel>{label}</KeyLabel>}
        onChange={(event) => onChange(typed(event.target.value))}
      />
    );
  }

  return (
    <CellEditor
      compact
      column={column}
      fieldKind={fieldKind}
      // the default and NULL both leave the field empty, and its placeholder says which
      value={{ isNull: draft.mode !== DraftMode.Value, text: draft.text }}
      onChange={({ text }) => onChange(typed(text))}
      disabled={disabled || isNull}
      placeholder={placeholder}
      autoFocus={autoFocus}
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
