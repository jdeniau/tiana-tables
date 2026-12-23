import type { ReactElement } from 'react';
import { CloseOutlined, DownOutlined, SwapOutlined } from '@ant-design/icons';
import { Button, Dropdown, Space } from 'antd';
import { styled } from 'styled-components';
import { useTranslation } from '../../../../i18n';
import type { ResultRow } from '../../../../sql/types';
import {
  changedForeground,
  commentForeground,
  deletedForeground,
  fontSize,
  foreground,
  insertedForeground,
  size,
  space,
} from '../../../theme';
import { RegionSegmented } from '../../Style/RegionSegmented';
import { Pip, menuEntry } from '../../Style/menuEntry';
import type { AnsweredOutcome } from './RowDataPacketResult';
import { type ResultDiff, RowChange } from './resultDiff';
import { type Comparison, rowsOf } from './shownResult';

/** The rows a comparison shows. */
enum ComparedRows {
  All = 'all',
  Changes = 'changes',
}

const COUNTED = [RowChange.Added, RowChange.Removed, RowChange.Changed];

const Counts = styled.span`
  display: flex;
  flex: none;
  gap: ${space.sm};
`;

const Count = styled.span`
  &[data-change='${RowChange.Added}'] {
    color: ${insertedForeground};
  }

  &[data-change='${RowChange.Removed}'] {
    color: ${deletedForeground};
  }

  &[data-change='${RowChange.Changed}'] {
    color: ${changedForeground};
  }
`;

/** the comparison drawn in the frame of a header row, under the result's own */
const Band = styled.div`
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: ${space.md};
  height: ${size.regionHeader};
  padding: 0 ${space.md};
  border-top: 1px solid ${commentForeground};
  font-size: ${fontSize.sm};
  color: ${commentForeground};
  white-space: nowrap;
`;

/** one statement per item, kept apart as the header's tools are */
const Found = styled.div`
  display: flex;
  align-items: center;
  gap: ${space.md};
  min-width: 0;
`;

/** a statement cut to the band's width: its `title` holds the whole of it */
const Note = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
`;

/** read as body text: it changes what the rows below it mean */
const Warning = styled(Note)`
  color: ${foreground};
`;

const Controls = styled.div`
  display: flex;
  flex: none;
  align-items: center;
  gap: ${space.md};
`;

/** the date compared, read as body text once the comparison is on */
const DateButton = styled(Button)`
  &&[aria-pressed='true'] {
    color: ${foreground};
  }
`;

const Entry = styled.span`
  ${menuEntry}
`;

/** the clock time of a run, in the language of the interface */
function useRunTime(): (instant: Temporal.Instant) => string {
  const { i18n } = useTranslation();

  return (instant) =>
    instant
      .toZonedDateTimeISO(Temporal.Now.timeZoneId())
      .toLocaleString(i18n.language, { timeStyle: 'medium' });
}

/** The button that compares a result with an answer it kept, its caret listing every answer kept. */
export function CompareButton({
  kept,
  comparison,
  comparedAt,
  onChange,
}: {
  /** the answers kept, latest first */
  kept: ReadonlyArray<AnsweredOutcome>;
  comparison: Comparison | null;
  /** when the answer compared with ran, none outside a comparison */
  comparedAt: Temporal.Instant | undefined;
  onChange: (comparison: Comparison) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const runTime = useRunTime();
  const shownAt = comparedAt ?? kept[0]?.ranAt;

  if (!shownAt) {
    return null;
  }

  const time = runTime(shownAt);
  const label = comparison
    ? t('rawSql.result.compare.comparedWith', { time })
    : t('rawSql.result.compare.with', { time });
  const dateButton = (
    <DateButton
      type="text"
      size="small"
      icon={<SwapOutlined />}
      aria-pressed={comparison !== null}
      title={label}
      aria-label={label}
      // the date compared is the one shown: another one is picked in the menu
      onClick={
        comparison
          ? undefined
          : () => onChange({ onlyChanges: false, keptAt: shownAt })
      }
    >
      {time}
    </DateButton>
  );

  if (kept.length < 2) {
    return dateButton;
  }

  return (
    <Space.Compact>
      {dateButton}
      <Dropdown
        trigger={['click']}
        placement="bottomRight"
        menu={{
          items: kept.map((answer) => ({
            key: answer.ranAt.toString(),
            label: (
              <Entry>
                {comparedAt?.equals(answer.ranAt) && <Pip />}
                {t('rawSql.result.compare.kept', {
                  time: runTime(answer.ranAt),
                  count: rowsOf(answer)?.length ?? 0,
                })}
              </Entry>
            ),
          })),
          onClick: ({ key }) =>
            onChange({
              onlyChanges: comparison?.onlyChanges ?? false,
              keptAt: Temporal.Instant.from(key),
            }),
        }}
      >
        <Button
          type="text"
          size="small"
          icon={<DownOutlined />}
          aria-label={t('rawSql.result.compare.dates')}
        />
      </Dropdown>
    </Space.Compact>
  );
}

/** What a comparison found and what it cannot tell, with the buttons that filter and stop it. */
export function ComparisonBand({
  diff,
  comparison,
  comparedAt,
  hasLimit,
  shownCount,
  onChange,
}: {
  /** `null` when the columns changed since the answer kept */
  diff: ResultDiff<ResultRow> | null;
  comparison: Comparison;
  /** when the answer compared with ran */
  comparedAt: Temporal.Instant;
  hasLimit: boolean;
  /** how many rows the grid shows */
  shownCount: number;
  onChange: (comparison: Comparison | null) => void;
}): ReactElement {
  const { t } = useTranslation();
  const time = useRunTime()(comparedAt);
  const note = (text: string) => <Note title={text}>{text}</Note>;
  const hidden = diff ? diff.rows.length - shownCount : 0;

  return (
    <Band>
      <Found>
        {diff ? (
          <>
            <Counts>
              {COUNTED.map((change) => (
                <Count
                  key={change}
                  data-change={change}
                  title={t('rawSql.result.compare.count.title', {
                    change,
                    count: diff.counts[change],
                  })}
                >
                  {t('rawSql.result.compare.count', {
                    change,
                    count: diff.counts[change],
                  })}
                </Count>
              ))}
            </Counts>
            {diff.counts[RowChange.Same] === diff.rows.length
              ? note(t('rawSql.result.compare.nothingChanged', { time }))
              : note(
                  t('rawSql.result.compare.matching', {
                    matching: diff.matching,
                    time,
                  })
                )}
            {hidden > 0 &&
              note(t('rawSql.result.compare.hidden', { count: hidden }))}
            {hasLimit && (
              <Warning title={t('rawSql.result.compare.limit')}>
                {t('rawSql.result.compare.limit')}
              </Warning>
            )}
          </>
        ) : (
          note(t('rawSql.result.compare.columnsChanged', { time }))
        )}
      </Found>
      <Controls>
        {diff && (
          <RegionSegmented<ComparedRows>
            value={
              comparison.onlyChanges ? ComparedRows.Changes : ComparedRows.All
            }
            onChange={(rows) =>
              onChange({
                ...comparison,
                onlyChanges: rows === ComparedRows.Changes,
              })
            }
            options={Object.values(ComparedRows).map((rows) => ({
              label: t('rawSql.result.compare.rows', { rows }),
              value: rows,
            }))}
          />
        )}
        <Button
          type="text"
          size="small"
          icon={<CloseOutlined />}
          title={t('rawSql.result.compare.stop')}
          aria-label={t('rawSql.result.compare.stop')}
          onClick={() => onChange(null)}
        />
      </Controls>
    </Band>
  );
}
