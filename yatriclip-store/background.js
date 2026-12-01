// Clicking the toolbar icon opens the side panel, which stays open while you use the page.
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

// Keyboard shortcut (default Alt+Shift+Y, changeable at chrome://extensions/shortcuts).
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'open-panel' && tab) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  }
});
