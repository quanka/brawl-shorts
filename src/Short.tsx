import React from 'react';
import {AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background, SceneContent, fontFamily, useCamera} from './Scenes';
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
  for (const c of chunks) if (c.start - 0.04 <= t) active = c;
  if (!active || t > active.end + 0.5) return null;
  const idx = active.words.reduce((acc, w, i) => (w.start <= t ? i : acc), 0);
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 330}}>
      <div style={{display: 'flex', gap: 22, flexWrap: 'wrap', justifyContent: 'center', padding: '0 60px'}}>
        {active.words.map((w, i) => (
          <span
            key={`${w.start}-${i}`}
            style={{
              fontFamily, fontSize: 104, lineHeight: 1.05, color: i === idx ? '#ffe14d' : '#ffffff',
              WebkitTextStroke: '14px #1a0d3a', paintOrder: 'stroke fill',
              transform: `scale(${i === idx ? 1.14 : 1})`, textShadow: '0 8px 0 rgba(0,0,0,0.4)',
            }}
          >
            {w.text.toLocaleUpperCase('tr-TR')}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

// ---------- Sahne ----------
const Scene: React.FC<{sc: SceneData; dur: number; data: Timeline['data']}> = ({sc, dur, data}) => {
  const cam = useCamera(sc.effect, dur);
  const hue = HUES[sc.index % HUES.length];
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{transform: cam.transform}}>
        <Background hue={hue} />
        <SceneContent sc={sc} data={data} glow={cam.glow} hue={hue} />
      </AbsoluteFill>
      {cam.flash > 0 ? <AbsoluteFill style={{background: '#fff', opacity: cam.flash}} /> : null}
    </AbsoluteFill>
  );
};

// ---------- Ana kompozisyon ----------
export const Short: React.FC<Timeline> = (tl) => {
  const {fps, durationInFrames} = useVideoConfig();
  const chunks = React.useMemo(() => chunkWords(tl.scenes.flatMap((s) => s.words)), [tl.scenes]);
  const impactVisuals = ['big_number', 'zoom_punch', 'comparison', 'change_card', 'news_banner'];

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

      <AbsoluteFill style={{alignItems: 'center', paddingTop: 90, pointerEvents: 'none'}}>
        <div
          style={{
            fontFamily, fontSize: 52, color: '#fff', background: 'rgba(0,0,0,0.45)', padding: '8px 36px',
            borderRadius: 40, letterSpacing: 4, border: '4px solid rgba(255,255,255,0.35)',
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
            <Audio src={staticFile('sfx/whoosh.wav')} volume={0.55} />
            {impactVisuals.includes(sc.visual) ? (
              <Sequence from={5}>
                <Audio src={staticFile('sfx/impact.wav')} volume={0.7} />
              </Sequence>
            ) : null}
            {sc.visual === 'ranking_list' ? (
              <>
                <Sequence from={4}><Audio src={staticFile('sfx/tick.wav')} volume={0.6} /></Sequence>
                <Sequence from={10}><Audio src={staticFile('sfx/tick.wav')} volume={0.6} /></Sequence>
                <Sequence from={16}><Audio src={staticFile('sfx/tick.wav')} volume={0.6} /></Sequence>
              </>
            ) : null}
          </Sequence>
        );
      })}

      <Audio
        src={staticFile('music/bgm.wav')}
        loop
        volume={(f) => 0.16 * interpolate(f, [durationInFrames - 20, durationInFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}
      />
    </AbsoluteFill>
  );
};
