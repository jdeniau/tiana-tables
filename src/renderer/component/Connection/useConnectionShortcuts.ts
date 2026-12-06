import { type RefObject, useEffect } from 'react';
import type { InputRef } from 'antd';
import { useNavigate } from 'react-router';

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

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, textarea, select'))
  );
}

/**
 * The keyboard of the home page: a digit opens that card, a letter goes to the filter,
 * Enter in it opens the first card left and Escape empties it.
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

      if (inFilter) {
        if (event.key === 'Escape') {
          clearFilter();
        } else if (event.key === 'Enter' && input.value !== '' && cardUrls[0]) {
          navigate(cardUrls[0]);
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
