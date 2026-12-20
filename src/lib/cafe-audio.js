// Animal Cafe Dash — Cozy Lo-fi BGM & Game SFX Synthesizer (Pure Web Audio API, 0 KB assets)

// Warm jazz-cafe chord progression: Cmaj7 -> Am7 -> Fmaj7 -> G7 (Hz)
export const CAFE_CHORD_PROGRESSION = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0], // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 349.23], // G7
];

export const COZY_STEP_MS = 650; // ~92 BPM relaxed cafe groove
export const RUSH_STEP_MS = 460; // ~130 BPM Rush Hour excitement

let sharedCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playNotes(notes) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  try {
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type || 'sine';
      osc.frequency.setValueAtTime(n.freq, now + (n.offset || 0));

      const start = now + (n.offset || 0);
      const attack = n.attack ?? 0.012;
      const duration = n.duration ?? 0.22;
      const peak = n.gain ?? 0.1;

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    }
  } catch {
    // Ignore audio errors safely
  }
}

// เสียงกระดิ่งประตูคาเฟ่ตอนลูกค้าเดินเข้า (Ding-dong นุ่มๆ)
export function playDoorBellSound() {
  playNotes([
    { freq: 1046.5, type: 'sine', offset: 0, duration: 0.2, gain: 0.065 },
    { freq: 1318.5, type: 'sine', offset: 0.09, duration: 0.28, gain: 0.055 },
  ]);
}

// เสียงเครื่องคิดเงิน "กริ๊ง!" ตอนรับเหรียญทิป
export function playCashRegisterSound() {
  playNotes([
    { freq: 987.77, type: 'triangle', offset: 0, duration: 0.12, gain: 0.085 },
    { freq: 1318.51, type: 'triangle', offset: 0.06, duration: 0.16, gain: 0.09 },
    { freq: 1661.22, type: 'sine', offset: 0.12, duration: 0.28, gain: 0.075 },
  ]);
}

// เสียงวิ้งๆ พิเศษตอนลูกค้า VIP เดินเข้าร้าน
export function playVipArrivalSound() {
  playNotes([
    { freq: 523.25, type: 'triangle', offset: 0, duration: 0.14, gain: 0.08 },
    { freq: 659.25, type: 'triangle', offset: 0.07, duration: 0.14, gain: 0.085 },
    { freq: 783.99, type: 'triangle', offset: 0.14, duration: 0.16, gain: 0.09 },
    { freq: 1046.5, type: 'sine', offset: 0.21, duration: 0.34, gain: 0.1 },
  ]);
}

export function getBgmStepNotes(stepIndex, rush = false) {
  const chordIdx = Math.floor(stepIndex / 4) % CAFE_CHORD_PROGRESSION.length;
  const beat = stepIndex % 4;
  const chord = CAFE_CHORD_PROGRESSION[chordIdx];
  const baseGain = rush ? 0.032 : 0.026;

  if (beat === 0) {
    // Downbeat: warm chord + soft root bass
    return [
      { freq: chord[0] / 2, type: 'triangle', offset: 0, duration: 0.42, gain: baseGain * 1.15 },
      ...chord.map((freq, idx) => ({
        freq,
        type: 'sine',
        offset: idx * 0.015,
        duration: 0.45,
        gain: baseGain * 0.65,
      })),
    ];
  }
  if (beat === 2) {
    // Off-beat light pluck
    return [
      { freq: chord[2], type: 'sine', offset: 0, duration: 0.26, gain: baseGain * 0.65 },
      { freq: chord[3], type: 'sine', offset: 0.02, duration: 0.26, gain: baseGain * 0.5 },
    ];
  }
  if (rush && beat === 3) {
    // Extra bounce during Rush Hour
    return [{ freq: chord[1] * 2, type: 'sine', offset: 0, duration: 0.18, gain: baseGain * 0.45 }];
  }
  return [];
}

export function createCafeBgmPlayer() {
  let timer = null;
  let stepIndex = 0;
  let running = false;
  let rushMode = false;

  function scheduleNext() {
    if (!running) return;
    const notes = getBgmStepNotes(stepIndex, rushMode);
    if (notes.length > 0) playNotes(notes);
    stepIndex += 1;
    const delay = rushMode ? RUSH_STEP_MS : COZY_STEP_MS;
    timer = setTimeout(scheduleNext, delay);
  }

  return {
    start(rush = false) {
      rushMode = Boolean(rush);
      if (running) return;
      running = true;
      scheduleNext();
    },
    setRush(rush) {
      rushMode = Boolean(rush);
    },
    stop() {
      running = false;
      clearTimeout(timer);
      timer = null;
    },
    isRunning() {
      return running;
    },
  };
}
