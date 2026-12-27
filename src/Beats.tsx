import React from 'react';
import {AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {fmt, fontFamily} from './Scenes';
import type {SceneData, ShortData, Word} from './types';

// "Hizli mod": anlatim her ~6 kelimede bir yeni gorsele kesilir (1.5 sn'lik hizli sahneler).
const INK = '#1a0d3a';
const CL = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const up = (s: string) => s.toLocaleUpperCase('tr-TR');
const DATA_VISUALS = ['player_card', 'ranking_list', 'comparison', 'change_card', 'brawler_focus'];
// Konuya uygun simge: kelimeye gore (kupa->kupa, altin->altin ...). Eslesme yoksa yildiz.
const ICON_RULES: [RegExp, string][] = [
  [/(kupa|trophy)/i, 'icons/trophy.png'],
  [/(alt[ıi]n|coin|jeton)/i, 'icons/coins.png'],
  [/(elmas|gem)/i, 'icons/gem.png'],
  [/(g[üu]ç puan|g[üu]ç|powerpoint)/i, 'icons/powerpoints.png'],
  [/(kredi)/i, 'icons/credits.png'],
];
const pickIcon = (words: string[]): string | null => {
  const t = words.join(' ');
  for (const [re, src] of ICON_RULES) if (re.test(t)) return src;
  return null;
};
const Star: React.FC<{height: number}> = ({height}) => (
  <svg height={height} width={height} viewBox="0 0 24 24" style={{filter: 'drop-shadow(0 10px 0 rgba(0,0,0,0.35)) drop-shadow(0 0 50px rgba(255,210,31,0.85))'}}>
    <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" fill="#ffd21f" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);
const IconImg: React.FC<{src: string | null; height: number; style?: React.CSSProperties}> = ({src, height, style}) =>
  src ? <Img src={staticFile(src)} style={{height, width: 'auto', objectFit: 'contain', filter: 'drop-shadow(0 12px 0 rgba(0,0,0,0.35)) drop-shadow(0 0 50px rgba(255,210,31,0.85))', ...style}} /> : <div style={style}><Star height={height} /></div>;

export type Beat = {from: number; to: number; main: boolean; words: string[]; i: number};

// Hizli stil kapali: kullanici eski tarzi tercih etti. Tekrar denemek icin true yap.
export const FAST_MODE = false;

export function makeBeats(sc: SceneData, fps: number, dur: number): Beat[] {
  if (!FAST_MODE) return [{from: 0, to: dur, main: true, words: (sc.words ?? []).map((w) => w.text), i: 0}];
  const ws: Word[] = sc.words ?? [];
  const whole = !!sc.image || sc.visual === 'subscribe_cta' || ws.length < 3;
  if (whole) return [{from: 0, to: dur, main: !(ws.length < 3 && !sc.image && sc.visual !== 'subscribe_cta' && !DATA_VISUALS.includes(sc.visual)), words: ws.map((w) => w.text), i: 0}];
  const n = ws.length;
  const nb = Math.max(1, Math.min(6, Math.round(n / 6)));
  const per = n / nb;
  const groups: Word[][] = [];
  for (let k = 0; k < nb; k++) {
    const g = ws.slice(Math.round(k * per), Math.round((k + 1) * per));
    if (g.length) groups.push(g);
  }
  const froms: number[] = [];
  const kept: Word[][] = [];
  groups.forEach((g, k) => {
    let t = g[0].start - sc.start;
    // Tahmini siniri, sesteki en yakin gercek duraklamaya yapistir (ses-goruntu senkronu)
    const near = (sc.pauses ?? []).filter((x) => Math.abs(x - t) < 0.7).sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0];
    if (near !== undefined) t = near;
    const f = k === 0 ? 0 : Math.max(1, Math.round(t * fps));
    if (k === 0 || f >= froms[froms.length - 1] + 26) {
      froms.push(f);
      kept.push(g);
    } else {
      kept[kept.length - 1] = [...kept[kept.length - 1], ...g];
    }
  });
  const isData = DATA_VISUALS.includes(sc.visual);
  const mainCount = isData && kept.length > 1 ? Math.ceil(kept.length / 2) : isData ? 1 : 0;
  const beats: Beat[] = [];
  if (mainCount > 0) {
    const to = mainCount < kept.length ? froms[mainCount] : dur;
    beats.push({from: 0, to, main: true, words: kept.slice(0, mainCount).flat().map((w) => w.text), i: 0});
  }
  for (let k = mainCount; k < kept.length; k++) {
    beats.push({from: froms[k], to: k + 1 < kept.length ? froms[k + 1] : dur, main: false, words: kept[k].map((w) => w.text), i: k});
  }
  return beats;
}

// ---- Anahtar sozcuk secimi ----
function pickText(words: string[]): {text: string; num: string | null; unit: string | null} {
  const clean = words.map((w) => w.replace(/[.,!?;:]+$/, '')).filter(Boolean);
  const ni = clean.findIndex((w) => /^\d[\d.,]*$/.test(w));
  if (ni >= 0) {
    const next = clean[ni + 1];
    const unit = next && /^(bin|milyon|kupa|galibiyet)/i.test(next) ? next : null;
    return {text: unit ? `${clean[ni]} ${unit}` : clean[ni], num: clean[ni], unit};
  }
  if (clean.length <= 2) return {text: clean.join(' '), num: null, unit: null};
  const idx = clean.map((w, i) => ({w, i})).sort((a, b) => b.w.length - a.w.length).slice(0, 2).sort((a, b) => a.i - b.i);
  return {text: idx.map((x) => x.w).join(' '), num: null, unit: null};
}

const fit = (text: string, base: number, width = 940) => {
  const t = up(text);
  const longest = Math.max(1, ...t.split(/\s+/).map((w) => w.length));
  const lines = t.length > 12 && t.includes(' ') ? 2 : 1;
  return Math.floor(Math.min(base, width / (0.64 * longest), (width * lines) / (0.6 * Math.max(1, t.length))));
};

const Txt: React.FC<{text: string; size: number; color?: string; stroke?: number; glow?: string; style?: React.CSSProperties}> = ({text, size, color = '#fff', stroke, glow, style}) => (
  <div
    style={{
      fontFamily, fontSize: size, lineHeight: 1.02, textAlign: 'center', color, maxWidth: 980, overflowWrap: 'anywhere',
      WebkitTextStroke: `${stroke ?? Math.round(size / 8)}px ${INK}`, paintOrder: 'stroke fill',
      textShadow: `${glow ? `0 0 40px ${glow}, ` : ''}0 10px 0 rgba(0,0,0,0.35)`, ...style,
    }}
  >
    {up(text)}
  </div>
);

const Col: React.FC<{children: React.ReactNode; gap?: number}> = ({children, gap = 36}) => (
  <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap, paddingTop: 120, paddingBottom: 470}}>{children}</AbsoluteFill>
);

