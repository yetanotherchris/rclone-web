/* rclone-web — CodeMirror 6 YAML editor with GitHub Dark theme and node folding. */
'use strict';

import { EditorView, basicSetup } from 'codemirror';
import { keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { yaml } from '@codemirror/lang-yaml';

const githubDarkHighlight = HighlightStyle.define([
  { tag: [tags.propertyName, tags.definition(tags.propertyName)], color: '#7ee787' },
  { tag: [tags.string, tags.special(tags.string)], color: '#a5d6ff' },
  { tag: [tags.number, tags.integer, tags.float], color: '#79c0ff' },
  { tag: [tags.bool, tags.null, tags.atom, tags.keyword], color: '#d2a8ff' },
  { tag: tags.comment, color: '#8b949e', fontStyle: 'italic' },
  { tag: [tags.punctuation, tags.separator, tags.meta, tags.bracket, tags.squareBracket, tags.brace], color: '#8b949e' },
  { tag: [tags.labelName, tags.tagName], color: '#79c0ff' },
]);

const githubDarkTheme = EditorView.theme({
  '&': {
    height: '100%',
    width: '100%',
    fontSize: '0.8125rem',
    backgroundColor: '#0d1117',
    color: '#e6edf3',
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    lineHeight: '1.5rem',
  },
  '.cm-content': {
    caretColor: '#58a6ff',
    padding: '0.5rem 0',
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: '#58a6ff',
  },
  '.cm-gutters': {
    backgroundColor: '#161b22',
    borderRight: '1px solid #30363d',
    color: '#6e7681',
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#1f242c',
    color: '#e6edf3',
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(110, 118, 129, 0.12)',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'rgba(56, 139, 253, 0.3)',
  },
  '.cm-foldGutter span': {
    padding: '0 4px',
    cursor: 'pointer',
    userSelect: 'none',
    color: '#8b949e',
  },
  '.cm-foldGutter span:hover': {
    color: '#e6edf3',
  },
  '.cm-foldPlaceholder': {
    backgroundColor: '#21262d',
    border: '1px solid #30363d',
    color: '#8b949e',
    borderRadius: '4px',
    padding: '0 5px',
    margin: '0 2px',
  },
}, { dark: true });

export function createYamlEditor({ container }) {
  const view = new EditorView({
    doc: '',
    extensions: [
      basicSetup,
      keymap.of([indentWithTab]),
      yaml(),
      syntaxHighlighting(githubDarkHighlight),
      githubDarkTheme,
      EditorView.contentAttributes.of({ 'aria-label': 'YAML configuration' }),
    ],
    parent: container,
  });

  function setValue(text) {
    const next = text || '';
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: next },
    });
  }

  function getValue() {
    return view.state.doc.toString();
  }

  return { view, setValue, getValue };
}
