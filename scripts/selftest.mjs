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

const good = {title: 't', scenes: [
  {narration: 'Dünyanın bir numarası Ties tam 339.112 kupada, inanılmaz bir seviye', on_screen_text: '339 BİN KUPA', visual: 'big_number', effect: 'shake', fact_ids: ['f1', 'f2']},
  {narration: 'İkinci sıradaki Mikee ile aradaki fark sadece 3.696 kupa', on_screen_text: 'FARK 3.696', visual: 'comparison', effect: 'glow', fact_ids: ['f4']},
  {narration: 'Üstelik 93.980 tane üç kontra üç galibiyeti var, bu delilik', on_screen_text: '93.980 GALİBİYET', visual: 'player_card', effect: 'zoom', fact_ids: ['f5']},
  {narration: 'Peki sence bu oyuncu 350 bine ulaşabilir mi, yoruma yaz', on_screen_text: '350 BİN?', visual: 'zoom_punch', effect: 'flash', fact_ids: ['f7']},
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
assert.ok(validateScript(dup, facts).some((e) => e.includes('ayni visual')));
console.log('selftest (icerik turleri): TAMAM');
