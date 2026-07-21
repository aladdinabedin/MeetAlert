// Facial metrics: Eye Aspect Ratio (EAR), Mouth Aspect Ratio (MAR), and a
// head-nod proxy, all computed from the 478 MediaPipe FaceLandmarker points.
// Loaded before content.js (see manifest.json).

// Landmark indices below are the standard MediaPipe Face Mesh point IDs for
// these features (the 478-point model keeps the same indices as the older
// 468-point Face Mesh for these regions).

// Each eye is 6 points, ordered [leftCorner, topLeft, topRight, rightCorner, bottomRight, bottomLeft]
// so the EAR formula below lines up geometrically.
const RIGHT_EYE = [33, 160, 158, 133, 153, 144];
const LEFT_EYE = [362, 385, 387, 263, 373, 380];

// Inner lip center-top, center-bottom, and mouth corners.
const MOUTH = { top: 13, bottom: 14, left: 78, right: 308 };

// Landmarks used as a stable "head position" reference for nod detection.
const NOSE_TIP = 1;
const LEFT_EYE_OUTER = 33;
const RIGHT_EYE_OUTER = 263;

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Eye Aspect Ratio: ratio of the eye's vertical opening to its horizontal
 * width. Stays roughly constant while the eye is open, and drops sharply
 * toward 0 as the eye closes, because the vertical distances shrink while
 * the horizontal one barely changes.
 *
 *        p2   p3
 *    p1  o  o  o  p4        EAR = (|p2-p6| + |p3-p5|) / (2 * |p1-p4|)
 *        o     o
 *        p6    p5
 */
function calculateEAR(landmarks, eyeIndices) {
  const [p1, p2, p3, p4, p5, p6] = eyeIndices.map((i) => landmarks[i]);
  const vertical1 = distance(p2, p6);
  const vertical2 = distance(p3, p5);
  const horizontal = distance(p1, p4);
  return (vertical1 + vertical2) / (2 * horizontal);
}

/** Average of both eyes — using one eye alone is noisier and more prone to
 * being thrown off by head angle, so we always combine both. */
function calculateAverageEAR(landmarks) {
  const leftEAR = calculateEAR(landmarks, LEFT_EYE);
  const rightEAR = calculateEAR(landmarks, RIGHT_EYE);
  return (leftEAR + rightEAR) / 2;
}

/**
 * Mouth Aspect Ratio: vertical mouth opening normalized by mouth width, so
 * it stays comparable across different face sizes/distances from camera.
 * Low and roughly constant while talking normally, spikes high during a
 * wide, sustained yawn.
 */
function calculateMAR(landmarks) {
  const vertical = distance(landmarks[MOUTH.top], landmarks[MOUTH.bottom]);
  const horizontal = distance(landmarks[MOUTH.left], landmarks[MOUTH.right]);
  return vertical / horizontal;
}

/**
 * Head-nod proxy: nose-tip height relative to the line between the outer
 * eye corners, normalized by inter-eye distance (so it doesn't change just
 * because the person moved closer to/further from the camera).
 *
 * We don't decode the FaceLandmarker's 4x4 transformation matrix into a
 * pitch angle — that requires matching MediaPipe's exact rotation-order
 * convention, which is easy to get subtly wrong. Comparing this proxy value
 * against a per-session calibrated baseline (Phase 6) is simpler and robust
 * enough for detecting a downward head-drop.
 */
function calculateHeadDropProxy(landmarks) {
  const nose = landmarks[NOSE_TIP];
  const leftEye = landmarks[LEFT_EYE_OUTER];
  const rightEye = landmarks[RIGHT_EYE_OUTER];

  const eyeLineY = (leftEye.y + rightEye.y) / 2;
  const interEyeDistance = distance(leftEye, rightEye);

  // Positive value = nose is below the eye line = head tilted down.
  return (nose.y - eyeLineY) / interEyeDistance;
}
