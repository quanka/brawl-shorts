import React from 'react';
import {AbsoluteFill, Easing, Img, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont} from '@remotion/google-fonts/PaytoneOne';
import type {Effect, SceneData, ShortData} from './types';

const loaded = loadFont('normal', {weights: ['400'], subsets: ['latin', 'latin-ext']});
export const fontFamily = `${loaded.fontFamily}, 'DejaVu Sans', sans-serif`;

const CL = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const INK = '#1a0d3a';

export const fmt = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const up = (s: string) => s.toLocaleUpperCase('tr-TR');

function usePop(delay = 0) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - delay, fps, config: {damping: 9, stiffness: 150, mass: 0.7}});
}

// ---------- Maskot: karakterin kendi 3D gorseli, kosede ziplar ----------
export const Mascot: React.FC<{src: string}> = ({src}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame: frame - 5, fps, config: {damping: 10, stiffness: 120}});
  const bob = Math.sin(frame / 7) * 10;
  return (
    <Img
      src={staticFile(src)}
      style={{position: 'absolute', right: -40, bottom: 120, height: 560, width: 'auto', objectFit: 'contain', transform: `translateY(${(1 - pop) * 500 + bob}px) rotate(${Math.sin(frame / 12) * 3}deg)`, transformOrigin: '50% 100%', filter: 'drop-shadow(0 14px 0 rgba(0,0,0,0.35))', pointerEvents: 'none'}}
    />
  );
};

