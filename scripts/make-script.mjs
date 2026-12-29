// Gercek veriden dogrulanmis Turkce Shorts senaryosu uretir -> out/script.json
import {mkdir, writeFile, readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {balanceCheck} from './content/news.mjs';
import {collect} from './content/index.mjs';
import {pickModels, generateJson} from './lib/gemini.mjs';
import {validateScript, validateCommentary, repairVisuals} from './lib/validate.mjs';

function buildPrompt(facts, angle, previousErrors) {
  const factLines = facts.map((f) => `${f.id}: ${f.text}`).join('\n');
  return `Sen, Brawl Stars hakkında hızlı tempolu, profesyonel YouTube Shorts videoları yazan bir Türk içerik üreticisisin.
Görev: Aşağıdaki DOĞRULANMIŞ GERÇEKLER listesinden yaklaşık 20 saniyelik (ÇOK KISA ve vurucu) bir Shorts senaryosu yaz.
Videonun açısı: ${angle}

DOĞRULANMIŞ GERÇEKLER (tek bilgi kaynağın bu liste):
${factLines}

KURALLAR:
- HOOK (kanca): videonun en başında söylenecek, en fazla 12 kelimelik, merak uyandıran TEK cümle. En çarpıcı gerçeğe dayansın (örn. 'Bu adam Shelly ile 5000 kupa kastı!' gibi, ama yalnızca gerçeklerde varsa). on_screen_text en fazla 4 kelime. Videonun sonuna otomatik olarak 'abone ol' cümlesi eklenecek; sen yazma. scenes bölümü hook'u tekrar ETMESİN, konuyu açıp anlatsın.
- Gerçekler listesindeki HER bilgiyi söylemek zorunda değilsin: videonun ana konusuna hizmet etmeyen ayrıntıları (yan bilgiler, teknik detaylar) atla, yalnızca ana konuyu net anlat.
- Sadece yukarıdaki gerçekleri kullan. Listede olmayan hiçbir bilgi, sayı, isim veya tahmin ekleme. Yorum yalnızca aşağıdaki commentary alanında olabilir.
- COMMENTARY (benim yorumum): 8-16 kelimelik, 'Bence' ya da 'Bana göre' ile başlayan TEK cümle. Verilen gerçeklerin oyuncular için ne anlama geldiğini, sana göre neden önemli olduğunu söyle (örn. 'Bence bu değişiklik ...'). Kesin hüküm verme, rakam kullanma, listede olmayan isim ya da bilgi ekleme, gelecek hakkında kesin tahmin yapma. fact_ids'e yorumladığın gerçeklerin id'lerini yaz.
- Sayıları rakamla yaz ve gerçekte geçtiği biçimde kullan (örn. 339.112 veya 339 bin). Başka sayı uydurma, hesaplama yapma.
- İlk cümle 2 saniye içinde izleyiciyi yakalayan çarpıcı bir giriş olsun.
- Kısa, enerjik, konuşma diliyle Türkçe cümleler. Sahne sayısı 3 ile 4 arası (hook hariç). Sahneler arası geçişte konuyu değiştirirken yeni sahneyi doğal bir bağlaçla başlat. Son sahne izleyiciye yorum sorusu sorsun.
- scenes anlatımının toplamı 20-30 kelime olsun (hook ve commentary hariç). Ses yavaş ve anlaşılır okunacak, sesli okununca 10-15 saniye sürmeli; sayılar sesli okunurken çok uzun sürer, bu yüzden en fazla 6 farklı sayı kullan ve büyük sayıları kısalt (339.102 yerine 339 bin gibi).
- on_screen_text: ekrana basılacak en fazla 4 kelimelik büyük harfli vurgu.
- visual değerleri: big_number, player_card, ranking_list, brawler_focus, comparison, zoom_punch, change_card, news_banner.
- effect değerleri: shake, glow, zoom, flash, none. Her videoda sahneler arası farklı efektler kullan.
- Ekranda gösterilen görsel anlatımla ÇELİŞMEMELİ. Her visual şunu gösterir:
  * player_card: sıralamadaki 1. oyuncunun kartı (sadece 1. oyuncuyu anlatırken kullan)
  * comparison: yalnızca 1. ve 2. oyuncunun kupasını ve aralarındaki farkı gösterir (başka bir fark söyleyeceksen bu visual'ı kullanma)
  * ranking_list: ilk 3 oyuncunun listesi
  * brawler_focus: öne çıkan karakter (varsa) ve kupası
  * big_number: on_screen_text içindeki sayı büyük gösterilir
  * zoom_punch: sadece on_screen_text büyük vurgulanır
  * change_card: bir savaşçının resmi notlardaki eski→yeni değerini gösterir (fact_ids içinde o değişikliğin gerçeği olmalı; her change_card FARKLI savaşçı)
  * news_banner: 'YENİ' damgalı haber başlığı (giriş sahnesi için)
- Her sahnede FARKLI bir visual kullan (yalnızca change_card birden fazla sahnede olabilir) ve art arda aynı effect kullanma.
- Her sahnede kullandığın gerçeklerin id'lerini fact_ids listesine yaz.
- BAŞLIK (title): en fazla 60 karakter, iki parça: (1) videonun konusunu söyleyen kısa ifade, (2) izleyiciye videonun konusuna uyan kişisel bir SORU. Örnek: 'Kayıt puanı sistemi! Senin kayıt puanın kaç?', 'Mandy dünya 1.si! Senin Mandy kupan kaç?', 'Şöhret seviyeleri! Senin şöhretin kaç?'. Soru her zaman konuya entegre olsun, 'Peki sen ne düşünüyorsun' gibi genel soru yazma. Başlık ARAMAYA uygun olsun: oyuncuların YouTube'da yazacağı anahtar kelimeyle (ör. 'bedava', 'nasıl alınır', 'yeni karakter', 'ödül', 'güncelleme', karakter adı) BAŞLASIN, merak boşluğu bırakma. Başlıkta videonun ana karakterinin veya oyuncusunun ADI mutlaka geçsin (gerçeklerdeki yazımıyla). Başlıkta #hashtag yazma (sistem ekler), listede olmayan sayı kullanma.
- Supercell tarafından onaylanmış veya resmi bir içerikmiş gibi konuşma.

SADECE şu JSON biçiminde yanıt ver:
{"title": "kısa video başlığı", "hook": {"narration": "...", "on_screen_text": "...", "fact_ids": ["f1"]}, "commentary": {"narration": "Bence ...", "fact_ids": ["f1"]}, "scenes": [{"narration": "...", "on_screen_text": "...", "visual": "...", "effect": "...", "fact_ids": ["f1"]}]}
${previousErrors?.length ? `\nÖNCEKİ DENEMEDEKİ HATALAR, bunları düzelt:\n- ${previousErrors.join('\n- ')}\n` : ''}`;
}

const models = await pickModels();
let model = models[0];
console.log('Modeller (sirayla):', models.join(', '));
// Yeniden deneme turlarinda ayni icerik kullanilir (Gemini kotasini bosa harcamamak icin).
let content;
const cachePath = 'out/content_cache.json';
if (existsSync('out/tts_feedback.json') && existsSync(cachePath)) {
  content = JSON.parse(await readFile(cachePath, 'utf-8'));
  if (content.type === 'balance_changes') content.check = balanceCheck;
  console.log('Onceki turun icerigi yeniden kullaniliyor.');
} else {
  content = await collect(process.env.CONTENT_TYPE, models);
  await mkdir('out', {recursive: true});
  await writeFile(cachePath, JSON.stringify(content));
}
const {facts, data, angle} = content;
const titleNames = (content.titleNames ?? [data?.bestBrawler?.name, ...(content.type === 'club_top' ? [] : (data?.players ?? []).slice(0, 1).map((p) => p.name))]).filter(Boolean);
console.log('Icerik turu:', content.type);
if (content.source) console.log('Kaynak:', content.source.title, content.source.url);
console.log('Gercekler:\n' + facts.map((f) => `  ${f.id}: ${f.text}`).join('\n'));

let script = null;
let errors = [];
try {
  const fb = JSON.parse(await readFile('out/tts_feedback.json', 'utf-8'));
  errors = [fb.message];
  console.log('Seslendirme geri bildirimi:', fb.message);
} catch {}
for (let attempt = 1; attempt <= 3; attempt++) {
  const res = await generateJson(models, buildPrompt(facts, angle, errors));
  const candidate = res.json;
  model = res.model;
  // Bu icerik turunde gosterilemeyen gorselleri guvenli sablona cevir (hata verme).
  const newsType = ['balance_changes', 'news_post', 'fresh_news', 'shorts_idea'].includes(content.type);
  const noPlayers = !(data?.players?.length);
  for (const sc of candidate.scenes ?? []) {
    if (sc.visual === 'news_banner' && !newsType) sc.visual = 'zoom_punch';
    if (sc.visual === 'change_card' && content.type !== 'balance_changes') sc.visual = 'zoom_punch';
    if (content.type === 'club_top' && ['player_card', 'comparison'].includes(sc.visual)) sc.visual = 'zoom_punch';
    if (noPlayers && ['player_card', 'ranking_list', 'comparison'].includes(sc.visual)) sc.visual = 'zoom_punch';
    if (!data?.bestBrawler && sc.visual === 'brawler_focus') sc.visual = 'zoom_punch';
    if (typeof sc.on_screen_text === 'string') sc.on_screen_text = sc.on_screen_text.split(/\s+/).slice(0, 4).join(' ');
  }
  errors = validateScript(candidate, facts);
  if (!errors.length) errors.push(...validateCommentary(candidate.commentary, facts));
  if (!errors.length) {
    const isNews = ['balance_changes', 'news_post', 'fresh_news', 'shorts_idea'].includes(content.type);
    for (const sc of candidate.scenes) {
      if (sc.visual === 'change_card' && content.type !== 'balance_changes') errors.push('change_card yalnizca dengeleme haberlerinde kullanilabilir');
      if (sc.visual === 'news_banner' && !isNews) errors.push('news_banner yalnizca haber turlerinde kullanilabilir');
    }
  }
  if (!errors.length && titleNames.length) {
    const t = String(candidate.title ?? '').toLocaleLowerCase('tr');
    if (!titleNames.some((n) => t.includes(String(n).toLocaleLowerCase('tr').split(' ')[0]))) errors.push(`title icinde su isimlerden biri gecmeli: ${titleNames.join(', ')}`);
  }
  if (!errors.length && content.check) errors.push(...content.check(candidate, facts));
  console.log(`\nDeneme ${attempt}: ${errors.length ? 'GECERSIZ' : 'GECERLI'}`);
  if (errors.length) console.log('  - ' + errors.join('\n  - '));
  else {
    script = candidate;
    break;
  }
}
if (!script) {
  console.error('\nSONUC: Gecerli senaryo uretilemedi.');
  process.exit(1);
}

for (const sc of script.scenes) {
  const imgFact = facts.find((x) => (sc.fact_ids ?? []).includes(x.id) && x.image);
  if (imgFact) { sc.image = imgFact.image; if (imgFact.caption) sc.caption = imgFact.caption; if (imgFact.icon) sc.icon = imgFact.icon; }
  const f = facts.find((x) => (sc.fact_ids ?? []).includes(x.id) && x.change);
  if (f) {
    sc.change = f.change;
    sc.brawler = f.change.brawler;
  } else {
    const named = Object.keys(data?.brawlerIds ?? {}).find((n) => new RegExp(n, 'i').test(sc.narration + ' ' + sc.on_screen_text));
    if (named) sc.brawler = named;
  }
}

repairVisuals(script.scenes, {news: ['balance_changes', 'news_post', 'fresh_news', 'shorts_idea'].includes(content.type)});

// Kendi yorumum: son sahne (yorum sorusu) oncesine eklenir.
script.scenes.splice(script.scenes.length - 1, 0, {
  narration: script.commentary.narration,
  on_screen_text: 'BENCE',
  visual: 'zoom_punch',
  effect: 'glow',
  fact_ids: script.commentary.fact_ids,
  commentary: true,
});

// Acilis: merak uyandiran kanca (hook), hemen ardindan asil icerik; abone ol cagrisi en sonda.
const hookText = `${script.hook.narration} ${script.hook.on_screen_text}`;
const hookBrawler = Object.keys(data?.brawlerIds ?? {}).find((n) => new RegExp(n, 'i').test(hookText));
script.scenes.unshift(
  {
    narration: script.hook.narration,
    on_screen_text: script.hook.on_screen_text,
    visual: 'zoom_punch',
    effect: 'shake',
    fact_ids: script.hook.fact_ids,
    ...(hookBrawler ? {brawler: hookBrawler} : {}),
  },
);

// Izleyici tutma verisi: 'abone ol' sahnesi basta olunca %30 izleyici kaciyordu -> en sona alindi
// Hesap inceleme: butun sahneler ekran goruntusu uzerinden (konuya gore yakinlasma, puan sahneleri tam gorunum)
if (content.type === 'account_review') {
  const shots = facts.filter((f) => String(f.image ?? '').startsWith('shot:'));
  if (shots.length) {
    const [file, , , , , ar] = shots[0].image.slice(5).split('|');
    const full = `shot:${file}|0|0|1|1|${ar}`;
    let k = 0;
    for (const sc of script.scenes) {
      if (sc.image) continue;
      if (/puan/i.test(sc.narration)) { sc.image = full; sc.caption = 'PUAN'; continue; }
      const f = shots[k++ % shots.length];
      sc.image = f.image;
      if (f.caption) sc.caption = f.caption;
    }
  }
}

script.scenes.push({
  narration: content.endCta ?? 'Abone ol, yeni videoda görüşürüz!',
  on_screen_text: 'ABONE OL',
  visual: 'subscribe_cta',
  effect: 'zoom',
  fact_ids: [],
});

await mkdir('out', {recursive: true});
await writeFile(
  'out/script.json',
  JSON.stringify({content_type: content.type, content_keys: content.usedKeys ?? [], source: content.source ?? null, language: 'tr', model, generated_at: new Date().toISOString(), facts, data, script}, null, 2),
);
console.log('\n=== SENARYO ===');
console.log('Baslik:', script.title);
script.scenes.forEach((s, i) => {
  console.log(`\n[${i + 1}] ${s.narration}`);
  console.log(`    ekran: ${s.on_screen_text} | gorsel: ${s.visual} | efekt: ${s.effect} | kaynak: ${s.fact_ids.join(',')}`);
});
console.log('\nSONUC: Senaryo uretildi ve dogrulandi.');
