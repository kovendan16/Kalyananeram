/**
 * Notification chime, synthesised with the Web Audio API (no audio file to download).
 * Browsers only allow sound after the member has interacted with the page (any click or key press).
 */
const KEY = 'kn:sound';
let ctx;

export const soundEnabled = () => localStorage.getItem(KEY) !== 'off';
export const setSoundEnabled = (on) => localStorage.setItem(KEY, on ? 'on' : 'off');

export function playChime() {
  if (!soundEnabled()) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    // two soft bell tones (E6 then A6), like a temple bell "ting-ting"
    [
      [1318.5, 0],
      [1760, 0.14],
    ].forEach(([freq, delay]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.18, now + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.9);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 1);
    });
  } catch {
    /* audio unavailable - stay silent */
  }
}
