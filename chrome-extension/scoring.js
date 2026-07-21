// Drowsiness decision logic: turns the raw per-frame metrics from metrics.js
// into a single running "drowsiness score" and decides when to alarm.
// Loaded before content.js (see manifest.json).

/**
 * Why a *score* instead of separate if/else alarms per signal:
 * a single blink or a single quick head turn is normal and must NOT alarm.
 * Accumulating points while a signal is active, and steadily decaying them
 * otherwise, means only *sustained or repeated* signs of drowsiness are able
 * to cross the alarm threshold — which is what actually reduces false
 * positives, rather than just raising a single threshold value.
 */
class DrowsinessMonitor {
  constructor() {
    // --- Eye closure ---
    this.EAR_THRESHOLD = 0.21; // below this, the eye is considered closed
    this.PROLONGED_CLOSURE_MS = 1500; // continuous closure longer than this = real drowsiness sign, not a blink
    this.EYE_CLOSED_SCORE_PER_TICK = 3;

    // --- Blink rate ---
    this.BLINK_WINDOW_MS = 60000; // rolling 1-minute window
    this.BLINK_RATE_HIGH_THRESHOLD = 28; // blinks/min above normal (~15-20) baseline
    this.BLINK_RATE_SCORE = 12;

    // --- Yawning ---
    this.MAR_THRESHOLD = 0.55;
    this.YAWN_MIN_DURATION_MS = 1200; // must stay open this long to count as a yawn, not speech
    this.YAWN_SCORE = 18;

    // --- Head nodding ---
    this.HEAD_DROP_THRESHOLD = 0.18; // proxy units above the calibrated baseline
    this.HEAD_DROP_MIN_DURATION_MS = 600;
    this.HEAD_DROP_SCORE_PER_TICK = 2;

    // --- Overall score behavior ---
    this.SCORE_DECAY_PER_TICK = 2; // points removed per tick when nothing is currently active
    this.ALARM_THRESHOLD = 100;
    this.RESET_THRESHOLD = 40; // score must fall back below this before the alarm can fire again (hysteresis)
    this.ESCALATE_AFTER_ALARMS = 2; // repeated local alarms within ESCALATE_WINDOW_MS -> notify teacher
    this.ESCALATE_WINDOW_MS = 5 * 60 * 1000;

    // --- Calibration ---
    this.CALIBRATION_DURATION_MS = 3000;
    this.calibrationStartedAt = null;
    this.calibrationSamples = [];
    this.headBaseline = 0;
    this.calibrated = false;

    // --- Running state ---
    this.score = 0;
    this.eyesClosedSince = null;
    this.mouthOpenSince = null;
    this.headDroppedSince = null;
    this.blinkTimestamps = [];
    this.wasEyeClosedLastTick = false;

    this.alarmActive = false;
    this.alarmHistory = []; // timestamps of past alarm triggers, for escalation
  }

  /** Call once per tick, even before calibration finishes. */
  _runCalibration(headDropProxy, timestampMs) {
    if (this.calibrationStartedAt === null) {
      this.calibrationStartedAt = timestampMs;
    }
    this.calibrationSamples.push(headDropProxy);

    if (timestampMs - this.calibrationStartedAt >= this.CALIBRATION_DURATION_MS) {
      const sum = this.calibrationSamples.reduce((a, b) => a + b, 0);
      this.headBaseline = sum / this.calibrationSamples.length;
      this.calibrated = true;
    }
  }

