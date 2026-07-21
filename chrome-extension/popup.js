// This script runs only inside popup.html, when the popup window is open.
const messageElement = document.getElementById("message");

// Ask the background service worker whether *this tab* is an active Meet call.
// chrome.tabs is available here because popup.js runs in the extension's
// own privileged context, unlike content.js.
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const currentTab = tabs[0];
  if (!currentTab || !currentTab.url || !currentTab.url.includes("meet.google.com")) {
    messageElement.textContent = "Open a Google Meet call to activate.";
    return;
  }

  chrome.runtime.sendMessage({ type: "GET_STATUS" }, (response) => {
    messageElement.textContent = response && response.active
      ? "Monitoring this Meet call."
      : "On Meet, but not in a call yet.";
  });
});
