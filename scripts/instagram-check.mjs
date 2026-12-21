// Instagram anahtari hangi adreste calisiyor? Sadece durum/hesap adi yazar, anahtari ASLA yazdirmaz.
const RAW = process.env.IG_ACCESS_TOKEN;
if (!RAW) { console.log('IG_ACCESS_TOKEN tanimli degil.'); process.exit(0); }
const TOKEN = RAW.trim();
// Sadece bicim bilgisi (anahtarin kendisi degil): uzunluk, ilk 3 harf, bosluk/satir sonu var mi, gecersiz karakter var mi
console.log(`Anahtar bicimi: uzunluk=${RAW.length}, kirpilinca=${TOKEN.length}, ilk3=${TOKEN.slice(0, 3)}, bosluk/satir=${/\s/.test(TOKEN)}, gecersiz-karakter=${/[^A-Za-z0-9_\-.]/.test(TOKEN)}`);
const tries = [
  ['graph.instagram.com /me', 'https://graph.instagram.com/me?fields=user_id,username,account_type'],
  ['graph.facebook.com /me', 'https://graph.facebook.com/me?fields=id,name'],
  ['graph.facebook.com /me/accounts (Facebook sayfalari)', 'https://graph.facebook.com/me/accounts?fields=id,name,instagram_business_account'],
  ['graph.facebook.com /me/assigned_instagram_accounts', 'https://graph.facebook.com/me/assigned_instagram_accounts?fields=id,username'],
];
for (const [label, url] of tries) {
  try {
    const r = await fetch(url + '&access_token=' + encodeURIComponent(TOKEN));
    const j = await r.json().catch(() => ({}));
    const out = j.error ? `HATA ${j.error.code ?? ''}: ${String(j.error.message).slice(0, 200)}` : JSON.stringify(j).slice(0, 400);
    console.log(`${label} -> HTTP ${r.status} ${out}`);
  } catch (e) { console.log(`${label} -> baglanti hatasi: ${e.message}`); }
}