// ---------- Arka plan: kodla uretilen, orijinal ----------
export const Background: React.FC<{hue: number}> = ({hue}) => {
  const frame = useCurrentFrame();
  const shift = (frame * 3) % 160;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 35%, hsl(${hue},85%,42%) 0%, hsl(${hue - 30},75%,16%) 55%, hsl(${hue - 50},70%,6%) 100%)`,
      }}
    >
      <AbsoluteFill
        style={{
          opacity: 0.14,
          backgroundImage: 'repeating-linear-gradient(115deg, #fff 0px, #fff 40px, transparent 40px, transparent 120px)',
          backgroundPosition: `${shift}px 0px`,
        }}
      />
      <AbsoluteFill
        style={{
          opacity: 0.18,
          backgroundImage: 'radial-gradient(circle, #fff 3px, transparent 4px)',
          backgroundSize: '36px 36px',
          backgroundPosition: `${(frame * 1.5) % 36}px ${(frame * 1.5) % 36}px`,
          maskImage: 'linear-gradient(to bottom, #000 0%, transparent 55%)',
          WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, transparent 55%)',
        }}
      />
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: 26, background: '#ffd21f', borderBottom: '8px solid #1a0d3a'}} />
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 26, background: '#ffd21f', borderTop: '8px solid #1a0d3a'}} />
      {['icons/trophy.png', 'icons/coins.png', 'icons/gem.png', 'icons/powerpoints.png', 'icons/trophy.png', 'icons/gem.png', 'icons/coins.png'].map((src, i) => {
        const x = 40 + random(`gx${i}`) * 900;
        const size = 90 + random(`gz${i}`) * 70;
        const speed = 1.4 + random(`gs${i}`) * 1.8;
        const y = 2100 - ((frame * speed * 3 + random(`gy${i}`) * 2300) % 2300);
        return (
          <Img key={`g${i}`} src={staticFile(src)} style={{position: 'absolute', left: x, top: y, width: size, height: size, objectFit: 'contain', opacity: 0.55, transform: `rotate(${Math.sin(frame / 25 + i) * 18}deg)`, filter: 'drop-shadow(0 6px 0 rgba(0,0,0,0.35))'}} />
        );
      })}
      {Array.from({length: 10}).map((_, i) => {
        const x = random(`px${i}`) * 1080;
        const speed = 2 + random(`ps${i}`) * 4;
        const size = 14 + random(`pz${i}`) * 30;
        const y = 1920 - ((frame * speed * 3 + random(`py${i}`) * 2200) % 2200);
        return (
          <div
            key={i}
            style={{
              position: 'absolute', left: x, top: y, width: size, height: size,
              background: 'rgba(255,255,255,0.25)', transform: `rotate(${45 + frame * 2}deg)`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

// ---------- Kamera efektleri ----------
export function useCamera(effect: Effect, dur: number) {
  const frame = useCurrentFrame();
  let zoom = interpolate(frame, [0, dur], [1.0, 1.06], CL);
  let dx = 0;
  let dy = 0;
  let flash = 0;
  let glow = 1;
  if (effect === 'zoom') zoom = interpolate(frame, [0, dur], [1.0, 1.22], CL);
  if (effect === 'shake') {
    const amp = interpolate(frame, [0, 18], [32, 0], CL);
    dx = Math.sin(frame * 2.9) * amp;
    dy = Math.cos(frame * 3.7) * amp;
  }
  if (effect === 'flash') flash = interpolate(frame, [0, 8], [0.95, 0], CL);
  if (effect === 'glow') glow = 1.6 + Math.sin(frame / 3) * 0.6;
  const entrance = interpolate(frame, [0, 6], [1.12, 1], {...CL, easing: Easing.out(Easing.cubic)});
  return {transform: `translate(${dx}px, ${dy}px) scale(${zoom * entrance})`, flash, glow};
}

// ---------- Ortak parcalar ----------
// Metin ekrana sigsin: en uzun kelimeye ve toplam uzunluga gore yazi boyutunu kucult.
const fitSize = (text: string, size: number, width = 900): number => {
  const t = up(text);
  const longest = Math.max(1, ...t.split(/\s+/).map((w) => w.length));
  const byWord = width / (0.66 * longest);
  const byTotal = (width * 3.2) / (0.62 * Math.max(1, t.length)); // en fazla ~3 satir
  return Math.floor(Math.min(size, byWord, byTotal));
};

const Headline: React.FC<{text: string; glow: number; size?: number; delay?: number}> = ({text, glow, size = 120, delay = 0}) => {
  const pop = usePop(delay);
  size = fitSize(text, size);
  return (
    <div
      style={{
        fontFamily, fontSize: size, lineHeight: 1.02, maxWidth: 1040, overflowWrap: 'anywhere', textAlign: 'center', color: '#ffe14d',
        WebkitTextStroke: `${Math.round(size / 9)}px ${INK}`, paintOrder: 'stroke fill',
        textShadow: `0 0 ${30 * glow}px rgba(255,190,0,0.9), 0 10px 0 rgba(0,0,0,0.35)`,
        transform: `scale(${pop})`, padding: '0 50px',
      }}
    >
      {up(text)}
    </div>
  );
};

// Oyundaki kupa simgesi (resmi Fan Kit gorseli: public/icons/trophy.png)
const Trophy: React.FC<{size: number}> = ({size}) => (
  <Img src={staticFile('icons/trophy.png')} style={{height: size, width: 'auto', objectFit: 'contain', filter: 'drop-shadow(0 4px 0 rgba(0,0,0,0.35))'}} />
);

// Gorsel yer tutucu: resmi Fan Kit gorselleri eklenince bunun yerine gelecek.
const Portrait: React.FC<{label: string; size: number; hue?: number; src?: string}> = ({label, size, hue = 280, src}) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        width: size, height: size, borderRadius: size * 0.18, border: `10px solid ${INK}`,
        background: `linear-gradient(145deg, hsl(${hue},80%,60%), hsl(${hue + 40},80%,35%))`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 20px 0 rgba(0,0,0,0.35)', transform: `rotate(${Math.sin(frame / 12) * 2}deg)`,
      }}
    >
      {src ? (
        <Img src={staticFile(src)} style={{width: '92%', height: '92%', objectFit: 'contain'}} />
      ) : (
        <span style={{fontFamily, fontSize: size * 0.55, color: '#fff', WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke fill'}}>
          {up(label.slice(0, 1))}
        </span>
      )}
    </div>
  );
};

const Rays: React.FC<{hue: number}> = ({hue}) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        opacity: 0.35,
        background: `repeating-conic-gradient(from ${frame * 2}deg at 50% 42%, hsla(${hue},100%,70%,0.9) 0deg 12deg, transparent 12deg 30deg)`,
      }}
    />
  );
};

const Center: React.FC<{children: React.ReactNode; gap?: number}> = ({children, gap = 40}) => (
  <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap, paddingTop: 80, paddingBottom: 560}}>
    {children}
  </AbsoluteFill>
);

// ---------- Sahne sablonlari ----------
type P = {sc: SceneData; data: ShortData; glow: number; hue: number};

const BigNumber: React.FC<P> = ({sc, data, glow}) => {
  const frame = useCurrentFrame();
  const m = sc.on_screen_text.match(/\d[\d.]*/);
  const value = m ? parseInt(m[0].replace(/\./g, ''), 10) : null;
  const label = m ? sc.on_screen_text.replace(m[0], '').trim() : sc.on_screen_text;
  const t = interpolate(frame, [0, 20], [0, 1], {...CL, easing: Easing.out(Easing.cubic)});
  const pop = usePop(2);
  return (
    <Center gap={20}>
      {data.icon ? <Img src={staticFile(data.icon)} style={{height: 260, width: 'auto', transform: `scale(${pop})`, filter: 'drop-shadow(0 8px 0 rgba(0,0,0,0.35))'}} /> : null}
      {value !== null ? (
        <div
          style={{
            fontFamily, fontSize: 300, color: '#fff', transform: `scale(${pop})`, lineHeight: 1,
            WebkitTextStroke: `26px ${INK}`, paintOrder: 'stroke fill',
            textShadow: `0 0 ${50 * glow}px rgba(255,210,31,0.95), 0 16px 0 rgba(0,0,0,0.35)`,
          }}
        >
          {fmt(value * t)}
        </div>
      ) : null}
      {label ? <Headline text={label} glow={glow} size={110} delay={6} /> : null}
    </Center>
  );
};

const PlayerCard: React.FC<P> = ({sc, data, glow, hue}) => {
  const frame = useCurrentFrame();
  const p = data.players?.[0];
  const pop = usePop(3);
  const t = interpolate(frame, [4, 24], [0, 1], {...CL, easing: Easing.out(Easing.cubic)});
  return (
    <Center gap={30}>
      <Headline text={sc.on_screen_text} glow={glow} size={92} />
      {p ? (
        <div
          style={{
            width: 840, padding: 40, borderRadius: 50, border: `12px solid ${INK}`, display: 'flex', flexDirection: 'column',
            alignItems: 'center', gap: 20, transform: `scale(${pop})`, boxShadow: '0 24px 0 rgba(0,0,0,0.35)',
            background: 'linear-gradient(160deg, rgba(255,255,255,0.22), rgba(0,0,0,0.35))',
          }}
        >
          <Portrait label={p.name} size={380} hue={hue} src={p.image} />
          <div style={{fontFamily, fontSize: 96, color: '#fff', WebkitTextStroke: `10px ${INK}`, paintOrder: 'stroke fill'}}>{up(p.name)}</div>
          <div style={{display: 'flex', alignItems: 'center', gap: 16}}>
            <Trophy size={100} />
            <div style={{fontFamily, fontSize: 120, color: '#ffe14d', WebkitTextStroke: `10px ${INK}`, paintOrder: 'stroke fill'}}>
              {fmt(p.trophies * t)}
            </div>
          </div>
        </div>
      ) : null}
    </Center>
  );
};

const RankingList: React.FC<P> = ({sc, data, glow}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const rows = (data.players ?? []).slice(0, 3);
  return (
    <Center gap={26}>
      <Headline text={sc.on_screen_text} glow={glow} size={90} />
      {rows.map((p, i) => {
        const s = spring({frame: frame - 4 - i * 6, fps, config: {damping: 11, stiffness: 140}});
        const first = i === 0;
        return (
          <div
            key={p.rank}
            style={{
              width: 880, height: 170, borderRadius: 40, border: `10px solid ${INK}`, display: 'flex', alignItems: 'center',
              justifyContent: 'space-between', padding: '0 40px', boxShadow: '0 14px 0 rgba(0,0,0,0.35)',
              transform: `translateX(${(1 - s) * -1200}px)`,
              background: first ? 'linear-gradient(90deg,#ffd21f,#ff9f1c)' : 'linear-gradient(90deg,#ffffff,#cfd6ff)',
            }}
          >
            <div style={{fontFamily, fontSize: 90, color: INK, width: 110}}>{p.rank}</div>
            {p.image ? (
              p.badge
                ? <Img src={staticFile(p.image)} style={{height: 110, width: 'auto', marginRight: 24}} />
                : <Img src={staticFile(p.image)} style={{width: 100, height: 100, borderRadius: 20, border: `6px solid ${INK}`, marginRight: 24}} />
            ) : null}
            <div style={{fontFamily, fontSize: 64, color: INK, flex: 1}}>{up(p.name)}</div>
            <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
              <Trophy size={60} />
              <div style={{fontFamily, fontSize: 64, color: INK}}>{fmt(p.trophies)}</div>
            </div>
          </div>
        );
      })}
    </Center>
  );
};

const Comparison: React.FC<P> = ({sc, data, glow}) => {
  const frame = useCurrentFrame();
  const a = data.players?.[0];
  const b = data.players?.[1];
  const grow = interpolate(frame, [4, 26], [0, 1], {...CL, easing: Easing.out(Easing.cubic)});
  const badge = usePop(20);
  if (!a || !b) return <Center><Headline text={sc.on_screen_text} glow={glow} /></Center>;
  const max = Math.max(a.trophies, b.trophies);
  const min = max * 0.8;
  const width = (v: number) => 880 * (0.45 + 0.55 * ((v - min) / (max - min || 1))) * grow;
  const bar = (name: string, v: number, color: string) => (
    <div style={{display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start'}}>
      <div style={{fontFamily, fontSize: 64, color: '#fff', WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke fill'}}>{up(name)}</div>
      <div
        style={{
          width: width(v), height: 150, borderRadius: 36, border: `10px solid ${INK}`, background: color, display: 'flex',
          alignItems: 'center', justifyContent: 'flex-end', paddingRight: 24, boxShadow: '0 12px 0 rgba(0,0,0,0.35)', minWidth: 120,
        }}
      >
        <span style={{fontFamily, fontSize: 70, color: INK}}>{fmt(v)}</span>
      </div>
    </div>
  );
  return (
    <Center gap={34}>
      <Headline text={sc.on_screen_text} glow={glow} size={96} />
      <div style={{display: 'flex', flexDirection: 'column', gap: 36, width: 880}}>
        {bar(a.name, a.trophies, 'linear-gradient(90deg,#ffd21f,#ff9f1c)')}
        {bar(b.name, b.trophies, 'linear-gradient(90deg,#8ec5ff,#4d7cff)')}
      </div>
      <div
        style={{
          fontFamily, fontSize: 90, color: '#fff', background: '#e63946', padding: '6px 40px', borderRadius: 30,
          border: `10px solid ${INK}`, transform: `scale(${badge}) rotate(-3deg)`,
        }}
      >
        +{fmt(a.trophies - b.trophies)}
      </div>
    </Center>
  );
};

const BrawlerFocus: React.FC<P> = ({sc, data, glow, hue}) => {
  const b = data.bestBrawler;
  const pop = usePop(3);
  const frame = useCurrentFrame();
  const t = interpolate(frame, [4, 24], [0, 1], {...CL, easing: Easing.out(Easing.cubic)});
  return (
    <>
      <Rays hue={hue} />
      <Center gap={24}>
        <Headline text={sc.on_screen_text} glow={glow} size={92} />
        {b ? (
          <>
            <div style={{transform: `scale(${pop})`}}>
              <Portrait label={b.name} size={520} hue={hue + 20} src={b.image} />
            </div>
            <div style={{fontFamily, fontSize: 150, color: '#fff', WebkitTextStroke: `16px ${INK}`, paintOrder: 'stroke fill', textShadow: `0 0 ${40 * glow}px rgba(255,210,31,0.9)`}}>
              {up(b.name)}
            </div>
            {b.trophies > 0 ? (
              <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
                <Trophy size={90} />
                <div style={{fontFamily, fontSize: 110, color: '#ffe14d', WebkitTextStroke: `10px ${INK}`, paintOrder: 'stroke fill'}}>{fmt(b.trophies * t)}</div>
              </div>
            ) : null}
          </>
        ) : null}
      </Center>
    </>
  );
};

const ZoomPunch: React.FC<P> = ({sc, data, glow, hue}) => {
  const frame = useCurrentFrame();
  const img = sc.brawler ? data.brawlerImages?.[sc.brawler] : undefined;
  const s = interpolate(frame, [0, 7], [2.8, 1], {...CL, easing: Easing.out(Easing.back(1.6))});
  return (
    <>
      <Rays hue={hue} />
      <Center>
        {img ? <Portrait label={sc.brawler ?? '?'} size={430} hue={hue + 20} src={img} /> : null}
        <div style={{transform: `scale(${s})`}}>
          <Headline text={sc.on_screen_text} glow={glow * 1.4} size={img ? 150 : 190} />
        </div>
      </Center>
    </>
  );
};

const ChangeCard: React.FC<P> = ({sc, data, glow, hue}) => {
  const frame = useCurrentFrame();
  const c = sc.change;
  const img = sc.brawler ? data.brawlerImages?.[sc.brawler] : undefined;
  const pop = usePop(1);
  const t = interpolate(frame, [6, 22], [0, 1], {...CL, easing: Easing.out(Easing.cubic)});
  const isUp = c?.direction === 'up';
  const good = c?.section ? c.section === 'buff' : isUp;
  const col = good ? '#43e06b' : '#ff4d4d';
  const tag = c?.section === 'buff' ? 'GÜÇLENDİRME' : c?.section === 'nerf' ? 'ZAYIFLATMA' : 'DEĞİŞİKLİK';
  return (
    <Center gap={24}>
      <div style={{transform: `scale(${pop})`}}>
        <Portrait label={sc.brawler ?? '?'} size={470} hue={hue + 20} src={img} />
      </div>
      <div style={{fontFamily, fontSize: fitSize(sc.brawler ?? sc.on_screen_text, 112), color: '#fff', WebkitTextStroke: `13px ${INK}`, paintOrder: 'stroke fill', transform: `scale(${pop})`}}>
        {up(sc.brawler ?? sc.on_screen_text)}
      </div>
      <div style={{fontFamily, fontSize: 40, color: '#fff', background: col, border: `7px solid ${INK}`, borderRadius: 22, padding: '4px 30px', boxShadow: `0 0 ${30 * glow}px ${col}`}}>
        {tag}
      </div>
      {c ? (
        <div style={{display: 'flex', alignItems: 'center', gap: 24, opacity: t, transform: `translateY(${(1 - t) * 40}px)`, background: 'rgba(26,13,58,0.88)', border: '8px solid #ffd21f', borderRadius: 36, padding: '10px 44px', boxShadow: '0 14px 0 rgba(0,0,0,0.4)'}}>
          {c.from && c.to ? (
            <>
              <div style={{fontFamily, fontSize: 96, color: '#ddd', WebkitTextStroke: `9px ${INK}`, paintOrder: 'stroke fill'}}>{c.from}</div>
              <div style={{fontFamily, fontSize: 90, color: col, WebkitTextStroke: `9px ${INK}`, paintOrder: 'stroke fill'}}>➜</div>
              <div style={{fontFamily, fontSize: 110, color: col, WebkitTextStroke: `10px ${INK}`, paintOrder: 'stroke fill'}}>{c.to}</div>
            </>
          ) : (
            <div style={{fontFamily, fontSize: 120, color: col, WebkitTextStroke: `10px ${INK}`, paintOrder: 'stroke fill'}}>{isUp ? '▲' : '▼'} {c.value}</div>
          )}
        </div>
      ) : null}
      {c ? (
        <div style={{fontFamily, fontSize: 46, color: '#fff', WebkitTextStroke: `7px ${INK}`, paintOrder: 'stroke fill', opacity: t, textAlign: 'center', padding: '0 60px'}}>
          {up(c.label)}
        </div>
      ) : null}
    </Center>
  );
};

const NewsBanner: React.FC<P> = ({sc, data, glow, hue}) => {
  const frame = useCurrentFrame();
  const slide = interpolate(frame, [0, 10], [-900, 0], {...CL, easing: Easing.out(Easing.cubic)});
  const img = sc.brawler ? data.brawlerImages?.[sc.brawler] : undefined;
  return (
    <>
      <Rays hue={hue} />
      <Center gap={50}>
        <div style={{transform: `translateX(${slide}px) rotate(-4deg)`, fontFamily, fontSize: 84, color: '#fff', background: '#e8202a', border: `9px solid ${INK}`, borderRadius: 18, padding: '4px 44px', boxShadow: `0 0 ${30 * glow}px #ff4d4d`}}>
          ⚡ YENİ HABER
        </div>
        {img ? <Portrait label={sc.brawler ?? '?'} size={400} hue={hue + 20} src={img} /> : null}
        <Headline text={sc.on_screen_text} glow={glow} size={img ? 130 : 160} delay={4} />
      </Center>
    </>
  );
};

