/* rclone-web — lightweight zero-dependency YAML syntax-highlighting editor.
 *
 * Uses a transparent <textarea> overlaid on a synchronized <pre><code> highlight
 * layer plus a line-number gutter. Because the interactive element is a real
 * <textarea>, native keyboard editing, copy/paste, undo/redo, and Playwright
 * tests work without any special handling.
 */
'use strict';

import { esc } from './util.js';

function splitInlineComment(s) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inDouble) {
      if (ch === '\\' && i + 1 < s.length) {
        i++;
      } else if (ch === '"') {
        inDouble = false;
      }
    } else if (inSingle) {
      if (ch === "'" && s[i + 1] === "'") {
        i++;
      } else if (ch === "'") {
        inSingle = false;
      }
    } else {
      if (ch === '"') {
        inDouble = true;
      } else if (ch === "'") {
        inSingle = true;
      } else if (ch === '#' && (i === 0 || /\s/.test(s[i - 1]))) {
        return [s.slice(0, i), s.slice(i)];
      }
    }
  }
  return [s, ''];
}

function highlightScalar(token) {
  if (!token) return '';
  if (
    (token.startsWith('"') && token.endsWith('"') && token.length >= 2) ||
    (token.startsWith("'") && token.endsWith("'") && token.length >= 2)
  ) {
    return `<span class="ym-str">${esc(token)}</span>`;
  }
  if (/^[|>][+-]?\d*$/.test(token)) {
    return `<span class="ym-punct">${esc(token)}</span>`;
  }
  if (/^(?:true|false|yes|no|on|off|null|~)$/i.test(token)) {
    return `<span class="ym-bool">${esc(token)}</span>`;
  }
  if (/^[+-]?(?:0x[0-9a-fA-F]+|0o[0-7]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)$/.test(token)) {
    return `<span class="ym-num">${esc(token)}</span>`;
  }
  return `<span class="ym-str">${esc(token)}</span>`;
}

function highlightFlow(str) {
  let out = '';
  let i = 0;
  while (i < str.length) {
    const ch = str[i];
    if (ch === '[' || ch === ']' || ch === '{' || ch === '}' || ch === ',' || ch === ':') {
      out += `<span class="ym-punct">${esc(ch)}</span>`;
      i++;
    } else if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < str.length && /\s/.test(str[j])) j++;
      out += esc(str.slice(i, j));
      i = j;
    } else if (ch === '"' || ch === "'") {
      const q = ch;
      let j = i + 1;
      while (j < str.length) {
        if (q === '"' && str[j] === '\\' && j + 1 < str.length) {
          j += 2;
        } else if (q === "'" && str[j] === "'" && str[j + 1] === "'") {
          j += 2;
        } else if (str[j] === q) {
          j++;
          break;
        } else {
          j++;
        }
      }
      out += `<span class="ym-str">${esc(str.slice(i, j))}</span>`;
      i = j;
    } else {
      let j = i + 1;
      while (j < str.length && !/[\[\]{},:\s]/.test(str[j])) j++;
      out += highlightScalar(str.slice(i, j));
      i = j;
    }
  }
  return out;
}

function highlightValue(raw) {
  if (!raw) return '';
  const leadMatch = raw.match(/^(\s*)(.*)$/);
  const lead = leadMatch[1];
  const rest = leadMatch[2];
  if (!rest) return esc(lead);

  const [valPart, commentPart] = splitInlineComment(rest);
  const trailMatch = valPart.match(/^(.*?)(\s*)$/);
  const core = trailMatch[1];
  const trail = trailMatch[2];

  let html = esc(lead);
  if (core) {
    if (
      (core.startsWith('[') && core.endsWith(']')) ||
      (core.startsWith('{') && core.endsWith('}'))
    ) {
      html += highlightFlow(core);
    } else {
      html += highlightScalar(core);
    }
  }
  if (trail) html += esc(trail);
  if (commentPart) html += `<span class="ym-comment">${esc(commentPart)}</span>`;
  return html;
}

