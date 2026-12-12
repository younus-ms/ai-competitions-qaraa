/* Qara'a UI controller.

   One page, four panes, no framework, no build step, no network.
   All state lives in localStorage under qaraa.v2.* through js/core/store.js.
   Every meaningful action is appended to the detailed event log (js/core/log.js). */
(function () {
  'use strict';

  var VERSION = '2.0.0';
  var store = QS.create(localStorage);
  var LOG = QLOG.create(store);
  var E = QE, D = QD, P = QP, R = QR, I = QI;

  var settings = store.read('settings', { lang: 'ar', dialect: 'none', font: 100, contrast: false, reviewer: '' });
  var learners = store.read('learners', {});
  var cur = store.read('current', null);
  var rulesMeta = store.read('rulesMeta', { status: 'unreviewed', reviewed_by: '', date: '' });

  var last = null;          // last analysis result
  var lastInput = null;     // { text, reading, mode, passageId, seconds }
  var tapMarked = {};       // word index -> true, in tap mode
  var timer = { running: false, startedAt: 0, seconds: 0, id: 0 };

  function $(id) { return document.getElementById(id); }
  function t(k) { return I.t(settings.lang, k); }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') n.className = attrs[k];
        else if (k === 'text') n.textContent = attrs[k];
        else n.setAttribute(k, attrs[k]);
      });
    }
    (kids || []).forEach(function (c) {
      if (c == null) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function fmtDate(ts) {
    try {
      return new Date(ts).toLocaleString(settings.lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
    } catch (e) { return new Date(ts).toISOString().slice(0, 16).replace('T', ' '); }
  }
  function pct(x) { return Math.round(x * 100) + '%'; }

  // ---------------------------------------------------------------- learners

  function learner() { return cur && learners[cur] ? learners[cur] : null; }
  function saveLearners() {
    if (!store.write('learners', learners)) alert(t('quotaError'));
  }
  function ensureLearner() {
    if (learner()) return learner();
    var code = 'L' + (Object.keys(learners).length + 1);
    learners[code] = { created: Date.now(), sessions: [], acc: {}, note: '' };
    cur = code;
    saveLearners();
    store.write('current', cur);
    LOG.append('learner_add', { code: code, auto: true });
    renderLearnerSelect();
    return learners[code];
  }
  function renderLearnerSelect() {
    var s = $('learner');
    clear(s);
    Object.keys(learners).forEach(function (code) {
      s.appendChild(el('option', { value: code, text: code }));
    });
    if (cur) s.value = cur;
  }

  // ---------------------------------------------------------------- language

  function applyLanguage() {
    I.apply(document, settings.lang);
    $('btnLang').textContent = t('langName');
    $('appTitle').textContent = t('appTitle');
    $('version').textContent = VERSION;
    buildDialectSelect();
    buildPassageSelect();
    renderModeHint();
    renderTarget();
    renderResult();
    renderPlan();
    renderLog();
    renderRulesStatus();
  }

  function buildDialectSelect() {
    var map = [['none', 'dialectNone'], ['egypt', 'dialectEgypt'], ['gulf', 'dialectGulf']];
    var s = $('dialect'), keep = s.value || settings.dialect;
    clear(s);
    map.forEach(function (m) { s.appendChild(el('option', { value: m[0], text: t(m[1]) })); });
    s.value = keep || 'none';
    var s2 = $('setDialect'), keep2 = s2.value || settings.dialect;
    clear(s2);
    map.forEach(function (m) { s2.appendChild(el('option', { value: m[0], text: t(m[1]) })); });
    s2.value = keep2 || 'none';
  }

  function buildPassageSelect() {
    var s = $('passage'), keep = s.value;
    clear(s);
    D.PASSAGES.forEach(function (p, i) {
      s.appendChild(el('option', { value: p.id, text: (i + 1) + ' - L' + p.level }));
    });
    if (keep && D.PASSAGES.some(function (p) { return p.id === keep; })) s.value = keep;
  }

  // ---------------------------------------------------------------- read pane

  function mode() {
    var r = document.querySelector('input[name=mode]:checked');
    return r ? r.value : 'typed';
  }
  function currentText() {
    var custom = $('custom').value.trim();
    if (custom) return custom;
    var id = $('passage').value;
    var p = D.PASSAGES.filter(function (x) { return x.id === id; })[0];
    return p ? p.text : '';
  }
  function renderModeHint() {
    $('modeHint').textContent = t(mode() === 'tap' ? 'modeHintTap' : 'modeHintTyped');
    $('readWrap').classList.toggle('hidden', mode() === 'tap');
    $('tapBar').classList.toggle('hidden', mode() !== 'tap');
  }
  function renderTarget() {
    var box = $('target');
    clear(box);
    box.className = 'target' + (mode() === 'tap' ? ' tapmode' : '');
    var text = currentText();
    if (!text) { box.appendChild(el('span', { class: 'hint', text: t('needText') })); return; }
    var words = E.tokens(text);
    words.forEach(function (w, i) {
      var chip = el('span', { class: 'w', text: w, 'data-i': String(i) });
      if (tapMarked[i]) chip.classList.add('marked');
      if (mode() === 'tap') {
        chip.addEventListener('click', function () {
          if (tapMarked[i]) delete tapMarked[i]; else tapMarked[i] = true;
          chip.classList.toggle('marked');
          $('tapCount').textContent = String(Object.keys(tapMarked).length);
        });
      }
      box.appendChild(chip);
      box.appendChild(document.createTextNode(' '));
    });
    $('tapCount').textContent = String(Object.keys(tapMarked).length);
  }

  function startTimer() {
    if (timer.running) {
      clearInterval(timer.id);
      timer.running = false;
      $('btnTimer').textContent = t('timerStart');
      return;
    }
    timer.running = true;
    timer.startedAt = Date.now();
    $('btnTimer').textContent = t('timerStop');
    timer.id = setInterval(function () {
      timer.seconds = (Date.now() - timer.startedAt) / 1000;
      $('timerOut').textContent = Math.round(timer.seconds) + ' ' + t('secondsLabel');
    }, 250);
  }
  function resetTimer() {
    clearInterval(timer.id);
    timer = { running: false, startedAt: 0, seconds: 0, id: 0 };
    $('timerOut').textContent = '';
    $('btnTimer').textContent = t('timerStart');
  }

  function analyze() {
    var text = currentText();
    if (!text) { alert(t('needText')); return; }
    if (E.tokens(text).length > 250) { alert(t('tooLong')); return; }
    var m = mode();
    var res;
    if (m === 'tap') {
      var idx = Object.keys(tapMarked).map(Number);
      if (!idx.length) { alert(t('needTap')); return; }
      res = E.tapAnalysis(text, idx);
      lastInput = { text: text, reading: '', mode: 'tap', passageId: $('passage').value, seconds: 0 };
      LOG.append('tap_analyze', { words: res.words, marked: res.errorWords, rate: Math.round(res.errorRate * 100), dialect: 'none' });
    } else {
      var reading = $('read').value.trim();
      if (!reading) { alert(t('needReading')); return; }
      if (timer.running) { clearInterval(timer.id); timer.running = false; timer.seconds = (Date.now() - timer.startedAt) / 1000; $('btnTimer').textContent = t('timerStart'); }
      res = E.analyze(text, reading, { dialect: $('dialect').value, seconds: timer.seconds });
      if (!res) { alert(t('needReading')); return; }
      lastInput = { text: text, reading: reading, mode: 'typed', passageId: $('passage').value, seconds: timer.seconds };
      LOG.append('analyze', {
        words: res.words, errorWords: res.errorWords, rate: Math.round(res.errorRate * 100),
        score: res.risk.score, level: res.risk.level, dialect: res.dialect,
        counts: res.counts, wpm: res.wpm
      });
    }
    if (!res) return;
    last = res;
    var l = ensureLearner();
    var session = {
      id: 'S' + Date.now().toString(36),
      ts: Date.now(),
      mode: res.mode,
      passageId: lastInput.passageId,
      text: lastInput.text,
      reading: lastInput.reading,
      dialect: res.dialect,
      words: res.words,
      errorWords: res.errorWords,
      errorRate: res.errorRate,
      counts: res.counts,
      patterns: res.patterns,
      dialectNotes: res.dialectNotes,
      orthoNotes: res.orthoNotes,
      wordLog: res.wordLog,
      wpm: res.wpm,
      seconds: res.seconds,
      risk: res.risk
    };
    l.sessions.push(session);
    saveLearners();
    last.session = session;
    renderResult();
    renderPlan();
    renderLog();
    switchTab('result');
  }

  // ---------------------------------------------------------------- result

  function renderResult() {
    var box = $('result');
    clear(box);
    if (!last) { box.appendChild(el('p', { class: 'hint', text: t('emptyResult') })); return; }

    var words = el('div', { class: 'words' });
    last.wordLog.forEach(function (w) {
      var cls = w.status === 'ok' ? 'ok' : w.status === 'dialect' ? 'dia' : w.status === 'ortho' ? 'ortho' : 'bad';
      var chip = el('span', { class: 'w ' + cls, title: w.read || '' }, [el('span', { class: 't', text: w.target || w.read })]);
      if (w.status !== 'ok') chip.appendChild(el('span', { class: 'r', text: w.read || '-' }));
      words.appendChild(chip);
      words.appendChild(document.createTextNode(' '));
    });
    box.appendChild(words);

    var legend = el('p', { class: 'legend' }, [
      el('span', { class: 'w ok', text: t('legendOk') }),
      el('span', { class: 'w bad', text: t('legendError') }),
      el('span', { class: 'w dia', text: t('legendDialect') }),
      el('span', { class: 'w ortho', text: t('legendOrtho') })
    ]);
    box.appendChild(legend);

    // Risk
    var rk = last.risk;
    box.appendChild(el('h3', { text: t('riskTitle') + ': ' + t('risk' + cap(rk.level)) + ' (' + rk.score + '/100)' }));
    var meter = el('div', { class: 'meter' }, [el('i', { class: rk.level, style: 'width:' + Math.max(2, Math.min(100, rk.score)) + '%' })]);
    box.appendChild(meter);
    box.appendChild(el('p', { class: 'hint', text: last.mode === 'tap' ? t('riskMethodTap') : t('riskMethod') }));

    var reasonName = { rate: 'reasonRate', repeated: 'reasonRepeated', pvshare: 'reasonPv', omission: 'reasonOmission', tapRate: 'reasonTapRate' };
    var tbl = el('table');
    tbl.appendChild(el('tr', null, [
      el('th', { text: '' }), el('th', { class: 'num', text: t('colValue') }), el('th', { class: 'num', text: t('colPoints') })
    ]));
    rk.reasons.forEach(function (r) {
      var label = t(reasonName[r.code] || r.code);
      var val = String(r.value) + (r.keys && r.keys.length ? ' (' + r.keys.join(' , ') + ')' : '');
      tbl.appendChild(el('tr', null, [
        el('td', { text: label }),
        el('td', { class: 'num', text: val }),
        el('td', { class: 'num', dir: 'ltr', text: '+' + r.points + ' / ' + r.cap })
      ]));
    });
    box.appendChild(tbl);
    box.appendChild(el('p', { class: 'hint', text: t('scoreExplain') }));

    // Error counts
    var types = Object.keys(last.counts || {});
    if (types.length) {
      box.appendChild(el('h3', { text: t('countsTitle') }));
      var ct = el('table');
      types.forEach(function (k) {
        ct.appendChild(el('tr', null, [
          el('td', { text: typeName(k) }),
          el('td', { class: 'num', text: String(last.counts[k]) })
        ]));
      });
      box.appendChild(ct);
    }

    // Repeated patterns
    box.appendChild(el('h3', { text: t('patternsTitle') }));
    if (last.patterns && last.patterns.length) {
      var pt = el('table');
      last.patterns.forEach(function (p) {
        pt.appendChild(el('tr', null, [
          el('td', { dir: 'ltr', text: p.key.split('>').join(' / ') }),
          el('td', { class: 'num', text: String(p.count) })
        ]));
      });
      box.appendChild(pt);
    } else {
      box.appendChild(el('p', { class: 'hint', text: t('noPatterns') }));
    }

    // Dialect and spelling notes
    box.appendChild(el('h3', { text: t('dialectTitle') }));
    if (last.dialectNotes && last.dialectNotes.length) {
      box.appendChild(el('p', { text: last.dialectNotes.map(function (d) { return d.target + ' -> ' + d.read; }).join(' , ') }));
    } else {
      box.appendChild(el('p', { class: 'hint', text: t('noDialect') }));
    }
    box.appendChild(el('h3', { text: t('orthoTitle') }));
    if (last.orthoNotes && last.orthoNotes.length) {
      box.appendChild(el('p', { text: last.orthoNotes.map(function (d) { return d.target + ' -> ' + d.read; }).join(' , ') }));
    } else {
      box.appendChild(el('p', { class: 'hint', text: t('noOrtho') }));
    }

    // Every error in detail
    var errs = (last.wordLog || []).filter(function (w) { return w.status === 'error'; });
    if (errs.length) {
      box.appendChild(el('h3', { text: t('detailTitle') }));
      var dt = el('table');
      dt.appendChild(el('tr', null, [el('th', { text: t('detailSub') }), el('th', { text: t('colType') })]));
      errs.forEach(function (w) {
        dt.appendChild(el('tr', null, [
          el('td', { text: (w.target || '-') + ' -> ' + (w.read || '-') }),
          el('td', { text: w.types.map(typeName).join(' , ') })
        ]));
      });
      box.appendChild(dt);
    }

    // Fluency
    box.appendChild(el('h3', { text: t('fluencyTitle') }));
    box.appendChild(el('p', { class: 'hint', text: last.wpm ? (last.wpm + ' ' + t('wpmLabel') + ' (' + Math.round(last.seconds) + ' ' + t('secondsLabel') + ')') : t('noFluency') }));
  }

  function typeName(k) {
    var map = {
      phonological: 'typePhonological', visual: 'typeVisual', order: 'typeOrder',
      orthographic: 'typeOrthographic', letter_omission: 'typeLetterOmission',
      letter_addition: 'typeLetterAddition', word_omission: 'typeWordOmission',
      word_addition: 'typeWordAddition', morphological: 'typeMorphological',
      stumble: 'typeStumble', other: 'typeOther'
    };
    return t(map[k] || 'typeOther');
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ---------------------------------------------------------------- practice

  function renderPlan() {
    var box = $('plan');
    clear(box);
    var l = learner();
    if (!last || !last.patterns) { box.appendChild(el('p', { class: 'hint', text: t('planEmpty') })); return; }
    var plan = P.buildPlan(D, last.patterns, l ? l.acc : {});
    var parent = el('div', { class: 'parent' }, [
      el('b', { text: t('parentTitle') }),
      el('div', { text: t('parent1') }),
      el('div', { text: t('parent2') }),
      el('div', { text: t('parent3') })
    ]);
    box.appendChild(parent);
    if (!plan.length) { box.appendChild(el('p', { class: 'hint', text: t('planEmpty') })); return; }
    box.appendChild(el('p', { class: 'hint', text: t('planIntro') }));
    plan.forEach(function (item) { box.appendChild(quiz(item)); });
    LOG.append('plan_built', { groups: plan.map(function (p) { return p.group; }) });
  }

  function quiz(item) {
    var l = ensureLearner();
    var card = el('div', { class: 'quiz' });
    var head = el('div');
    head.appendChild(el('b', { text: t('exerciseTitle') + ' (' + item.group.split('').join(' / ') + ')' }));
    card.appendChild(head);
    var accLine = el('div', { class: 'hint small' });
    function showAcc() {
      var a = l.acc[item.group];
      accLine.textContent = a && a.n ? t('accuracyLabel') + ': ' + Math.round(100 * a.ok / a.n) + '%' : '';
    }
    showAcc();
    card.appendChild(accLine);
    card.appendChild(el('div', { class: 'hint', text: t('exerciseHint') }));

    var opts = el('div', { class: 'opts' });
    var fb = el('span', { class: 'fb' });
    function next() {
      clear(opts);
      fb.textContent = '';
      fb.className = 'fb';
      var pair = item.pairs[Math.floor(Math.random() * item.pairs.length)];
      var answer = Math.random() < 0.5 ? 0 : 1;
      pair.forEach(function (w, i) {
        var b = el('button', { type: 'button', text: w });
        b.addEventListener('click', function () {
          var ok = i === answer;
          P.recordQuiz(l.acc, item.group, ok);
          saveLearners();
          showAcc();
          fb.textContent = ok ? t('feedbackOk') : t('feedbackNo') + pair[answer];
          fb.className = 'fb ' + (ok ? 'g' : 'r');
          LOG.append('exercise_answer', { group: item.group, pair: pair.join('/'), ok: ok });
          setTimeout(next, 900);
        });
        opts.appendChild(b);
      });
    }
    next();
    card.appendChild(opts);
    card.appendChild(fb);
    return card;
  }

  // ---------------------------------------------------------------- log pane

  function renderLog() {
    var l = learner();
    var sessions = l ? l.sessions : [];
    var cards = $('statCards');
    clear(cards);
    var avg = sessions.length ? sessions.reduce(function (s, x) { return s + (x.words ? x.errorWords / x.words : 0); }, 0) / sessions.length : 0;
    var lastS = sessions[sessions.length - 1];
    var ex = LOG.list('exercise_answer').length;
    [
      [t('statSessions'), String(sessions.length)],
      [t('statAvgRate'), sessions.length ? pct(avg) : '-'],
      [t('statLast'), lastS ? fmtDate(lastS.ts) : '-'],
      [t('statExercises'), String(ex)]
    ].forEach(function (pair) {
      cards.appendChild(el('div', { class: 'stat' }, [el('b', { text: pair[1] }), el('span', { class: 'hint', text: pair[0] })]));
    });

    renderTrend(sessions);
    renderSessions(sessions);
    renderConfusions(sessions);

    var note = $('learnerNote');
    note.value = l ? (l.note || '') : '';
    note.disabled = !l;

    renderLogTable();
    $('storageUsed').textContent = store.usage().chars.toLocaleString() + ' chars';
  }

  function renderTrend(sessions) {
    var box = $('trend');
    clear(box);
    var pts = P.trend(sessions);
    if (pts.length < 2) { box.appendChild(el('p', { class: 'hint', text: t('noSessions') })); return; }
    var W = 600, H = 140, pad = 24;
    var max = Math.max(0.1, Math.max.apply(null, pts.map(function (p) { return p.rate; })));
    var step = pts.length > 1 ? (W - pad * 2) / (pts.length - 1) : 0;
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('role', 'img');
    var line = [];
    pts.forEach(function (p, i) {
      var x = pad + i * step;
      var y = H - pad - (p.rate / max) * (H - pad * 2);
      line.push(x + ',' + y);
      var c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 3.5);
      c.setAttribute('fill', '#0f6b5c');
      svg.appendChild(c);
    });
    var pl = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    pl.setAttribute('points', line.join(' '));
    pl.setAttribute('fill', 'none');
    pl.setAttribute('stroke', '#0f6b5c');
    pl.setAttribute('stroke-width', '2');
    svg.appendChild(pl);
    function label(x, y, txt, anchor) {
      var tx = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      tx.setAttribute('x', x); tx.setAttribute('y', y);
      tx.setAttribute('font-size', '12');
      tx.setAttribute('fill', '#5a6b68');
      tx.setAttribute('text-anchor', anchor || 'middle');
      tx.textContent = txt;
      svg.appendChild(tx);
    }
    pts.forEach(function (p, i) {
      if (i !== 0 && i !== pts.length - 1) return;
      var x = pad + i * step;
      var y = H - pad - (p.rate / max) * (H - pad * 2) - 8;
      label(x, y, Math.round(p.rate * 100) + '%');
    });
    var axis = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    axis.setAttribute('x1', pad); axis.setAttribute('y1', H - pad);
    axis.setAttribute('x2', W - pad); axis.setAttribute('y2', H - pad);
    axis.setAttribute('stroke', '#999');
    svg.appendChild(axis);
    box.appendChild(svg);
  }

  function renderSessions(sessions) {
    var box = $('sessions');
    clear(box);
    if (!sessions.length) { box.appendChild(el('p', { class: 'hint', text: t('noSessions') })); return; }
    var tbl = el('table');
    tbl.appendChild(el('tr', null, [
      el('th', { text: t('colDate') }), el('th', { text: t('colPassage') }),
      el('th', { class: 'num', text: t('colWords') }), el('th', { class: 'num', text: t('colRate') }),
      el('th', { text: t('colRisk') }), el('th', { text: t('colMode') }),
      el('th', { class: 'num', text: t('colWpm') }), el('th', { text: '' })
    ]));
    sessions.slice().reverse().slice(0, 20).forEach(function (s) {
      var view = el('button', { class: 'link', type: 'button', text: '↗' });
      view.addEventListener('click', function () {
        last = {
          mode: s.mode, dialect: s.dialect, words: s.words, letters: 0, errorWords: s.errorWords,
          errorRate: s.errorRate, counts: s.counts, patterns: s.patterns, dialectNotes: s.dialectNotes,
          orthoNotes: s.orthoNotes || [], wordLog: s.wordLog, wpm: s.wpm, seconds: s.seconds, risk: s.risk,
          session: s
        };
        lastInput = { text: s.text, reading: s.reading, mode: s.mode, passageId: s.passageId, seconds: s.seconds };
        renderResult();
        renderPlan();
        switchTab('result');
      });
      tbl.appendChild(el('tr', null, [
        el('td', { text: fmtDate(s.ts) }),
        el('td', { text: s.passageId || 'custom' }),
        el('td', { class: 'num', text: String(s.words) }),
        el('td', { class: 'num', text: String(Math.round(s.errorRate * 100)) }),
        el('td', null, [el('span', { class: 'badge ' + s.risk.level, text: t('risk' + cap(s.risk.level)) })]),
        el('td', { text: s.mode === 'tap' ? t('modeTap') : t('modeTyped') }),
        el('td', { class: 'num', text: s.wpm ? String(s.wpm) : '-' }),
        el('td', null, [view])
      ]));
    });
    box.appendChild(tbl);
    var p = P.pilot(sessions);
    if (p) {
      var line = t('pilotText').replace('{n}', p.n).replace('{a}', p.before).replace('{b}', p.after);
      box.appendChild(el('p', { class: 'hint', text: line }));
    }
  }

  function renderConfusions(sessions) {
    var box = $('topConf');
    clear(box);
    var top = P.topConfusions(sessions, 8);
    if (!top.length) { box.appendChild(el('p', { class: 'hint', text: t('noConf') })); return; }
    var tbl = el('table');
    top.forEach(function (c) {
      tbl.appendChild(el('tr', null, [
        el('td', { dir: 'ltr', text: c.key.split('>').join(' / ') }),
        el('td', { class: 'num', text: String(c.count) })
      ]));
    });
    box.appendChild(tbl);
  }

  function renderLogTable() {
    var box = $('logTable');
    clear(box);
    var filter = $('logFilter').value;
    var rows = LOG.list(filter).slice(-60).reverse();
    if (!rows.length) { box.appendChild(el('p', { class: 'hint', text: '-' })); return; }
    var tbl = el('table');
    tbl.appendChild(el('tr', null, [el('th', { text: t('colDate') }), el('th', { text: '' }), el('th', { text: '' })]));
    rows.forEach(function (r) {
      tbl.appendChild(el('tr', null, [
        el('td', { class: 'mono', text: fmtDate(r.ts) }),
        el('td', { text: r.type }),
        el('td', { class: 'data mono', text: JSON.stringify(r.data) })
      ]));
    });
    box.appendChild(tbl);
  }

  // ---------------------------------------------------------------- exports

  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
    LOG.append('export', { file: name, bytes: text.length });
  }

  function exportSessions() {
    var l = ensureLearner();
    download('qaraa-sessions-' + cur + '.json', JSON.stringify({
      format: 'qaraa-sessions-1', app: VERSION, learner: cur, exported: Date.now(),
      acc: l.acc, note: l.note || '', sessions: l.sessions
    }, null, 1));
  }
  function exportLog() { download('qaraa-log.json', LOG.toJson()); }
  function exportCsv() { download('qaraa-log.csv', LOG.toCsv(), 'text/csv;charset=utf-8'); }
  function exportDataset() {
    if (!settings.reviewer) { alert(t('datasetNeed')); return; }
    var l = ensureLearner();
    var rows = l.sessions.filter(function (s) { return s.mode === 'typed'; }).map(function (s) {
      return JSON.stringify(E.exportRow(s, { child: cur, annotator: settings.reviewer, consent: true }));
    });
    if (!rows.length) { alert(t('noSessions')); return; }
    download('qaraa-verification-' + cur + '.jsonl', rows.join('\n') + '\n', 'application/x-ndjson');
    LOG.append('dataset_export', { rows: rows.length, reviewer: settings.reviewer });
  }

  // ---------------------------------------------------------------- report

  function printReport() {
    if (!last) return;
    var area = $('printArea');
    clear(area);
    var wrap = el('div', { class: 'report' });
    wrap.appendChild(el('h2', { text: t('printTitle') + ' - ' + t('appTitle') }));
    wrap.appendChild(el('p', { text: t('printDate') + ': ' + fmtDate(Date.now()) + '  |  ' + t('printLearner') + ': ' + (cur || '-') }));
    wrap.appendChild(el('p', null, [el('b', { text: t('printPassage') + ': ' }), lastInput ? lastInput.text : '']));
    if (lastInput && lastInput.reading) wrap.appendChild(el('p', null, [el('b', { text: t('printReading') + ': ' }), lastInput.reading]));

    var rk = last.risk;
    wrap.appendChild(el('p', null, [el('b', { text: t('riskTitle') + ': ' }), t('risk' + cap(rk.level)) + ' (' + rk.score + '/100)']));
    var reasonName = { rate: 'reasonRate', repeated: 'reasonRepeated', pvshare: 'reasonPv', omission: 'reasonOmission', tapRate: 'reasonTapRate' };
    var ul = el('ul');
    rk.reasons.forEach(function (r) {
      ul.appendChild(el('li', { text: t(reasonName[r.code] || r.code) + ': ' + r.value + ' (+' + r.points + '/' + r.cap + ')' }));
    });
    wrap.appendChild(ul);

    wrap.appendChild(el('p', { text: t('countsTitle') + ': ' + Object.keys(last.counts || {}).map(function (k) { return typeName(k) + ' ' + last.counts[k]; }).join(' | ') }));
    if (last.patterns && last.patterns.length) {
      wrap.appendChild(el('p', { text: t('patternsTitle') + ': ' + last.patterns.map(function (p) { return p.key.split('>').join('/') + ' x' + p.count; }).join(' , ') }));
    }
    if (last.dialectNotes && last.dialectNotes.length) {
      wrap.appendChild(el('p', { text: t('dialectTitle') + ': ' + last.dialectNotes.map(function (d) { return d.target + ' -> ' + d.read; }).join(' , ') }));
    }
    wrap.appendChild(el('h3', { text: t('printPlan') }));
    wrap.appendChild(el('p', { text: t('parent1') }));
    wrap.appendChild(el('p', { text: t('parent2') }));
    wrap.appendChild(el('p', { text: t('parent3') }));
    if (last.patterns && last.patterns.length) {
      var groups = {};
      last.patterns.forEach(function (p) { groups[p.key] = true; });
      wrap.appendChild(el('p', { text: Object.keys(groups).join(' , ') }));
    }
    wrap.appendChild(el('p', { class: 'hint', text: t('printDisclaimer') }));
    wrap.appendChild(el('div', { class: 'sign' }, [
      el('div', { text: t('printTeacherSign') }),
      el('div', { text: t('printParentSign') })
    ]));
    area.appendChild(wrap);
    LOG.append('report_print', { learner: cur, score: last.risk.score, level: last.risk.level });
    window.print();
  }

  // ---------------------------------------------------------------- settings

  function openSettings() {
    $('setLang').value = settings.lang;
    $('setDialect').value = settings.dialect;
    $('setFont').value = String(settings.font);
    $('setContrast').checked = !!settings.contrast;
    $('reviewer').value = settings.reviewer || '';
    renderRulesStatus();
    $('storageUsed').textContent = store.usage().chars.toLocaleString() + ' chars';
    $('settings').showModal();
  }
  function saveSettings() {
    store.write('settings', settings);
    applyLook();
    LOG.append('settings', { lang: settings.lang, dialect: settings.dialect, font: settings.font, contrast: settings.contrast });
  }
  function applyLook() {
    document.documentElement.style.setProperty('--fs', settings.font + '%');
    document.body.classList.toggle('contrast', !!settings.contrast);
  }
  function renderRulesStatus() {
    var txt = rulesMeta.status === 'unreviewed' ? t('rulesUnreviewed') : rulesMeta.status + ' - ' + t('rulesReviewed') + ' ' + (rulesMeta.reviewed_by || '-') + ' ' + (rulesMeta.date || '');
    $('rulesStatus').textContent = txt;
  }

  // ---------------------------------------------------------------- tabs

  function switchTab(name) {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.pane'), function (p) {
      p.classList.toggle('active', p.id === 'pane-' + name);
    });
  }

  // ---------------------------------------------------------------- wiring

  function init() {
    LOG.append('app_open', { version: VERSION, lang: settings.lang, storage: store.usage().chars });
    applyLook();
    ensureLearner();
    renderLearnerSelect();
    applyLanguage();

    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('input[name=mode]'), function (r) {
      r.addEventListener('change', function () { tapMarked = {}; renderModeHint(); renderTarget(); });
    });
    $('passage').addEventListener('change', function () { tapMarked = {}; renderTarget(); });
    $('custom').addEventListener('input', function () { tapMarked = {}; renderTarget(); });
    $('btnTapClear').addEventListener('click', function () { tapMarked = {}; renderTarget(); });
    $('btnTimer').addEventListener('click', startTimer);
    $('btnTimerReset').addEventListener('click', resetTimer);
    $('btnAnalyze').addEventListener('click', analyze);
    $('btnPrint').addEventListener('click', printReport);

    $('btnDemoA').addEventListener('click', function () { loadDemo(0); });
    $('btnDemoB').addEventListener('click', function () { loadDemo(1); });

    $('btnLang').addEventListener('click', function () {
      settings.lang = settings.lang === 'ar' ? 'en' : 'ar';
      saveSettings();
      applyLanguage();
    });
    $('btnSettings').addEventListener('click', openSettings);
    $('setLang').addEventListener('change', function () { settings.lang = $('setLang').value; saveSettings(); applyLanguage(); });
    $('setDialect').addEventListener('change', function () { settings.dialect = $('setDialect').value; $('dialect').value = settings.dialect; saveSettings(); });
    $('setFont').addEventListener('input', function () { settings.font = Number($('setFont').value); saveSettings(); });
    $('setContrast').addEventListener('change', function () { settings.contrast = $('setContrast').checked; saveSettings(); });
    $('reviewer').addEventListener('change', function () { settings.reviewer = $('reviewer').value.trim().slice(0, 24); saveSettings(); });

    $('learner').addEventListener('change', function () {
      cur = $('learner').value;
      store.write('current', cur);
      LOG.append('learner_switch', { code: cur });
      last = null;
      renderResult();
      renderPlan();
      renderLog();
    });
    $('btnNewLearner').addEventListener('click', function () {
      var code = (prompt(t('learnerPrompt')) || '').trim();
      if (!code) return;
      if (!learners[code]) learners[code] = { created: Date.now(), sessions: [], acc: {}, note: '' };
      cur = code;
      saveLearners();
      store.write('current', cur);
      LOG.append('learner_add', { code: code, auto: false });
      renderLearnerSelect();
      last = null;
      renderResult();
      renderPlan();
      renderLog();
    });

    $('btnSaveNote').addEventListener('click', function () {
      var l = ensureLearner();
      l.note = $('learnerNote').value.slice(0, 2000);
      saveLearners();
      LOG.append('note', { learner: cur, chars: l.note.length });
      $('noteMsg').textContent = t('saved');
      setTimeout(function () { $('noteMsg').textContent = ''; }, 1500);
    });

    $('logFilter').addEventListener('change', renderLogTable);
    $('btnExportSessions').addEventListener('click', exportSessions);
    $('btnExportLog').addEventListener('click', exportLog);
    $('btnExportCsv').addEventListener('click', exportCsv);
    $('btnExportDataset').addEventListener('click', exportDataset);
    $('btnWipe').addEventListener('click', function () {
      if (!confirm(t('wipeQ'))) return;
      store.wipe();
      learners = {};
      cur = null;
      settings = { lang: settings.lang, dialect: 'none', font: 100, contrast: false, reviewer: '' };
      rulesMeta = { status: 'unreviewed', reviewed_by: '', date: '' };
      last = null;
      lastInput = null;
      tapMarked = {};
      store.write('settings', settings);
      applyLook();
      ensureLearner();
      renderLearnerSelect();
      applyLanguage();
      renderLog();
      alert(t('wiped'));
    });

    $('btnRulesExport').addEventListener('click', function () {
      download('qaraa-rules.json', JSON.stringify(R.snapshot(E, D, rulesMeta), null, 1));
    });
    $('rulesImport').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) { alert(t('badFile')); return; }
      f.text().then(function (txt) {
        var obj;
        try { obj = JSON.parse(txt); } catch (err) { alert(t('rulesBad') + 'JSON'); return; }
        var res = R.apply(E, D, obj);
        if (!res.ok) { alert(t('rulesBad') + res.errors.join('; ')); return; }
        rulesMeta = { status: res.status, reviewed_by: res.reviewed_by, date: res.date };
        store.write('rulesMeta', rulesMeta);
        LOG.append('rules_import', { status: res.status, reviewed_by: res.reviewed_by, passages: D.PASSAGES.length });
        buildPassageSelect();
        renderTarget();
        renderRulesStatus();
        renderPlan();
        alert(t('rulesOk'));
      }).catch(function () { alert(t('badFile')); });
    });

    // Keep the timer display honest if the tab was left running.
    setInterval(function () {
      if (timer.running) $('timerOut').textContent = Math.round((Date.now() - timer.startedAt) / 1000) + ' ' + t('secondsLabel');
    }, 1000);
  }

  function loadDemo(i) {
    var d = D.DEMOS[i];
    if (!d) return;
    $('custom').value = '';
    $('passage').value = d.passage;
    tapMarked = {};
    renderTarget();
    var typed = document.querySelector('input[name=mode][value=typed]');
    typed.checked = true;
    renderModeHint();
    renderTarget();
    $('read').value = d.read;
    $('dialect').value = settings.dialect || 'none';
    LOG.append('demo_load', { demo: d.id });
    analyze();
  }

  init();
})();
