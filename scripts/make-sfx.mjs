// Ses efektleri ve yer tutucu muzik: kodla uretilir (telif sorunu yok).
import {mkdir, writeFile} from 'node:fs/promises';

const SR = 44100;
let seed = 12345;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}

const gen = (sec, fn) => {
  const n = Math.floor(sec * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = fn(i / SR, i);
  return out;
};

function whoosh() {
  let y = 0;
  return gen(0.55, (t) => {
    const env = Math.sin(Math.PI * Math.min(1, t / 0.55)) ** 2;
    const a = 0.02 + 0.6 * (t / 0.55);
    y += a * (rnd() * 2 - 1 - y);
    return y * env * 2.4;
  });
}

function impact() {
  let phase = 0;
  return gen(0.7, (t) => {
    phase += (2 * Math.PI * (45 + 80 * Math.exp(-t * 18))) / SR;
    return Math.sin(phase) * Math.exp(-t * 6) * 0.9 + (rnd() * 2 - 1) * Math.exp(-t * 40) * 0.5;
  });
}

const tick = () => gen(0.09, (t) => Math.sin(2 * Math.PI * 2200 * t) * Math.exp(-t * 55) * 0.7);

function bgm(sec = 24, bpm = 128) {
  const beat = 60 / bpm;
  const bassNotes = [55, 55, 65.41, 49];
  let kickPhase = 0;
  let bassPhase = 0;
  let prevN = 0;
  const out = gen(sec, (t) => {
    const inBeat = t % beat;
    kickPhase += (2 * Math.PI * (48 + 92 * Math.exp(-inBeat * 30))) / SR;
    const kick = Math.sin(kickPhase) * Math.exp(-inBeat * 14);
    const off = (t + beat / 2) % beat;
    const n = rnd() * 2 - 1;
    const hat = (n - prevN) * Math.exp(-off * 90) * 0.5;
    prevN = n;
    const bar = Math.floor(t / (beat * 4)) % 4;
    const f = bassNotes[bar];
    bassPhase += (2 * Math.PI * f) / SR;
    const half = (t % (beat / 2)) / (beat / 2);
    const bass = (Math.sin(bassPhase) + 0.3 * Math.sign(Math.sin(bassPhase))) * (1 - half * 0.7) * 0.35;
    return kick * 0.9 + hat * 0.5 + bass;
  });
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < out.length; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

await mkdir('public/sfx', {recursive: true});
await mkdir('public/music', {recursive: true});
await writeFile('public/sfx/whoosh.wav', wav(whoosh()));
await writeFile('public/sfx/impact.wav', wav(impact()));
await writeFile('public/sfx/tick.wav', wav(tick()));
await writeFile('public/music/bgm.wav', wav(bgm()));
console.log('SFX ve muzik uretildi.');
