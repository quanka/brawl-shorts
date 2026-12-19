export type Word = {text: string; start: number; end: number};

export type Visual = 'big_number' | 'player_card' | 'ranking_list' | 'brawler_focus' | 'comparison' | 'zoom_punch';
export type Effect = 'shake' | 'glow' | 'zoom' | 'flash' | 'none';

export type SceneData = {
  index: number;
  start: number;
  duration: number;
  audio: string;
  narration: string;
  on_screen_text: string;
  visual: Visual;
  effect: Effect;
  fact_ids: string[];
  words: Word[];
};

export type ShortData = {
  players?: {rank: number; name: string; trophies: number; iconId?: number; image?: string}[];
  bestBrawler?: {name: string; trophies: number; id?: number; image?: string} | null;
};

export type Timeline = {
  voice: string;
  rate: string;
  total_duration: number;
  title: string;
  data: ShortData;
  scenes: SceneData[];
};
