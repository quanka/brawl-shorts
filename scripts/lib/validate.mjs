import {allowedNumbers} from './facts.mjs';

const VISUALS = ['big_number', 'player_card', 'ranking_list', 'brawler_focus', 'comparison', 'zoom_punch', 'change_card', 'news_banner'];
const EFFECTS = ['shake', 'glow', 'zoom', 'flash', 'none'];

export function countWords(s) {
  return String(s).trim().split(/\s+/).filter(Boolean).length;
}

// Dondurur: hata mesajlari listesi (bos liste = gecerli)
export function validateScript(script, facts) {
  const errors = [];
  if (!script || typeof script !== 'object') return ['Cikti bir JSON nesnesi degil'];
  if (!script.title || typeof script.title !== 'string') errors.push('title eksik');
  const scenes = script.scenes;
  if (!Array.isArray(scenes) || scenes.length < 3 || scenes.length > 5) {
    errors.push('scenes 3 ile 5 arasi olmali');
    return errors;
  }
  const ids = new Set(facts.map((f) => f.id));
  const allowed = allowedNumbers(facts);
  const h = script.hook;
  if (!h || typeof h.narration !== 'string' || typeof h.on_screen_text !== 'string') {
    errors.push('hook eksik (narration, on_screen_text, fact_ids)');
  } else {
    if (countWords(h.narration) > 14 || countWords(h.narration) < 4) errors.push('hook 4-14 kelime olmali');
    if (countWords(h.on_screen_text) > 4) errors.push('hook on_screen_text en fazla 4 kelime olmali');
    if (!Array.isArray(h.fact_ids) || !h.fact_ids.length || h.fact_ids.some((id) => !ids.has(id))) errors.push('hook fact_ids gecersiz');
    for (const m of `${h.narration} ${h.on_screen_text}`.match(/\d[\d.,]*/g) ?? []) {
      if (!allowed.has(m.replace(/[.,]/g, ''))) errors.push(`hook: izinli olmayan sayi "${m}"`);
    }
  }
  let words = 0;
  scenes.forEach((sc, i) => {
    const tag = `sahne ${i + 1}`;
    if (!sc.narration || typeof sc.narration !== 'string') errors.push(`${tag}: narration eksik`);
    if (!sc.on_screen_text || typeof sc.on_screen_text !== 'string') errors.push(`${tag}: on_screen_text eksik`);
    else if (countWords(sc.on_screen_text) > 4) errors.push(`${tag}: on_screen_text en fazla 4 kelime olmali`);
    if (!VISUALS.includes(sc.visual)) errors.push(`${tag}: visual gecersiz (${VISUALS.join('|')})`);
    if (!EFFECTS.includes(sc.effect)) errors.push(`${tag}: effect gecersiz (${EFFECTS.join('|')})`);
    if (!Array.isArray(sc.fact_ids) || sc.fact_ids.length === 0) {
      errors.push(`${tag}: fact_ids bos olamaz`);
    } else {
      for (const id of sc.fact_ids) if (!ids.has(id)) errors.push(`${tag}: bilinmeyen fact_id ${id}`);
    }
    words += countWords(sc.narration ?? '');
    for (const field of [sc.narration ?? '', sc.on_screen_text ?? '']) {
      for (const m of String(field).match(/\d[\d.,]*/g) ?? []) {
        const num = m.replace(/[.,]/g, '');
        if (!allowed.has(num)) errors.push(`${tag}: izinli olmayan sayi "${m}"`);
      }
    }
  });
  const vis = scenes.map((x) => x.visual).filter((v) => v !== 'change_card');
  // Tekrarlanan visual hata degil: make-script bunlari otomatik onarir (repairVisuals).
  if (words < 20 || words > 46) errors.push(`toplam anlatim ${words} kelime; 20-46 arasi olmali (hedef 26-38)`);
  return errors;
}

// Ayni gorsel tekrar ederse, anlam tasimayan guvenli sablonlarla degistir (ilk kullanim korunur).
export function repairVisuals(scenes, {news = false} = {}) {
  const safe = ['zoom_punch', ...(news ? ['news_banner'] : [])];
  const used = new Set();
  const dataVisuals = ['player_card', 'ranking_list', 'comparison', 'brawler_focus'];
  for (const sc of scenes) {
    if (news && dataVisuals.includes(sc.visual)) sc.visual = 'zoom_punch'; // haberde oyuncu verisi yok
    if (sc.visual === 'change_card') continue;
    if (used.has(sc.visual)) {
      const alt = safe.find((v) => !used.has(v));
      if (alt) sc.visual = alt;
    }
    used.add(sc.visual);
  }
  return scenes;
}

// Kendi yorumum bolumu: kisa, "bence" ile baslayan, sayi icermeyen, gercek id'lerine bagli gorus.
export function validateCommentary(c, facts) {
  const errors = [];
  if (!c || typeof c.narration !== 'string') return ['commentary eksik (narration, fact_ids)'];
  const n = countWords(c.narration);
  if (n < 6 || n > 18) errors.push(`commentary 6-18 kelime olmali (su an ${n})`);
  if (/\d/.test(c.narration)) errors.push('commentary rakam icermemeli');
  if (!/\b(bence|bana göre|bana gore|benim görüşüm|bence de)\b/i.test(c.narration)) errors.push('commentary "Bence" ya da "Bana göre" ile gorus bildirmeli');
  const ids = new Set(facts.map((f) => f.id));
  if (!Array.isArray(c.fact_ids) || !c.fact_ids.length || c.fact_ids.some((id) => !ids.has(id))) errors.push('commentary fact_ids gecersiz');
  return errors;
}
