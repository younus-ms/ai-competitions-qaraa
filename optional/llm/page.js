/* Page controller for the optional local-model second opinion. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function run() {
    var passage = $('passage').value.trim();
    var reading = $('reading').value.trim();
    var dialect = $('dialect').value;
    var out = $('out');
    clear(out);
    if (!passage || !reading) { out.appendChild(el('p', { class: 'err', text: 'اكتب النص وما قرأه الطفل.' })); return; }

    var rules = QE.analyze(passage, reading, { dialect: dialect });
    out.appendChild(el('p', { text: 'القواعد: ' + rules.errorWords + ' كلمة بها خطأ من ' + rules.words + ' (المؤشر ' + rules.risk.score + ')' }));

    out.appendChild(el('p', { class: 'hint', text: 'جاري سؤال النموذج المحلي…' }));
    QL.ask({ endpoint: $('endpoint').value, model: $('model').value }, passage, reading, dialect).then(function (res) {
      clear(out);
      out.appendChild(el('p', { text: 'القواعد: ' + rules.errorWords + ' كلمة بها خطأ من ' + rules.words + ' (المؤشر ' + rules.risk.score + ')' }));
      if (!res.ok) {
        out.appendChild(el('p', { class: 'err', text: 'تعذر الوصول للنموذج: ' + res.error + ' — النتيجة من القواعد فقط.' }));
        return;
      }
      var diff = QL.compare(rules.wordLog, res.words);
      if (!diff.length) {
        out.appendChild(el('p', { class: 'ok', text: 'النموذج يوافق القواعد في كل الكلمات.' }));
      } else {
        out.appendChild(el('p', { class: 'hint', text: 'اختلافات بين القواعد والنموذج (راجعها بنفسك، النموذج لا يغيّر الدرجة):' }));
        var t = el('table');
        t.appendChild(el('tr', null, [el('th', { text: 'الكلمة' }), el('th', { text: 'ما قرأه' }), el('th', { text: 'القواعد' }), el('th', { text: 'النموذج' })]));
        diff.forEach(function (d) {
          t.appendChild(el('tr', null, [el('td', { text: d.target }), el('td', { text: d.read || '-' }), el('td', { text: d.rule }), el('td', { text: d.llm })]));
        });
        out.appendChild(t);
      }
      out.appendChild(el('p', { class: 'hint', text: 'رأي النموذج استشاري فقط. الرقم والتصنيف المعتمد يبقيان من القواعد.' }));
    });
  }

  $('run').addEventListener('click', run);
  $('endpoint').addEventListener('change', function () {
    $('warn').textContent = QL.isLocal($('endpoint').value) ? '' : 'العنوان يجب أن يكون على هذا الجهاز (localhost).';
  });
})();