  /**
   * @param {{ear:number, mar:number, headDropProxy:number}|null} metrics null when no face was detected this tick
   * @param {number} timestampMs
   * @returns {{score:number, alarm:boolean, escalate:boolean, signals:object}}
   */
  update(metrics, timestampMs) {
    if (!metrics) {
      // No face this tick (occlusion, moved out of frame, etc.) — decay only,
      // don't guess at eye/mouth/head state from missing data.
      this.score = Math.max(0, this.score - this.SCORE_DECAY_PER_TICK);
      return this._result(timestampMs, {});
    }

    const { ear, mar, headDropProxy } = metrics;

    if (!this.calibrated) {
      this._runCalibration(headDropProxy, timestampMs);
    }

    let activeThisTick = false;
    const signals = {
      prolongedClosure: false,
      frequentBlinking: false,
      yawning: false,
      headNodding: false,
    };

    // --- Eye closure + blink counting ---
    const eyeClosedNow = ear < this.EAR_THRESHOLD;
    if (eyeClosedNow) {
      if (this.eyesClosedSince === null) this.eyesClosedSince = timestampMs;
      const closedDuration = timestampMs - this.eyesClosedSince;

      if (closedDuration >= this.PROLONGED_CLOSURE_MS) {
        this.score += this.EYE_CLOSED_SCORE_PER_TICK;
        signals.prolongedClosure = true;
        activeThisTick = true;
      }
    } else {
      // A closed -> open transition that was too short to be "prolonged" is a blink.
      if (this.wasEyeClosedLastTick && this.eyesClosedSince !== null) {
        const closedDuration = timestampMs - this.eyesClosedSince;
        if (closedDuration < this.PROLONGED_CLOSURE_MS) {
          this.blinkTimestamps.push(timestampMs);
        }
      }
      this.eyesClosedSince = null;
    }
    this.wasEyeClosedLastTick = eyeClosedNow;

    // Drop blinks outside the rolling window, then check the rate.
    this.blinkTimestamps = this.blinkTimestamps.filter((t) => timestampMs - t <= this.BLINK_WINDOW_MS);
    const blinksPerMinute =
      this.blinkTimestamps.length * (this.BLINK_WINDOW_MS / Math.max(1, timestampMs - (this.blinkTimestamps[0] ?? timestampMs - this.BLINK_WINDOW_MS)));
    if (this.blinkTimestamps.length >= 5 && blinksPerMinute > this.BLINK_RATE_HIGH_THRESHOLD) {
      this.score += this.BLINK_RATE_SCORE / 10; // small, steady nudge rather than a lump sum every tick
      signals.frequentBlinking = true;
      activeThisTick = true;
    }

    // --- Yawning ---
    const mouthOpenNow = mar > this.MAR_THRESHOLD;
    if (mouthOpenNow) {
      if (this.mouthOpenSince === null) this.mouthOpenSince = timestampMs;
      const openDuration = timestampMs - this.mouthOpenSince;
      if (openDuration >= this.YAWN_MIN_DURATION_MS) {
        signals.yawning = true;
        activeThisTick = true;
        // Score once per yawn (edge-triggered), not every tick it stays open.
        if (openDuration - this.YAWN_MIN_DURATION_MS < 100) {
          this.score += this.YAWN_SCORE;
        }
      }
    } else {
      this.mouthOpenSince = null;
    }

    // --- Head nodding ---
    if (this.calibrated) {
      const drop = headDropProxy - this.headBaseline;
      const headDownNow = drop > this.HEAD_DROP_THRESHOLD;
      if (headDownNow) {
        if (this.headDroppedSince === null) this.headDroppedSince = timestampMs;
        const dropDuration = timestampMs - this.headDroppedSince;
        if (dropDuration >= this.HEAD_DROP_MIN_DURATION_MS) {
          this.score += this.HEAD_DROP_SCORE_PER_TICK;
          signals.headNodding = true;
          activeThisTick = true;
        }
      } else {
        this.headDroppedSince = null;
      }
    }

    if (!activeThisTick) {
      this.score = Math.max(0, this.score - this.SCORE_DECAY_PER_TICK);
    }
    this.score = Math.min(this.score, this.ALARM_THRESHOLD * 1.5); // cap so it can't run away unboundedly

    return this._result(timestampMs, signals);
  }

  _result(timestampMs, signals) {
    let alarm = false;
    let escalate = false;

    if (!this.alarmActive && this.score >= this.ALARM_THRESHOLD) {
      this.alarmActive = true;
      alarm = true;

      this.alarmHistory = this.alarmHistory.filter((t) => timestampMs - t <= this.ESCALATE_WINDOW_MS);
      this.alarmHistory.push(timestampMs);
      if (this.alarmHistory.length >= this.ESCALATE_AFTER_ALARMS) {
        escalate = true;
      }
    } else if (this.alarmActive && this.score <= this.RESET_THRESHOLD) {
      // Hysteresis: require the score to drop well below the trigger point
      // before re-arming, so it doesn't flicker on/off right at the threshold.
      this.alarmActive = false;
    }

    return { score: this.score, alarm, escalate, signals, alarmActive: this.alarmActive };
  }
}
