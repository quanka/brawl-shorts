import React from 'react';
import {AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ActionBadge, Background, Mascot, SceneContent, fontFamily, useCamera} from './Scenes';
import {BeatCard, makeBeats} from './Beats';
import type {SceneData, Timeline, Word} from './types';

const HUES = [265, 200, 335, 28, 150, 0];

// ---------- Altyazi ----------
type Chunk = {words: Word[]; start: number; end: number};

function chunkWords(words: Word[]): Chunk[] {
  const chunks: Chunk[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) {
      chunks.push({words: cur, start: cur[0].start, end: cur[cur.length - 1].end});
      cur = [];
    }
  };
  for (const w of words) {
    cur.push(w);
    if (cur.length >= 3 || /[.!?,]$/.test(w.text)) flush();
  }
  flush();
  return chunks;
}

const Subtitles: React.FC<{chunks: Chunk[]}> = ({chunks}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  let active: Chunk | null = null;
  for (const c of chunks) if (c.start <= t) active = c;
  if (!active || t > active.end + 0.35) return null;
  // Kelimeler yalnizca SOYLENDIKCE belirir: sesten once ekranda yazi olmaz.
  const shown = active.words.filter((w) => w.start <= t);
  if (!shown.length) return null;
  const idx = shown.length - 1;
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 300}}>
      <div style={{display: 'flex', gap: 22, flexWrap: 'wrap', justifyContent: 'center', padding: '0 50px', background: 'rgba(15,6,40,0.55)', borderRadius: 40, paddingTop: 10, paddingBottom: 14}}>
        {shown.map((w, i) => (
          <span
            key={`${w.start}-${i}`}
            style={{
              fontFamily, fontSize: 96, lineHeight: 1.05, color: i === idx ? '#ffe14d' : '#ffffff',
              WebkitTextStroke: '13px #1a0d3a', paintOrder: 'stroke fill',
              transform: `scale(${i === idx ? 1.1 : 1})`, textShadow: '0 8px 0 rgba(0,0,0,0.4)',
            }}
          >
            {w.text.replace(/[.,!?;:]+$/, '').toLocaleUpperCase('tr-TR')}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

// ---------- Sahne ----------
const MainPart: React.FC<{sc: SceneData; dur: number; data: Timeline['data']; hue: number}> = ({sc, dur, data, hue}) => {
  const cam = useCamera(sc.effect, dur);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{transform: cam.transform}}>
        <Background hue={hue} />
        {sc.index === 0 ? (
          // Ilk kare bos olmasin: giris animasyonlari 0. karede zaten bitmek uzere olsun
          <Sequence from={-14} layout="none"><SceneContent sc={sc} data={data} glow={cam.glow} hue={hue} /></Sequence>
        ) : (
          <SceneContent sc={sc} data={data} glow={cam.glow} hue={hue} />
        )}
      </AbsoluteFill>
      {data.bestBrawler?.image && !sc.image && sc.index > 0 && !['ranking_list', 'brawler_focus', 'player_card', 'comparison'].includes(sc.visual) ? <Mascot src={data.bestBrawler.image} /> : null}
      {cam.flash > 0 ? <AbsoluteFill style={{background: '#fff', opacity: cam.flash}} /> : null}
    </AbsoluteFill>
  );
};

const Scene: React.FC<{sc: SceneData; dur: number; data: Timeline['data']}> = ({sc, dur, data}) => {
  const {fps} = useVideoConfig();
  const beats = makeBeats(sc, fps, dur);
  return (
    <AbsoluteFill>
      {beats.map((b, k) => {
        const hue = HUES[(sc.index * 2 + k) % HUES.length];
        return (
          <Sequence key={k} from={b.from} durationInFrames={Math.max(1, b.to - b.from)}>
            {b.main ? (
              <MainPart sc={sc} dur={Math.max(1, b.to - b.from)} data={data} hue={hue} />
            ) : (
              <AbsoluteFill>
                <Background hue={hue} />
                <BeatCard sc={sc} data={data} beat={b} seq={sc.index * 3 + k} hue={hue} off={sc.index === 0 && k === 0 ? 10 : 0} />
              </AbsoluteFill>
            )}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

const ToastBadge: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const inn = interpolate(frame, [0, 8], [260, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const out = interpolate(frame, [Math.round(2.0 * fps), Math.round(2.4 * fps)], [0, 260], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{alignItems: 'center', paddingTop: 190, transform: `translateY(${-(inn > 0 ? inn : out)}px)`, pointerEvents: 'none'}}>
      <div style={{transform: 'scale(0.78)'}}><ActionBadge frame={frame} /></div>
    </AbsoluteFill>
  );
};

// ---------- Ana kompozisyon ----------
export const Short: React.FC<Timeline> = (tl) => {
  const {fps, durationInFrames} = useVideoConfig();
  const chunks = React.useMemo(() => chunkWords(tl.scenes.flatMap((s) => s.words)), [tl.scenes]);
  const impactVisuals = ['big_number', 'zoom_punch', 'comparison', 'change_card', 'news_banner', 'subscribe_cta'];
  const lastStart = tl.scenes.length ? tl.scenes[tl.scenes.length - 1].start : 0;
  const toastFrom = Math.round(Math.max(3, lastStart * 0.5) * fps);

  return (
    <AbsoluteFill style={{backgroundColor: '#0b0720'}}>
      {tl.scenes.map((sc, i) => {
        const from = Math.round(sc.start * fps);
        const next = tl.scenes[i + 1];
        const end = next ? Math.round(next.start * fps) : durationInFrames;
        return (
          <Sequence key={`v${i}`} from={from} durationInFrames={Math.max(1, end - from)}>
            <Scene sc={sc} dur={Math.max(1, end - from)} data={tl.data} />
          </Sequence>
        );
      })}

      <Subtitles chunks={chunks} />

      <Sequence from={toastFrom} durationInFrames={Math.round(2.4 * fps)} layout="none">
        <ToastBadge />
      </Sequence>

      <AbsoluteFill style={{alignItems: 'center', paddingTop: 90, pointerEvents: 'none'}}>
        <div
          style={{
            fontFamily, fontSize: 50, color: '#1a0d3a', background: 'linear-gradient(180deg,#ffe14d,#ffb800)', padding: '6px 38px',
            borderRadius: 18, letterSpacing: 3, border: '7px solid #1a0d3a', boxShadow: '0 8px 0 rgba(0,0,0,0.4)', transform: 'rotate(-2deg)',
          }}
        >
          BRAWL STARS GÜNDEM
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 60}}>
        <div style={{fontFamily: 'sans-serif', fontSize: 28, color: 'rgba(255,255,255,0.65)'}}>
          Resmi değildir • Supercell tarafından onaylanmamıştır
        </div>
      </AbsoluteFill>

      {tl.scenes.map((sc, i) => {
        const from = Math.round(sc.start * fps);
        return (
          <Sequence key={`a${i}`} from={from}>
            {sc.audio ? <Audio src={staticFile(sc.audio)} volume={1} /> : null}
            <Audio src={staticFile('sfx/whoosh.wav')} volume={0.2} />
            {makeBeats(sc, fps, Math.max(1, Math.round((tl.scenes[i + 1] ? tl.scenes[i + 1].start * fps : durationInFrames) - from))).slice(1).map((b, k) => (
              <Sequence key={`b${k}`} from={b.from}><Audio src={staticFile('sfx/tick.wav')} volume={0.25} /></Sequence>
            ))}
            {impactVisuals.includes(sc.visual) ? (
              <Sequence from={5}>
                <Audio src={staticFile('sfx/impact.wav')} volume={0.3} />
              </Sequence>
            ) : null}
            {sc.visual === 'ranking_list' ? (
              <>
                <Sequence from={4}><Audio src={staticFile('sfx/tick.wav')} volume={0.2} /></Sequence>
                <Sequence from={10}><Audio src={staticFile('sfx/tick.wav')} volume={0.2} /></Sequence>
                <Sequence from={16}><Audio src={staticFile('sfx/tick.wav')} volume={0.2} /></Sequence>
              </>
            ) : null}
          </Sequence>
        );
      })}

      <Audio
        src={staticFile('music/bgm_long.mp3')}
        loop
        volume={(f) => 0.6 * interpolate(f, [durationInFrames - 20, durationInFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}
      />
    </AbsoluteFill>
  );
};