const Bell: React.FC<{size: number; swing?: number}> = ({size, swing = 0}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{transform: `rotate(${swing}deg)`, transformOrigin: '50% 10%'}}>
    <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z" fill="#ffd21f" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);
const Thumb: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <path d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z" fill="#fff" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);

export const ActionBadge: React.FC<{frame: number}> = ({frame}) => (
  <div style={{display: 'flex', alignItems: 'center', gap: 18, background: '#e8202a', border: `7px solid ${INK}`, borderRadius: 60, padding: '6px 34px 6px 22px', boxShadow: '0 10px 0 rgba(0,0,0,0.4)'}}>
    <Thumb size={70} />
    <Bell size={76} swing={Math.sin(frame / 2.2) * 14} />
    <span style={{fontFamily, fontSize: 54, color: '#fff', WebkitTextStroke: `7px ${INK}`, paintOrder: 'stroke fill'}}>BEĞEN • ABONE OL</span>
  </div>
);

const SubscribeCta: React.FC<P> = ({glow, hue}) => {
  const frame = useCurrentFrame();
  const pop = usePop(2);
  const pulse = 1 + Math.sin(frame / 4) * 0.04;
  return (
    <>
      <Rays hue={hue} />
      <Center gap={40}>
        <div style={{transform: `scale(${pop})`}}>
          <Headline text="HABERLERİ KAÇIRMA!" glow={glow} size={120} />
        </div>
        <div style={{transform: `scale(${pop * pulse})`, display: 'flex', alignItems: 'center', gap: 28, background: '#e8202a', border: `12px solid ${INK}`, borderRadius: 70, padding: '16px 60px 16px 40px', boxShadow: `0 16px 0 rgba(0,0,0,0.4), 0 0 ${40 * glow}px #ff4d4d`}}>
          <Bell size={190} swing={Math.sin(frame / 2.2) * 16} />
          <span style={{fontFamily, fontSize: 130, color: '#fff', WebkitTextStroke: `14px ${INK}`, paintOrder: 'stroke fill'}}>ABONE OL</span>
        </div>
        <div style={{transform: `scale(${pop})`, display: 'flex', alignItems: 'center', gap: 22}}>
          <Thumb size={130} />
          <span style={{fontFamily, fontSize: 110, color: '#fff', WebkitTextStroke: `12px ${INK}`, paintOrder: 'stroke fill'}}>BEĞEN</span>
        </div>
      </Center>
    </>
  );
};

