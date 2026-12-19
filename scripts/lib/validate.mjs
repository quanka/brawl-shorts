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
  if (!Array.isArray(scenes) || scenes.length < 5 || scenes.length > 8) {
    errors.push('scenes 5 ile 8 arasi olmali');
    return errors;
  }
  const ids = new Set(facts.map((f) => f.id));
  const allowed = allowedNumbers(facts);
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
  if (new Set(vis).size !== vis.length) errors.push('ayni visual birden fazla sahnede kullanilmis; hepsi farkli olmali');
  if (words < 50 || words > 68) errors.push(`toplam anlatim ${words} kelime; 50-68 arasi olmali (24-32 sn)`);
  return errors;
}
