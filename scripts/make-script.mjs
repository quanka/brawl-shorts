// Gercek veriden dogrulanmis Turkce Shorts senaryosu uretir -> out/script.json
import {mkdir, writeFile, readFile} from 'node:fs/promises';
import {brawlGet} from './lib/brawl.mjs';
import {buildPlayerRecordFacts, spokenName, titleCase} from './lib/facts.mjs';
import {pickModel, generateJson} from './lib/gemini.mjs';
import {validateScript} from './lib/validate.mjs';

function buildPrompt(facts, previousErrors) {
  const factLines = facts.map((f) => `${f.id}: ${f.text}`).join('\n');
  return `Sen, Brawl Stars hakkında hızlı tempolu, profesyonel YouTube Shorts videoları yazan bir Türk içerik üreticisisin.
Görev: Aşağıdaki DOĞRULANMIŞ GERÇEKLER listesinden 15-20 saniyelik bir Shorts senaryosu yaz.

DOĞRULANMIŞ GERÇEKLER (tek bilgi kaynağın bu liste):
${factLines}

KURALLAR:
- Sadece yukarıdaki gerçekleri kullan. Listede olmayan hiçbir bilgi, sayı, isim, tahmin veya yorum ekleme.
- Sayıları rakamla yaz ve gerçekte geçtiği biçimde kullan (örn. 339.112 veya 339 bin). Başka sayı uydurma, hesaplama yapma.
- İlk cümle 2 saniye içinde izleyiciyi yakalayan çarpıcı bir giriş olsun.
- Kısa, enerjik, konuşma diliyle Türkçe cümleler. Sahne sayısı 4 ile 6 arası.
- Tüm anlatımın toplamı 26-42 kelime olsun. Sesli okununca TOPLAM 17-19 saniye sürmeli; sayılar sesli okunurken çok uzun sürer, bu yüzden en fazla 4 farklı sayı kullan ve büyük sayıları kısalt (339.102 yerine 339 bin gibi).
- on_screen_text: ekrana basılacak en fazla 4 kelimelik büyük harfli vurgu.
- visual değerleri: big_number, player_card, ranking_list, brawler_focus, comparison, zoom_punch.
- effect değerleri: shake, glow, zoom, flash, none. Her videoda sahneler arası farklı efektler kullan.
- Her sahnede kullandığın gerçeklerin id'lerini fact_ids listesine yaz.
- Supercell tarafından onaylanmış veya resmi bir içerikmiş gibi konuşma.

SADECE şu JSON biçiminde yanıt ver:
{"title": "kısa video başlığı", "scenes": [{"narration": "...", "on_screen_text": "...", "visual": "...", "effect": "...", "fact_ids": ["f1"]}]}
${previousErrors?.length ? `\nÖNCEKİ DENEMEDEKİ HATALAR, bunları düzelt:\n- ${previousErrors.join('\n- ')}\n` : ''}`;
}

const ranking = await brawlGet('/rankings/global/players?limit=3');
const top = ranking.items?.[0];
if (!top) throw new Error('Siralama bos dondu');
const profile = await brawlGet(`/players/${encodeURIComponent(top.tag)}`);
const brawlers = await brawlGet('/brawlers');
const {facts} = buildPlayerRecordFacts({ranking, profile, brawlers});
const bestB = [...(profile.brawlers ?? [])].sort((a, b) => b.trophies - a.trophies)[0];
const data = {
  players: (ranking.items ?? []).slice(0, 3).map((p, i) => ({rank: i + 1, name: spokenName(p.name), trophies: p.trophies})),
  bestBrawler: bestB ? {name: titleCase(bestB.name), trophies: bestB.trophies} : null,
};

const model = await pickModel();
console.log('Model:', model);
console.log('Gercekler:\n' + facts.map((f) => `  ${f.id}: ${f.text}`).join('\n'));

let script = null;
let errors = [];
try {
  const fb = JSON.parse(await readFile('out/tts_feedback.json', 'utf-8'));
  errors = [fb.message];
  console.log('Seslendirme geri bildirimi:', fb.message);
} catch {}
for (let attempt = 1; attempt <= 3; attempt++) {
  const candidate = await generateJson(model, buildPrompt(facts, errors));
  errors = validateScript(candidate, facts);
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

await mkdir('out', {recursive: true});
await writeFile(
  'out/script.json',
  JSON.stringify({content_type: 'player_record', language: 'tr', model, generated_at: new Date().toISOString(), facts, data, script}, null, 2),
);
console.log('\n=== SENARYO ===');
console.log('Baslik:', script.title);
script.scenes.forEach((s, i) => {
  console.log(`\n[${i + 1}] ${s.narration}`);
  console.log(`    ekran: ${s.on_screen_text} | gorsel: ${s.visual} | efekt: ${s.effect} | kaynak: ${s.fact_ids.join(',')}`);
});
console.log('\nSONUC: Senaryo uretildi ve dogrulandi.');
