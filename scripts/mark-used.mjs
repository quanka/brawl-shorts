import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {markUsed} from './lib/used.mjs';

const sc = JSON.parse(await readFile('out/script.json', 'utf-8'));
markUsed(sc.content_keys ?? [], sc.content_type);
console.log(`Kaydedildi: ${(sc.content_keys ?? []).length} anahtar`);

// Panel icin: yuklenen videolarin listesi (gizli bilgi yok)
try {
  const up = await readFile('out/uploaded.json', 'utf-8').then(JSON.parse).catch(() => null);
  const ig = await readFile('out/instagram.json', 'utf-8').then(JSON.parse).catch(() => null);
  if (!up && !ig) throw Object.assign(new Error('yok'), {code: 'YOK'});
  const info = JSON.parse(await readFile('out/yayin.json', 'utf-8'));
  await mkdir('data', {recursive: true});
  let list = [];
  try { list = JSON.parse(await readFile('data/yuklenenler.json', 'utf-8')); } catch {}
  list.unshift({id: up?.id ?? '', title: String(info.title ?? ''), privacy: up?.privacy ?? '', ig: ig?.permalink ?? '', type: sc.content_type ?? '', date: new Date().toISOString()});
  await writeFile('data/yuklenenler.json', JSON.stringify(list.slice(0, 60), null, 1));
  console.log('Yuklenenler listesine eklendi.');
} catch (e) {
  console.log('Yuklenenler listesi atlandi:', e.code ?? e.message);
}
