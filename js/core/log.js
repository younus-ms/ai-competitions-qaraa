/* Detailed, append-only event log. Every meaningful action in the app writes one row:
   when it happened, what type it was, and the facts needed to explain it later.

   The log is the "detailed logs" requirement: a teacher, parent or judge can export it
   (JSON or CSV) and see exactly what the app did, without any network call.

   Types used by the app: app_open, learner_add, learner_switch, analyze, tap_analyze,
   exercise_answer, plan_built, report_print, export, rules_import, settings, note,
   dataset_export, wipe. */
(function (root) {
  'use strict';

  var CAP = 3000;

  function create(store) {
    function rows() { return store.read('log', []) || []; }

    function append(type, data) {
      var arr = rows();
      var row = { ts: Date.now(), type: String(type || 'event'), data: data || {} };
      arr.push(row);
      if (arr.length > CAP) arr = arr.slice(arr.length - CAP);
      store.write('log', arr);
      return row;
    }

    function list(filter) {
      var arr = rows();
      if (!filter || filter === 'all') return arr.slice();
      return arr.filter(function (r) { return r.type === filter; });
    }

    function toCsv() {
      var head = 'time,type,data\n';
      return head + rows().map(function (r) {
        var data = JSON.stringify(r.data || {}).replace(/"/g, '""');
        return new Date(r.ts).toISOString() + ',' + r.type + ',"' + data + '"';
      }).join('\n') + '\n';
    }

    function toJson() {
      return JSON.stringify({ format: 'qaraa-log-1', exported: Date.now(), rows: rows() }, null, 1);
    }

    function clear() { store.write('log', []); }

    return { append: append, list: list, toCsv: toCsv, toJson: toJson, clear: clear, count: function () { return rows().length; } };
  }

  var L = { create: create, CAP: CAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else root.QLOG = L;
})(typeof window !== 'undefined' ? window : this);
