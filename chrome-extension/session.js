// Tracks this browser's Supabase meeting/participant identity for the
// current call, and sends drowsiness events. All actual network requests
// happen in background.js — this file just messages it.
// Loaded before content.js (see manifest.json).

let meetAlertMeetingId = null;
let meetAlertParticipantId = null;
let meetAlertSessionStarted = false;

/** Anonymous, per-install display name — no login required to participate. */
async function getOrCreateDisplayName() {
  const stored = await chrome.storage.local.get("meetAlertDisplayName");
  if (stored.meetAlertDisplayName) return stored.meetAlertDisplayName;

  const generated = `Student-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  await chrome.storage.local.set({ meetAlertDisplayName: generated });
  return generated;
}

async function startSupabaseSession() {
  if (meetAlertSessionStarted) return;
  meetAlertSessionStarted = true;

  const meetCode = window.location.pathname.slice(1); // strip the leading "/"
  const displayName = await getOrCreateDisplayName();

  chrome.runtime.sendMessage({ type: "CREATE_SESSION", meetCode, displayName }, (response) => {
    if (chrome.runtime.lastError || !response || response.error) {
      console.error("[MeetAlert AI] Failed to start Supabase session:", chrome.runtime.lastError || response.error);
      meetAlertSessionStarted = false; // allow a retry on the next join
      return;
    }
    meetAlertMeetingId = response.meetingId;
    meetAlertParticipantId = response.participantId;
    console.log("[MeetAlert AI] Supabase session started:", response);
  });
}

function endSupabaseSession() {
  if (!meetAlertParticipantId) return;
  chrome.runtime.sendMessage({ type: "END_SESSION", participantId: meetAlertParticipantId });
  meetAlertMeetingId = null;
  meetAlertParticipantId = null;
  meetAlertSessionStarted = false;
}

/** Picks the single most specific signal to label the event with. */
function pickDominantSignal(signals) {
  if (signals && signals.prolongedClosure) return "prolonged_closure";
  if (signals && signals.headNodding) return "head_nodding";
  if (signals && signals.yawning) return "yawning";
  if (signals && signals.frequentBlinking) return "frequent_blinking";
  return "combined_alarm";
}

function logDrowsinessEvent(signals, score, escalated) {
  if (!meetAlertMeetingId || !meetAlertParticipantId) return; // session not ready yet — drop silently
  chrome.runtime.sendMessage({
    type: "LOG_EVENT",
    meetingId: meetAlertMeetingId,
    participantId: meetAlertParticipantId,
    eventType: pickDominantSignal(signals),
    score,
    escalated,
  });
}
