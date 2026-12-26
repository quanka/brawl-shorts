export type Word = {text: string; start: number; end: number};

export type Visual = 'big_number' | 'player_card' | 'ranking_list' | 'brawler_focus' | 'comparison' | 'zoom_punch' | 'change_card' | 'news_banner' | 'subscribe_cta';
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
  pauses?: number[]; // sahne sesindeki konusma arasi duraklamalar (sahne basindan sn)
  brawler?: string;
  caption?: string;
  icon?: string;
  image?: string; // public/ altindaki odul gorseli (sohret karti/ikon/pin)
  change?: {brawler: string; label: string; from: string | null; to: string | null; value: string | null; direction: 'up' | 'down'; section: 'buff' | 'nerf' | 'change' | null};
};

export type ShortData = {
  players?: {rank: number; name: string; trophies: number; iconId?: number; image?: string; badge?: boolean; badgeId?: number}[];
  icon?: string; // public/ altindaki simge (ornek: icons/credits.png), buyuk sayi sahnesinde gosterilir
  brawlerImages?: Record<string, string>;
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
