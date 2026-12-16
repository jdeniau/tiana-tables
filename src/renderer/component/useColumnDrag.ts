import type { DragEvent, HTMLAttributes, RefObject } from 'react';
import { useRef } from 'react';

/** Where the heads of a grid may be dropped: providing it makes the heads of the unpinned columns draggable. */
export interface ColumnDrop {
  /** whether the column `id` may be shown at `gap`, an index between the columns on screen */
  accepts(id: string, gap: number): boolean;
  /** the column `id` dropped at `gap`, a place `accepts` allowed */
  drop(id: string, gap: number): void;
}

interface ColumnDrag {
  /** the props of the scrolling area, whose heads carry their column's id in `data-column-head` */
  areaProps: HTMLAttributes<HTMLElement>;
  /** the rule drawn where the column would land, positioned in the parent of the area */
  ruleRef: RefObject<HTMLDivElement | null>;
}

interface DraggedColumn {
  id: string;
  head: HTMLElement;
  /** where the rows were when the drag started */
  scrollTop: number;
  /** where a drop would move the column, `null` where it would move nothing */
  gap: number | null;
}

/** The heads of a grid dragged to another place, the grid's owner writing the new order. */
export function useColumnDrag(
  columnDrop: ColumnDrop | undefined,
  isResizing: () => boolean
): ColumnDrag {
  const ruleRef = useRef<HTMLDivElement>(null);
  const draggedRef = useRef<DraggedColumn | null>(null);

  if (!columnDrop) {
    return { areaProps: {}, ruleRef };
  }

  /** draws the rule at `left`, in pixels of the area, or hides it */
  const drawRule = (left: number | null): void => {
    if (ruleRef.current) {
      ruleRef.current.hidden = left === null;
      ruleRef.current.style.transform = `translateX(${left ?? 0}px)`;
    }
  };

  const endDrag = (): void => {
    draggedRef.current?.head.removeAttribute('data-dragged');
    draggedRef.current = null;
    drawRule(null);
  };

  const onDragStart = (event: DragEvent<HTMLElement>): void => {
    const head = event.target;

    // a link of a cell is draggable too
    if (
      !(head instanceof HTMLElement) ||
      head.dataset.columnHead === undefined
    ) {
      return;
    }

    // the rule between two heads resizes: a native drag would swallow its mouse moves
    if (isResizing()) {
      event.preventDefault();

      return;
    }

    const id = head.dataset.columnHead;

    event.dataTransfer.effectAllowed = 'move';
    // a type of ours, which no text field takes
    event.dataTransfer.setData('application/x-tiana-column', id);
    draggedRef.current = {
      id,
      head,
      scrollTop: event.currentTarget.scrollTop,
      gap: null,
    };
    // set once the browser took the drag image, which would be dimmed too
    requestAnimationFrame(() =>
      draggedRef.current?.head.setAttribute('data-dragged', '')
    );
  };

  const onDragOver = (event: DragEvent<HTMLElement>): void => {
    const dragged = draggedRef.current;

    if (!dragged) {
      return;
    }

    const area = event.currentTarget;
    const heads = [...area.querySelectorAll<HTMLElement>('[data-column-head]')];
    const boxes = heads.map((head) => head.getBoundingClientRect());
    // before the first head whose middle is past the pointer
    const past = boxes.findIndex(
      ({ left, width }) => event.clientX < left + width / 2
    );
    const gap = past === -1 ? heads.length : past;
    const from = heads.indexOf(dragged.head);
    const accepted = columnDrop.accepts(dragged.id, gap);

    if (accepted) {
      event.preventDefault();
    }

    dragged.gap = accepted && gap !== from && gap !== from + 1 ? gap : null;

    if (dragged.gap === null) {
      drawRule(null);

      return;
    }

    const { left: areaLeft } = area.getBoundingClientRect();
    const edge = boxes[gap]?.left ?? boxes[gap - 1].right;
    const pinnedEdge =
      boxes[heads.findIndex((head) => head.dataset.lastPinned)]?.right;

    // a gap out of sight, under the pinned heads or past a side, is drawn at the edge of what is shown
    drawRule(
      Math.min(
        Math.max(edge, pinnedEdge ?? areaLeft + 1) - areaLeft,
        area.clientWidth - 1
      )
    );
  };

  return {
    areaProps: {
      onDragStart,
      onDragOver,
      onDragLeave: (event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          drawRule(null);
        }
      },
      onDrop: (event) => {
        const dragged = draggedRef.current;

        event.preventDefault();
        endDrag();

        if (dragged && dragged.gap !== null) {
          columnDrop.drop(dragged.id, dragged.gap);
        }
      },
      onDragEnd: endDrag,
      // the heads lie in Chromium's autoscroll band, which would scroll the rows up
      onScroll: (event) => {
        if (draggedRef.current) {
          event.currentTarget.scrollTop = draggedRef.current.scrollTop;
        }
      },
    },
    ruleRef,
  };
}
