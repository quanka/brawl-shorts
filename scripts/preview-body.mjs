// Panel kutuphanesi icin video aciklamasi (JSON). Gizli bilgi icermez.
// out/orig_body.json varsa (yayin sirasinda) ilk kayit korunur, yalnizca durum guncellenir.
import {readFile, writeFile} from 'node:fs/promises';
const read = async (f) => { try { return JSON.parse(await readFile(f, 'utf-8')); } catch { return null; } };
const info = (await read('out/yayin.json')) ?? {};
const sc = (await read('out/script.json')) ?? {};
const orig = (await read('out/orig_body.json')) ?? {};
const up = await read('out/uploaded.json');
const ig = await read('out/instagram.json');
const body = {
  title: String(info.title ?? orig.title ?? ''),
  description: String(info.description ?? orig.description ?? '').slice(0, 4000),
  type: sc.content_type ?? orig.type ?? '',
  run: orig.run ?? process.env.GITHUB_RUN_NUMBER ?? '',
  created: orig.created ?? new Date().toISOString(),
  status: orig.status === 'published' || up?.id || ig?.permalink ? 'published' : 'draft',
};
const yt = up?.id || orig.yt;
if (yt) { body.yt = yt; body.privacy = up?.privacy || orig.privacy || ''; }
const igUrl = ig?.permalink || orig.ig;
if (igUrl) body.ig = igUrl;
if (body.status === 'published') body.published = orig.published ?? new Date().toISOString();
await writeFile('out/preview_body.json', JSON.stringify(body));
console.log('Kutuphane kaydi hazir:', body.status, '-', body.title);
