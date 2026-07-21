// Webcam capture module. Loaded before content.js in manifest.json's
// content_scripts "js" array, so these functions are available as globals
// (plain scripts sharing one execution context — no import/export needed).

let meetAlertVideoElement = null;
let meetAlertStream = null;

/**
 * Requests camera access and starts a hidden <video> element playing the
 * live feed. Returns the <video> element once it has usable dimensions,
 * because MediaPipe (Phase 4) needs actual pixel data, not a 0x0 element.
 */
async function startWebcam() {
  if (meetAlertVideoElement) return meetAlertVideoElement; // already running

  meetAlertStream = await navigator.mediaDevices.getUserMedia({
    video: { width: 320, height: 240, facingMode: "user" },
    audio: false,
  });

  const video = document.createElement("video");
  video.id = "meetalert-webcam-feed";
  video.autoplay = true;
  video.muted = true; // required for autoplay without a user gesture
  video.playsInline = true;
  // Hidden, not removed: MediaPipe still needs it in the DOM and playing.
  video.style.position = "fixed";
  video.style.width = "1px";
  video.style.height = "1px";
  video.style.opacity = "0";
  video.style.pointerEvents = "none";

  video.srcObject = meetAlertStream;
  document.body.appendChild(video);

  await new Promise((resolve) => {
    video.onloadedmetadata = () => resolve();
  });
  await video.play();

  meetAlertVideoElement = video;
  return video;
}

function stopWebcam() {
  if (meetAlertStream) {
    meetAlertStream.getTracks().forEach((track) => track.stop());
    meetAlertStream = null;
  }
  if (meetAlertVideoElement) {
    meetAlertVideoElement.remove();
    meetAlertVideoElement = null;
  }
}
