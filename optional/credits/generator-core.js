/* Card generator core: runs in the browser (single-file app) and in Node (tests). Uses WebCrypto only.
   Private signing key never leaves the generator; the portal only holds the public key. */
(function (root) {
  const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const C = root.crypto || require('crypto').webcrypto, S = C.subtle, enc = new TextEncoder();
  const b64 = (buf) => { let s = ''; new Uint8Array(buf).forEach(x => s += String.fromCharCode(x)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hex = (buf) => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
  function checkChar(body) { let s = 0; for (let i = 0; i < body.length; i++) s += ALPHA.indexOf(body[i]) * (i + 1); return ALPHA[s % 32]; }
  function genCode() { const r = C.getRandomValues(new Uint8Array(24)); let b = ''; for (let i = 0; i < 24; i++) b += ALPHA[r[i] & 31]; return (b + checkChar(b)).match(/.{5}/g).join('-'); }
  const normCode = (s) => String(s || '').toUpperCase().replace(/[\s-]/g, '');
  async function sha256hex(str) { return hex(await S.digest('SHA-256', enc.encode(str))); }
  async function fingerprint(spkiB64) { const h = await S.digest('SHA-256', unb64(spkiB64)); return hex(h).slice(0, 16).match(/.{4}/g).join('-').toUpperCase(); }
  async function newKeyPair() {
    const kp = await S.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    return { privateKey: kp.privateKey, spki: b64(await S.exportKey('spki', kp.publicKey)), pkcs8: await S.exportKey('pkcs8', kp.privateKey) };
  }
  async function pwKey(password, salt, iter) { const base = await S.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']); return S.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
  async function wrapKey(pkcs8, spki, password) {
    if (String(password).length < 10) throw new Error('password needs 10+ characters');
    const salt = C.getRandomValues(new Uint8Array(16)), iv = C.getRandomValues(new Uint8Array(12)), iter = 310000, k = await pwKey(password, salt, iter);
    return { format: 'qaraa-keyfile-1', spki, salt: b64(salt), iv: b64(iv), iter, ct: b64(await S.encrypt({ name: 'AES-GCM', iv }, k, pkcs8)) };
  }
  async function unwrapKey(file, password) {
    const k = await pwKey(password, unb64(file.salt), file.iter);
    let raw; try { raw = await S.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, k, unb64(file.ct)); } catch (e) { throw new Error('wrong password or damaged key file'); }
    return S.importKey('pkcs8', raw, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  }
  async function sign(privateKey, payloadStr) { return b64(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, enc.encode(payloadStr))); }
  async function makeBatch(o, privateKey, spki) {
    const count = Math.min(Math.max(o.count | 0, 1), 5000), value = Math.round(o.value);
    if (!(value >= 1000 && value <= 1000000)) throw new Error('value must be 1000..1000000 piasters');
    const salt = hex(C.getRandomValues(new Uint8Array(16))), batchId = 'B' + hex(C.getRandomValues(new Uint8Array(5))).toUpperCase(), cards = [], codes = [], seen = new Set();
    while (cards.length < count) { const code = genCode(); if (seen.has(code)) continue; seen.add(code); const serial = 'S' + hex(C.getRandomValues(new Uint8Array(4))).toUpperCase();
      cards.push({ s: serial, h: await sha256hex(salt + '|' + normCode(code)) }); codes.push({ serial, code }); }
    const payload = JSON.stringify({ format: 'qaraa-cards-1', issuer: await fingerprint(spki), batchId, name: String(o.name || 'batch').slice(0, 40), created: Date.now(), expires: o.expiryDays > 0 ? Date.now() + o.expiryDays * 86400000 : null, value, salt, cards });
    return { file: { payload, signature: await sign(privateKey, payload) }, codes, batchId, value };
  }
  async function makeRevocation(o, privateKey, spki) {
    const payload = JSON.stringify({ format: 'qaraa-revoke-1', issuer: await fingerprint(spki), batchId: o.batchId, created: Date.now() });
    return { payload, signature: await sign(privateKey, payload) };
  }
  const G = { ALPHA, checkChar, genCode, normCode, sha256hex, fingerprint, newKeyPair, wrapKey, unwrapKey, makeBatch, makeRevocation, b64 };
  if (typeof module !== 'undefined' && module.exports) module.exports = G; else root.GEN = G;
})(typeof window !== 'undefined' ? window : globalThis);
