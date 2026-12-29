/**
 * In-app alarm sounds (synthesised, plus an optional file of your own kept on this device).
 * Browsers only allow sound after the user has tapped the page, so readiness is reported honestly.
 */
let ctx = null;
let loop = null;
const PATTERNS = {
  sunrise: { type: 'sine', notes: [[392, 0], [494, 0.35], [587, 0.7], [784, 1.05]], length: 0.6, every: 2.4 },
  bells: { type: 'triangle', notes: [[880, 0], [1175, 0.25], [880, 0.5]], length: 0.5, every: 1.8 },
  pulse: { type: 'square', notes: [[660, 0], [660, 0.2], [660, 0.4]], length: 0.12, every: 1.2 },
  birds: { type: 'sine', notes: [[2200, 0], [2800, 0.1], [2400, 0.2], [3000, 0.5], [2600, 0.6]], length: 0.09, every: 1.6 },
};
export const SOUNDS = [['sunrise', 'Sunrise'], ['bells', 'Bells'], ['pulse', 'Pulse'], ['birds', 'Birds'], ['custom', 'My own file']];

export function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx ||= new AC();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return true;
}
export const audioReady = () => ctx?.state === 'running';

const store = (mode, run) => new Promise((resolve, reject) => {
  const open = indexedDB.open('nova-sounds', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('files');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => { const req = run(open.result.transaction('files', mode).objectStore('files')); req.onsuccess = () => { resolve(req.result); open.result.close(); }; req.onerror = () => reject(req.error); };
});
export async function saveCustomSound(file) {
  if (file.size > 3_000_000) throw new Error('Choose a sound file under 3 MB.');
  const bytes = await file.arrayBuffer();
  unlockAudio();
  await ctx.decodeAudioData(bytes.slice(0)).catch(() => { throw new Error('This file is not a sound the browser can play.'); });
  await store('readwrite', (s) => s.put(bytes, 'alarm'));
}

export function stopSound() {
  clearInterval(loop?.timer);
  loop?.nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } });
  loop = null;
}
export async function playSound(name) {
  stopSound();
  if (!unlockAudio()) return false;
  const mine = (loop = { nodes: [], timer: 0 });
  if (name === 'custom') {
    const bytes = await store('readonly', (s) => s.get('alarm')).catch(() => null);
    const buffer = bytes && await ctx.decodeAudioData(bytes.slice(0)).catch(() => null);
    if (loop !== mine) return false;
    if (buffer) {
      const src = ctx.createBufferSource();
      src.buffer = buffer; src.loop = true; src.connect(ctx.destination); src.start();
      mine.nodes.push(src);
      return audioReady();
    }
  }
  const p = PATTERNS[name] || PATTERNS.sunrise;
  const ring = () => p.notes.forEach(([freq, at]) => {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + at;
    osc.type = p.type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(p.type === 'square' ? 0.12 : 0.3, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + p.length);
    osc.connect(gain).connect(ctx.destination); osc.start(t); osc.stop(t + p.length + 0.05);
    mine.nodes.push(osc);
    osc.onended = () => { mine.nodes = mine.nodes.filter((n) => n !== osc); };
  });
  ring();
  mine.timer = setInterval(ring, p.every * 1000);
  return audioReady();
}
