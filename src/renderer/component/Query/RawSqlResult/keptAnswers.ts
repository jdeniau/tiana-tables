import type { AnsweredOutcome } from './RowDataPacketResult';
import { rowsOf } from './shownResult';

const KEPT_ANSWERS = 10;
/** what the answers kept hold together, about 20 MiB of 10 short columns */
const KEPT_ROWS = 100_000;

/** The answers a statement keeps to compare with: `latest` then `earlier`, the tabular ones only, the first of them whatever its size. */
export function keptAnswers(
  latest: AnsweredOutcome,
  earlier: ReadonlyArray<AnsweredOutcome>
): Array<AnsweredOutcome> {
  const kept: Array<AnsweredOutcome> = [];
  let rowCount = 0;

  for (const answer of [latest, ...earlier]) {
    const rows = rowsOf(answer);

    if (!rows) {
      continue;
    }

    rowCount += rows.length;

    if (
      kept.length === KEPT_ANSWERS ||
      (kept.length > 0 && rowCount > KEPT_ROWS)
    ) {
      break;
    }

    kept.push(answer);
  }

  return kept;
}
