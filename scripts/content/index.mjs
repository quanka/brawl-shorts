import {brawlGet} from '../lib/brawl.mjs';
import {buildPlayerRecordFacts, spokenName, titleCase} from '../lib/facts.mjs';
import {buildBrawlerLeaderFacts, buildTop3RaceFacts} from './builders.mjs';
import {collectShortsIdea} from './ideas.mjs';
import {collectBalance, collectNews, collectFresh, collectTrendBrawler} from './news.mjs';

export const TYPES = ['shorts_idea', 'fresh_news', 'trend_brawler', 'balance_changes', 'news_post', 'brawler_leader', 'top3_race', 'player_record'];
// Otomatik secimde agirlik: haber turleri daha sik (Cedere tarzi).
const AUTO_ORDER = ['shorts_idea', 'trend_brawler', 'balance_changes', 'news_post']; // once en guncel haber, olmazsa resmi notlar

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

export async function collect(requested, models) {
  const auto = !requested || requested === 'auto';
  const types = auto ? [...AUTO_ORDER, 'brawler_leader'] : [requested];
  let lastErr;
  for (const type of types) {
    if (!TYPES.includes(type)) throw new Error(`Bilinmeyen icerik turu: ${type}`);
    try {
      const fn = {
        player_record: playerRecord, brawler_leader: brawlerLeader, top3_race: top3Race,
        balance_changes: () => collectBalance(models), fresh_news: () => collectFresh(models), shorts_idea: () => collectShortsIdea(models), trend_brawler: () => collectTrendBrawler(models, buildBrawlerLeaderFacts), news_post: () => collectNews(models),
      }[type];
      return {type, ...(await fn())};
    } catch (e) {
      lastErr = e;
      console.log(`Tur '${type}' kullanilamadi: ${e.message}`);
      if (!auto) throw e;
    }
  }
  throw lastErr;
}
