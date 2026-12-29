import {brawlGet} from '../lib/brawl.mjs';
import {buildPlayerRecordFacts, spokenName, titleCase} from '../lib/facts.mjs';
import {buildBrawlerLeaderFacts, buildTop3RaceFacts} from './builders.mjs';
import {usedSet, isoWeek} from '../lib/used.mjs';
import {collectShortsIdea} from './ideas.mjs';
import {collectCountryTop, collectClubTop, collectBrawlerPrestige, collectBrawlerIntro, collectPlayerTopBrawlers, collectTrVsWorld, collectRankLadder, collectEventRotation, collectFameLevels, collectRecordLevels, collectAccountReview} from './extra.mjs';
import {readFileSync, existsSync} from 'node:fs';
import {collectBalance, collectNews, collectFresh, collectTrendBrawler} from './news.mjs';

export const TYPES = ['custom', 'account_review', 'brawler_intro', 'record_levels', 'fame_levels', 'country_top', 'club_top', 'brawler_prestige', 'player_top_brawlers', 'tr_vs_world', 'rank_ladder', 'event_rotation', 'shorts_idea', 'fresh_news', 'trend_brawler', 'balance_changes', 'news_post', 'brawler_leader', 'top3_race', 'player_record'];
// Otomatik donusum: her calistirmada siradaki tur (GitHub run numarasina gore), olmazsa digerlerine gec.
const ROTATION = ['shorts_idea', 'brawler_intro', 'brawler_prestige', 'fame_levels', 'record_levels', 'fresh_news', 'tr_vs_world', 'country_top', 'player_top_brawlers', 'rank_ladder', 'event_rotation', 'trend_brawler', 'club_top', 'brawler_leader', 'player_record', 'balance_changes', 'top3_race', 'news_post']; // cesitlilik: son yuklenen turler sona atilir

function recentTypes(n = 4) {
  try {
    const f = 'data/yuklenenler.json';
    return existsSync(f) ? JSON.parse(readFileSync(f, 'utf-8')).slice(-n).map((x) => x.type) : [];
  } catch {
    return [];
  }
}

async function playerRecord() {
  const ranking = await brawlGet('/rankings/global/players?limit=3');
  const top = ranking.items?.[0];
  if (!top) throw new Error('Siralama bos dondu');
  const key = `player:${top.tag}:${isoWeek()}`;
  if (usedSet().has(key)) throw new Error('Bu hafta bu oyuncu zaten anlatildi');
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
    usedKeys: [key],
  };
}

async function brawlerLeader() {
  const brawlers = await brawlGet('/brawlers');
  const list = [...(brawlers.items ?? [])].sort(() => Math.random() - 0.5);
  const used = usedSet();
  for (const brawler of list.filter((b) => !used.has(`leader:${b.id}:${isoWeek()}`)).slice(0, 8)) {
    try {
      const ranking = await brawlGet(`/rankings/global/brawlers/${brawler.id}?limit=3`);
      if ((ranking.items ?? []).length >= 3) return {...buildBrawlerLeaderFacts({brawler, ranking}), usedKeys: [`leader:${brawler.id}:${isoWeek()}`]};
    } catch (e) {
      console.log(`Karakter ${brawler.name} atlandi:`, e.message);
    }
  }
  throw new Error('Hicbir karakter icin siralama alinamadi');
}

async function top3Race() {
  const ranking = await brawlGet('/rankings/global/players?limit=3');
  const key = `top3:${ranking.items?.[0]?.tag}:${isoWeek()}`;
  if (usedSet().has(key)) throw new Error('Bu hafta bu ilk uc zaten anlatildi');
  return {...buildTop3RaceFacts({ranking}), usedKeys: [key]};
}

export async function collect(requested, models) {
  const auto = !requested || requested === 'auto';
  const start = Number(process.env.RUN_NUMBER || 0) % ROTATION.length;
  const rot = [...ROTATION.slice(start), ...ROTATION.slice(0, start)];
  const recent = recentTypes();
  const types = auto ? [...rot.filter((t) => !recent.includes(t)), ...rot.filter((t) => recent.includes(t))] : [requested];
  let lastErr;
  for (const type of types) {
    if (!TYPES.includes(type)) throw new Error(`Bilinmeyen icerik turu: ${type}`);
    try {
      const fn = {
        custom: async () => {
          const o = JSON.parse(readFileSync('data/ozel-konu.json', 'utf-8'));
          const key = `custom:${o.key}`;
          if (usedSet().has(key)) throw new Error('Bu ozel konu zaten yayinlandi');
          return {facts: o.facts.map((f, i) => ({id: `f${i + 1}`, text: f.text, numbers: f.numbers ?? []})), data: {players: [], bestBrawler: null}, titleNames: o.titleNames ?? [], angle: o.angle, source: o.source, usedKeys: [key]};
        },
        account_review: collectAccountReview,
        player_record: playerRecord, brawler_leader: brawlerLeader, top3_race: top3Race,
        fame_levels: collectFameLevels, record_levels: collectRecordLevels, country_top: collectCountryTop, club_top: collectClubTop, brawler_prestige: collectBrawlerPrestige, brawler_intro: collectBrawlerIntro, player_top_brawlers: collectPlayerTopBrawlers, tr_vs_world: collectTrVsWorld, rank_ladder: collectRankLadder, event_rotation: collectEventRotation,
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