function highlightLine(line) {
  if (!line) return '';

  // Whole-line comment
  const commentOnly = line.match(/^(\s*)(#.*)$/);
  if (commentOnly) {
    return `${esc(commentOnly[1])}<span class="ym-comment">${esc(commentOnly[2])}</span>`;
  }

  // Document start/end marker
  const docMarker = line.match(/^(\s*)(---|\.\.\.)(\s*)(#.*)?$/);
  if (docMarker) {
    let out = `${esc(docMarker[1])}<span class="ym-punct">${esc(docMarker[2])}</span>${esc(docMarker[3])}`;
    if (docMarker[4]) out += `<span class="ym-comment">${esc(docMarker[4])}</span>`;
    return out;
  }

  let out = '';
  let rem = line;

  // Leading indentation
  const indentMatch = rem.match(/^(\s*)/);
  if (indentMatch[1]) {
    out += esc(indentMatch[1]);
    rem = rem.slice(indentMatch[1].length);
  }

  // Sequence item dash(es): "- " or bare "-"
  while (/^-(?:\s+|$)/.test(rem)) {
    const dashMatch = rem.match(/^(-)(\s*)/);
    out += `<span class="ym-dash">-</span>${esc(dashMatch[2])}`;
    rem = rem.slice(dashMatch[0].length);
  }

  if (!rem) return out;

  // Comment right after dash
  if (rem.startsWith('#')) {
    return out + `<span class="ym-comment">${esc(rem)}</span>`;
  }

  // Mapping key: value (quoted key or unquoted key followed by ":" and whitespace/EOL)
  const quotedKey = rem.match(/^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')(\s*)(:)(?=\s|$)(.*)$/);
  if (quotedKey) {
    out += `<span class="ym-key">${esc(quotedKey[1])}</span>${esc(quotedKey[2])}<span class="ym-punct">:</span>`;
    out += highlightValue(quotedKey[4]);
    return out;
  }

  const unquotedKey = rem.match(/^([^:#\s\[\]{}"'][^:#]*?)(\s*)(:)(?=\s|$)(.*)$/);
  if (unquotedKey) {
    out += `<span class="ym-key">${esc(unquotedKey[1])}</span>${esc(unquotedKey[2])}<span class="ym-punct">:</span>`;
    out += highlightValue(unquotedKey[4]);
    return out;
  }

  return out + highlightValue(rem);
}

export function highlightYaml(text) {
  const normalized = String(text ?? '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const highlighted = lines.map(highlightLine).join('\n');
  // Append a trailing space when ending in a newline so the <pre> matches
  // the <textarea>'s scroll height on the final empty line.
  return normalized.endsWith('\n') ? highlighted + ' ' : highlighted;
}

export function createYamlEditor({ textarea, codeEl, highlightEl, gutterEl }) {
  let lastLineCount = 0;

  function updateGutter(text) {
    if (!gutterEl) return;
    const count = Math.max(1, text.split('\n').length);
    if (count === lastLineCount) return;
    lastLineCount = count;
    const nums = [];
    for (let i = 1; i <= count; i++) nums.push(i);
    gutterEl.textContent = nums.join('\n');
  }

  function syncScroll() {
    if (highlightEl) {
      highlightEl.scrollTop = textarea.scrollTop;
      highlightEl.scrollLeft = textarea.scrollLeft;
    }
    if (gutterEl) {
      gutterEl.scrollTop = textarea.scrollTop;
    }
  }

  function render() {
    const val = textarea.value;
    if (codeEl) codeEl.innerHTML = highlightYaml(val);
    updateGutter(val);
    syncScroll();
  }

  textarea.addEventListener('input', render);
  textarea.addEventListener('change', render);
  textarea.addEventListener('scroll', syncScroll);

  textarea.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const val = textarea.value;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    if (!e.shiftKey && start === end) {
      textarea.value = val.slice(0, start) + '  ' + val.slice(end);
      textarea.selectionStart = textarea.selectionEnd = start + 2;
      render();
      return;
    }

    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const block = val.slice(lineStart, end);
    const lines = block.split('\n');

    if (e.shiftKey) {
      let removedFirst = 0;
      let totalRemoved = 0;
      const updated = lines.map((ln, idx) => {
        const m = ln.match(/^ {1,2}/);
        const remLen = m ? m[0].length : 0;
        if (idx === 0) removedFirst = remLen;
        totalRemoved += remLen;
        return ln.slice(remLen);
      });
      textarea.value = val.slice(0, lineStart) + updated.join('\n') + val.slice(end);
      textarea.selectionStart = Math.max(lineStart, start - removedFirst);
      textarea.selectionEnd = Math.max(textarea.selectionStart, end - totalRemoved);
    } else {
      const updated = lines.map(ln => '  ' + ln);
      textarea.value = val.slice(0, lineStart) + updated.join('\n') + val.slice(end);
      textarea.selectionStart = start + 2;
      textarea.selectionEnd = end + lines.length * 2;
    }
    render();
  });

  render();

  return {
    getValue() {
      return textarea.value;
    },
    setValue(text) {
      textarea.value = String(text ?? '');
      textarea.scrollTop = 0;
      textarea.scrollLeft = 0;
      render();
    },
    refresh: render,
  };
}
