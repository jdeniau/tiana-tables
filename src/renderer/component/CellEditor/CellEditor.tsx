import { Alert, Flex, Input, InputNumber, Select } from 'antd';
import { useDateDisplay } from '../../../contexts/DateDisplayContext';
import { useTranslation } from '../../../i18n';
import type { ColumnDetail } from '../../../sql/dialect/metadata';
import { FieldKind } from '../../../sql/resultField';
import JsonCellEditor from './JsonCellEditor';
import { fromDateInputValue, toDateInputValue } from './dateTimeText';
import type { EditableValue } from './editableValue';
import { EditorKind, resolveEditorKind } from './editorKind';

const JSON_EDITOR_HEIGHT = 320;

interface CellEditorProps {
  column: Pick<ColumnDetail, 'name' | 'allowedValues' | 'multiValued'>;
  /** the type of the field, which decides the editor wherever it can */
  fieldKind: FieldKind;
  value: EditableValue;
  onChange: (value: EditableValue) => void;
  /** true while the cell is set to NULL, or while a save is in flight */
  disabled: boolean;
  /** shown while the value is empty, where the editor can show one */
  placeholder?: string;
  autoFocus?: boolean;
  /** one field among others: small, a short text box, JSON as text, and no note on the time zone */
  compact?: boolean;
}

/**
 * The editor a cell deserves, given its declared type.
 *
 * Every editor answers with the same `EditableValue`, so the modal above knows
 * nothing of dates or enums — it only ever holds a text and a NULL flag. Antd
 * components are used freely here: unlike the grid, a modal mounts one cell.
 */
export default function CellEditor({
  column,
  fieldKind,
  value,
  onChange,
  disabled,
  placeholder,
  autoFocus,
  compact = false,
}: CellEditorProps) {
  const { t } = useTranslation();
  const { serverZone } = useDateDisplay();
  const resolved = resolveEditorKind(column, fieldKind);
  // a Monaco editor per JSON column would stack 320 px boxes among the fields
  const kind =
    compact && resolved === EditorKind.Json ? EditorKind.Text : resolved;
  const size = compact ? 'small' : undefined;

  const enumValues = column.allowedValues.map((allowed) => ({
    value: allowed,
    label: allowed === '' ? '(empty)' : allowed,
  }));

  // an emptied editor holds an empty text: only the "Set to NULL" checkbox writes NULL
  const setText = (text: string): void => onChange({ isNull: false, text });

  switch (kind) {
    case EditorKind.Enum:
      return (
        <Select
          style={{ width: '100%' }}
          size={size}
          aria-label={column.name}
          autoFocus={autoFocus}
          disabled={disabled}
          placeholder={placeholder}
          showSearch
          options={enumValues}
          value={value.isNull ? undefined : value.text}
          onChange={setText}
        />
      );

    case EditorKind.Set:
      return (
        <Select
          style={{ width: '100%' }}
          size={size}
          aria-label={column.name}
          autoFocus={autoFocus}
          mode="multiple"
          disabled={disabled}
          placeholder={placeholder}
          allowClear
          options={enumValues}
          // a SET is stored as its members joined by commas, and a member
          // cannot hold one — so splitting is lossless
          value={value.isNull || value.text === '' ? [] : value.text.split(',')}
          onChange={(selected: Array<string>) => setText(selected.join(','))}
        />
      );

    case EditorKind.Date:
    case EditorKind.DateTime: {
      const withTime = kind === EditorKind.DateTime;

      // the calendar of the platform, through an antd-styled input: a MySQL
      // date is a wall clock, and going through no date library at all is
      // what keeps it from being reinterpreted in a time zone (see
      // `dateTimeText`)
      const input = (
        <Input
          size={size}
          aria-label={column.name}
          autoFocus={autoFocus}
          type={withTime ? 'datetime-local' : 'date'}
          // without it the input hides the seconds, and a DATETIME has them
          step={withTime ? 1 : undefined}
          disabled={disabled}
          value={value.isNull ? '' : toDateInputValue(value.text, withTime)}
          onChange={(event) =>
            setText(
              event.target.value === ''
                ? ''
                : fromDateInputValue(event.target.value, withTime)
            )
          }
        />
      );

      // a date has no time to be in a zone; a date-time is edited in the server's, whichever the grid shows it in
      return withTime && !compact ? (
        <Flex vertical gap="small">
          <Alert
            type="info"
            showIcon
            title={t('cell.detail.serverTime', {
              zone: serverZone?.label ?? 'none',
            })}
          />
          {input}
        </Flex>
      ) : (
        input
      );
    }

    case EditorKind.Number:
      return (
        <InputNumber
          style={{ width: '100%' }}
          size={size}
          aria-label={column.name}
          autoFocus={autoFocus}
          disabled={disabled}
          placeholder={placeholder}
          // stringMode keeps a BIGINT or a DECIMAL exact: antd hands back the
          // digits that were typed instead of a rounded JavaScript number
          stringMode
          value={value.isNull ? null : value.text}
          onChange={(selected) => setText(String(selected ?? ''))}
        />
      );

    case EditorKind.Json:
      return (
        <JsonCellEditor
          value={value.isNull ? '' : value.text}
          onChange={setText}
          readOnly={disabled}
          height={JSON_EDITOR_HEIGHT}
        />
      );

    case EditorKind.Text:
      return (
        <Input.TextArea
          size={size}
          aria-label={column.name}
          autoFocus={autoFocus}
          disabled={disabled}
          placeholder={placeholder}
          value={value.isNull ? '' : value.text}
          onChange={(event) => setText(event.target.value)}
          autoSize={
            compact ? { minRows: 1, maxRows: 6 } : { minRows: 8, maxRows: 20 }
          }
        />
      );
  }
}
