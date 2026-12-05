import { describe, expect, test } from 'vitest';
import { matchesTextFilter } from './textFilter';

const TEXTS = ['Préprod billetterie', 'db.example'];

describe('matchesTextFilter', () => {
  test('keeps every text for an empty query', () => {
    expect(matchesTextFilter(TEXTS, '  ')).toBe(true);
  });

  test('ignores case and accents, on both sides', () => {
    expect(matchesTextFilter(TEXTS, 'PREP')).toBe(true);
    expect(matchesTextFilter(TEXTS, 'préprod')).toBe(true);
    expect(matchesTextFilter(['Prepaid'], 'prép')).toBe(true);
  });

  test('needs every word, in any order, in any of the texts', () => {
    expect(matchesTextFilter(TEXTS, 'billetterie prep')).toBe(true);
    expect(matchesTextFilter(TEXTS, 'example billetterie')).toBe(true);
    expect(matchesTextFilter(TEXTS, 'billetterie staging')).toBe(false);
  });
});
