// YouTube Shorts aramasi (anahtarsiz): sonuc sayfasindaki ytInitialData okunur.
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

const parseViews = (t = '') => {
  const s = String(t).toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
  const m = s.match(/([\d.,]+)\s*(bin|mn|milyon|k|m|b)?/);
  if (!m) return 0;
  let n = parseFloat(m[1].replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
  const u = m[2];
  if (u === 'bin' || u === 'k') n *= 1e3;
  else if (u === 'mn' || u === 'milyon' || u === 'm') n *= 1e6;
  else if (u === 'b') n *= 1e3;
  return Math.round(n);
};

const lenSeconds = (t = '') => {
  const p = t.split(':').map(Number);
  if (p.some(Number.isNaN)) return 999;
  return p.reduce((a, v) => a * 60 + v, 0);
};

function walk(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (const n of node) walk(n, out); return; }
  const vr = node.videoRenderer;
  if (vr?.videoId) {
    out.push({
      id: vr.videoId,
      title: (vr.title?.runs ?? []).map((r) => r.text).join(''),
      views: parseViews(vr.viewCountText?.simpleText ?? ''),
      published: vr.publishedTimeText?.simpleText ?? '',
      seconds: lenSeconds(vr.lengthText?.simpleText ?? ''),
      channel: vr.ownerText?.runs?.[0]?.text ?? '',
    });
  }
  const reel = node.reelItemRenderer ?? node.shortsLockupViewModel;
  if (reel) {
    const title = reel.headline?.simpleText ?? reel.overlayMetadata?.primaryText?.content ?? '';
    const views = reel.viewCountText?.simpleText ?? reel.overlayMetadata?.secondaryText?.content ?? '';
    const id = reel.videoId ?? reel.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ?? '';
    if (title) out.push({id, title, views: parseViews(views), published: '', seconds: 30, channel: ''});
  }
  for (const v of Object.values(node)) walk(v, out);
}

export async function searchShorts(query, {week = true} = {}) {
  const sp = week ? '&sp=EgIIAw%253D%253D' : '';
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}${sp}&hl=tr&gl=TR`;
  const res = await fetch(url, {
    headers: {'User-Agent': UA, 'Accept-Language': 'tr-TR,tr;q=0.9', Cookie: 'CONSENT=YES+1; SOCS=CAI'},
    signal: AbortSignal.timeout(25000),
  });
  const html = await res.text();
  console.log(`YouTube arama "${query}": HTTP ${res.status}, ${html.length} karakter`);
  const m = html.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});<\/script>/);
  if (!m) throw new Error('YouTube sonuc verisi bulunamadi (engellenmis olabilir)');
  const out = [];
  walk(JSON.parse(m[1]), out);
  const seen = new Set();
  return out.filter((v) => v.title && v.seconds <= 65 && !seen.has(v.title) && seen.add(v.title));
}
