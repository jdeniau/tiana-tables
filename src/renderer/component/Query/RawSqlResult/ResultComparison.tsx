import type { ReactElement } from 'react';
import { CloseOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { styled } from 'styled-components';
import { useTranslation } from '../../../../i18n';
import type { ResultRow } from '../../../../sql/types';
import {
  changedForeground,
  deletedForeground,
  foreground,
  insertedForeground,
  space,
} from '../../../theme';
import { RegionFoot, RegionMeta } from '../../Style/Region';
import { RegionSegmented } from '../../Style/RegionSegmented';
import { type ResultDiff, RowChange } from './resultDiff';
import type { Comparison } from './shownResult';

/** The rows a comparison shows. */
enum ComparedRows {
  All = 'all',
  Changes = 'changes',
}

const COUNTED = [RowChange.Added, RowChange.Removed, RowChange.Changed];

const Counts = styled(RegionMeta)`
  display: flex;
  gap: ${space.md};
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

/** one statement per item, kept apart as the header's tools are */
const Foot = styled(RegionFoot)`
  gap: ${space.lg};
`;

/** read as body text: it changes what the rows above it mean */
const Warning = styled.span`
  color: ${foreground};
`;

/** the clock time of a run, in the language of the interface */
function useRunTime(): (instant: Temporal.Instant) => string {
  const { i18n } = useTranslation();

  return (instant) =>
    instant
      .toZonedDateTimeISO(Temporal.Now.timeZoneId())
      .toLocaleString(i18n.language, { timeStyle: 'medium' });
}

/** What a comparison counts, beside the count of rows. */
export function ComparisonCounts({
  diff,
  keptAt,
}: {
  diff: ResultDiff<ResultRow>;
  keptAt: Temporal.Instant;
}): ReactElement {
  const { t } = useTranslation();
  const runTime = useRunTime();

  return (
    <Counts>
      <span>
        {t('rawSql.result.compare.versus', { time: runTime(keptAt) })}
      </span>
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
  );
}

/** The buttons that start, filter and stop the comparison of a result with the one it replaced. */
export function ComparisonTools({
  comparison,
  keptAt,
  onRerun,
  onChange,
}: {
  comparison: Comparison | null;
  /** when the answer kept to compare with ran, none when nothing tabular was kept */
  keptAt: Temporal.Instant | undefined;
  /** runs the statement again, comparing it with what it answers now */
  onRerun: (() => void) | undefined;
  onChange: (comparison: Comparison | null) => void;
}): ReactElement {
  const { t } = useTranslation();
  const runTime = useRunTime();

  return (
    <>
      {onRerun && (
        <Button
          type="text"
          size="small"
          icon={<ReloadOutlined />}
          title={t('rawSql.result.compare.rerun.title')}
          onClick={() => {
            onChange(comparison ?? { onlyChanges: false });
            onRerun();
          }}
        >
          {t('rawSql.result.compare.rerun')}
        </Button>
      )}
      {!comparison && keptAt && (
        <Button
          type="text"
          size="small"
          onClick={() => onChange({ onlyChanges: false })}
        >
          {t('rawSql.result.compare.with', { time: runTime(keptAt) })}
        </Button>
      )}
      {comparison && (
        <>
          <RegionSegmented<ComparedRows>
            value={
              comparison.onlyChanges ? ComparedRows.Changes : ComparedRows.All
            }
            onChange={(rows) =>
              onChange({ onlyChanges: rows === ComparedRows.Changes })
            }
            options={Object.values(ComparedRows).map((rows) => ({
              label: t('rawSql.result.compare.rows', { rows }),
              value: rows,
            }))}
          />
          <Button
            type="text"
            size="small"
            icon={<CloseOutlined />}
            title={t('rawSql.result.compare.stop')}
            aria-label={t('rawSql.result.compare.stop')}
            onClick={() => onChange(null)}
          />
        </>
      )}
    </>
  );
}

/** How the rows were compared, and what the comparison cannot tell. */
export function ComparisonFoot({
  diff,
  keptAt,
  hasLimit,
  shownCount,
}: {
  /** `null` when the columns changed since the answer kept */
  diff: ResultDiff<ResultRow> | null;
  keptAt: Temporal.Instant;
  hasLimit: boolean;
  /** how many rows the grid shows */
  shownCount: number;
}): ReactElement {
  const { t } = useTranslation();
  const time = useRunTime()(keptAt);

  if (!diff) {
    return <Foot>{t('rawSql.result.compare.columnsChanged', { time })}</Foot>;
  }

  const hidden = diff.rows.length - shownCount;

  return (
    <Foot>
      {diff.counts[RowChange.Same] === diff.rows.length ? (
        <span>{t('rawSql.result.compare.nothingChanged', { time })}</span>
      ) : (
        <>
          <span>
            {t('rawSql.result.compare.matching', {
              matching: diff.matching,
              time,
            })}
          </span>
          {hidden > 0 && (
            <span>{t('rawSql.result.compare.hidden', { count: hidden })}</span>
          )}
        </>
      )}
      {hasLimit && <Warning>{t('rawSql.result.compare.limit')}</Warning>}
    </Foot>
  );
}
