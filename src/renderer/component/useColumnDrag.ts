import type {
  DragEvent,
  DragEventHandler,
  HTMLAttributes,
  RefObject,
} from 'react';
import { useRef } from 'react';

/** Where the heads of a grid may be dropped: providing it makes the heads of the unpinned columns draggable. */
export interface ColumnDrop {
  /** whether the column `id` may be shown at `gap`, an index between the columns on screen */
  accepts(id: string, gap: number): boolean;
  /** the column `id` dropped at `gap`, a place `accepts` allowed */
  drop(id: string, gap: number): void;
}

interface ColumnDrag {
  /** the props of a column head, draggable when its column may move */
  headProps(id: string, movable: boolean): HTMLAttributes<HTMLElement>;
  /** the props of the area a column is dropped over, heads and rows alike */
  areaProps: {
    onDragOver?: DragEventHandler<HTMLElement>;
    onDragLeave?: DragEventHandler<HTMLElement>;
    onDrop?: DragEventHandler<HTMLElement>;
  };
  /** the rule drawn where the column would land, positioned in its parent */
  ruleRef: RefObject<HTMLDivElement | null>;
}

/** the type a dragged head carries: a text dragged from elsewhere is no column */
const COLUMN_TYPE = 'application/x-tiana-column';

/** what a head carries in the DOM, read back to find the gap under the pointer */
const COLUMN_HEAD_ATTRIBUTE = 'data-column-head';

/** The heads of a grid dragged to another place, the grid's owner writing the new order. */
export function useColumnDrag(
  columnDrop: ColumnDrop | undefined,
  tableRef: RefObject<HTMLTableElement | null>,
  isResizing: () => boolean
): ColumnDrag {
  const ruleRef = useRef<HTMLDivElement>(null);
  const draggedRef = useRef<{
    id: string;
    head: HTMLElement;
    release: () => void;
  } | null>(null);

  const heads = (): Array<HTMLElement> => [
    ...(tableRef.current?.querySelectorAll<HTMLElement>(
      `[${COLUMN_HEAD_ATTRIBUTE}]`
    ) ?? []),
  ];

  /** the gap under the pointer: before the first head whose middle is past it */
  const gapAt = (list: Array<HTMLElement>, clientX: number): number => {
    const index = list.findIndex((head) => {
      const { left, width } = head.getBoundingClientRect();

      return clientX < left + width / 2;
    });

    return index === -1 ? list.length : index;
  };

  const hideRule = (): void => {
    if (ruleRef.current) {
      ruleRef.current.hidden = true;
    }
  };

  const showRule = (list: Array<HTMLElement>, gap: number): void => {
    const rule = ruleRef.current;
    // not `offsetParent`, null while the rule is hidden
    const parent = rule?.parentElement;

    if (!rule || !parent) {
      return;
    }

    const edge =
      gap < list.length
        ? list[gap].getBoundingClientRect().left
        : list[list.length - 1].getBoundingClientRect().right;
    // a gap scrolled under the pinned heads is drawn at their edge
    const pinnedEdge = Math.max(
      ...list
        .filter((head) => head.dataset.pinned !== undefined)
        .map((head) => head.getBoundingClientRect().right),
      -Infinity
    );

    rule.style.transform = `translateX(${Math.max(edge, pinnedEdge) - parent.getBoundingClientRect().left}px)`;
    rule.hidden = false;
  };

  const endDrag = (): void => {
    draggedRef.current?.head.removeAttribute('data-dragged');
    draggedRef.current?.release();
    draggedRef.current = null;
    hideRule();
  };

  /**
   * Keeps the rows where they are until `release` is called: the heads lie in Chromium's autoscroll band at the top of the grid,
   * which a drag along them would scroll up; the horizontal autoscroll near the edges is kept.
   */
  const holdScrollTop = (): (() => void) => {
    const scroller = tableRef.current?.parentElement;

    if (!scroller) {
      return () => {};
    }

    const top = scroller.scrollTop;
    const restore = (): void => {
      if (scroller.scrollTop !== top) {
        scroller.scrollTop = top;
      }
    };

    scroller.addEventListener('scroll', restore);

    return () => scroller.removeEventListener('scroll', restore);
  };

  /** the gap a drop at `clientX` lands in, `null` where the owner refuses it */
  const acceptedGap = (
    event: DragEvent<HTMLElement>
  ): { gap: number; list: Array<HTMLElement>; moves: boolean } | null => {
    const dragged = draggedRef.current;

    if (!columnDrop || !dragged) {
      return null;
    }

    const list = heads();
    const gap = gapAt(list, event.clientX);
    const from = list.indexOf(dragged.head);

    if (!columnDrop.accepts(dragged.id, gap)) {
      return null;
    }

    return { gap, list, moves: gap !== from && gap !== from + 1 };
  };

  if (!columnDrop) {
    return { headProps: () => ({}), areaProps: {}, ruleRef };
  }

  return {
    headProps: (id, movable) => ({
      [COLUMN_HEAD_ATTRIBUTE]: '',
      ...(movable && {
        draggable: true,
        onDragStart: (event: DragEvent<HTMLElement>) => {
          // the rule between two heads resizes: a native drag would swallow its mouse moves
          if (isResizing()) {
            event.preventDefault();

            return;
          }

          const head = event.currentTarget;

          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData(COLUMN_TYPE, id);
          draggedRef.current = { id, head, release: holdScrollTop() };
          // set once the browser took the drag image, which would be dimmed too
          requestAnimationFrame(() => {
            if (draggedRef.current?.head === head) {
              head.setAttribute('data-dragged', '');
            }
          });
        },
        onDragEnd: endDrag,
      }),
    }),
    areaProps: {
      onDragOver: (event) => {
        const accepted = acceptedGap(event);

        if (!accepted) {
          hideRule();

          return;
        }

        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';

        if (accepted.moves) {
          showRule(accepted.list, accepted.gap);
        } else {
          hideRule();
        }
      },
      onDragLeave: (event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          hideRule();
        }
      },
      onDrop: (event) => {
        const accepted = acceptedGap(event);
        const dragged = draggedRef.current;

        event.preventDefault();
        endDrag();

        if (accepted?.moves && dragged) {
          columnDrop.drop(dragged.id, accepted.gap);
        }
      },
    },
    ruleRef,
  };
}
