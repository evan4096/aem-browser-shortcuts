import { buildShortcutUrl } from '../js/common/shortcuts';
import {
  CRXDE_PATH,
  REPOBROWSER_PATH,
  EDITOR_PATH,
  ASSETDETAILS_PATH,
  METADATA_PATH,
  PROPERTIES_PATH,
  SITES_PATH,
  ASSETS_PATH,
  CONTENT_PATH,
  DIALOG_PATH
} from '../js/common/constants';

// Get all shortcut buttons
const shortcutButtons = document.querySelectorAll('.shortcut-btn');
const shortcutsList = document.getElementById('shortcutsList');
const statusEl = document.getElementById('status');
const overrideInput = document.getElementById('overrideInput');

const OVERRIDE_INPUT_DEBOUNCE_MS = 200;

// `overrideState.mode` is one of:
//  - 'none': the override field is empty; buttons act on the active tab.
//  - 'override': the field holds a resolved URL; buttons copy to clipboard.
//  - 'error': the field holds something that could not be resolved.
let overrideState = { mode: 'none' };

// The last full URL pasted into the override field, remembered for the
// current browser session so that a bare path pasted afterwards can be
// resolved against it.
let lastOverrideBase = null;

// Show status message
function showStatus(message, type = '', { persist = false } = {}) {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
  if (message && !persist) {
    setTimeout(() => {
      statusEl.textContent = '';
      statusEl.className = 'status';
    }, 3000);
  }
}

function isAuthorUrl(urlString) {
  if (!urlString) return false;

  let url;
  try {
    url = new URL(urlString);
  } catch (error) {
    return false;
  }

  const path = url.pathname;
  if (path === CRXDE_PATH) return true;
  if (path.startsWith(REPOBROWSER_PATH)) return true;
  if (path === METADATA_PATH || path === PROPERTIES_PATH) return true;
  if (path.includes(DIALOG_PATH)) return true;
  if (path.startsWith(SITES_PATH)) return true;
  if (path.startsWith(EDITOR_PATH)) return true;
  if (path.startsWith(ASSETDETAILS_PATH)) return true;
  if (path.startsWith(ASSETS_PATH)) return true;
  if (path.startsWith(CONTENT_PATH) && path !== CONTENT_PATH) return true;
  return false;
}

// Resolve the override field's value into either a usable URL, or an error
// to display. A full `http(s)://` URL becomes the new remembered base for
// later paths; a bare path (starting with `/`) is resolved against the
// previously remembered base, if any.
async function resolveOverrideValue(value) {
  if (/^https?:\/\//i.test(value)) {
    let parsed;
    try {
      parsed = new URL(value);
    } catch (error) {
      return { mode: 'error', message: 'Enter a valid URL' };
    }

    lastOverrideBase = parsed.href;
    try {
      await chrome.storage?.session?.set({ lastOverrideUrl: parsed.href });
    } catch (error) {
      // chrome.storage.session may be unavailable; remembering it only for
      // the life of this popup instance is an acceptable fallback.
    }

    return { mode: 'override', url: parsed };
  }

  if (value.startsWith('/')) {
    if (!lastOverrideBase) {
      return { mode: 'error', message: 'Paste a full URL first' };
    }
    try {
      const parsed = new URL(value, lastOverrideBase);
      return { mode: 'override', url: parsed };
    } catch (error) {
      return { mode: 'error', message: 'Enter a valid path' };
    }
  }

  return { mode: 'error', message: 'Enter a full URL, or a path starting with /' };
}

// Copy a shortcut's resulting URL to the clipboard instead of opening it.
async function copyShortcutUrl(shortcutName, overrideUrl) {
  try {
    const url = buildShortcutUrl(shortcutName, { loc: overrideUrl, absolute: true });
    if (!url) {
      showStatus('Shortcut does not apply to that URL', 'error');
      return;
    }

    await navigator.clipboard.writeText(url);
    showStatus('Copied to clipboard', 'success');
  } catch (error) {
    console.error('Error copying shortcut URL:', error);
    showStatus('Error: ' + error.message, 'error');
  }
}

// Execute shortcut code in the active tab
async function executeShortcut(shortcutName) {
  try {
    // Get the active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab) {
      showStatus('No active tab found', 'error');
      return;
    }

    // Check if we can inject into this tab (chrome:// pages, etc. are restricted)
    if (tab.url?.startsWith('chrome://') || tab.url?.startsWith('chrome-extension://')) {
      showStatus('Cannot run on this page', 'error');
      return;
    }

    // Inject the shortcut script
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: [`${shortcutName}.js`]
    });

    showStatus('Shortcut executed', 'success');

    // Close popup after a short delay
    setTimeout(() => {
      window.close();
    }, 500);
  } catch (error) {
    console.error('Error executing shortcut:', error);
    showStatus('Error: ' + error.message, 'error');
  }
}

// Show/hide shortcut buttons based on which ones apply to the resolved
// override URL, and leave the popup open so multiple shortcuts can be
// copied in a row.
function refreshForOverride(url) {
  shortcutsList?.classList.remove('is-hidden');
  showStatus('', '');

  shortcutButtons.forEach(button => {
    const name = button.getAttribute('data-shortcut');
    if (name === 'fullscreendialog') {
      // Depends entirely on the live editor DOM; never applies to a bare URL.
      button.style.display = 'none';
      return;
    }
    const resultUrl = buildShortcutUrl(name, { loc: url, absolute: true });
    button.style.display = resultUrl ? 'block' : 'none';
  });
}

