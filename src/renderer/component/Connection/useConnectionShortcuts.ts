import { type RefObject, useEffect } from 'react';
import type { InputRef } from 'antd';
import { useNavigate } from 'react-router';

/** The attribute every card's link carries, so that the arrows find them in reading order. */
export const CARD_LINK_ATTRIBUTE = 'data-connection-card';

/** How many cards a digit reaches: 1 to 9. */
export const SHORTCUT_COUNT = 9;

interface Params {
  /** the page: a key is read only when the focus is in it, or nowhere */
  page: RefObject<HTMLElement | null>;
  /** the filter, where a letter typed anywhere on the page lands */
  filter: RefObject<InputRef | null>;
  /** where each card leads, in reading order */
  cardUrls: Array<string>;
  clearFilter: () => void;
}

enum Arrow {
  Left = 'ArrowLeft',
  Right = 'ArrowRight',
  Up = 'ArrowUp',
  Down = 'ArrowDown',
}

function isArrow(key: string): key is Arrow {
  return Object.values<string>(Arrow).includes(key);
}

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, textarea, select'))
  );
}

/** The card an arrow moves to from `from`: the next one in reading order sideways, the nearest one in the row above or below. */
function cardTowards(
  cards: Array<HTMLElement>,
  from: HTMLElement,
  arrow: Arrow
): HTMLElement | undefined {
  const index = cards.indexOf(from);

  if (arrow === Arrow.Left || arrow === Arrow.Right) {
    return cards[index + (arrow === Arrow.Right ? 1 : -1)];
  }

  const origin = from.getBoundingClientRect();
  const centre = (rect: DOMRect): number => rect.left + rect.width / 2;
  const candidates = cards
    .map((card) => ({ card, rect: card.getBoundingClientRect() }))
    .filter(({ rect }) =>
      arrow === Arrow.Down
        ? rect.top >= origin.bottom
        : rect.bottom <= origin.top
    );
  const rowTop =
    arrow === Arrow.Down
      ? Math.min(...candidates.map(({ rect }) => rect.top))
      : Math.max(...candidates.map(({ rect }) => rect.top));

  return candidates
    .filter(({ rect }) => rect.top === rowTop)
    .sort(
      (a, b) =>
        Math.abs(centre(a.rect) - centre(origin)) -
        Math.abs(centre(b.rect) - centre(origin))
    )[0]?.card;
}

/**
 * The keyboard of the home page: a digit opens that card, a letter goes to the filter,
 * the arrows move between the cards and Escape empties the filter.
 */
export function useConnectionShortcuts({
  page,
  filter,
  cardUrls,
  clearFilter,
}: Params): void {
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      const input = filter.current?.input;
      const { target } = event;
      const onPage =
        target === document.body ||
        (target instanceof Node && Boolean(page.current?.contains(target)));

      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        !onPage ||
        !input
      ) {
        return;
      }

      const inFilter = target === input;

      if (isEditable(target) && !inFilter) {
        return;
      }

      // a digit typed after a letter is part of the filter: a name can hold one
      if (/^[1-9]$/.test(event.key) && (!inFilter || input.value === '')) {
        const url = cardUrls[Number(event.key) - 1];

        if (url) {
          event.preventDefault();
          navigate(url);
        }

        return;
      }

      const cards = [
        ...(page.current?.querySelectorAll<HTMLElement>(
          `[${CARD_LINK_ATTRIBUTE}]`
        ) ?? []),
      ];

      if (inFilter) {
        if (event.key === 'Escape') {
          clearFilter();
        } else if (event.key === Arrow.Down && cards[0]) {
          event.preventDefault();
          cards[0].focus();
        } else if (event.key === 'Enter' && input.value !== '' && cardUrls[0]) {
          navigate(cardUrls[0]);
        }

        return;
      }

      const current = cards.find((card) => card === target);

      if (current && isArrow(event.key)) {
        event.preventDefault();
        const next = cardTowards(cards, current, event.key);

        if (next) {
          next.focus();
        } else if (event.key === Arrow.Up) {
          input.focus();
        }

        return;
      }

      // focused before the key is handled, the character lands in the filter
      if (event.key.length === 1 && event.key !== ' ') {
        input.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [page, filter, cardUrls, clearFilter, navigate]);
}