const RewardImage: React.FC<P> = ({sc, glow}) => {
  const frame = useCurrentFrame();
  const pop = usePop(3);
  const float = Math.sin(frame / 9) * 14;
  const tilt = Math.sin(frame / 14) * 3.5;
  const sweep = interpolate((frame % 70), [0, 70], [-40, 140]);
  const seq = /^seq:/.test(sc.image as string) ? (() => { const [, dir, n] = (sc.image as string).split(':'); return {dir, count: Number(n) || 1}; })() : null;
  const shot = /^shot:/.test(sc.image as string) ? (() => {
    const [file, x, y, w, h, ar] = (sc.image as string).slice(5).split('|');
    return {file, x: Number(x), y: Number(y), w: Number(w), h: Number(h), ar: Number(ar) || 0.5};
  })() : null;
  const src = seq || shot ? '' : staticFile(sc.image as string);
  if (shot) {
    // Ekran goruntusu: once tamami, sonra konusulan bolgeye yaklasir
    const cw = 900;
    const ch = Math.min(1100, Math.round(cw / shot.ar));
    const cx = shot.x + shot.w / 2, cy = shot.y + shot.h / 2;
    const zoom = Math.min(3.4, 0.9 / Math.max(shot.w, 0.01), 0.9 / Math.max(shot.h * (cw / shot.ar) / ch, 0.01));
    const k = interpolate(frame, [14, 40], [0, 1], {...CL, easing: Easing.inOut(Easing.cubic)});
    const s = 1 + (Math.max(1, zoom) - 1) * k;
    const tx = (0.5 - cx) * 100 * k, ty = (0.5 - cy) * 100 * k;
    return (
      <Center gap={26}>
        {sc.caption ? (
          <div style={{fontFamily, fontSize: 64, color: INK, background: '#ffd21f', padding: '6px 44px', borderRadius: 40, border: `8px solid ${INK}`, transform: `scale(${pop}) rotate(-3deg)`, boxShadow: '0 8px 0 rgba(0,0,0,0.35)'}}>{sc.caption}</div>
        ) : null}
        <div style={{width: cw, height: ch, overflow: 'hidden', borderRadius: 40, border: `10px solid ${INK}`, boxShadow: '0 16px 0 rgba(0,0,0,0.35)', transform: `scale(${pop})`, position: 'relative', background: '#000'}}>
          <Img src={staticFile(shot.file)} style={{position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', objectFit: 'fill', transformOrigin: '50% 50%', transform: `scale(${s}) translate(${tx}%, ${ty}%)`}} />
          <div style={{position: 'absolute', left: `${shot.x * 100}%`, top: `${shot.y * 100}%`, width: `${shot.w * 100}%`, height: `${shot.h * 100}%`, border: '6px solid #ffd21f', borderRadius: 16, opacity: 0, transform: `scale(${s}) translate(${tx}%, ${ty}%)`}} />
        </div>
        <Headline text={sc.on_screen_text} glow={glow} size={88} delay={6} />
      </Center>
    );
  }
  return (
    <Center gap={30}>
      {sc.caption ? (
        <div style={{fontFamily, fontSize: 64, color: INK, background: '#ffd21f', padding: '6px 44px', borderRadius: 40, border: `8px solid ${INK}`, transform: `scale(${pop}) rotate(-3deg)`, boxShadow: '0 8px 0 rgba(0,0,0,0.35)'}}>{sc.caption}</div>
      ) : null}
      <div style={{position: 'relative', transform: `translateY(${float}px) rotate(${tilt}deg) scale(${pop})`}}>
        {seq ? (
          <Img
            src={staticFile(`${seq.dir}/${String((Math.floor(frame / 2) % seq.count) + 1).padStart(3, '0')}.jpg`)}
            style={{width: 720, height: 'auto', display: 'block', borderRadius: 44, border: `10px solid ${INK}`, boxShadow: '0 16px 0 rgba(0,0,0,0.35)'}}
          />
        ) : null}
        {seq && sc.icon ? (
          <Img src={staticFile(sc.icon)} style={{position: 'absolute', left: -50, top: -70, width: 230, height: 230, objectFit: 'contain', filter: 'drop-shadow(0 8px 0 rgba(0,0,0,0.4))', transform: `scale(${1 + 0.06 * Math.sin(frame / 6)})`}} />
        ) : null}
        {seq ? (
          <div />
        ) : (
          <Img src={src} style={{maxWidth: 760, maxHeight: 760, width: 'auto', height: 'auto', display: 'block', filter: `drop-shadow(0 14px 0 rgba(0,0,0,0.35)) drop-shadow(0 0 ${40 * glow}px rgba(255,210,31,0.8))`}} />
        )}
        {seq ? null : <div
          style={{
            position: 'absolute', inset: 0,
            WebkitMaskImage: `url(${src})`, maskImage: `url(${src})`, WebkitMaskSize: 'contain', maskSize: 'contain',
            WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center',
            background: `linear-gradient(105deg, transparent ${sweep - 14}%, rgba(255,255,255,0.65) ${sweep}%, transparent ${sweep + 14}%)`,
          }}
        />}
      </div>
      <Headline text={sc.on_screen_text} glow={glow} size={96} delay={6} />
    </Center>
  );
};

export const SceneContent: React.FC<P> = (props) => {
  if (props.sc.image) return <RewardImage {...props} />;
  switch (props.sc.visual) {
    case 'big_number':
      return <BigNumber {...props} />;
    case 'player_card':
      return <PlayerCard {...props} />;
    case 'ranking_list':
      return <RankingList {...props} />;
    case 'comparison':
      return <Comparison {...props} />;
    case 'brawler_focus':
      return <BrawlerFocus {...props} />;
    case 'subscribe_cta':
      return <SubscribeCta {...props} />;
    case 'change_card':
      return <ChangeCard {...props} />;
    case 'news_banner':
      return <NewsBanner {...props} />;
    case 'zoom_punch':
    default:
      return <ZoomPunch {...props} />;
  }
};
