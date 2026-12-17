import {
  CSSProperties,
  Ref,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type monaco from 'monaco-editor';
import { createGlobalStyle, useTheme } from 'styled-components';
import type { DatabaseEngine } from '../../../sql/engine';
import {
  accent,
  commentForeground,
  fontScale,
  mono,
  selection,
  size,
} from '../../theme';
import { languageOf } from './language';
import { setQueryPrefix } from './queryPrefix';
import useCompletion from './useCompletion';
import useCurrentStatementHighlight, {
  CURRENT_STATEMENT_BAR_CLASS,
  CURRENT_STATEMENT_CLASS,
} from './useCurrentStatementHighlight';
import useGhostText, { showGhostText } from './useGhostText';
import useMonaco, { MONACO_THEME } from './useMonaco';
import useSemanticTokens from './useSemanticTokens';

/** how much of the selection colour a dot of the editor's grid holds */
const DOT_ALPHA = '35%';

/**
 * How much of the selection color the band of the current statement holds.
 *
 * `base00`, `base01` and `base02` are one small step apart in a base16 theme,
 * and `base01` is already `editor.lineHighlightBackground` — an opaque band on
 * that slot painted over the line the caret sits on and made the current-line
 * highlight disappear. So the band stays translucent and well under the step:
 * the current-line highlight is drawn after it, opaque, and keeps its own
 * color. The bar in the margin is what makes the statement obvious; the band
 * only has to hint at how far it reaches.
 */
const CURRENT_STATEMENT_ALPHA = '30%';

const EditorStyle = createGlobalStyle<{
  $background: string;
  $bar: string;
  $dot: string;
}>`
  /* The dot grid of DESIGN.md, on the layer Monaco scrolls with the text, so
     the dots keep their place between the lines. The tile is one line high
     and the dot sits at its centre, so a half-line offset puts every dot on a
     line boundary rather than behind the glyphs. */
  .monaco-editor .lines-content {
    background-image: radial-gradient(
      ${({ $dot }) => $dot} 1px,
      transparent 1px
    );
    background-size: ${size.line} ${size.line};
    background-position: 0 calc(${size.line} / 2);
  }

  .${CURRENT_STATEMENT_CLASS} {
    background-color: ${({ $background }) => $background};
  }

  /* One div per line, in the lines-decorations margin — the channel Monaco
     gives for a per-line gutter marker, the same one VS Code draws breakpoints
     and git markers with. A border on the band itself is not an option: the
     band starts at the first character, so it would be drawn under the text. */
  .${CURRENT_STATEMENT_BAR_CLASS} {
    /* Monaco sets left and width inline on this element, so the bar is drawn
       on its edge rather than by resizing it — on the left edge, since the
       margin it lives in clips anything past its own width */
    border-left: 3px solid ${({ $bar }) => $bar};
  }

  /* The context menu's host: only what it inherits reaches into its shadow
     root. Its shadow becomes the hairline of the grid's menu. */
  .shadow-root-host {
    font-family: ${mono};
    --vscode-shadow-lg: 0 0 0 1px ${commentForeground};
  }
`;

/**
 * The editor as DESIGN.md draws it: the base size in mono on 22px lines, a
 * right-aligned gutter and nothing else in the margins — no folding, no
 * glyphs, no overview ruler. The current-statement bar lives in the
 * lines-decorations margin, right of the numbers.
 */
const BASE_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
  fontFamily: mono,
  fontSize: fontScale.base,
  lineHeight: parseInt(size.line, 10),
  lineNumbersMinChars: 3,
  folding: false,
  glyphMargin: false,
  minimap: { enabled: false },
  overviewRulerLanes: 0,
  overviewRulerBorder: false,
  hideCursorInOverviewRuler: true,
  scrollBeyondLastLine: false,
  scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
  // the suggestions and the hovers overflow the editor, past the `overflow: auto` of the region holding it
  fixedOverflowWidgets: true,
};

export type RawSqlEditorHandle = {
  /** where the caret sits in the content, `0` while the editor loads */
  getCaretOffset: () => number;
};

