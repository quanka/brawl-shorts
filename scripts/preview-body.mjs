// Panel icin onizleme aciklamasi (JSON). Sadece yayin bilgisini yazar, gizli bilgi icermez.
import {readFile, writeFile} from 'node:fs/promises';
const info = JSON.parse(await readFile('out/yayin.json', 'utf-8'));
const sc = JSON.parse(await readFile('out/script.json', 'utf-8'));
const body = {
  title: String(info.title ?? ''),
  description: String(info.description ?? '').slice(0, 4000),
  type: sc.content_type ?? '',
  run: process.env.GITHUB_RUN_NUMBER ?? '',
  created: new Date().toISOString(),
};
await writeFile('out/preview_body.json', JSON.stringify(body));
console.log('Onizleme bilgisi hazir:', body.title);
