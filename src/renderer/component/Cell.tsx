import { MouseEvent, ReactNode } from 'react';
import { css, styled } from 'styled-components';
import { DateDisplay } from '../../configuration/dateDisplay';
import { useDateDisplay } from '../../contexts/DateDisplayContext';
import { FieldKind } from '../../sql/resultField';
import {
  commentForeground,
  constantForeground,
  fontSize,
  foreground,
  space,
  stringForeground,
} from '../theme';
import { formatDateText } from '../utils/dateFormatter';
import { isNullish } from '../utils/isNullish';
import { colorSwatchStyle, hexColorOf } from './colorSwatch';
import toHexLiteral from './hexLiteral';

interface TableCellFactoryProps {
  kind: FieldKind;
  value: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** what the foreign key holding the value points at */
  label?: string;
}

// The native tooltip is the cheapest way to reveal a truncated cell, but it
// stops being useful past a few hundred characters: the browser truncates long
// titles and an unwrapped wall of text is unreadable anyway. Bigger values
// (JSON, TEXT, blobs) need a real detail view, not a tooltip.
const MAX_TITLE_LENGTH = 300;

/** what a JSON or byte cell shows: 7 800 px at the base font size, wider than an 8K screen */
const MAX_CELL_TEXT_LENGTH = 1000;

/**
 * Set the `title` on hover rather than on render: reading `scrollWidth` forces
 * a reflow, and doing it once per cell at mount time would cost on every
 * scroll tick (see the performance note in TableGrid). Here it happens once,
 * on the single cell under the cursor, before the browser opens its tooltip.
 */
function setTitleIfTruncated(event: MouseEvent<HTMLElement>): void {
  const element = event.currentTarget;

  if (element.scrollWidth <= element.clientWidth) {
    element.removeAttribute('title');
  }
}

/**
 * The shell every cell value renders into: it owns the truncation styling and,
 * with it, the way to read what got truncated. Styled variants below extend it
 * — styled-components folds them, so a cell still renders a single element.
 */
type CellShellType = {
  className?: string;
  /** drawn after the value by a styled variant, from the `data-offset` attribute */
  offset?: string;
  /** what a foreign key points at, drawn after the value from the `data-label` attribute */
  label?: string;
} & (
  | {
      children: ReactNode;
      hasTitle?: never;
    }
  | {
      children: string | number;
      hasTitle: true;
    }
);

function CellShell({
  className,
  children,
  hasTitle,
  offset,
  label,
}: CellShellType) {
  // the label is drawn by CSS: the tooltip of a cut cell names it too
  const text = hasTitle && (label ? `${children} ${label}` : String(children));
  const title =
    text !== undefined && text.length < MAX_TITLE_LENGTH ? text : undefined;

  return (
    <div
      className={className}
      onMouseEnter={setTitleIfTruncated}
      title={title}
      data-offset={offset}
      data-label={label}
      data-color={hexColorOf(children)}
    >
      {children}
    </div>
  );
}

/** The label of a foreign key, drawn after the value from its `data-label` attribute: a selection of the value leaves it out. */
export const foreignKeyLabelStyle = css`
  &[data-label]::after {
    content: attr(data-label);
    margin-inline-start: ${space.sm};
    font-size: ${fontSize.sm};
    color: ${commentForeground};
  }
`;

const BaseCell = styled(CellShell)`
  /* clipped by the column width, which the user resizes; a foreign key link after it stays in view */
  min-width: 0;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
  word-break: keep-all;

  /* an attribute rather than a span: one more element per cell costs on every scroll tick */
  ${foreignKeyLabelStyle}
  ${colorSwatchStyle}
`;

interface CellProps<T> {
  value: T;
}

/** a value a foreign key can hold, which a label can follow */
interface KeyCellProps<T> extends CellProps<T> {
  label?: string;
}

const NullSpan = styled(BaseCell)`
  color: ${constantForeground};
`;

function NullCell() {
  return <NullSpan>(NULL)</NullSpan>;
}

const ForegroundSpan = styled(BaseCell)`
  color: ${foreground};
`;

// the offset is drawn from an attribute: a span of its own would be one more element per cell
const DateSpan = styled(ForegroundSpan)`
  &[data-offset]::after {
    content: attr(data-offset);
    margin-inline-start: ${space.sm};
    font-size: ${fontSize.sm};
    color: ${commentForeground};
  }
`;

/** Shown in the zone of the date switch, with the offset in local time: it changes with summer time. */
function DateCell({ value, kind }: CellProps<string> & { kind: FieldKind }) {
  const { display, shift } = useDateDisplay();
  const { text, offset } = formatDateText(value, kind, shift);

  return (
    <DateSpan offset={(display === DateDisplay.Local && offset) || undefined}>
      {text}
    </DateSpan>
  );
}

