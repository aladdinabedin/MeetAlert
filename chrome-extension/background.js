// Background service worker: no DOM, runs independently of any page/popup.
// Jobs: track which tabs are active Meet sessions, relay messages between
// content scripts and the popup, show OS notifications, and talk to
// Supabase (kept here rather than in content.js so requests aren't subject
// to meet.google.com's own Content-Security-Policy).

importScripts("config.js");

const activeMeetTabs = new Set();

async function supabaseRequest(path, options = {}) {
  const response = await fetch(`${MEETALERT_SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      apikey: MEETALERT_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${MEETALERT_SUPABASE_ANON_KEY}`,
      Prefer: "return=representation",
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    throw new Error(`Supabase request "${path}" failed (${response.status}): ${await response.text()}`);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function createSession(meetCode, displayName) {
  const [meeting] = await supabaseRequest("meetings", {
    method: "POST",
    body: JSON.stringify({ meet_code: meetCode }),
  });

  const [participant] = await supabaseRequest("participants", {
    method: "POST",
    body: JSON.stringify({ meeting_id: meeting.id, display_name: displayName }),
  });

  return { meetingId: meeting.id, participantId: participant.id };
}

async function logDrowsinessEvent({ meetingId, participantId, eventType, score, escalated }) {
  await supabaseRequest("drowsiness_events", {
    method: "POST",
    body: JSON.stringify({
      meeting_id: meetingId,
      participant_id: participantId,
      event_type: eventType,
      score,
      escalated,
    }),
  });

  await supabaseRequest(`participants?id=eq.${participantId}`, {
    method: "PATCH",
    body: JSON.stringify({ attention_status: "drowsy" }),
  });
}

async function endParticipantSession(participantId) {
  await supabaseRequest(`participants?id=eq.${participantId}`, {
    method: "PATCH",
    body: JSON.stringify({ left_at: new Date().toISOString(), attention_status: "away" }),
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "MEET_ACTIVE" && sender.tab) {
    activeMeetTabs.add(sender.tab.id);
    chrome.action.setBadgeText({ tabId: sender.tab.id, text: "ON" });
    chrome.action.setBadgeBackgroundColor({ tabId: sender.tab.id, color: "#1a73e8" });
  }

  if (message.type === "GET_STATUS") {
    // Popup asks: "is the current tab an active Meet session?"
    sendResponse({ active: sender.tab ? activeMeetTabs.has(sender.tab.id) : false });
  }

  if (message.type === "SHOW_NOTIFICATION") {
    // content.js can't call chrome.notifications directly — only extension
    // pages and the background worker have that permission.
    chrome.notifications.create({
      type: "basic",
      iconUrl: chrome.runtime.getURL("icons/icon128.png"),
      title: message.title,
      message: message.message,
      priority: 2,
    });
  }

  if (message.type === "CREATE_SESSION") {
    createSession(message.meetCode, message.displayName)
      .then((result) => sendResponse(result))
      .catch((error) => {
        console.error("[MeetAlert AI] CREATE_SESSION failed:", error);
        sendResponse({ error: error.message });
      });
    return true; // async — keep the channel open until sendResponse fires above
  }

  if (message.type === "LOG_EVENT") {
    logDrowsinessEvent(message)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => {
        console.error("[MeetAlert AI] LOG_EVENT failed:", error);
        sendResponse({ ok: false, error: error.message });
      });
    return true;
  }

  if (message.type === "END_SESSION") {
    endParticipantSession(message.participantId)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => {
        console.error("[MeetAlert AI] END_SESSION failed:", error);
        sendResponse({ ok: false, error: error.message });
      });
    return true;
  }

  return true; // keep the message channel open for the synchronous cases above too
});

// Clean up when a tab closes so the Set doesn't grow forever.
chrome.tabs.onRemoved.addListener((tabId) => {
  activeMeetTabs.delete(tabId);
});