const Check: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <path d="M4 12.5l5 5L20 6.5" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4 12.5l5 5L20 6.5" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Lock: React.FC<{size: number; open: number}> = ({size, open}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{filter: 'drop-shadow(0 8px 0 rgba(0,0,0,0.35))'}}>
    <path d={`M7 10V7a5 5 0 0 1 10 0v${3 - open * 3}`} fill="none" stroke={INK} strokeWidth="4.6" strokeLinecap="round" />
    <path d={`M7 10V7a5 5 0 0 1 10 0v${3 - open * 3}`} fill="none" stroke="#e8eef7" strokeWidth="2.4" strokeLinecap="round" />
    <rect x="4" y="10" width="16" height="12" rx="3" fill="#ffd21f" stroke={INK} strokeWidth="1.6" />
    <circle cx="12" cy="15.2" r="1.7" fill={INK} />
    <rect x="11.2" y="15.5" width="1.6" height="3.6" rx="0.8" fill={INK} />
  </svg>
);

export const BeatCard: React.FC<{sc: SceneData; data: ShortData; beat: Beat; seq: number; hue: number; off?: number}> = ({sc, data, beat, seq, hue, off = 0}) => {
  const rawFrame = useCurrentFrame();
  const frame = rawFrame + off;
  const {fps} = useVideoConfig();
  const pop = spring({frame, fps, config: {damping: 9, stiffness: 170, mass: 0.7}});
  const bob = Math.sin(frame / 7) * 12;
  const {text, num, unit} = pickText(beat.words);
  const img = (sc.brawler ? data.brawlerImages?.[sc.brawler] : undefined) ?? data.bestBrawler?.image;
  const icon = pickIcon(beat.words);
  // Kart, SOYLENEN ile eslesmeli: gorsel yalnizca konusulan sey o ise gosterilir.
  const joined = beat.words.join(' ');
  const bn = (sc.brawler ?? data.bestBrawler?.name ?? '').toLocaleLowerCase('tr').split(' ')[0];
  const namesBrawler = !!bn && joined.toLocaleLowerCase('tr').includes(bn.slice(0, Math.max(3, bn.length - 1)));
  let kind = 5;
  if (num) kind = 3;
  else if (namesBrawler && img) kind = 0;
  else if (icon) kind = 1;
  else if (/(kilit|a[çc][ıi]l|k[ıi]l[ıi]tl)/i.test(joined)) kind = 4;
  else if (/(ula[şs]|ba[şs]ar|tamam|bitir)/i.test(joined)) kind = 2;
  if (!text) return null;
  const rays = (
    <AbsoluteFill style={{opacity: 0.3, background: `repeating-conic-gradient(from ${frame * 2}deg at 50% 42%, hsla(${hue},100%,70%,0.9) 0deg 12deg, transparent 12deg 30deg)`}} />
  );
  const flash = interpolate(rawFrame, [0, 5], [0.55, 0], CL);

  let body: React.ReactNode;
  if (kind === 0) {
    body = (
      <Col gap={20}>
        <div style={{transform: `rotate(-4deg) scale(${pop})`, background: '#e8202a', border: `9px solid ${INK}`, borderRadius: 14, padding: '8px 46px', boxShadow: '0 12px 0 rgba(0,0,0,0.4)'}}>
          <Txt text={text} size={fit(text, 140, 860)} stroke={Math.round(fit(text, 140, 860) / 9)} />
        </div>
        <Img src={staticFile(img as string)} style={{height: 720, width: 'auto', objectFit: 'contain', transform: `translateY(${(1 - pop) * 700 + bob}px) rotate(${Math.sin(frame / 10) * 3}deg)`, filter: 'drop-shadow(0 16px 0 rgba(0,0,0,0.35))'}} />
      </Col>
    );
  } else if (kind === 1) {
    const s = interpolate(frame, [0, 8], [2.4, 1], {...CL, easing: Easing.out(Easing.back(1.5))});
    body = (
      <>
        {rays}
        <Col gap={30}>
          <IconImg src={icon} height={520} style={{transform: `scale(${pop}) translateY(${bob}px) rotate(${Math.sin(frame / 9) * 8}deg)`}} />
          <div style={{transform: `scale(${s})`}}><Txt text={text} size={fit(text, 170)} glow="rgba(255,210,31,0.9)" /></div>
        </Col>
      </>
    );
  } else if (kind === 2) {
    const slide1 = interpolate(frame, [0, 8], [-1100, 0], {...CL, easing: Easing.out(Easing.cubic)});
    const panel = (label: string, t: string, dx: number) => (
      <div style={{transform: `translateX(${dx}px)`, width: 900, background: 'linear-gradient(180deg,#43e06b,#1fa84a)', border: `9px solid ${INK}`, borderRadius: 26, padding: '12px 36px 18px', boxShadow: '0 12px 0 rgba(0,0,0,0.4)'}}>
        <div style={{fontFamily, fontSize: 40, color: INK}}>{label}</div>
        <div style={{display: 'flex', alignItems: 'center', gap: 26}}>
          <Check size={110} />
          <Txt text={t} size={fit(t, 100, 650)} style={{textAlign: 'left'}} />
        </div>
      </div>
    );
    body = (
      <Col gap={30}>
        {panel('GÖREV TAMAM', text, slide1)}
      </Col>
    );
  } else if (kind === 3) {
    const pure = num && !unit && /^\d[\d.]*$/.test(num);
    const value = pure ? parseInt((num as string).replace(/\./g, ''), 10) : null;
    const t = interpolate(frame, [0, 16], [0, 1], {...CL, easing: Easing.out(Easing.cubic)});
    const shown = value !== null ? fmt(value * t) : text;
    const rest = beat.words.map((w) => w.replace(/[.,!?;:]+$/, '')).filter((w) => w !== num && w !== unit).sort((a, b) => b.length - a.length)[0] ?? '';
    body = (
      <>
        {rays}
        <Col gap={34}>
          <div style={{transform: `scale(${pop})`, background: 'linear-gradient(180deg,#2c5bd6,#12307f)', border: `12px solid #bcd0ff`, borderRadius: 28, padding: '10px 50px', boxShadow: '0 14px 0 rgba(0,0,0,0.4), 0 0 60px rgba(120,160,255,0.8)', outline: `8px solid ${INK}`}}>
            <Txt text={shown} size={fit(shown, 250, 880)} stroke={Math.round(fit(shown, 250, 880) / 10)} />
          </div>
          {rest ? (
            <div style={{transform: `rotate(-3deg) scale(${pop})`, background: '#e8202a', border: `9px solid ${INK}`, borderRadius: 14, padding: '6px 44px', boxShadow: '0 10px 0 rgba(0,0,0,0.4)'}}>
              <Txt text={rest} size={fit(rest, 120, 800)} />
            </div>
          ) : null}
          {icon ? <IconImg src={icon} height={300} style={{transform: `translateY(${bob}px)`}} /> : null}
        </Col>
      </>
    );
  } else if (kind === 5) {
    const s5 = interpolate(frame, [0, 7], [2.6, 1], {...CL, easing: Easing.out(Easing.back(1.5))});
    body = (
      <>
        {rays}
        <Col gap={30}>
          <div style={{transform: `scale(${s5}) rotate(${seq % 2 ? -3 : 3}deg)`, background: seq % 2 ? '#e8202a' : 'transparent', border: seq % 2 ? `9px solid ${INK}` : 'none', borderRadius: 14, padding: '8px 46px', boxShadow: seq % 2 ? '0 12px 0 rgba(0,0,0,0.4)' : 'none'}}>
            <Txt text={text} size={fit(text, 190, 880)} color={seq % 2 ? '#fff' : '#ffe14d'} glow="rgba(255,190,0,0.9)" />
          </div>
        </Col>
      </>
    );
  } else {
    const shake = interpolate(frame, [0, 22], [14, 0], CL) * Math.sin(frame * 2.1);
    const open = interpolate(frame, [10, 20], [0, 1], CL);
    body = (
      <Col gap={26}>
        <div style={{transform: `scale(${pop}) rotate(${shake}deg)`}}><Lock size={560} open={open} /></div>
        <div style={{transform: `scale(${pop}) rotate(-3deg)`, background: '#e8202a', border: `9px solid ${INK}`, borderRadius: 14, padding: '8px 46px', boxShadow: '0 12px 0 rgba(0,0,0,0.4)'}}>
          <Txt text={text} size={fit(text, 140, 860)} />
        </div>
      </Col>
    );
  }
  return (
    <AbsoluteFill>
      {body}
      <AbsoluteFill style={{background: '#fff', opacity: flash, pointerEvents: 'none'}} />
    </AbsoluteFill>
  );
};
