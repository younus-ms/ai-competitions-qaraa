/* Small localStorage wrapper with one namespace and a version in the key, so a future
   format change never silently mixes with old data. All app data lives under qaraa.v2.*.

   The storage object is injected, so the same code runs in the browser (localStorage)
   and in Node tests (an in-memory stub). */
(function (root) {
  'use strict';

  var NS = 'qaraa.v2.';

  function create(storage) {
    storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!storage) throw new Error('no storage');

    function read(key, dflt) {
      try {
        var raw = storage.getItem(NS + key);
        if (raw == null) return dflt;
        return JSON.parse(raw);
      } catch (e) {
        return dflt;
      }
    }
    function write(key, value) {
      try {
        storage.setItem(NS + key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false;   // quota or private mode: the caller tells the user
      }
    }
    function remove(key) { try { storage.removeItem(NS + key); } catch (e) {} }
    function keys() {
      var out = [];
      for (var i = 0; i < storage.length; i++) {
        var k = storage.key(i);
        if (k && k.indexOf(NS) === 0) out.push(k.slice(NS.length));
      }
      return out;
    }
    function usage() {
      var bytes = 0;
      keys().forEach(function (k) {
        var v = storage.getItem(NS + k) || '';
        bytes += v.length;
      });
      return { keys: keys().length, chars: bytes };
    }
    function wipe() {
      keys().forEach(function (k) { remove(k); });
    }
    return { read: read, write: write, remove: remove, keys: keys, usage: usage, wipe: wipe, NS: NS };
  }

  var S = { create: create, NS: NS };
  if (typeof module !== 'undefined' && module.exports) module.exports = S; else root.QS = S;
})(typeof window !== 'undefined' ? window : this);
