import { useEffect, useEffectEvent } from 'react';
import type monaco from 'monaco-editor';
import type { DatabaseEngine } from '../../../sql/engine';
import {
  SqlStatement,
  splitStatements,
  statementAtOffset,
  statementIdentity,
} from '../../../sql/splitStatements';

/**
 * Monaco decorations are styled by class name — there is no inline-style option,
 * so the theme reaches these through a global rule.
 */
export const CURRENT_STATEMENT_CLASS = 'sql-current-statement';
export const CURRENT_STATEMENT_BAR_CLASS = 'sql-current-statement-bar';

/** marks the statement under the caret, and reports how many the content holds and which one the caret is in whenever they change */
export default function useCurrentStatementHighlight(
  monacoInstance: typeof monaco | null,
  editor: monaco.editor.IStandaloneCodeEditor | null,
  engine: DatabaseEngine,
  onStatementCountChange: ((count: number) => void) | undefined,
  onCaretStatementChange: ((statement: string | undefined) => void) | undefined
): void {
  const reportStatementCount = useEffectEvent((count: number) =>
    onStatementCountChange?.(count)
  );
  const reportCaretStatement = useEffectEvent((statement: string | undefined) =>
    onCaretStatementChange?.(statement)
  );

  useEffect(() => {
    if (!monacoInstance || !editor) {
      return;
    }

    // Splitting lexes the whole content,
    // and the caret moves far more often than the content changes.
    let lastSplit: { content: string; statements: Array<SqlStatement> } | null =
      null;
    const statementsOf = (content: string): Array<SqlStatement> => {
      if (lastSplit?.content !== content) {
        lastSplit = { content, statements: splitStatements(content, engine) };
      }

      return lastSplit.statements;
    };

    const decorations = editor.createDecorationsCollection();

    let reportedCount: number | null = null;
    // `null` until reported: `undefined` is an editor without statements
    let reportedStatement: string | undefined | null = null;
    let caretStatement: string | undefined;
    // a selection dragged with the mouse reports where it ends, not each statement it crosses
    let dragging = false;

    const reportCaret = (): void => {
      if (!dragging && caretStatement !== reportedStatement) {
        reportedStatement = caretStatement;
        reportCaretStatement(caretStatement);
      }
    };

    // Show what Ctrl+Enter would run, but only once there is a choice to make:
    // on a single statement the decoration would just repaint the whole editor.
    const highlightCurrentStatement = (): void => {
      const model = editor.getModel();
      const position = editor.getPosition();
      const statements = model ? statementsOf(model.getValue()) : [];

      if (statements.length !== reportedCount) {
        reportedCount = statements.length;
        reportStatementCount(reportedCount);
      }

      const atCaret =
        model && position
          ? statementAtOffset(statements, model.getOffsetAt(position))
          : undefined;
      caretStatement = atCaret && statementIdentity(statements, atCaret);
      reportCaret();

      const current = statements.length > 1 ? atCaret : undefined;

      decorations.set(
        current && model
          ? [
              {
                range: monacoInstance.Range.fromPositions(
                  model.getPositionAt(current.start),
                  model.getPositionAt(current.end)
                ),
                options: {
                  isWholeLine: true,
                  className: CURRENT_STATEMENT_CLASS,
                  linesDecorationsClassName: CURRENT_STATEMENT_BAR_CLASS,
                },
              },
            ]
          : []
      );
    };

    const cursorListener = editor.onDidChangeCursorPosition(
      highlightCurrentStatement
    );
    const contentListener = editor.onDidChangeModelContent(
      highlightCurrentStatement
    );

    // the release Monaco ends its drag on, seen on the window wherever the drag ends
    const endDrag = (): void => {
      dragging = false;
      reportCaret();
    };
    const mouseDownListener = editor.onMouseDown(() => {
      dragging = true;
      window.addEventListener('pointerup', endDrag, {
        capture: true,
        once: true,
      });
    });

    highlightCurrentStatement();

    return () => {
      cursorListener.dispose();
      contentListener.dispose();
      mouseDownListener.dispose();
      window.removeEventListener('pointerup', endDrag, { capture: true });
      decorations.clear();
    };
  }, [monacoInstance, editor, engine]);
}
