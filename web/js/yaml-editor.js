/* rclone-web — CodeMirror 6 YAML editor with syntax highlighting and node folding. */
'use strict';

import { EditorView, basicSetup } from 'codemirror';
import { keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { yaml } from '@codemirror/lang-yaml';
import { oneDark } from '@codemirror/theme-one-dark';

const layoutTheme = EditorView.theme({
  '&': {
    height: '100%',
    width: '100%',
    fontSize: '0.8125rem',
    backgroundColor: '#0f172a',
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    lineHeight: '1.5rem',
  },
  '.cm-gutters': {
    backgroundColor: '#1e293b',
    borderRight: '1px solid #334155',
    color: '#64748b',
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#263449',
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(51, 65, 85, 0.35)',
  },
  '.cm-foldGutter span': {
    padding: '0 4px',
    cursor: 'pointer',
    userSelect: 'none',
  },
}, { dark: true });

export function createYamlEditor({ container }) {
  const view = new EditorView({
    doc: '',
    extensions: [
      basicSetup,
      keymap.of([indentWithTab]),
      yaml(),
      oneDark,
      layoutTheme,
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
