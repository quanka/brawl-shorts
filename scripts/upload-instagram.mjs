// out/short.mp4 dosyasini Instagram Reels olarak yayinlar (Instagram API with Instagram Login).
// Gizli anahtari ASLA yazdirmaz. Anahtar yoksa sessizce atlar (exit 0), hata olursa exit 2.
import {readFile, writeFile, stat} from 'node:fs/promises';
import {existsSync} from 'node:fs';

const TOKEN = (process.env.IG_ACCESS_TOKEN || '').trim();
if (!TOKEN) { console.log('IG_ACCESS_TOKEN tanimli degil: Instagram yuklemesi ATLANDI.'); process.exit(0); }
// Anahtar "IG..." ile basliyorsa Instagram Login, degilse (EAA...) Facebook Login anahtaridir.
const IS_IG_LOGIN = TOKEN.startsWith('IG');
if (!existsSync('out/short.mp4') || !existsSync('out/yayin.json')) { console.log('Video dosyasi yok: Instagram yuklemesi ATLANDI.'); process.exit(0); }
const BASE = process.env.IG_GRAPH_BASE || (IS_IG_LOGIN ? 'https://graph.instagram.com' : `https://graph.facebook.com/${process.env.IG_API_VERSION || 'v26.0'}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function fail(msg, detail) {
  console.log('Instagram HATASI:', msg, detail ? String(detail).slice(0, 500) : '');
  process.exit(2);
}
async function call(url, opts) {
  try {
    const r = await fetch(url, opts);
    const j = await r.json().catch(() => ({}));
    return {ok: r.ok, status: r.status, j};
  } catch (e) {
    return {ok: false, status: 0, j: {error: {message: `baglanti hatasi: ${e.message}`}}};
  }
}
const metaErr = j => j?.error ? `${j.error.code ?? ''} ${j.error.message ?? ''}`.trim() : JSON.stringify(j);

// Hesap kimligi: Instagram Login'de /me, Facebook Login'de anahtara atanmis Instagram hesabi
let ME = 'me';
if (!IS_IG_LOGIN) {
  ME = (process.env.IG_USER_ID || '').trim();
  if (!ME) {
    const a = await call(`${BASE}/me/assigned_instagram_accounts?fields=id,username&access_token=${encodeURIComponent(TOKEN)}`);
    const acc = a.j?.data?.[0];
    if (!a.ok || !acc) fail(`Instagram hesabi bulunamadi (HTTP ${a.status})`, metaErr(a.j));
    ME = acc.id;
    console.log(`Instagram hesabi: ${acc.username ?? acc.id}`);
  }
}

const info = JSON.parse(await readFile('out/yayin.json', 'utf-8'));
const size = (await stat('out/short.mp4')).size;
const title = String(info.title ?? '').replace(/#\S+/g, '').trim();
const caption = `${title}\n\n${info.description ?? ''}`.slice(0, 2200);

// 1) Kapsayici (container) olustur, yukleme oturumu ac
const form = new URLSearchParams({media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: 'true', access_token: TOKEN});
const c = await call(`${BASE}/${ME}/media`, {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: form});
if (!c.ok || !c.j.id) fail(`kapsayici olusturulamadi (HTTP ${c.status})`, metaErr(c.j));
const containerId = c.j.id;
const uploadUri = c.j.uri || `https://rupload.facebook.com/ig-api-upload/${containerId}`;

// 2) Videoyu yukle
const up = await call(uploadUri, {
  method: 'POST',
  headers: {Authorization: `OAuth ${TOKEN}`, offset: '0', file_size: String(size), 'Content-Type': 'application/octet-stream'},
  body: await readFile('out/short.mp4'),
});
if (!up.ok || up.j.success === false) fail(`video yuklenemedi (HTTP ${up.status})`, JSON.stringify(up.j));
console.log('Video Instagram sunucusuna yuklendi, isleniyor...');

// 3) Islenmesini bekle (en fazla ~8 dk)
let state = '';
for (let i = 0; i < 48; i++) {
  await sleep(10000);
  const s = await call(`${BASE}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(TOKEN)}`);
  state = s.j.status_code ?? '';
  if (state === 'FINISHED' || state === 'PUBLISHED') break;
  if (state === 'ERROR' || state === 'EXPIRED') fail(`video islenemedi (${state})`, s.j.status);
}
if (state !== 'FINISHED' && state !== 'PUBLISHED') fail('islenme zaman asimina ugradi', state);

if (process.env.IG_DRY) { console.log('DENEME TAMAM: video yuklendi ve islendi (FINISHED). Yayinlanmadi.'); process.exit(0); }

// 4) Yayinla
const p = await call(`${BASE}/${ME}/media_publish`, {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams({creation_id: containerId, access_token: TOKEN})});
if (!p.ok || !p.j.id) fail(`yayinlanamadi (HTTP ${p.status})`, metaErr(p.j));
let permalink = '';
const g = await call(`${BASE}/${p.j.id}?fields=permalink&access_token=${encodeURIComponent(TOKEN)}`);
if (g.ok && g.j.permalink) permalink = g.j.permalink;
await writeFile('out/instagram.json', JSON.stringify({id: p.j.id, permalink}));
console.log(`INSTAGRAM YUKLENDI: ${permalink || p.j.id}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const {appendFile} = await import('node:fs/promises');
  await appendFile(process.env.GITHUB_STEP_SUMMARY, `\n## Instagram'a yüklendi\n${permalink || p.j.id}\n`);
}
