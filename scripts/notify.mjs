// ntfy.sh ile telefona/tablete bildirim yollar. Konu adi (NTFY_TOPIC) gizli anahtardir: ASLA yazdirilmaz.
// Kullanim: node scripts/notify.mjs uploaded | preview | fail
import {readFile} from 'node:fs/promises';

const mode = process.argv[2];
const topic = process.env.NTFY_TOPIC;
if (!topic && !process.env.NTFY_DRY) { console.log('NTFY_TOPIC tanimli degil: bildirim ATLANDI.'); process.exit(0); }

const runUrl = process.env.RUN_URL || '';
const panelUrl = 'https://quanka.github.io/brawl-shorts/';
let msg;
try {
  if (mode === 'uploaded') {
    const up = await readFile('out/uploaded.json', 'utf-8').then(JSON.parse).catch(() => null);
    const ig = await readFile('out/instagram.json', 'utf-8').then(JSON.parse).catch(() => null);
    const info = JSON.parse(await readFile('out/yayin.json', 'utf-8'));
    const gizlilik = up ? ({public: 'herkese açık', unlisted: 'liste dışı', private: 'ÖZEL'}[up.privacy] ?? up.privacy) : '';
    const where = [up && `YouTube (${gizlilik})`, ig && 'Instagram'].filter(Boolean).join(' + ');
    msg = {title: `Video yayınlandı: ${where}`, message: String(info.title ?? ''), click: up ? `https://youtube.com/shorts/${up.id}` : (ig?.permalink ?? ''), tags: ['tada'], priority: 3};
  } else if (mode === 'preview') {
    const info = JSON.parse(await readFile('out/yayin.json', 'utf-8'));
    msg = {title: 'Video hazır, onayını bekliyor', message: String(info.title ?? ''), click: panelUrl, tags: ['clapper'], priority: 3};
  } else {
    msg = {title: 'Video hatası', message: 'Üretim ya da yükleme başarısız oldu. Dokunup detaya bak.', click: runUrl, tags: ['warning'], priority: 4};
  }
} catch (e) {
  msg = {title: 'Video bildirimi', message: 'Çalışma bitti.', click: runUrl, priority: 3};
}
if (!msg.click) delete msg.click;
if (process.env.NTFY_DRY) { console.log(JSON.stringify(msg)); process.exit(0); }
try {
  const r = await fetch('https://ntfy.sh/', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({topic, ...msg})});
  console.log(r.ok ? `Bildirim gonderildi (${mode}).` : `Bildirim gonderilemedi: HTTP ${r.status}`);
} catch (e) {
  console.log('Bildirim gonderilemedi:', e.message);
}
process.exit(0);
