import {brawlGet} from '../lib/brawl.mjs';
import {buildPlayerRecordFacts, spokenName, titleCase} from '../lib/facts.mjs';
import {buildBrawlerLeaderFacts, buildTop3RaceFacts} from './builders.mjs';

export const TYPES = ['player_record', 'brawler_leader', 'top3_race'];

async function playerRecord() {
  const ranking = await brawlGet('/rankings/global/players?limit=3');
  const top = ranking.items?.[0];
  if (!top) throw new Error('Siralama bos dondu');
  const profile = await brawlGet(`/players/${encodeURIComponent(top.tag)}`);
  const brawlers = await brawlGet('/brawlers');
  const {facts} = buildPlayerRecordFacts({ranking, profile, brawlers});
  const best = [...(profile.brawlers ?? [])].sort((a, b) => b.trophies - a.trophies)[0];
  return {
    facts,
    data: {
      players: ranking.items.slice(0, 3).map((p, i) => ({rank: i + 1, name: spokenName(p.name), trophies: p.trophies, iconId: p.icon?.id})),
      bestBrawler: best ? {name: titleCase(best.name), trophies: best.trophies, id: best.id} : null,
    },
    angle: 'Dünya 1.si oyuncunun rekor kupası, rakibine farkı ve en güçlü karakteri.',
  };
}

async function brawlerLeader() {
  const brawlers = await brawlGet('/brawlers');
  const list = [...(brawlers.items ?? [])].sort(() => Math.random() - 0.5);
  for (const brawler of list.slice(0, 8)) {
    try {
      const ranking = await brawlGet(`/rankings/global/brawlers/${brawler.id}?limit=3`);
      if ((ranking.items ?? []).length >= 3) return buildBrawlerLeaderFacts({brawler, ranking});
    } catch (e) {
      console.log(`Karakter ${brawler.name} atlandi:`, e.message);
    }
  }
  throw new Error('Hicbir karakter icin siralama alinamadi');
}

async function top3Race() {
  const ranking = await brawlGet('/rankings/global/players?limit=3');
  return buildTop3RaceFacts({ranking});
}

export async function collect(requested) {
  let type = requested && requested !== 'auto' ? requested : TYPES[Math.floor(Math.random() * TYPES.length)];
  if (!TYPES.includes(type)) throw new Error(`Bilinmeyen icerik turu: ${type}`);
  const fn = {player_record: playerRecord, brawler_leader: brawlerLeader, top3_race: top3Race}[type];
  const out = await fn();
  return {type, ...out};
}