const StringSpan = styled(BaseCell)`
  color: ${stringForeground};
`;
function StringCell({ value, label }: KeyCellProps<string>) {
  return (
    <StringSpan hasTitle label={label}>
      {value}
    </StringSpan>
  );
}

const NumberSpan = styled(BaseCell)`
  color: ${constantForeground};
`;
function NumberCell({ value, label }: KeyCellProps<number>) {
  return (
    <NumberSpan hasTitle label={label}>
      {value}
    </NumberSpan>
  );
}

function TextCell({ value, label }: KeyCellProps<string>) {
  return (
    <ForegroundSpan hasTitle label={label}>
      {value}
    </ForegroundSpan>
  );
}

/**
 * Anything the driver handed over as an object, which React refuses to render
 * ("Objects are not valid as a React child"): a MySQL `GEOMETRY` column,
 * answered as `{ x, y }` (measured). It is serialized back to a compact
 * one-liner; the indented form belongs to the detail modal (see
 * `cellValueToText`), and the grid body is too hot for anything more (see the
 * performance note in TableGrid).
 *
 * A `string` here is the server's text of a `JSON` column, which both drivers
 * keep as it came, and is shown as is. JSON stored in a text column never
 * reaches this branch: it is announced as TEXT/BLOB and routed to `TextCell`,
 * as is MariaDB's `JSON`, a `LONGTEXT`, from a server that sends no extended
 * metadata (before 10.5.2).
 */
function JsonCell({ value }: CellProps<unknown>) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);

  // A multi-kilobyte payload in the DOM buys nothing readable:
  // only the modal shows the whole value, hence the visible ellipsis here.
  return (
    <ForegroundSpan hasTitle>
      {text.length > MAX_CELL_TEXT_LENGTH
        ? `${text.slice(0, MAX_CELL_TEXT_LENGTH)}\u2026`
        : text}
    </ForegroundSpan>
  );
}

/** How many bytes of a byte column are turned into text, two characters each: a megabyte costs ~100 ms per mount. */
const MAX_BINARY_PREVIEW_BYTES = MAX_CELL_TEXT_LENGTH / 2;

const BinarySpan = styled(BaseCell)`
  color: ${constantForeground};
`;

function BinaryCell({ value }: CellProps<Uint8Array>) {
  return (
    <BinarySpan hasTitle>
      {toHexLiteral(value, MAX_BINARY_PREVIEW_BYTES)}
    </BinarySpan>
  );
}

/**
 * What to draw in a cell, decided in three tiers: what the value *is*, then
 * what its column is *for*, then a last resort that always renders something.
 *
 * The order is not a preference, it is a necessity. A kind cannot separate a
 * `TEXT` column from a `BLOB` — MySQL announces one type for both, and only
 * the collation, which the driver already read, tells them apart on a declared
 * column. It says nothing at all about a `CAST` or a function result. So the
 * shape of the value is asked first, where it is the only thing that knows.
 *
 * The kind then says what a primitive is for, and what is left falls through
 * to text. A cell renders something whatever arrives: blanking the grid on a
 * type nobody thought of is the one outcome worth ruling out.
 */
function TableCellFactory({ kind, value, label }: TableCellFactoryProps) {
  if (isNullish(value)) {
    return <NullCell />;
  }

  // a `Buffer` crosses the bridge as the `Uint8Array` it extends
  if (value instanceof Uint8Array) {
    return <BinaryCell value={value} />;
  }

  if (typeof value === 'object') {
    return <JsonCell value={value} />;
  }

  switch (kind) {
    case FieldKind.Number:
      return <NumberCell value={value} label={label} />;

    case FieldKind.String:
      return <StringCell value={value} label={label} />;

    case FieldKind.Json:
      return <JsonCell value={value} />;

    // the server's text, which only the kind tells from any other string
    case FieldKind.Date:
    case FieldKind.DateTime:
      return <DateCell value={String(value)} kind={kind} />;

    // `Text` and everything the app has no rendering of: a `TIME` reads
    // `HH:MM:SS`, a boolean `true`, and an unknown type whatever it answered
    default:
      return <TextCell value={String(value)} label={label} />;
  }
}

function TableCellFactoryContainer({
  link,
  ...rest
}: TableCellFactoryProps & { link?: ReactNode }) {
  return (
    <>
      <TableCellFactory {...rest} />
      {link}
    </>
  );
}

export default TableCellFactoryContainer;
