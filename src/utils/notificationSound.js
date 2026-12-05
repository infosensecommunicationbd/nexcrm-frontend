// A short two-note chime for sound-alert notifications (e.g. a new leave
// request), synthesized with Web Audio so there is no audio file to load.
// Browsers only allow audio after the user has interacted with the page, so the
// audio context is created/resumed on the first pointer or key press.
let audioContext = null;

function getContext() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) audioContext = new Ctor();
  return audioContext;
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    try {
      const ctx = getContext();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      // Audio unavailable — alerts still show on the bell badge.
    }
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function playNotificationChime() {
  try {
    const ctx = getContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    [[880, 0], [1318.5, 0.16]].forEach(([frequency, offset]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.25, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.5);
    });
  } catch {
    // Audio is best-effort; the notification itself is already on the bell.
  }
}
