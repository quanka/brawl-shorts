// Video bittikten sonra: YouTube basligi/aciklamasi hazirla ve Actions ozet sayfasina yaz.
import {readFile, writeFile, appendFile} from 'node:fs/promises';

const sc = JSON.parse(await readFile('out/script.json', 'utf-8'));
const TYPE_TR = {
  balance_changes: 'Dengeleme değişiklikleri haberi',
  news_post: 'Resmi duyuru haberi',
  shorts_idea: 'YouTube Shorts gündem fikri',
  fresh_news: 'Güncel haber (web aramasıyla bulundu)',
  trend_brawler: 'Gündemdeki savaşçı',
  brawler_intro: 'Karakter tanıtımı',
  brawler_leader: 'Karakter lideri',
  top3_race: 'İlk 3 yarışı',
  fame_levels: 'Şöhret seviyeleri',
  record_levels: 'Kayıt seviyeleri',
  country_top: 'Ülke sıralaması',
  club_top: 'Kulüp sıralaması',
  brawler_prestige: 'Karakter prestij',
  player_top_brawlers: 'En güçlü karakterler',
  tr_vs_world: 'Türkiye - dünya',
  rank_ladder: 'Kupa merdiveni',
  event_rotation: 'Etkinlik dönüşü',
  player_record: 'Oyuncu rekoru',
};
const TAGS = ' #brawlstars #brawlstarsturkiye #Shorts';
const title = `${String(sc.script.title).replace(/#\S+/g, '').trim().slice(0, 100 - TAGS.length)}${TAGS}`;
const lines = [
  sc.script.scenes.map((s) => s.narration).join(' '),
  '',
  sc.content_type === 'shorts_idea' ? `Not: Bu video resmi bir haber değil, topluluğun YouTube Shorts'ta konuştuğu bir gündem konusudur. ${sc.source.title}` : sc.source ? `Kaynak: ${sc.source.title} - ${sc.source.url}` : 'Kaynak: Resmi Brawl Stars API',
  '',
  'Bu kanal resmi değildir. Supercell tarafından onaylanmamıştır veya desteklenmemiştir. Brawl Stars, Supercell\'in ticari markasıdır. This material is unofficial and is not endorsed by Supercell. For more information see Supercell\'s Fan Content Policy: www.supercell.com/fan-content-policy',
  '',
  '#BrawlStars #BrawlStarsTürkiye #Shorts #BrawlStarsHaber',
];
const info = `BAŞLIK:\n${title}\n\nAÇIKLAMA:\n${lines.join('\n')}\n`;
await writeFile('out/yayin_bilgisi.txt', info);
await writeFile('out/yayin.json', JSON.stringify({title, description: lines.join('\n'), tags: ['brawl stars', 'brawlstars', 'brawl stars türkçe', 'brawl stars haber', 'shorts']}, null, 1));

const md = [
  '# Video hazır',
  '',
  `**İçerik türü:** ${TYPE_TR[sc.content_type] ?? sc.content_type}`,
  `**Başlık:** ${title}`,
  sc.source ? `**Kaynak:** [${sc.source.title}](${sc.source.url})` : '',
  '',
  '## Videoyu nasıl indirirsin',
  '1. Bu sayfanın **en altına** in, "Artifacts" bölümünü bul.',
  '2. **short-video** yazana dokun, indir (zip içinden short.mp4 çıkar).',
  '3. Başlık ve açıklama için aynı bölümdeki **uretim-ciktilari** → yayin_bilgisi.txt dosyasına bak.',
  '',
  '## Açıklama metni (YouTube için hazır)',
  '```',
  ...lines,
  '```',
].join('\n');
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md + '\n');
console.log(info);
