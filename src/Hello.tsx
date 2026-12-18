import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';

// Arac zinciri testi: 1080x1920 dikey, zoom + glow + shake efektlerini dener.
export const Hello: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  // Yavas zoom
  const zoom = interpolate(frame, [0, durationInFrames], [1, 1.15]);

  // Yazi icin yay animasyonu (ice dogru patlama)
  const pop = spring({frame: frame - 10, fps, config: {damping: 8, stiffness: 120}});

  // Shake: 60. karede kisa bir sarsinti
  const shakeStrength = interpolate(frame, [60, 66, 80], [0, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const shakeX = Math.sin(frame * 3.1) * 22 * shakeStrength;
  const shakeY = Math.cos(frame * 2.7) * 22 * shakeStrength;

  // Parilti nabzi
  const glow = 30 + Math.sin(frame / 4) * 18;

  const hue = interpolate(frame, [0, durationInFrames], [260, 320]);

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 40%, hsl(${hue},80%,35%), hsl(${hue - 40},70%,8%))`,
        justifyContent: 'center',
        alignItems: 'center',
        transform: `scale(${zoom}) translate(${shakeX}px, ${shakeY}px)`,
      }}
    >
      <div
        style={{
          fontFamily: 'Arial Black, Arial, sans-serif',
          fontSize: 150,
          fontWeight: 900,
          color: '#ffe14d',
          textAlign: 'center',
          lineHeight: 1.1,
          transform: `scale(${pop})`,
          textShadow: `0 0 ${glow}px #ffb300, 0 8px 0 #7a4a00`,
          padding: 40,
        }}
      >
        TEST
        <br />
        BAŞARILI
      </div>
    </AbsoluteFill>
  );
};
