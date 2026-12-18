import type {Timeline} from './types';

// Studio onizlemesi icin ornek veri (gercek videoda --props ile timeline.json gelir)
export const sampleTimeline: Timeline = {
  voice: 'tr-TR-AhmetNeural',
  rate: '+18%',
  total_duration: 8,
  title: 'Ornek',
  data: {
    players: [
      {rank: 1, name: 'Ties', trophies: 339102},
      {rank: 2, name: 'Mikee', trophies: 335416},
      {rank: 3, name: 'RedeX', trophies: 331995},
    ],
    bestBrawler: {name: 'Shade', trophies: 12411},
  },
  scenes: [
    {
      index: 0, start: 0, duration: 4, audio: '', narration: 'Dünyanın zirvesinde Ties var', on_screen_text: '339 BİN KUPA',
      visual: 'big_number', effect: 'shake', fact_ids: ['f1'],
      words: [{text: 'Dünyanın', start: 0.1, end: 0.6}, {text: 'zirvesinde', start: 0.6, end: 1.2}, {text: 'Ties', start: 1.2, end: 1.6}, {text: 'var', start: 1.6, end: 2.0}],
    },
    {
      index: 1, start: 4.1, duration: 3.9, audio: '', narration: 'İkinci sırada Mikee', on_screen_text: 'FARK 3.686',
      visual: 'comparison', effect: 'zoom', fact_ids: ['f4'],
      words: [{text: 'İkinci', start: 4.2, end: 4.6}, {text: 'sırada', start: 4.6, end: 5.0}, {text: 'Mikee', start: 5.0, end: 5.5}],
    },
  ],
};
