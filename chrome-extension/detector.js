// Face landmark detection module. Loaded before content.js (see manifest.json).
// MediaPipe ships as an ES module, so we load it with a dynamic import() of a
// file bundled inside the extension (never from a CDN — Manifest V3 forbids
// fetching remote *code* at runtime). Dynamic import() is allowed even inside
// a plain, non-module script like this one.

let meetAlertFaceLandmarker = null;

/**
 * Loads the MediaPipe WASM runtime + the face_landmarker.task model, both
 * bundled locally under libs/mediapipe and models/, and creates a
 * FaceLandmarker configured for live video.
 */
async function initFaceLandmarker() {
  if (meetAlertFaceLandmarker) return meetAlertFaceLandmarker;

  const visionModuleUrl = chrome.runtime.getURL("libs/mediapipe/vision_bundle.mjs");
  const { FaceLandmarker, FilesetResolver } = await import(visionModuleUrl);

  // Points the WASM loader at our local copy of the runtime files instead
  // of fetching them from Google's CDN.
  const filesetResolver = await FilesetResolver.forVisionTasks(
    chrome.runtime.getURL("libs/mediapipe/wasm")
  );

  meetAlertFaceLandmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
    baseOptions: {
      modelAssetPath: chrome.runtime.getURL("models/face_landmarker.task"),
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numFaces: 1,
    // We need head rotation for nod detection (Phase 5/6), not just points.
    outputFacialTransformationMatrixes: true,
    outputFaceBlendshapes: false,
  });

  return meetAlertFaceLandmarker;
}

/**
 * Runs detection on the current webcam frame.
 * Returns null if no face was found, otherwise:
 *   { landmarks: [{x,y,z}, ...478 points],
 *     transformationMatrix: Float32Array(16) | null }
 */
function detectFace(videoElement, timestampMs) {
  if (!meetAlertFaceLandmarker) {
    throw new Error("initFaceLandmarker() must resolve before calling detectFace().");
  }

  const result = meetAlertFaceLandmarker.detectForVideo(videoElement, timestampMs);

  if (!result.faceLandmarks || result.faceLandmarks.length === 0) {
    return null;
  }

  return {
    landmarks: result.faceLandmarks[0],
    transformationMatrix:
      result.facialTransformationMatrixes && result.facialTransformationMatrixes.length > 0
        ? result.facialTransformationMatrixes[0].data
        : null,
  };
}
