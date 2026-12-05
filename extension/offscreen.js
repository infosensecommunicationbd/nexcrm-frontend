/*
 * offscreen.js
 * Minimal offscreen document. On message, best-effort clears the clipboard by
 * writing an empty string — but ONLY if the clipboard still equals the snippet
 * that was copied (so we never wipe something the user copied afterwards).
 *
 * Everything is wrapped in try/catch; clipboard access can be flaky offscreen.
 */
'use strict';

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.target !== 'offscreen' || msg.action !== 'clear-clipboard') {
    return false;
  }

  clearIfMatches(msg.snippet).then(function (cleared) {
    sendResponse({ cleared: cleared });
  });

  return true; // async
});

function readClipboard() {
  // Try the async Clipboard API first.
  if (navigator.clipboard && navigator.clipboard.readText) {
    return navigator.clipboard.readText().catch(function () {
      return readViaExecCommand();
    });
  }
  return readViaExecCommand();
}

function readViaExecCommand() {
  return new Promise(function (resolve) {
    try {
      var el = document.getElementById('scratch');
      el.value = '';
      el.focus();
      el.select();
      document.execCommand('paste');
      resolve(el.value || '');
    } catch (e) {
      resolve('');
    }
  });
}

function writeEmpty() {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText('').catch(function () {
      return writeEmptyViaExecCommand();
    });
  }
  return writeEmptyViaExecCommand();
}

function writeEmptyViaExecCommand() {
  return new Promise(function (resolve) {
    try {
      var el = document.getElementById('scratch');
      el.value = '';
      el.focus();
      el.select();
      document.execCommand('copy');
      resolve();
    } catch (e) {
      resolve();
    }
  });
}

function clearIfMatches(snippet) {
  return readClipboard()
    .then(function (current) {
      // Only clear when the clipboard is empty (or unreadable) or still holds
      // exactly our snippet. If the user has since copied something else, leave
      // it alone — never wipe an unrelated clipboard.
      if (current !== '' && current !== snippet) return false;
      return writeEmpty().then(function () {
        return true;
      });
    })
    .catch(function () {
      return false;
    });
}
