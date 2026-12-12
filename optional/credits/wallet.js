/* Qara'a offline credit wallet. Verifies signed credit cards, price tables and revocation lists with the generator's PUBLIC key.
   Shared by the app (browser) and the Card Generator (which signs). Needs WebCrypto. No secret is held here. */
(function (root) {
  var ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', C = root.crypto || require('crypto').webcrypto, S = C.subtle, enc = new TextEncoder();
  var EPOCH = Date.UTC(2026, 0, 1), DAY = 86400000;
  function b64(buf) { var s = ''; new Uint8Array(buf).forEach(function (x) { s += String.fromCharCode(x); }); return btoa(s); }
  function unb64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function hex(u) { return Array.prototype.map.call(new Uint8Array(u), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function b32enc(u8) { var bits = 0, v = 0, o = ''; for (var i = 0; i < u8.length; i++) { v = (v << 8) | u8[i]; bits += 8; while (bits >= 5) { o += ALPHA[(v >> (bits - 5)) & 31]; bits -= 5; } v &= (1 << bits) - 1; } if (bits) o += ALPHA[(v << (5 - bits)) & 31]; return o; }
  function b32dec(s) { var bits = 0, v = 0, out = []; for (var i = 0; i < s.length; i++) { var k = ALPHA.indexOf(s[i]); if (k < 0) return null; v = (v << 5) | k; bits += 5; if (bits >= 8) { out.push((v >> (bits - 8)) & 255); bits -= 8; } v &= (1 << bits) - 1; } return Uint8Array.from(out); }
  var norm = function (s) { return String(s || '').toUpperCase().replace(/[\s-]/g, ''); };
  var pubKey = function (spki) { return S.importKey('spki', unb64(spki), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); };
  async function fingerprint(spki) { return hex(await S.digest('SHA-256', unb64(spki))).slice(0, 16).match(/.{4}/g).join('-').toUpperCase(); }
  // ---- credit card token: version(1) credits(2) expiryDay(2) serial(6) | ECDSA signature(64)  => 120 base32 characters
  async function signToken(priv, o) {
    var credits = o.credits | 0; if (credits < 1 || credits > 65535) throw new Error('credits 1..65535');
    var ed = o.expiryDays > 0 ? Math.ceil((Date.now() + o.expiryDays * DAY - EPOCH) / DAY) : 0, body = new Uint8Array(11); body[0] = 1; body[1] = credits >> 8; body[2] = credits & 255; body[3] = ed >> 8; body[4] = ed & 255; C.getRandomValues(body.subarray(5));
    var sig = new Uint8Array(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, body)), all = new Uint8Array(75); all.set(body); all.set(sig, 11);
    return { token: b32enc(all).match(/.{1,6}/g).join('-'), serial: hex(body.subarray(5)) };
  }
  function parseToken(str) { var u = b32dec(norm(str)); if (!u || u.length < 75 || u[0] !== 1) return null; u = u.subarray(0, 75); return { body: u.subarray(0, 11), sig: u.subarray(11), credits: (u[1] << 8) | u[2], expiryDay: (u[3] << 8) | u[4], serial: hex(u.subarray(5, 11)) }; }
  async function verifyToken(str, spki) { var p = parseToken(str); if (!p || String(norm(str)).length !== 120) return null; try { return (await S.verify({ name: 'ECDSA', hash: 'SHA-256' }, await pubKey(spki), p.sig, p.body)) ? p : null; } catch (e) { return null; } }
  // ---- signed documents (price table, revocation list)
  async function signDoc(priv, obj) { var payload = JSON.stringify(obj); return { payload: payload, signature: b64(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, enc.encode(payload))) }; }
  async function verifyDoc(file, spki) { try { if (!file || typeof file.payload !== 'string') return null; if (!(await S.verify({ name: 'ECDSA', hash: 'SHA-256' }, await pubKey(spki), unb64(file.signature), enc.encode(file.payload)))) return null; return JSON.parse(file.payload); } catch (e) { return null; } }
  // ---- wallet (state in a storage-like object with getItem/setItem)
  var ACTIONS = ['analyze', 'llm', 'exportReview', 'report'];
  function Wallet(store, spki) {
    this.store = store; this.spki = spki || ''; var raw = store.getItem('qaraa.wallet'), st; try { st = JSON.parse(raw); } catch (e) { st = null; }
    this.s = st || { credits: 0, redeemed: {}, revoked: {}, prices: null, priceVersion: 0, starterGiven: false, ledger: [] };
  }
  Wallet.prototype.save = function () { this.store.setItem('qaraa.wallet', JSON.stringify(this.s)); };
  Wallet.prototype.log = function (type, delta, ref) { this.s.ledger.push({ ts: Date.now(), type: type, delta: delta, ref: ref || '', bal: this.s.credits }); if (this.s.ledger.length > 300) this.s.ledger.shift(); };
  Wallet.prototype.active = function () { return !!(this.spki && this.s.prices); };            // gating only when a trusted key AND a signed price table exist
  Wallet.prototype.price = function (a) { return this.s.prices && this.s.prices[a] > 0 ? this.s.prices[a] : 0; };
  Wallet.prototype.canAfford = function (a) { return !this.active() || this.s.credits >= this.price(a); };
  Wallet.prototype.charge = function (a) { if (!this.active()) return true; var p = this.price(a); if (!p) return true; if (this.s.credits < p) return false; this.s.credits -= p; this.log('use:' + a, -p); this.save(); return true; };
  Wallet.prototype.redeem = async function (token, nowMs) {
    if (!this.spki) return { ok: false, err: 'no_key' }; var p = await verifyToken(token, this.spki); if (!p) return { ok: false, err: 'invalid' };
    if (p.expiryDay && EPOCH + p.expiryDay * DAY < (nowMs || Date.now())) return { ok: false, err: 'expired' };
    if (this.s.revoked[p.serial]) return { ok: false, err: 'revoked' }; if (this.s.redeemed[p.serial]) return { ok: false, err: 'used' };
    this.s.redeemed[p.serial] = Date.now(); this.s.credits += p.credits; this.log('card', p.credits, p.serial); this.save(); return { ok: true, added: p.credits, balance: this.s.credits };
  };
  Wallet.prototype.applyPrices = async function (file) {
    var d = await verifyDoc(file, this.spki); if (!d || d.format !== 'qaraa-prices-1') return { ok: false, err: 'invalid' };
    if (!(d.version > this.s.priceVersion)) return { ok: false, err: 'old_version' };
    var pr = {}; for (var i = 0; i < ACTIONS.length; i++) { var v = d.prices && d.prices[ACTIONS[i]]; if (!(v >= 0 && v <= 1000 && v === Math.floor(v))) return { ok: false, err: 'bad_prices' }; pr[ACTIONS[i]] = v; }
    this.s.prices = pr; this.s.priceVersion = d.version; if (d.starter > 0 && !this.s.starterGiven) { this.s.starterGiven = true; this.s.credits += d.starter | 0; this.log('starter', d.starter | 0, 'v' + d.version); }
    this.save(); return { ok: true, prices: pr, starter: this.s.starterGiven ? d.starter | 0 : 0 };
  };
  Wallet.prototype.applyRevocations = async function (file) {
    var d = await verifyDoc(file, this.spki); if (!d || d.format !== 'qaraa-revoke-list-1' || !Array.isArray(d.serials)) return { ok: false, err: 'invalid' };
    var n = 0; d.serials.forEach(function (s) { if (/^[0-9a-f]{12}$/.test(s) && !this.s.revoked[s]) { this.s.revoked[s] = 1; n++; } }, this); this.save(); return { ok: true, added: n };
  };
  var W = { ALPHA: ALPHA, ACTIONS: ACTIONS, b64: b64, unb64: unb64, hex: hex, norm: norm, fingerprint: fingerprint, signToken: signToken, parseToken: parseToken, verifyToken: verifyToken, signDoc: signDoc, verifyDoc: verifyDoc, Wallet: Wallet };
  if (typeof module !== 'undefined' && module.exports) module.exports = W; else root.QW = W;
})(typeof window !== 'undefined' ? window : globalThis);
