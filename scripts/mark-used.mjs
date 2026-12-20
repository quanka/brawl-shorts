import {readFile} from 'node:fs/promises';
import {markUsed} from './lib/used.mjs';

const sc = JSON.parse(await readFile('out/script.json', 'utf-8'));
markUsed(sc.content_keys ?? [], sc.content_type);
console.log(`Kaydedildi: ${(sc.content_keys ?? []).length} anahtar`);