// Show/hide shortcut buttons based on the active tab's current page. This is
// the original (pre-override) behavior.
async function refreshForTab() {
  // Clear any button visibility left over from a previous override render.
  shortcutButtons.forEach(button => {
    button.style.display = '';
  });

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const isAuthorPage = isAuthorUrl(tab?.url);

    if (!isAuthorPage) {
      shortcutsList?.classList.add('is-hidden');
      showStatus('Open an AEM author page to use shortcuts.', 'info', { persist: true });
      return;
    }

    shortcutsList?.classList.remove('is-hidden');
    showStatus('', '');

    const url = new URL(tab.url);
    const resourceType = url.searchParams.get("resourceType");
    const isDialogPage = url.pathname.includes(DIALOG_PATH);
    const isCrxdePage = url.pathname === CRXDE_PATH;
    const isModelJsonPage = url.pathname.endsWith(".model.json");

    // On the repository browser, only CRXDE and Repo Browser apply to arbitrary
    // repo paths; the /content-based shortcuts need a path under /content.
    if (url.pathname.startsWith(REPOBROWSER_PATH)) {
      const hashPath = decodeURIComponent(url.hash.replace(/^#/, "").replace(/\?.*$/, ""));
      const isContentPath = hashPath.startsWith(CONTENT_PATH + "/");
      if (!isContentPath) {
        shortcutButtons.forEach(button => {
          const name = button.getAttribute('data-shortcut');
          if (name !== 'crxde' && name !== 'repobrowser') {
            button.style.display = 'none';
          }
        });
      }
    }

    const dialogButton = document.querySelector('[data-shortcut="dialog"]');
    if (dialogButton) {
      if ((isCrxdePage || isModelJsonPage) && resourceType) {
        dialogButton.style.display = 'block';
      } else if (isDialogPage) {
        dialogButton.style.display = 'none';
      } else {
        dialogButton.style.display = 'none';
      }
    }

    const fullScreenDialogButton = document.querySelector('[data-shortcut="fullscreendialog"]');
    if (fullScreenDialogButton) {
      fullScreenDialogButton.style.display = 'none';
      const isEditorPage = url.pathname.startsWith(EDITOR_PATH);

      if (isEditorPage) {
        try {
          const [result] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => {
              const CONTENT_PATH = '/content';
              function isDialogOpen(dialog) {
                if (!dialog) return false;
                if (dialog.open === true || dialog.hasAttribute('open')) return true;
                if (dialog.open === false) return false;
                return dialog.offsetParent !== null;
              }
              const dialogs = document.querySelectorAll('coral-dialog');
              for (let i = 0; i < dialogs.length; i++) {
                const dialog = dialogs[i];
                if (!isDialogOpen(dialog)) continue;
                const form = dialog.querySelector('form');
                const action = form && form.getAttribute('action');
                if (!action) continue;
                let path;
                try {
                  path = new URL(action, window.location.href).pathname;
                } catch (e) {
                  path = action.replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '');
                }
                if (path.indexOf(CONTENT_PATH + '/') !== -1) return true;
              }
              const toolbar = document.querySelector('#EditableToolbar Button[data-path]');
              if (toolbar && toolbar.dataset && toolbar.dataset.path &&
                  toolbar.dataset.path.indexOf(CONTENT_PATH + '/') !== -1) return true;
              return false;
            }
          });
          if (result && result.result === true) {
            fullScreenDialogButton.style.display = 'block';
          }
        } catch (e) {
          // Script injection failed; leave button hidden
        }
      }
    }
  } catch (error) {
    shortcutsList?.classList.add('is-hidden');
    showStatus('Unable to detect the current page.', 'error', { persist: true });
  }
}

let overrideInputTimer = null;

function handleOverrideInput() {
  clearTimeout(overrideInputTimer);
  overrideInputTimer = setTimeout(async () => {
    const value = overrideInput.value.trim();

    if (!value) {
      overrideState = { mode: 'none' };
      overrideInput.classList.remove('has-error');
      await refreshForTab();
      return;
    }

    const resolved = await resolveOverrideValue(value);
    overrideState = resolved;

    if (resolved.mode === 'error') {
      overrideInput.classList.add('has-error');
      shortcutsList?.classList.add('is-hidden');
      showStatus(resolved.message, 'error', { persist: true });
      return;
    }

    overrideInput.classList.remove('has-error');
    refreshForOverride(resolved.url);
  }, OVERRIDE_INPUT_DEBOUNCE_MS);
}

async function initPopup() {
  try {
    const stored = await chrome.storage?.session?.get('lastOverrideUrl');
    lastOverrideBase = stored?.lastOverrideUrl || null;
  } catch (error) {
    lastOverrideBase = null;
  }

  overrideInput?.addEventListener('input', handleOverrideInput);

  // Add click handlers to all buttons. The override field's current state
  // (read at click time) decides whether a click copies a URL or executes
  // the shortcut in the active tab.
  shortcutButtons.forEach(button => {
    button.addEventListener('click', () => {
      const shortcutName = button.getAttribute('data-shortcut');
      if (overrideState.mode === 'override') {
        copyShortcutUrl(shortcutName, overrideState.url);
      } else {
        executeShortcut(shortcutName);
      }
    });
  });

  await refreshForTab();
}

initPopup();
