import React from 'react';
import {CalculateMetadataFunction, Composition} from 'remotion';
import {Hello} from './Hello';
import {Short} from './Short';
import {sampleTimeline} from './sample';
import type {Timeline} from './types';

export const FPS = 30;

const calcShort: CalculateMetadataFunction<Timeline> = ({props}) => ({
  durationInFrames: Math.max(30, Math.ceil((props.total_duration + 0.6) * FPS)),
});

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Hello" component={Hello} durationInFrames={FPS * 5} fps={FPS} width={1080} height={1920} />
      <Composition
        id="Short"
        component={Short}
        durationInFrames={FPS * 20}
        fps={FPS}
        width={1080}
        height={1920}
        defaultProps={sampleTimeline}
        calculateMetadata={calcShort}
      />
    </>
  );
};
