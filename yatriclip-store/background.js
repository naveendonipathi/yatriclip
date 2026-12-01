importScripts('shared.js');

const WIDGET_SCRIPT_ID = 'yatriclip-widget';
let syncChain = Promise.resolve();

async function getGrantedOrigins() {
  const { origins = [] } = await chrome.permissions.getAll();
  return origins;
}

function syncRegisteredScripts() {
  syncChain = syncChain.then(async () => {
    try {
      const origins = await getGrantedOrigins();
      const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [WIDGET_SCRIPT_ID] });
      if (existing.length) {
        await chrome.scripting.unregisterContentScripts({ ids: [WIDGET_SCRIPT_ID] });
      }
      if (origins.length) {
        await chrome.scripting.registerContentScripts([{
          id: WIDGET_SCRIPT_ID,
          matches: origins,
          js: ['widget.js'],
          runAt: 'document_idle'
        }]);
      }
    } catch (err) {
      console.warn('YatriClip script sync error:', err);
    }
  });
  return syncChain;
}

async function injectIntoOrigins(origins) {
  if (!origins || !origins.length) return;
  try {
    const tabs = await chrome.tabs.query({ url: origins });
    for (const t of tabs) {
      if (t.id) {
        chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['widget.js'] }).catch(() => {});
      }
    }
  } catch { /* ignore */ }
}

async function broadcastToGrantedTabs(msg) {
  try {
    const origins = await getGrantedOrigins();
    if (!origins.length) return;
    const tabs = await chrome.tabs.query({ url: origins });
    for (const t of tabs) {
      if (t.id) chrome.tabs.sendMessage(t.id, msg).catch(() => {});
    }
  } catch { /* ignore */ }
}

async function getWidgetPayload() {
  const [localData, sessionData] = await Promise.all([
    chrome.storage.local.get(['data', 'widgetPos']),
    chrome.storage.session.get(['unlocked', 'stepper'])
  ]);
  const pos = localData.widgetPos && typeof localData.widgetPos.x === 'number' && typeof localData.widgetPos.y === 'number'
    ? { x: localData.widgetPos.x, y: localData.widgetPos.y }
    : null;
  const state = normalizeState(localData.data);
  const isLocked = Boolean(state.pinHash) && sessionData.unlocked !== true;
  if (isLocked) return { locked: true, active: false, pos };

  const prof = activeProfileFrom(state);
  const stepper = sessionData.stepper;
  if (stepper && stepper.active && stepper.profileId === prof.id) {
    const q = buildQueueForProfile(prof, stepper.scope || 'all');
    if (stepper.index >= 0 && stepper.index < q.length) {
      return {
        locked: false,
        active: true,
        profileName: prof.name,
        index: stepper.index,
        total: q.length,
        label: q[stepper.index].label,
        value: q[stepper.index].value,
        pos
      };
    }
  }
  const ready = buildQueueForProfile(prof, 'all');
  return {
    locked: false,
    active: false,
    profileName: prof.name,
    readyCount: ready.length,
    pos
  };
}

async function handleWidgetStep(action) {
  const [localData, sessionData] = await Promise.all([
    chrome.storage.local.get('data'),
    chrome.storage.session.get(['unlocked', 'stepper'])
  ]);
  const state = normalizeState(localData.data);
  if (Boolean(state.pinHash) && sessionData.unlocked !== true) {
    return { locked: true, active: false };
  }
  const prof = activeProfileFrom(state);

  if (action === 'stop') {
    await chrome.storage.session.set({ stepper: null });
    await broadcastToGrantedTabs({ type: 'yatriclip:widgetRefresh' });
    return getWidgetPayload();
  }

  if (action === 'start') {
    const q = buildQueueForProfile(prof, 'all');
    if (!q.length) {
      await chrome.storage.session.set({ stepper: null });
      return { ...(await getWidgetPayload()), empty: true };
    }
    await chrome.storage.session.set({
      stepper: { active: true, profileId: prof.id, scope: 'all', index: 0 }
    });
    await broadcastToGrantedTabs({ type: 'yatriclip:widgetRefresh' });
    return getWidgetPayload();
  }

  if (action === 'next' || action === 'skip') {
    const cur = sessionData.stepper;
    if (!cur || !cur.active || cur.profileId !== prof.id) {
      return getWidgetPayload();
    }
    const q = buildQueueForProfile(prof, cur.scope || 'all');
    const nextIdx = (cur.index || 0) + 1;
    if (nextIdx >= q.length) {
      await chrome.storage.session.set({ stepper: null });
      await broadcastToGrantedTabs({ type: 'yatriclip:widgetRefresh' });
      return { ...(await getWidgetPayload()), done: true };
    }
    await chrome.storage.session.set({
      stepper: { ...cur, index: nextIdx }
    });
    await broadcastToGrantedTabs({ type: 'yatriclip:widgetRefresh' });
    return getWidgetPayload();
  }

  return getWidgetPayload();
}

function restrictStorageAccess() {
  chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});
}

restrictStorageAccess();

chrome.runtime.onInstalled.addListener(() => {
  restrictStorageAccess();
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  syncRegisteredScripts();
});

chrome.runtime.onStartup.addListener(() => {
  restrictStorageAccess();
  syncRegisteredScripts();
});

// Keyboard shortcut (default Alt+Shift+Y, changeable at chrome://extensions/shortcuts).
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'open-panel' && tab) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (!msg || typeof msg.type !== 'string') return;
    const fromTab = !(sender && !sender.tab && sender.url && sender.url.startsWith(chrome.runtime.getURL('')));

    if (msg.type === 'widget:getState') {
      sendResponse(await getWidgetPayload());
    } else if (msg.type === 'widget:step') {
      sendResponse(await handleWidgetStep(msg.action));
    } else if (msg.type === 'widget:savePos') {
      const p = msg.pos;
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
        await chrome.storage.local.set({ widgetPos: { x: Math.round(p.x), y: Math.round(p.y) } }).catch(() => {});
      }
      sendResponse({ ok: true });
    } else if (msg.type === 'widget:syncScripts') {
      if (fromTab) { sendResponse({ ok: false }); return; }
      await syncRegisteredScripts();
      if (Array.isArray(msg.injectOrigins) && msg.injectOrigins.length) {
        await injectIntoOrigins(msg.injectOrigins);
      }
      await broadcastToGrantedTabs({ type: 'yatriclip:widgetRefresh' });
      sendResponse({ ok: true });
    } else if (msg.type === 'widget:broadcast') {
      if (fromTab) { sendResponse({ ok: false }); return; }
      await broadcastToGrantedTabs({ type: 'yatriclip:widgetRefresh' });
      sendResponse({ ok: true });
    } else if (msg.type === 'widget:revokeOrigin' && msg.origin) {
      if (fromTab) { sendResponse({ ok: false }); return; }
      try {
        const tabs = await chrome.tabs.query({ url: [msg.origin] });
        for (const t of tabs) {
          if (t.id) chrome.tabs.sendMessage(t.id, { type: 'yatriclip:widgetRemove' }).catch(() => {});
        }
      } catch { /* ignore */ }
      await chrome.permissions.remove({ origins: [msg.origin] }).catch(() => {});
      await syncRegisteredScripts();
      sendResponse({ ok: true });
    }
  })();
  return true;
});
