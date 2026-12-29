// Ses efektleri ve yer tutucu muzik: kodla uretilir (telif sorunu yok).
import {mkdir, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';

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
    return Math.tanh(y * env * 2.4) * 0.55;
  });
}

function impact() {
  let phase = 0;
  return gen(0.7, (t) => {
    phase += (2 * Math.PI * (45 + 80 * Math.exp(-t * 18))) / SR;
    return Math.tanh(Math.sin(phase) * Math.exp(-t * 6) * 0.9 + (rnd() * 2 - 1) * Math.exp(-t * 40) * 0.5) * 0.6;
  });
}

const tick = () => gen(0.09, (t) => Math.sin(2 * Math.PI * 2200 * t) * Math.exp(-t * 55) * 0.7);

// Orijinal, kodla uretilen enerjik elektronik muzik dongusu (140 BPM, La minor: Am - F - C - G).
function bgm(bars = 16, bpm = 140) {
  const beat = 60 / bpm;
  const sec = bars * 4 * beat;
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const prog = [
    {root: 45, chord: [57, 60, 64]}, // Am
    {root: 41, chord: [53, 57, 60]}, // F
    {root: 48, chord: [55, 60, 64]}, // C
    {root: 43, chord: [55, 59, 62]}, // G
  ];
  const arpPattern = [0, 1, 2, 1, 2, 1, 0, 2]; // 8 adet 16'lik
  let kickPhase = 0;
  let bassPh = 0;
  let prevN = 0;
  const arpPh = [0, 0];
  const padPh = [0, 0, 0];
  const out = gen(sec, (t) => {
    const bar = Math.floor(t / (beat * 4));
    const p = prog[bar % 4];
    const full = bar >= 4; // ilk 4 olcu sade, sonra tam
    const beatPos = (t / beat) % 4;
    const inBeat = t % beat;
    // Kick: her vurusta, basinda hizli perde dususu
    kickPhase += (2 * Math.PI * (45 + 110 * Math.exp(-inBeat * 38))) / SR;
    const kick = Math.sin(kickPhase) * Math.exp(-inBeat * 11);
    const duck = 1 - 0.65 * Math.exp(-inBeat * 9); // kick'e gore diger sesler kisilir
    // Clap/snare: 2. ve 4. vurus
    let snare = 0;
    if (full || bar % 2 === 1) {
      const sb = (t - beat) % (beat * 2);
      const n = rnd() * 2 - 1;
      snare = n * Math.exp(-sb * 22) * 0.25;
    }
    // Hi-hat: 16'lik, ofbeat'lerde acik
    const sixteenth = beat / 4;
    const inS = t % sixteenth;
    const n2 = rnd() * 2 - 1;
    const hh = (n2 - prevN) * Math.exp(-inS * (Math.floor(beatPos * 4) % 4 === 2 ? 38 : 120)) * (full ? 0.18 : 0.1);
    prevN = n2;
    // Bas: 8'lik offbeat testere
    const inE = t % (beat / 2);
    const bf = midi(p.root);
    bassPh += (2 * Math.PI * bf) / SR;
    const saw = ((bassPh / (2 * Math.PI)) % 1) * 2 - 1;
    const bass = (Math.sin(bassPh) * 0.7 + saw * 0.25) * Math.exp(-inE * 5) * 0.55 * duck;
    // Arp: 16'lik, ucuncu olcuden sonra
    let arp = 0;
    if (full) {
      const step = Math.floor(t / sixteenth) % 8;
      const note = p.chord[arpPattern[step]] + 12;
      const f = midi(note);
      arpPh[0] += (2 * Math.PI * f) / SR;
      arpPh[1] += (2 * Math.PI * f * 1.006) / SR;
      const sq = Math.sign(Math.sin(arpPh[0])) * 0.5 + Math.sin(arpPh[1]) * 0.5;
      arp = sq * Math.exp(-inS * 14) * 0.22 * duck;
    }
    // Pad: yumusak akor
    let pad = 0;
    for (let i = 0; i < 3; i++) {
      padPh[i] += (2 * Math.PI * midi(p.chord[i])) / SR;
      pad += Math.sin(padPh[i]);
    }
    pad *= (full ? 0.07 : 0.1) * duck;
    return kick * 0.95 + snare + hh + bass + arp + pad;
  });
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh((out[i] / peak) * 0.9) * 0.75;
  // Dongu birlesiminde patlama olmasin diye cok kisa fade
  const fade = Math.floor(0.01 * SR);
  for (let i = 0; i < fade; i++) {
    out[i] *= i / fade;
    out[out.length - 1 - i] *= i / fade;
  }
  return out;
}

await mkdir('public/sfx', {recursive: true});
await mkdir('public/music', {recursive: true});
await writeFile('public/sfx/whoosh.wav', wav(whoosh()));
await writeFile('public/sfx/impact.wav', wav(impact()));
await writeFile('public/sfx/tick.wav', wav(tick()));
await writeFile('public/music/bgm.wav', wav(bgm()));
// Dongu noktasinda tik sesi olmasin: 3 kopyayi yumusak gecisle birlestir (~68 sn)
const b = 'public/music/bgm.wav';
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', b, '-i', b, '-i', b, '-filter_complex',
  '[0][1]acrossfade=d=2:c1=tri:c2=tri[a];[a][2]acrossfade=d=2:c1=tri:c2=tri,lowpass=f=5500,highpass=f=40', '-b:a', '192k', 'public/music/bgm_long.mp3']);
console.log('SFX ve muzik uretildi.');
