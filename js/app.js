/* SP Vocabulary Builder — all data stays in this browser (localStorage).
   No account, no upload, no server. */
(function () {
  "use strict";
  var KEY = "spvocab_v1";
  var POS = ["noun", "verb", "adjective", "adverb"];

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "w" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $(id) { return document.getElementById(id); }
  function norm(s) { return String(s || "").trim().toLowerCase(); }

  /* ---------- state ---------- */
  function seedState() {
    var cols = (window.SPVOCAB_SEED || []).map(function (c) {
      return {
        id: c.id, name: c.name,
        words: c.words.map(function (w) {
          return { id: uid(), word: w.word, pos: w.pos, definition: w.definition,
            example: w.example || "", synonyms: (w.synonyms || []).slice(),
            seen: 0, correct: 0, wrong: 0, difficult: false, createdAt: Date.now() };
        })
      };
    });
    return { collections: cols, selectedId: cols.length ? cols[0].id : null };
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) { var s = seedState(); save(s); return s; }
      var d = JSON.parse(raw);
      if (!d || !Array.isArray(d.collections)) throw new Error("bad data");
      return d;
    } catch (e) {
      var fresh = seedState();
      save(fresh);
      return fresh;
    }
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

  var state = load();
  var ui = { mode: "learn", search: "", posFilter: "", sort: "az", difficultFirst: true,
    cardIndex: 0, flipped: false, quiz: null, spell: null };

  function selectedCol() {
    var c = state.collections.find(function (x) { return x.id === state.selectedId; });
    if (!c && state.collections.length) { state.selectedId = state.collections[0].id; return state.collections[0]; }
    return c || null;
  }
  function allWords() {
    var out = [];
    state.collections.forEach(function (c) {
      c.words.forEach(function (w) { out.push({ col: c, word: w }); });
    });
    return out;
  }
  function accuracy(w) {
    var t = w.correct + w.wrong;
    return t === 0 ? null : Math.round((w.correct / t) * 100);
  }
  function statusOf(w) {
    if (w.correct >= 3 && accuracy(w) !== null && accuracy(w) >= 70) return "mastered";
    if (w.difficult || (accuracy(w) !== null && accuracy(w) < 60)) return "difficult";
    if (w.seen > 0) return "learning";
    return "new";
  }
  function statusLabel(w) {
    var s = statusOf(w);
    return s === "mastered" ? "Mastered" : s === "difficult" ? "Difficult" : s === "learning" ? "Learning" : "New";
  }

  /* ---------- filtered list ---------- */
  function filteredWords() {
    var col = selectedCol();
    if (!col) return [];
    var q = norm(ui.search);
    var list = col.words.filter(function (w) {
      if (ui.posFilter && w.pos !== ui.posFilter) return false;
      if (!q) return true;
      return norm(w.word).includes(q) || norm(w.definition).includes(q) ||
        norm(w.example).includes(q) || (w.synonyms || []).some(function (s) { return norm(s).includes(q); });
    });
    if (ui.sort === "az") list.sort(function (a, b) { return a.word.localeCompare(b.word); });
    else if (ui.sort === "accuracy") list.sort(function (a, b) { return (accuracy(a) === null ? -1 : accuracy(a)) - (accuracy(b) === null ? -1 : accuracy(b)); });
    else if (ui.sort === "newest") list.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    // Difficult-first last, so it groups without breaking the chosen order
    // (Array.sort is stable, so A-Z / accuracy order survives inside each group).
    if (ui.difficultFirst) {
      list.sort(function (a, b) { return statusOf(a) === "difficult" ? -1 : statusOf(b) === "difficult" ? 1 : 0; });
    }
    return list;
  }

  /* ---------- notices ---------- */
  function notice(msg, kind) {
    var el = $("notice");
    if (!el) return;
    el.textContent = msg;
    el.className = "notice " + (kind || "info");
    el.hidden = false;
    clearTimeout(notice._t);
    notice._t = setTimeout(function () { el.hidden = true; }, 5000);
  }

  /* ---------- render: sidebar + stats ---------- */
  function renderCollections() {
    var list = $("colList");
    if (!list) return;
    if (!state.collections.length) {
      list.innerHTML = '<li class="empty" style="padding:16px">No collections yet. Create your first collection below.</li>';
    } else {
      list.innerHTML = state.collections.map(function (c) {
        return '<li><button type="button" class="col-item" data-col="' + esc(c.id) + '"' +
          (c.id === state.selectedId ? ' aria-current="true"' : "") + '>' +
          '<span class="name">' + esc(c.name) + '</span>' +
          '<span class="count">' + c.words.length + ' word' + (c.words.length === 1 ? "" : "s") + '</span></button></li>';
      }).join("");
    }
    list.querySelectorAll("[data-col]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.selectedId = b.getAttribute("data-col");
        ui.cardIndex = 0; ui.flipped = false; ui.quiz = null; ui.spell = null;
        save(state); renderAll();
      });
    });
    var total = allWords().length;
    var mastered = allWords().filter(function (x) { return statusOf(x.word) === "mastered"; }).length;
    var seen = allWords().filter(function (x) { return x.word.seen > 0; }).length;
    var correct = allWords().reduce(function (a, x) { return a + x.word.correct; }, 0);
    var wrong = allWords().reduce(function (a, x) { return a + x.word.wrong; }, 0);
    var acc = correct + wrong === 0 ? "—" : Math.round((correct / (correct + wrong)) * 100) + "%";
    var stats = $("dashStats");
    if (stats) {
      stats.innerHTML =
        stat(total, "words in total") + stat(mastered, "mastered") +
        stat(seen, "words practised") + stat(acc, "overall accuracy");
    }
    var sel = $("selectedColName");
    var col = selectedCol();
    if (sel) sel.textContent = col ? col.name : "No collection";
  }
  function stat(v, label) {
    return '<div class="stat"><b>' + esc(String(v)) + '</b><span>' + esc(label) + '</span></div>';
  }

  /* ---------- render: word list ---------- */
  function renderWords() {
    var list = $("wordList");
    if (!list) return;
    var words = filteredWords();
    $("wordCount").textContent = words.length + " word" + (words.length === 1 ? "" : "s");
    if (!selectedCol()) {
      list.innerHTML = '<li class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg><p><b>No collection selected.</b><br>Create a collection to start adding words.</p></li>';
      return;
    }
    if (!selectedCol().words.length) {
      list.innerHTML = '<li class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg><p><b>This collection is empty.</b><br>Add your first word with the form below.</p></li>';
      return;
    }
    if (!words.length) {
      list.innerHTML = '<li class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><p><b>No words match your search.</b><br>Try a different word, or clear the filters.</p></li>';
      return;
    }
    list.innerHTML = words.map(function (w) {
      var acc = accuracy(w);
      var st = statusOf(w);
      return '<li class="word-item" data-id="' + esc(w.id) + '">' +
        '<div class="top"><span class="w">' + esc(w.word) + '</span>' +
        '<span class="pos">' + esc(w.pos) + '</span>' +
        '<span class="badge badge-' + st + '">' + statusLabel(w) + '</span>' +
        '<span class="acc">' + (acc === null ? "Not practised yet" : "Accuracy " + acc + "% · " + w.seen + " seen") + '</span></div>' +
        '<p class="def">' + esc(w.definition) + '</p>' +
        (w.example ? '<p class="ex">“' + esc(w.example) + '”</p>' : "") +
        (w.synonyms && w.synonyms.length ? '<p class="syn">Synonyms: ' + esc(w.synonyms.join(", ")) + '</p>' : "") +
        '<div class="actions">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="edit">Edit</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="toggle-diff">' + (w.difficult ? "Unmark difficult" : "Mark difficult") + '</button>' +
        '<button type="button" class="btn btn-danger btn-sm" data-act="delete">Delete</button>' +
        '</div></li>';
    }).join("");
    list.querySelectorAll(".word-item").forEach(function (li) {
      var id = li.getAttribute("data-id");
      li.querySelector('[data-act="edit"]').addEventListener("click", function () { openWordForm(id); });
      li.querySelector('[data-act="toggle-diff"]').addEventListener("click", function () {
        var col = selectedCol(); var w = col.words.find(function (x) { return x.id === id; });
        w.difficult = !w.difficult; save(state); renderAll();
        notice(w.difficult ? "“" + w.word + "” marked as difficult — it will come first in revision." : "“" + w.word + "” is no longer marked difficult.", "info");
      });
      li.querySelector('[data-act="delete"]').addEventListener("click", function () {
        var col = selectedCol(); var w = col.words.find(function (x) { return x.id === id; });
        if (!window.confirm('Delete the word "' + w.word + '"? This cannot be undone.')) return;
        col.words = col.words.filter(function (x) { return x.id !== id; });
        save(state); renderAll();
        notice('Deleted "' + w.word + '".', "info");
      });
    });
  }

  /* ---------- render: study panel ---------- */
  function renderStudy() {
    var panel = $("studyPanel");
    if (!panel) return;
    var words = filteredWords();
    document.querySelectorAll(".tab").forEach(function (t) {
      t.setAttribute("aria-selected", t.getAttribute("data-mode") === ui.mode ? "true" : "false");
    });
    if (ui.mode === "learn") return renderLearn(panel, words);
    if (ui.mode === "quiz") return renderQuiz(panel, words);
    return renderSpell(panel, words);
  }
  function studyHeader(words, title, hint) {
    return '<h2>' + esc(title) + '</h2><p class="muted small">' + esc(hint) + '</p>' +
      '<div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="' + words.length + '" aria-valuenow="' + Math.min(ui.cardIndex, words.length) + '"><div class="progress-fill" style="width:' + (words.length ? Math.round((Math.min(ui.cardIndex, words.length) / words.length) * 100) : 0) + '%"></div></div>' +
      '<p class="small muted">Card ' + (words.length ? Math.min(ui.cardIndex + 1, words.length) : 0) + ' of ' + words.length + '</p>';
  }
  function renderLearn(panel, words) {
    if (!words.length) {
      panel.innerHTML = '<h2>Learn with flashcards</h2><div class="empty"><p><b>Nothing to learn here yet.</b><br>Add words to this collection, or clear your search and filters.</p></div>';
      return;
    }
    if (ui.cardIndex >= words.length) ui.cardIndex = 0;
    var w = words[ui.cardIndex];
    var acc = accuracy(w);
    panel.innerHTML = studyHeader(words, "Learn with flashcards", "Tap the card to flip it. Mark each word so the difficult ones come back first.") +
      '<button type="button" class="flashcard" id="flipCard" aria-label="Flip the flashcard">' +
      (ui.flipped
        ? '<span><span class="pos">' + esc(w.pos) + '</span><span class="def" style="display:block;margin-top:8px">' + esc(w.definition) + '</span>' +
          (w.example ? '<span class="ex" style="display:block">“' + esc(w.example) + '”</span>' : "") +
          (w.synonyms && w.synonyms.length ? '<span class="syn" style="display:block;font-size:.9rem;margin-top:8px">Synonyms: ' + esc(w.synonyms.join(", ")) + '</span>' : "") +
          '<span class="hint">Tap to see the word again</span></span>'
        : '<span><span class="word">' + esc(w.word) + '</span>' +
          '<span class="hint" style="display:block">Tap to reveal the meaning · ' + (acc === null ? "not practised yet" : "accuracy " + acc + "%") + '</span></span>') +
      '</button>' +
      '<div class="toolbar">' +
      '<button type="button" class="btn btn-ghost" id="prevCard">Previous</button>' +
      '<button type="button" class="btn btn-gold" id="knowBtn">I know this</button>' +
      '<button type="button" class="btn btn-danger" id="dontKnowBtn">I don\'t know yet</button>' +
      '<button type="button" class="btn btn-ghost" id="nextCard">Next</button>' +
      '</div>';
    $("flipCard").addEventListener("click", function () { ui.flipped = !ui.flipped; renderStudy(); });
    $("prevCard").addEventListener("click", function () { ui.cardIndex = (ui.cardIndex - 1 + words.length) % words.length; ui.flipped = false; renderStudy(); });
    $("nextCard").addEventListener("click", function () { ui.cardIndex = (ui.cardIndex + 1) % words.length; ui.flipped = false; renderStudy(); });
    $("knowBtn").addEventListener("click", function () { mark(w, true); });
    $("dontKnowBtn").addEventListener("click", function () { mark(w, false); });
  }
  function mark(w, knew) {
    w.seen += 1;
    if (knew) { w.correct += 1; if (w.difficult && accuracy(w) !== null && accuracy(w) >= 70) w.difficult = false; }
    else { w.wrong += 1; w.difficult = true; }
    save(state);
    var words = filteredWords();
    ui.cardIndex = Math.min(ui.cardIndex + 1, Math.max(words.length - 1, 0));
    ui.flipped = false;
    renderAll();
    notice(knew ? "Well done — “" + w.word + "” marked as known." : "“" + w.word + "” marked difficult — it will come back first.", knew ? "ok" : "info");
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function newQuiz(words) {
    var pool = shuffle(words);
    var q = pool[0];
    var others = shuffle(allWords().map(function (x) { return x.word; }).filter(function (w) { return w.id !== q.id; }));
    var opts = shuffle([q].concat(others.slice(0, 3)));
    ui.quiz = { q: q, options: opts, answered: false, score: (ui.quiz ? ui.quiz.score : 0), total: (ui.quiz ? ui.quiz.total : 0) };
  }
  function renderQuiz(panel, words) {
    if (words.length < 4) {
      panel.innerHTML = '<h2>Multiple-choice quiz</h2><div class="empty"><p><b>You need at least 4 words in this collection for a quiz.</b><br>Add more words, or choose a bigger collection.</p></div>';
      return;
    }
    if (!ui.quiz || !words.some(function (w) { return w.id === ui.quiz.q.id; })) newQuiz(words);
    var qz = ui.quiz;
    panel.innerHTML = '<h2>Multiple-choice quiz</h2>' +
      '<p class="muted small">Score this session: ' + qz.score + ' correct out of ' + qz.total + ' answered. ' + (qz.total ? "Keep going — new words keep coming." : "Pick the correct meaning.") + '</p>' +
      '<div class="panel" style="background:var(--violet-soft);border-color:var(--violet)"><p class="eyebrow">What does this word mean?</p>' +
      '<p style="font-family:var(--serif);font-size:1.9rem;margin:0">' + esc(qz.q.word) + ' <span class="pos" style="color:var(--gold);font-style:italic;font-size:1rem">' + esc(qz.q.pos) + '</span></p></div>' +
      '<div id="quizOpts">' + qz.options.map(function (o) {
        var cls = "";
        if (qz.answered) cls = o.id === qz.q.id ? " correct" : (qz.picked === o.id ? " wrong" : "");
        return '<button type="button" class="quiz-opt' + cls + '" data-opt="' + esc(o.id) + '"' + (qz.answered ? " disabled" : "") + '>' + esc(o.definition) + '</button>';
      }).join("") + '</div>' +
      (qz.answered
        ? '<p class="notice ' + (qz.picked === qz.q.id ? "ok" : "err") + '">' + (qz.picked === qz.q.id ? "Correct. Well done." : "Not quite — the correct meaning is: " + esc(qz.q.definition)) + '</p>' +
          '<button type="button" class="btn" id="nextQuiz">Next question</button>'
        : "");
    if (!qz.answered) {
      panel.querySelectorAll("[data-opt]").forEach(function (b) {
        b.addEventListener("click", function () {
          var picked = b.getAttribute("data-opt");
          qz.answered = true; qz.picked = picked; qz.total += 1;
          if (picked === qz.q.id) { qz.score += 1; qz.q.seen += 1; qz.q.correct += 1; }
          else { qz.q.seen += 1; qz.q.wrong += 1; qz.q.difficult = true; }
          save(state); renderCollections(); renderWords(); renderStudy();
        });
      });
    } else {
      $("nextQuiz").addEventListener("click", function () { ui.quiz = { score: qz.score, total: qz.total }; newQuiz(words); renderStudy(); });
    }
  }
  function newSpell(words) {
    var pool = shuffle(words);
    ui.spell = { q: pool[0], checked: false, score: (ui.spell ? ui.spell.score : 0), total: (ui.spell ? ui.spell.total : 0) };
  }
  function renderSpell(panel, words) {
    if (!words.length) {
      panel.innerHTML = '<h2>Spelling practice</h2><div class="empty"><p><b>Nothing to spell yet.</b><br>Add words to this collection first.</p></div>';
      return;
    }
    if (!ui.spell || !words.some(function (w) { return w.id === ui.spell.q.id; })) newSpell(words);
    var sp = ui.spell;
    panel.innerHTML = '<h2>Spelling practice</h2>' +
      '<p class="muted small">Score this session: ' + sp.score + ' correct out of ' + sp.total + ' answered. Type the word that matches the meaning.</p>' +
      '<div class="panel" style="background:var(--gold-soft);border-color:var(--gold)"><p class="eyebrow">Spell the word</p>' +
      '<p style="font-size:1.15rem;margin:0">' + esc(sp.q.definition) + '</p>' +
      '<p class="muted small" style="margin:.4rem 0 0">Part of speech: ' + esc(sp.q.pos) + (sp.q.example ? ' · Hint: “' + esc(sp.q.example) + '”' : "") + '</p></div>' +
      '<form id="spellForm" style="margin-top:14px"><label for="spellInput">Your spelling <span class="req">*</span></label>' +
      '<input id="spellInput" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type the word here" ' + (sp.checked ? "disabled" : "") + ' value="' + esc(sp.checked ? sp.answer : "") + '">' +
      '<div class="toolbar"><button type="submit" class="btn" ' + (sp.checked ? "disabled" : "") + '>Check spelling</button></div></form>' +
      '<div id="spellResult"></div>' +
      (sp.checked
        ? '<p class="notice ' + (sp.right ? "ok" : "err") + '">' + (sp.right ? "Correct spelling. Well done." : "The correct spelling is “" + esc(sp.q.word) + "”.") + '</p>' +
          '<button type="button" class="btn" id="nextSpell">Next word</button>'
        : "");
    var form = $("spellForm");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var val = norm($("spellInput").value);
      if (!val) { notice("Type the word first, then check your spelling.", "err"); return; }
      sp.checked = true; sp.answer = $("spellInput").value.trim(); sp.total += 1;
      sp.right = val === norm(sp.q.word);
      if (sp.right) { sp.score += 1; sp.q.seen += 1; sp.q.correct += 1; }
      else { sp.q.seen += 1; sp.q.wrong += 1; sp.q.difficult = true; }
      save(state); renderCollections(); renderWords(); renderStudy();
    });
    var next = $("nextSpell");
    if (next) next.addEventListener("click", function () { ui.spell = { score: sp.score, total: sp.total }; newSpell(words); renderStudy(); });
  }

  /* ---------- word form ---------- */
  var editingId = null;
  function openWordForm(id) {
    editingId = id || null;
    var col = selectedCol();
    if (!col) { notice("Create a collection first.", "err"); return; }
    var w = id ? col.words.find(function (x) { return x.id === id; }) : null;
    $("formTitle").textContent = w ? 'Edit word — "' + w.word + '"' : "Add a new word";
    $("wordInput").value = w ? w.word : "";
    $("posInput").value = w ? w.pos : "noun";
    $("defInput").value = w ? w.definition : "";
    $("exInput").value = w ? w.example : "";
    $("synInput").value = w && w.synonyms ? w.synonyms.join(", ") : "";
    $("wordFormWrap").hidden = false;
    $("wordInput").focus();
    $("cancelEdit").hidden = false;
  }
  function closeWordForm() {
    $("wordFormWrap").hidden = true;
    $("wordForm").reset();
    editingId = null;
    $("cancelEdit").hidden = true;
  }
  function validWord(s) { return /^[A-Za-z][A-Za-z'’\- ]{0,40}$/.test(s.trim()); }

  /* ---------- collection form ---------- */
  function renderColForm() {
    var wrap = $("colFormWrap");
    if (!wrap) return;
    wrap.innerHTML = '<form id="colForm"><label for="colName">Collection name <span class="req">*</span></label>' +
      '<input id="colName" type="text" maxlength="40" placeholder="e.g. Travel English" required>' +
      '<div class="toolbar"><button type="submit" class="btn btn-gold btn-sm">Create collection</button></div></form>';
    wrap.querySelector("#colForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = wrap.querySelector("#colName").value.trim();
      if (!name) { notice("Give the collection a name.", "err"); return; }
      if (state.collections.some(function (c) { return norm(c.name) === norm(name); })) {
        notice('A collection called "' + name + '" already exists.', "err"); return;
      }
      state.collections.push({ id: uid(), name: name, words: [] });
      state.selectedId = state.collections[state.collections.length - 1].id;
      ui.cardIndex = 0; ui.quiz = null; ui.spell = null;
      save(state); renderAll(); renderColForm();
      wrap.querySelector("#colName").value = "";
      notice('Collection "' + name + '" created. Now add your first word.', "ok");
    });
  }

  /* ---------- import / export ---------- */
  function download(filename, text) {
    var blob = new Blob([text], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function validateImport(data) {
    if (!data || typeof data !== "object") throw new Error("The file is not a valid vocabulary file.");
    var cols = Array.isArray(data) ? data : data.collections;
    if (!Array.isArray(cols)) throw new Error("The file must contain a list of collections.");
    cols.forEach(function (c) {
      if (!c || typeof c.name !== "string" || !c.name.trim()) throw new Error("A collection in the file has no name.");
      if (!Array.isArray(c.words)) throw new Error('Collection "' + c.name + '" has no word list.');
      c.words.forEach(function (w) {
        if (!w || typeof w.word !== "string" || !w.word.trim() || typeof w.definition !== "string" || !w.definition.trim())
          throw new Error('A word in "' + c.name + '" is missing its word or definition.');
        if (w.pos && POS.indexOf(w.pos) === -1) throw new Error('The word "' + w.word + '" has an unknown part of speech.');
      });
    });
    return cols;
  }
  function importCollections(cols, replace) {
    var clean = cols.map(function (c) {
      return {
        id: uid(), name: c.name.trim(),
        words: c.words.map(function (w) {
          return { id: uid(), word: w.word.trim(), pos: POS.indexOf(w.pos) === -1 ? "noun" : w.pos,
            definition: w.definition.trim(), example: (w.example || "").trim(),
            synonyms: Array.isArray(w.synonyms) ? w.synonyms.map(function (s) { return String(s).trim(); }).filter(Boolean) : [],
            seen: 0, correct: 0, wrong: 0, difficult: false, createdAt: Date.now() };
        })
      };
    });
    state.collections = replace ? clean : state.collections.concat(clean);
    state.selectedId = state.collections.length ? state.collections[0].id : null;
    ui.cardIndex = 0; ui.quiz = null; ui.spell = null;
    save(state); renderAll();
  }

  /* ---------- render all + wiring ---------- */
  function renderAll() { renderCollections(); renderWords(); renderStudy(); }

  function init() {
    renderColForm();
    renderAll();

    $("searchInput").addEventListener("input", function (e) { ui.search = e.target.value; ui.cardIndex = 0; renderWords(); });
    $("posFilter").addEventListener("change", function (e) { ui.posFilter = e.target.value; ui.cardIndex = 0; renderWords(); renderStudy(); });
    $("sortSelect").addEventListener("change", function (e) { ui.sort = e.target.value; renderWords(); });
    $("difficultFirst").addEventListener("change", function (e) { ui.difficultFirst = e.target.checked; renderWords(); renderStudy(); });
    document.querySelectorAll(".tab").forEach(function (t) {
      t.addEventListener("click", function () { ui.mode = t.getAttribute("data-mode"); ui.flipped = false; renderStudy(); });
    });
    $("clearFilters").addEventListener("click", function () {
      ui.search = ""; ui.posFilter = ""; ui.sort = "az"; ui.difficultFirst = true;
      $("searchInput").value = ""; $("posFilter").value = ""; $("sortSelect").value = "az"; $("difficultFirst").checked = true;
      renderWords(); renderStudy(); notice("Filters cleared.", "info");
    });

    $("addWordBtn").addEventListener("click", function () { openWordForm(null); });
    $("cancelEdit").addEventListener("click", closeWordForm);
    $("wordForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var col = selectedCol();
      if (!col) { notice("Create a collection first.", "err"); return; }
      var word = $("wordInput").value.trim();
      var def = $("defInput").value.trim();
      if (!validWord(word)) { notice("Enter a valid English word — letters, spaces and hyphens only.", "err"); return; }
      if (!def) { notice("Enter the definition — a word needs its meaning.", "err"); return; }
      var dup = col.words.find(function (x) { return norm(x.word) === norm(word) && x.id !== editingId; });
      if (dup) { notice('"' + word + '" is already in the "' + col.name + '" collection.', "err"); return; }
      var syns = $("synInput").value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
      if (editingId) {
        var w = col.words.find(function (x) { return x.id === editingId; });
        w.word = word; w.pos = $("posInput").value; w.definition = def;
        w.example = $("exInput").value.trim(); w.synonyms = syns;
        notice('Updated "' + word + '".', "ok");
      } else {
        col.words.push({ id: uid(), word: word, pos: $("posInput").value, definition: def,
          example: $("exInput").value.trim(), synonyms: syns, seen: 0, correct: 0, wrong: 0, difficult: false, createdAt: Date.now() });
        notice('Added "' + word + '" to "' + col.name + '".', "ok");
      }
      save(state); closeWordForm(); renderAll();
    });

    $("renameColBtn").addEventListener("click", function () {
      var col = selectedCol();
      if (!col) { notice("No collection to rename.", "err"); return; }
      var name = window.prompt("Rename collection:", col.name);
      if (name === null) return;
      name = name.trim();
      if (!name) { notice("The name cannot be empty.", "err"); return; }
      if (state.collections.some(function (c) { return c.id !== col.id && norm(c.name) === norm(name); })) {
        notice('A collection called "' + name + '" already exists.', "err"); return;
      }
      col.name = name; save(state); renderAll(); notice('Collection renamed to "' + name + '".', "ok");
    });
    $("deleteColBtn").addEventListener("click", function () {
      var col = selectedCol();
      if (!col) { notice("No collection to delete.", "err"); return; }
      if (!window.confirm('Delete the collection "' + col.name + '" and all its ' + col.words.length + ' words? This cannot be undone.')) return;
      state.collections = state.collections.filter(function (c) { return c.id !== col.id; });
      state.selectedId = state.collections.length ? state.collections[0].id : null;
      ui.cardIndex = 0; ui.quiz = null; ui.spell = null;
      save(state); renderAll();
      notice('Deleted the collection "' + col.name + '".', "info");
    });

    $("exportColBtn").addEventListener("click", function () {
      var col = selectedCol();
      if (!col) { notice("No collection to export.", "err"); return; }
      download("sp-vocabulary-" + col.id + ".json", JSON.stringify({ app: "SP Vocabulary Builder", collections: [col] }, null, 2));
      notice('Exported "' + col.name + '" as a JSON file.', "ok");
    });
    $("exportAllBtn").addEventListener("click", function () {
      if (!state.collections.length) { notice("Nothing to export yet.", "err"); return; }
      download("sp-vocabulary-all.json", JSON.stringify({ app: "SP Vocabulary Builder", collections: state.collections }, null, 2));
      notice("Exported all collections as a JSON file.", "ok");
    });
    $("importInput").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result));
          var cols = validateImport(data);
          var replace = state.collections.length === 0 ? true :
            window.confirm("Import " + cols.length + " collection(s)?\n\nOK = replace everything you have now.\nCancel = add them alongside your current collections.");
          importCollections(cols, replace);
          notice("Imported " + cols.length + " collection(s) successfully.", "ok");
        } catch (err) {
          notice("Import failed: " + err.message, "err");
        }
        e.target.value = "";
      };
      reader.onerror = function () { notice("Could not read that file.", "err"); e.target.value = ""; };
      reader.readAsText(file);
    });
    $("resetBtn").addEventListener("click", function () {
      if (!window.confirm("Restore the example collections? Your own collections and progress will be replaced.")) return;
      state = seedState(); save(state);
      ui.cardIndex = 0; ui.flipped = false; ui.quiz = null; ui.spell = null;
      renderColForm(); renderAll();
      notice("Example collections restored.", "ok");
    });
    $("clearAllBtn").addEventListener("click", function () {
      if (!window.confirm("Delete ALL collections, words and progress? This cannot be undone.")) return;
      state = { collections: [], selectedId: null };
      save(state); renderAll();
      notice("Everything was cleared. Create a collection to start again.", "info");
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
