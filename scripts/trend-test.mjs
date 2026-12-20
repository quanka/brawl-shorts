import {searchShorts} from './lib/youtube.mjs';
for (const q of ['brawl stars shorts', 'brawl stars yeni güncelleme shorts', 'brawl stars haber shorts']) {
  try {
    const items = await searchShorts(q);
    console.log(`  ${items.length} kisa video`);
    for (const v of items.slice(0, 15)) console.log(`   ${v.views} | ${v.published} | ${v.channel} | ${v.title.slice(0, 80)}`);
  } catch (e) {
    console.log('  HATA:', e.message);
  }
}
