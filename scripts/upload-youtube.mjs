// out/short.mp4 dosyasini YouTube'a yukler. Anahtarlar yoksa sessizce atlar. Gizli bilgileri ASLA yazdirmaz.
import {readFile, stat} from 'node:fs/promises';

const {YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN} = process.env;
if (!YT_CLIENT_ID || !YT_CLIENT_SECRET || !YT_REFRESH_TOKEN) {
  console.log('YouTube anahtarlari tanimli degil: yukleme ATLANDI (video yine de indirilebilir).');
  process.exit(0);
}
const privacy = ['public', 'unlisted', 'private'].includes(process.env.YT_PRIVACY) ? process.env.YT_PRIVACY : 'private';
const info = JSON.parse(await readFile('out/yayin.json', 'utf-8'));
const size = (await stat('out/short.mp4')).size;

const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: {'Content-Type': 'application/x-www-form-urlencoded'},
  body: new URLSearchParams({client_id: YT_CLIENT_ID, client_secret: YT_CLIENT_SECRET, refresh_token: YT_REFRESH_TOKEN, grant_type: 'refresh_token'}),
});
const tok = await tokRes.json();
if (!tok.access_token) {
  console.log('YouTube yetkilendirme HATASI:', tok.error, tok.error_description ?? '');
  process.exit(2);
}

const meta = {
  snippet: {title: info.title, description: info.description, tags: info.tags, categoryId: '20', defaultLanguage: 'tr', defaultAudioLanguage: 'tr'},
  status: {privacyStatus: privacy, selfDeclaredMadeForKids: false},
};
const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
  method: 'POST',
  headers: {Authorization: `Bearer ${tok.access_token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(size), 'X-Upload-Content-Type': 'video/mp4'},
  body: JSON.stringify(meta),
});
if (!init.ok) {
  console.log('Yukleme baslatilamadi:', init.status, (await init.text()).slice(0, 400));
  process.exit(2);
}
const loc = init.headers.get('location');
const up = await fetch(loc, {method: 'PUT', headers: {'Content-Type': 'video/mp4', 'Content-Length': String(size)}, body: await readFile('out/short.mp4')});
const out = await up.json().catch(() => ({}));
if (!up.ok || !out.id) {
  console.log('Yukleme HATASI:', up.status, JSON.stringify(out).slice(0, 400));
  process.exit(2);
}
const actual = out.status?.privacyStatus ?? privacy;
const fsp = await import('node:fs/promises');
await fsp.writeFile('out/uploaded.txt', out.id);
await fsp.writeFile('out/uploaded.json', JSON.stringify({id: out.id, privacy: actual, requested: privacy}));
console.log(`YUKLENDI: https://youtube.com/shorts/${out.id} (gizlilik: ${actual})`);
if (actual !== privacy) console.log(`NOT: istenen gizlilik ${privacy}, YouTube ${actual} yapti.`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const {appendFile} = await import('node:fs/promises');
  await appendFile(process.env.GITHUB_STEP_SUMMARY, `\n## YouTube'a yüklendi\nhttps://youtube.com/shorts/${out.id} (gizlilik: ${actual})\n`);
}
