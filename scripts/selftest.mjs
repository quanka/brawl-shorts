// Internetsiz mantik testi: ornek veri -> gercekler -> dogrulama
import assert from 'node:assert/strict';
import {buildPlayerRecordFacts, spokenName, allowedNumbers} from './lib/facts.mjs';
import {validateScript} from './lib/validate.mjs';
import {buildBrawlerLeaderFacts, buildTop3RaceFacts} from './content/builders.mjs';

assert.equal(spokenName('『火|Tɪᴇs🥀』'), 'Ties');
const ranking = {items: [{name: 'Ties', tag: '#A', trophies: 339112}, {name: 'Mikee', tag: '#B', trophies: 335416}]};
const profile = {trophies: 339112, highestTrophies: 339116, '3vs3Victories': 93980, brawlers: [{name: 'SHELLY', trophies: 900}, {name: 'COLT', trophies: 800}]};
const {facts} = buildPlayerRecordFacts({ranking, profile, brawlers: {items: new Array(111).fill({})}});
assert.ok(facts.length >= 6);
const ok = allowedNumbers(facts);
assert.ok(ok.has('339112') && ok.has('339') && ok.has('3696'));

const good = {title: 't', hook: {narration: 'Bu adam tam üç yüz otuz dokuz bin kupa yaptı', on_screen_text: '339 BİN KUPA', fact_ids: ['f1']}, scenes: [
  {narration: 'Dünyanın bir numarası Ties tam 339.112 kupada, inanılmaz bir seviye', on_screen_text: '339 BİN KUPA', visual: 'big_number', effect: 'shake', fact_ids: ['f1', 'f2']},
  {narration: 'İkinci sıradaki Mikee ile aradaki fark sadece 3.696 kupa', on_screen_text: 'FARK 3.696', visual: 'comparison', effect: 'glow', fact_ids: ['f4']},
  {narration: 'Üstelik 93.980 tane üç kontra üç galibiyeti var, bu delilik', on_screen_text: '93.980 GALİBİYET', visual: 'player_card', effect: 'zoom', fact_ids: ['f5']},
  {narration: 'Sence 350 bine ulaşabilir mi', on_screen_text: '350 BİN?', visual: 'zoom_punch', effect: 'flash', fact_ids: ['f7']},
  {narration: 'İlk üçte rekabet çok kızışmış durumda', on_screen_text: 'İLK ÜÇ', visual: 'ranking_list', effect: 'none', fact_ids: ['f1']},
  {narration: 'Sence zirveyi kim alır', on_screen_text: 'SENCE?', visual: 'brawler_focus', effect: 'glow', fact_ids: ['f1']},
]};
const errs = validateScript(good, facts);
console.log('gecerli senaryo hatalari:', errs);
assert.deepEqual(errs, []);

const bad = structuredClone(good);
bad.scenes[0].narration = 'Ties 400.000 kupada ' + bad.scenes[0].narration;
assert.ok(validateScript(bad, facts).some((e) => e.includes('izinli olmayan sayi')));
console.log('selftest: TAMAM');

const rk = {items: [{name: 'A', tag: '#1', trophies: 10000}, {name: 'B', tag: '#2', trophies: 9500}, {name: 'C', tag: '#3', trophies: 9000}]};
const bl = buildBrawlerLeaderFacts({brawler: {id: 1, name: 'SHELLY', gadgets: [1, 2], starPowers: [1, 2]}, ranking: rk});
assert.ok(bl.facts.length >= 5 && bl.data.bestBrawler.name === 'Shelly' && bl.data.players.length === 3);
const t3 = buildTop3RaceFacts({ranking: rk});
assert.ok(t3.facts.some((f) => f.text.includes('500')) && t3.data.players[2].trophies === 9000);
const dup = structuredClone(good);
dup.scenes[1].visual = 'big_number';
assert.ok(!validateScript(dup, facts).some((e) => e.includes('ayni visual')));
const {repairVisuals} = await import('./lib/validate.mjs');
const rep = repairVisuals(structuredClone(dup.scenes), {news: false});
assert.equal(new Set(rep.map((x) => x.visual)).size >= rep.length - 1, true);
console.log('selftest (icerik turleri): TAMAM');

// ---- Haber dogrulama testleri ----
{
  const {verifyChanges, buildChangeFacts} = await import('./content/news.mjs');
  const lines = ['VINCE', 'Güçlendirmeler', '• Hiperşarjlı Süper: Beliren tırtıl sayısı 6\'dan 4\'e düşürüldü', '• Süper: Dost hayvan sağlık azaltımı %30 artırıldı'];
  const bl = [{id: 16000009, name: 'VINCE'}, {id: 16000001, name: 'CHESTER'}];
  const raw = [
    {brawler: 'Vince', what: 'tırtıl sayısı', from: '6', to: '4', value: null, quote: "Hiperşarjlı Süper: Beliren tırtıl sayısı 6'dan 4'e düşürüldü"},
    {brawler: 'Chester', what: 'uydurma', from: '1', to: '2', value: null, quote: 'Bu satir kaynakta yok degil mi'},
    {brawler: 'Chester', what: 'sağlık', from: null, to: null, value: '%99', quote: 'Süper: Dost hayvan sağlık azaltımı %30 artırıldı'},
  ];
  const r = verifyChanges(raw, lines, bl);
  assert.equal(r.kept.length, 1);
  assert.equal(r.dropped.length, 2);
  assert.equal(r.kept[0].direction, 'down');
  assert.equal(r.kept[0].section, 'buff');
  const f = buildChangeFacts(r.kept);
  assert.ok(f[1].change && f[1].numbers.includes(6));
  console.log('haber dogrulama testleri: OK');
}

// Yorum (commentary) dogrulamasi
{
  const {validateCommentary} = await import('./lib/validate.mjs');
  const f = [{id: 'f1', text: 'x', numbers: []}];
  assert.deepEqual(validateCommentary({narration: 'Bence bu değişiklik oyunun dengesini oldukça iyi etkiler.', fact_ids: ['f1']}, f), []);
  assert.ok(validateCommentary({narration: 'Bu değişiklik oyunun dengesini oldukça iyi etkiler.', fact_ids: ['f1']}, f).length);
  assert.ok(validateCommentary({narration: 'Bence bu 5 kat daha güçlü olacak gibi duruyor.', fact_ids: ['f1']}, f).length);
  assert.ok(validateCommentary({narration: 'Bence iyi.', fact_ids: ['f1']}, f).length);
  assert.ok(validateCommentary({narration: 'Bence bu değişiklik oyunun dengesini oldukça iyi etkiler.', fact_ids: ['zz']}, f).length);
  console.log('yorum dogrulama testleri: OK');
}
