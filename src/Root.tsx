import React from 'react';
import {Composition} from 'remotion';
import {Hello} from './Hello';

export const FPS = 30;

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Hello"
        component={Hello}
        durationInFrames={FPS * 5}
        fps={FPS}
        width={1080}
        height={1920}
      />
    </>
  );
};
