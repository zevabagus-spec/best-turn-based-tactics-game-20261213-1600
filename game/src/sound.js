// Ashen Banner — all sound is synthesised in the browser: short WebAudio
// blips for actions and a slow two-voice ember drone under the battle.
// Nothing is loaded from a file, so the game stays fully offline.

let context = null;
let enabled = true;
let musicTimer = null;
let chordStep = 0;

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, seconds, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

function noiseBurst(seconds, gain = 0.06, delay = 0) {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(start);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.05); },
  move() { tone(220, 0.12, 'sine', 0.04, 330); },
  swing() { noiseBurst(0.14, 0.05); tone(180, 0.12, 'sawtooth', 0.03, 90); },
  hit() { noiseBurst(0.2, 0.09); tone(110, 0.22, 'square', 0.05, 55); },
  crit() { noiseBurst(0.3, 0.12); tone(880, 0.3, 'sawtooth', 0.06, 220); },
  miss() { tone(520, 0.16, 'sine', 0.045, 780); },
  heal() { tone(523, 0.25, 'sine', 0.06); tone(784, 0.35, 'sine', 0.06, null, 0.12); },
  nova() { noiseBurst(0.55, 0.14); tone(70, 0.55, 'sawtooth', 0.09, 40); },
  shield() { tone(392, 0.2, 'triangle', 0.07); tone(587, 0.3, 'triangle', 0.05, null, 0.08); },
  death() { tone(330, 0.5, 'triangle', 0.07, 82); },
  turn() { tone(440, 0.1, 'triangle', 0.04); tone(554, 0.14, 'triangle', 0.04, null, 0.09); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.07, null, i * 0.16)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.07, null, i * 0.2)); },
};

// A slow minor drone: root + fifth, drifting through four chords.
const CHORDS = [[110, 165], [98, 147], [87, 131], [110, 175]];
export function startMusic() {
  if (musicTimer || !enabled) return;
  const playChord = () => {
    const [root, fifth] = CHORDS[chordStep % CHORDS.length];
    chordStep += 1;
    tone(root, 3.8, 'sine', 0.035);
    tone(fifth, 3.8, 'triangle', 0.02, null, 0.4);
    tone(root * 4, 1.6, 'sine', 0.012, null, 1.8);
  };
  playChord();
  musicTimer = setInterval(playChord, 3600);
}

export function setSoundEnabled(on) {
  enabled = on;
  if (!on && musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
  if (on) startMusic();
  return enabled;
}

export const soundEnabled = () => enabled;
