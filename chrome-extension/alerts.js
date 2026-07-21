// Alerting: audio alarm (Web Audio, no external sound file needed), the
// in-page warning overlay, and the OS-level Chrome notification (relayed
// through background.js, since chrome.notifications isn't available to
// content scripts). Loaded before content.js (see manifest.json).

let meetAlertAudioCtx = null;
let meetAlertBeepInterval = null;
let meetAlertIsPlaying = false;

function ensureAudioContext() {
  if (!meetAlertAudioCtx) {
    meetAlertAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (meetAlertAudioCtx.state === "suspended") {
    meetAlertAudioCtx.resume();
  }
  return meetAlertAudioCtx;
}

/** One short square-wave beep, synthesized on the fly. */
function playBeep() {
  const ctx = ensureAudioContext();
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();

  oscillator.type = "square";
  oscillator.frequency.value = 880; // A5 — attention-grabbing, not painful

  // Ramp instead of jumping straight to full volume/silence, otherwise
  // every beep starts/ends with an audible "click".
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);

  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start();
  oscillator.stop(ctx.currentTime + 0.35);
}

function startAlarmSound() {
  if (meetAlertBeepInterval) return;
  playBeep();
  meetAlertBeepInterval = setInterval(playBeep, 600);
}

function stopAlarmSound() {
  clearInterval(meetAlertBeepInterval);
  meetAlertBeepInterval = null;
}

function createWarningOverlay() {
  if (document.getElementById("meetalert-warning-overlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "meetalert-warning-overlay";

  const box = document.createElement("div");
  box.className = "meetalert-warning-box";
  box.textContent = "Wake up! Signs of drowsiness detected.";

  overlay.appendChild(box);
  document.body.appendChild(overlay);
}

function showWarningOverlay() {
  createWarningOverlay();
  document.getElementById("meetalert-warning-overlay").classList.add("visible");
}

function hideWarningOverlay() {
  const overlay = document.getElementById("meetalert-warning-overlay");
  if (overlay) overlay.classList.remove("visible");
}

/** Called once, on the moment the score first crosses ALARM_THRESHOLD. */
function triggerAlarm() {
  if (meetAlertIsPlaying) return;
  meetAlertIsPlaying = true;

  showWarningOverlay();
  startAlarmSound();

  // chrome.notifications isn't exposed to content scripts — ask the
  // background service worker (which does have the permission) to show it.
  chrome.runtime.sendMessage({
    type: "SHOW_NOTIFICATION",
    title: "MeetAlert AI",
    message: "Signs of drowsiness detected. Please stay alert.",
  });
}

/** Called every tick the monitor reports alarmActive === false. Idempotent. */
function clearAlarm() {
  if (!meetAlertIsPlaying) return;
  meetAlertIsPlaying = false;

  hideWarningOverlay();
  stopAlarmSound();
}
