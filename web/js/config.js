/* rclone-web — Config screen (unencrypted YAML editor) and rclone.conf INI modal. */
'use strict';

import { api } from './api.js';
import { showError, clearError } from './util.js';
import { createYamlEditor } from './yaml-editor.js';

let editor = null;
let copyResetTimer = null;

export function initConfigEditor() {
  if (editor) return editor;
  const textarea = document.getElementById('config-yaml-input');
  const codeEl = document.getElementById('config-yaml-code');
  const highlightEl = document.getElementById('config-yaml-highlight');
  const gutterEl = document.getElementById('config-yaml-gutter');
  if (!textarea) return null;
  editor = createYamlEditor({ textarea, codeEl, highlightEl, gutterEl });
  return editor;
}

export async function loadConfigYaml() {
  initConfigEditor();
  clearError('config-error');
  try {
    const data = await api('GET', '/api/config/yaml');
    if (!data) return; // 401 handled by api()
    if (editor) {
      editor.setValue(data.yaml || '');
    }
  } catch (e) {
    showError('config-error', `Failed to load config: ${e.message}`);
  }
}

export async function saveConfigYaml() {
  initConfigEditor();
  clearError('config-error');
  const saveBtn = document.getElementById('save-config-btn');
  const yaml = editor ? editor.getValue() : document.getElementById('config-yaml-input').value;

  if (saveBtn) saveBtn.disabled = true;
  try {
    const data = await api('PUT', '/api/config/yaml', { yaml });
    if (!data) return; // 401 handled by api()
    openReloadModal();
  } catch (e) {
    showError('config-error', e.message);
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

export function openReloadModal() {
  const modal = document.getElementById('config-reload-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  const confirmBtn = document.getElementById('config-reload-confirm-btn');
  if (confirmBtn) confirmBtn.focus();
}

export function closeReloadModal() {
  const modal = document.getElementById('config-reload-modal');
  if (modal) modal.classList.add('hidden');
}

export function reloadApp() {
  window.location.reload();
}

export async function openRcloneIniModal() {
  const modal = document.getElementById('rclone-ini-modal');
  const textarea = document.getElementById('rclone-ini-textarea');
  const copyBtn = document.getElementById('rclone-ini-copy-btn');
  if (!modal || !textarea) return;

  clearError('rclone-ini-error');
  resetCopyButton(copyBtn);
  textarea.value = '';
  modal.classList.remove('hidden');

  try {
    const data = await api('GET', '/api/config/rclone-ini');
    if (!data) {
      closeRcloneIniModal();
      return;
    }
    textarea.value = data.ini || '';
  } catch (e) {
    showError('rclone-ini-error', `Failed to load rclone.conf: ${e.message}`);
  }
}

export function closeRcloneIniModal() {
  const modal = document.getElementById('rclone-ini-modal');
  if (modal) modal.classList.add('hidden');
  resetCopyButton(document.getElementById('rclone-ini-copy-btn'));
}

function resetCopyButton(btn) {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
  if (btn) btn.textContent = 'Copy to clipboard';
}

export async function copyRcloneIni() {
  const textarea = document.getElementById('rclone-ini-textarea');
  const copyBtn = document.getElementById('rclone-ini-copy-btn');
  if (!textarea) return;

  const text = textarea.value;
  let copied = false;

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = false;
    }
  }

  if (!copied) {
    textarea.focus();
    textarea.select();
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
  }

  if (copied && copyBtn) {
    if (copyResetTimer) clearTimeout(copyResetTimer);
    copyBtn.textContent = 'Copied!';
    copyResetTimer = setTimeout(() => {
      copyBtn.textContent = 'Copy to clipboard';
      copyResetTimer = null;
    }, 2000);
  } else if (!copied) {
    showError('rclone-ini-error', 'Could not copy to clipboard. Select the text and copy manually.');
  }
}
