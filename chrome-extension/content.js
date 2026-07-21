// Content script: injected into meet.google.com by manifest.json.
// Runs in an "isolated world" — it can read/modify the page's DOM but does
// not share JS variables with Meet's own scripts.

/**
 * Google Meet call URLs look like https://meet.google.com/abc-defg-hij
 * The landing page (meet.google.com/ or /landing) is NOT an active call.
 * This regex matches the xxx-xxxx-xxx meeting code pattern.
 */
function isInMeetingCall() {
  return /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/i.test(window.location.pathname);
}

function createStatusBadge() {
  if (document.getElementById("meetalert-status-badge")) return;
  const badge = document.createElement("div");
  badge.id = "meetalert-status-badge";
  badge.textContent = "MeetAlert AI: monitoring";
  document.body.appendChild(badge);
}

let meetAlertMonitoringStarted = false;

async function init() {
  if (!isInMeetingCall()) {
    return; // Not in an actual call — do nothing.
  }

  createStatusBadge();

  // Tell the background service worker this tab is an active Meet session.
  chrome.runtime.sendMessage({ type: "MEET_ACTIVE" });

  console.log("[MeetAlert AI] Content script active on a Meet call.");

  startSupabaseSession(); // fire-and-forget; logDrowsinessEvent no-ops until it resolves

  if (meetAlertMonitoringStarted) return; // don't re-request the webcam
  meetAlertMonitoringStarted = true;

  try {
    const video = await startWebcam();
    console.log(`[MeetAlert AI] Webcam ready: ${video.videoWidth}x${video.videoHeight}`);

    await initFaceLandmarker();
    console.log("[MeetAlert AI] Face landmarker model loaded.");

    startDetectionLoop(video);
  } catch (error) {
    // Most common cause: user clicked "Block" on the camera permission prompt.
    console.error("[MeetAlert AI] Could not access webcam or model:", error);
    meetAlertMonitoringStarted = false;
  }
}

let meetAlertDetectionTimer = null;
let meetAlertLoggedFirstFace = false;
const meetAlertMonitor = new DrowsinessMonitor();

/**
 * Called every detection tick (see startDetectionLoop). Converts raw
 * landmarks into EAR/MAR/head-drop metrics, feeds them to the scoring
 * state machine, and reacts to its verdict.
 */
function onFaceDetectionResult(result) {
  const metrics = result
    ? {
        ear: calculateAverageEAR(result.landmarks),
        mar: calculateMAR(result.landmarks),
        headDropProxy: calculateHeadDropProxy(result.landmarks),
      }
    : null;

  const { score, alarm, escalate, alarmActive, signals } = meetAlertMonitor.update(metrics, performance.now());

  updateStatusBadge(score, alarmActive);

  if (alarm) {
    console.warn("[MeetAlert AI] Drowsiness threshold crossed. Score:", score.toFixed(1));
    if (typeof triggerAlarm === "function") triggerAlarm();
    // Requirement #17: save every alarm event, not just escalated ones.
    logDrowsinessEvent(signals, score, escalate);
  }
  if (!alarmActive && typeof clearAlarm === "function") {
    clearAlarm();
  }
  if (escalate) {
    console.warn("[MeetAlert AI] Drowsiness persisting — escalating to teacher dashboard.");
  }
}

function updateStatusBadge(score, alarmActive) {
  const badge = document.getElementById("meetalert-status-badge");
  if (!badge) return;
  badge.textContent = alarmActive
    ? `MeetAlert AI: DROWSY (score ${score.toFixed(0)})`
    : `MeetAlert AI: monitoring (score ${score.toFixed(0)})`;
  badge.style.background = alarmActive ? "rgba(217, 48, 37, 0.92)" : "rgba(26, 115, 232, 0.92)";
}

/**
 * Runs face detection roughly 10 times per second. That's fast enough to
 * catch blinks (~100-400ms) without pegging the CPU the way 60fps would.
 * Phase 5 will replace the console.log with real EAR/MAR math.
 */
function startDetectionLoop(video) {
  if (meetAlertDetectionTimer) return;

  meetAlertDetectionTimer = setInterval(() => {
    const result = detectFace(video, performance.now());

    if (result && !meetAlertLoggedFirstFace) {
      meetAlertLoggedFirstFace = true;
      console.log(`[MeetAlert AI] Face detected: ${result.landmarks.length} landmarks.`);
    }

    // onFaceDetectionResult() is defined in later phases (EAR/MAR/scoring).
    if (typeof onFaceDetectionResult === "function") {
      onFaceDetectionResult(result);
    }
  }, 100);
}

function stopDetectionLoop() {
  clearInterval(meetAlertDetectionTimer);
  meetAlertDetectionTimer = null;
  meetAlertLoggedFirstFace = false;
}

init();

// Google Meet is a single-page app: the URL changes (landing -> call)
// without a full page reload, so a fresh injection won't always catch it.
// Watching the URL for changes lets us activate right when the user joins.
let lastPath = window.location.pathname;
setInterval(() => {
  if (window.location.pathname !== lastPath) {
    lastPath = window.location.pathname;
    if (isInMeetingCall()) {
      init();
    } else if (meetAlertMonitoringStarted) {
      // User left the call — release the camera instead of leaving it running.
      stopDetectionLoop();
      stopWebcam();
      endSupabaseSession();
      meetAlertMonitoringStarted = false;
    }
  }
}, 1000);
