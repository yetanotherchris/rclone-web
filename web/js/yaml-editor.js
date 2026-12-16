/* rclone-web — CodeMirror 6 YAML editor with GitHub Light theme and node folding. */
'use strict';

import { EditorView, basicSetup } from 'codemirror';
import { keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { yaml } from '@codemirror/lang-yaml';

const lightHighlight = HighlightStyle.define([
  { tag: [tags.propertyName, tags.definition(tags.propertyName)], color: '#0550ae', fontWeight: '500' },
  { tag: [tags.string, tags.special(tags.string)], color: '#116329' },
  { tag: [tags.number, tags.integer, tags.float], color: '#953800' },
  { tag: [tags.bool, tags.null, tags.atom, tags.keyword], color: '#8250df' },
  { tag: tags.comment, color: '#6e7781', fontStyle: 'italic' },
  { tag: [tags.punctuation, tags.separator, tags.meta, tags.bracket, tags.squareBracket, tags.brace], color: '#57606a' },
  { tag: [tags.labelName, tags.tagName], color: '#0550ae' },
]);

const lightTheme = EditorView.theme({
  '&': {
    height: '100%',
    width: '100%',
    fontSize: '0.8125rem',
    backgroundColor: '#ffffff',
    color: '#1e293b',
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    lineHeight: '1.5rem',
  },
  '.cm-content': {
    caretColor: '#0f172a',
    padding: '0.5rem 0',
  },
  '.cm-gutters': {
    backgroundColor: '#f8fafc',
    borderRight: '1px solid #e2e8f0',
    color: '#94a3b8',
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#f1f5f9',
    color: '#475569',
  },
  '.cm-activeLine': {
    backgroundColor: '#f8fafc',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: '#dbeafe',
  },
  '.cm-foldGutter span': {
    padding: '0 4px',
    cursor: 'pointer',
    userSelect: 'none',
    color: '#64748b',
  },
  '.cm-foldGutter span:hover': {
    color: '#0f172a',
  },
  '.cm-foldPlaceholder': {
    backgroundColor: '#f1f5f9',
    border: '1px solid #cbd5e1',
    color: '#475569',
    borderRadius: '4px',
    padding: '0 5px',
    margin: '0 2px',
  },
});

export function createYamlEditor({ container }) {
  const view = new EditorView({
    doc: '',
    extensions: [
      basicSetup,
      keymap.of([indentWithTab]),
      yaml(),
      syntaxHighlighting(lightHighlight),
      lightTheme,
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
