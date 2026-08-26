import { DEFAULT_SETTINGS, getSettings } from "./shared/settings";

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") {
    void chrome.storage.sync.set(DEFAULT_SETTINGS);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "get-settings") {
    return false;
  }

  void getSettings().then((settings) => sendResponse({ settings }));
  return true;
});