type Props = {
  /** whose grammar reads the content, and whose tokenizer colors it: fixed, since a connection change remounts the page */
  engine: DatabaseEngine;
  defaultValue?: string;
  /** takes the focus once created, the caret after the last character */
  autoFocus?: boolean;
  ref?: Ref<RawSqlEditorHandle>;
  onChange?: (value: string) => void;
  /**
   * How many statements the content holds, whenever that number changes —
   * what tells the page whether there is a choice of statements to run.
   */
  onStatementCountChange?: (count: number) => void;
  /** the `statementIdentity` of the statement the caret is in, whenever it changes: `undefined` without statements */
  onCaretStatementChange?: (statement: string | undefined) => void;
  onSubmit: () => void;
  /**
   * SQL the content is a fragment of, `SELECT * FROM `city` WHERE ` for a
   * table filter. Completion, validation and highlighting read the whole
   * query, so that a bare `WHERE` body is neither a syntax error nor a set of
   * columns coming from nowhere. Must stay on a single line.
   */
  queryPrefix?: string;
  /** the table the ghost text starts a query on, `null` for a query on no table: none when `undefined` */
  startingTable?: string | null;
  style?: CSSProperties;
  monacoOptions?: monaco.editor.IStandaloneEditorConstructionOptions;
};

export function RawSqlEditor({
  engine,
  defaultValue,
  autoFocus,
  onChange,
  onStatementCountChange,
  onCaretStatementChange,
  onSubmit,
  queryPrefix,
  startingTable,
  ref,
  style,
  monacoOptions,
}: Props) {
  const monacoInstance = useMonaco(
    'Unable to load Monaco editor. Navigate away from this SQL tab and come back, or restart the app, then check bundled asset loading in developer tools.'
  );
  const [editor, setEditor] =
    useState<monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoEl = useRef<HTMLDivElement>(null);
  // the latest callbacks, without re-creating the editor when they change
  const submit = useEffectEvent(() => onSubmit());
  const reportChange = useEffectEvent((value: string) => onChange?.(value));
  const theme = useTheme();

  useCompletion();
  useGhostText(startingTable);
  useSemanticTokens();

  useImperativeHandle(
    ref,
    () => ({
      getCaretOffset: () => {
        const model = editor?.getModel();
        const position = editor?.getPosition();

        return model && position ? model.getOffsetAt(position) : 0;
      },
    }),
    [editor]
  );

  // before the effect creating the editor, so that its cleanup runs before the editor is disposed
  useCurrentStatementHighlight(
    monacoInstance,
    editor,
    engine,
    onStatementCountChange,
    onCaretStatementChange
  );

  // the content, the prefix, the focus and the options are read once: the editor holds them from then on
  const mountEditor = useEffectEvent(
    (instance: typeof monaco, container: HTMLDivElement) => {
      const createdEditor = instance.editor.create(container, {
        value: defaultValue,
        language: languageOf(engine),
        theme: MONACO_THEME,
        // standalone themes cannot opt in, `StandaloneTheme` hardcodes
        // `semanticHighlighting = false`
        'semanticHighlighting.enabled': true,
        automaticLayout: true,
        ...BASE_OPTIONS,
        ...monacoOptions,
      });

      const model = createdEditor.getModel();

      if (model) {
        // before Monaco asks for the first semantic tokens: the provider has
        // no `onDidChange`, they are only recomputed on a content change
        setQueryPrefix(model, queryPrefix);
      }

      // a blank editor holds no change of content to show the starting queries on
      if (startingTable !== undefined) {
        createdEditor.onDidFocusEditorText(() => showGhostText(createdEditor));
      }

      if (autoFocus && model) {
        const end = model.getFullModelRange().getEndPosition();

        createdEditor.setPosition(end);
        createdEditor.revealPosition(end);
        createdEditor.focus();
      }

      createdEditor.addCommand(
        instance.KeyMod.CtrlCmd | instance.KeyCode.Enter,
        () => {
          submit();
        }
      );

      createdEditor.onDidChangeModelContent(() => {
        reportChange(createdEditor.getValue());
      });

      setEditor(createdEditor);

      return () => {
        createdEditor.dispose();
        setEditor(null);
      };
    }
  );

  useEffect(() => {
    if (!monacoInstance || !monacoEl.current) {
      return;
    }

    return mountEditor(monacoInstance, monacoEl.current);
  }, [monacoInstance]);

  useEffect(() => {
    const model = editor?.getModel();

    if (model) {
      setQueryPrefix(model, queryPrefix);
    }
  }, [editor, queryPrefix]);

  return (
    <>
      <EditorStyle
        $background={`color-mix(in srgb, ${selection({ theme })} ${CURRENT_STATEMENT_ALPHA}, transparent)`}
        $bar={accent({ theme })}
        $dot={`color-mix(in srgb, ${selection({ theme })} ${DOT_ALPHA}, transparent)`}
      />
      {/* `monaco-component` declares the theme's colours: with `fixedOverflowWidgets`, the context menu mounts here, beside `.monaco-editor` */}
      <div className="monaco-component" style={style} ref={monacoEl}></div>
    </>
  );
}
