/* Языки внутренних страниц (блог, ивенты, обучение, «О компании», гиды, сравнения), 24.12.2026.
   Переключатель — разметка .lng-sw в шапке, стили css/site-lang.css. Выбор общий со всем сайтом: localStorage fh_lang.
   1. Есть отдельная версия страницы (link hreflang) — кнопка ведёт на неё.
   2. Нет — русский текст заменяется по словарю: js/i18n/common.json (шапка, подвал, служебное) + js/i18n/<страница>.json.
      Ключ — русский текст блока, вложенные теги записаны номерами: "Текст <0>ссылка</0>". Значение: [KZ, EN].
      Изменили русский текст — обновите ключ и переводы, иначе блок останется на русском.
   3. Перевода нет или он устарел — над текстом строка «Текст на русском». */
(function () {
  "use strict";
  var KEY = "fh_lang", SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|SVG|svg|CODE|PRE)$/;
  var INLINE = /^(A|B|STRONG|I|EM|CODE|BR|SMALL|SUP|SUB|SPAN|U|MARK|IMG|svg)$/, ATOM = /^(BR|IMG|svg|CODE)$/, CYR = /[А-Яа-яЁё]/;
  var ATTRS = ["placeholder", "aria-label", "alt", "title"];
  var html = document.documentElement, pageLang = html.lang === "kk" ? "kz" : (html.lang || "ru");
  var own = html.hasAttribute("data-own-lang"); // у страницы свои переводы текста (MCP): здесь только шапка и подвал
  if (own) pageLang = "ru"; // язык страницы её скрипт уже мог сменить
  var norm = function (s) { return s.replace(/[\s\u00a0]+/g, " ").trim(); };
  var get = function () { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  var save = function (l) { try { localStorage.setItem(KEY, l); } catch (e) {} };
  var valid = function (l) { return l === "ru" || l === "kz" || l === "en" ? l : null; };

  /* ---------- версии страницы на других адресах ---------- */
  var alt = {};
  document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(function (l) {
    var h = l.getAttribute("hreflang"), k = valid(h === "kk" ? "kz" : h);
    if (k) alt[k] = new URL(l.href).pathname;
  });
  function go(l, replace) {
    var to = alt[l] ? alt[l] + location.hash : (alt.ru || "/") + "?lang=" + l;
    if (replace) location.replace(to); else location.href = to;
  }

  /* ---------- блоки текста ---------- */
  var seen = new WeakMap();
  function isLeaf(el) {
    var own = false, c = el.childNodes, i, d = el.querySelectorAll("*");
    for (i = 0; i < c.length; i++) if (c[i].nodeType === 3 && c[i].nodeValue.trim()) own = true;
    if (!own) return false;
    for (i = 0; i < d.length; i++) if (!d[i].closest("svg") || d[i].nodeName === "svg") { if (!INLINE.test(d[i].nodeName) || d[i].id) return false; }
    return true;
  }
  function ser(el) { // текст блока с номерами вложенных тегов
    var n = 0, parts = [];
    var s = (function walk(p) {
      var o = "";
      p.childNodes.forEach(function (c) {
        if (c.nodeType === 3) o += c.nodeValue;
        else if (c.nodeType === 1) { var i = n++; parts[i] = c; o += ATOM.test(c.nodeName) ? "<" + i + "/>" : "<" + i + ">" + walk(c) + "</" + i + ">"; }
      });
      return o;
    })(el);
    return { key: norm(s), parts: parts };
  }
  function build(el, text, parts) {
    var frag = document.createDocumentFragment(), stack = [frag];
    text.split(/(<\/?\d+\/?>)/).forEach(function (t) {
      var m = t.match(/^<(\/?)(\d+)(\/?)>$/), top = stack[stack.length - 1];
      if (!m) { if (t) top.appendChild(document.createTextNode(t)); return; }
      if (m[1]) { if (stack.length > 1) stack.pop(); return; }
      if (!parts[m[2]]) return;
      var c = parts[m[2]].cloneNode(!!m[3]); top.appendChild(c); if (!m[3]) stack.push(c);
    });
    el.textContent = ""; el.appendChild(frag);
  }
  function translated(el) { // после перевода в блоке мог остаться один вложенный тег без своего текста
    var s = seen.get(el); return !!s && s.out !== s.key && ser(el).key === s.out;
  }
  function units(root, textOnly, out) {
    if (root.nodeType === 3) { if (root.nodeValue.trim()) out.push(root); return out; }
    if (root.nodeType !== 1 || SKIP.test(root.nodeName) || root.classList.contains("lng-sw") || root.classList.contains("lang-note") || root.classList.contains("langs")) return out;
    if (!textOnly && (translated(root) || isLeaf(root))) { out.push(root); return out; }
    Array.prototype.slice.call(root.childNodes).forEach(function (c) { units(c, textOnly, out); });
    return out;
  }
  function areas() {
    var chrome = [], body = [];
    (function split(p) {
      Array.prototype.forEach.call(p.children, function (c) {
        if (/^(NAV|FOOTER|HEADER)$/.test(c.nodeName)) chrome.push(c);
        else if (p === document.body && c.querySelector(":scope > header, :scope > footer, :scope > nav") && c.nodeName !== "MAIN") split(c);
        else body.push(c);
      });
    })(document.body);
    return { chrome: chrome, body: own ? [] : body };
  }
  function attrUnits(root) {
    var o = [];
    ATTRS.forEach(function (a) { root.querySelectorAll("[" + a + "]").forEach(function (e) { if (!e.closest(".lng-sw")) o.push([e, a]); }); });
    return o;
  }

  /* ---------- перевод ---------- */
  var D = {}, lang = pageLang, loaded = {};
  var MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  var MKZ = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
  var MEN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function tr(k) {
    var i = lang === "kz" ? 0 : 1, r = D[k];
    if (r && r[i]) return r[i];
    var m = k.match(/^(\d{1,2}) ([а-я]+) (\d{4})( · [\d:]+)?$/), n = m ? MON.indexOf(m[2]) : -1;
    if (n >= 0) return (i ? MEN[n] + " " + m[1] + ", " + m[3] : m[3] + " ж. " + m[1] + " " + MKZ[n]) + (m[4] || "");
    m = k.match(/^(©(?: \d{4})? )?Flyhunt Ltd · Астана( ·)?$/);
    if (m) return (m[1] || "") + "Flyhunt Ltd · " + (i ? "Astana" : "Астана") + (m[2] || "");
    // суммы, часы и люди калькулятора на /training/
    var mon = function (x, u) { return i ? x.replace(",", ".") + (u === "млн" ? "M" : "K") : x + (u === "млн" ? " млн" : " мың"); };
    if ((m = k.match(/^([\d ,]+) (млн|тыс)( ₸)?$/))) return mon(m[1], m[2]) + (m[3] || "");
    if ((m = k.match(/^([\d ,]+) ч$/))) return i ? m[1].replace(",", ".") + " h" : m[1] + " сағ";
    if ((m = k.match(/^это как \+(\d+) сотрудник(?:а|ов)? по времени$/))) return i ? "like +" + m[1] + " employees in working time" : "уақыт бойынша +" + m[1] + " қызметкер сияқты";
    if ((m = k.match(/^([\d ]+) сотрудник(?:а|ов)? · экономия ([\d ,]+)(?: (млн|тыс))? ₸ в год$/))) {
      var sum = (m[3] ? mon(m[2], m[3]) : m[2]) + " ₸";
      return i ? m[1] + " employees · savings of " + sum + " per year" : m[1] + " қызметкер · жылына " + sum + " үнем";
    }
    return null;
  }
  function state(u) { // русский исходник блока, даже если сейчас показан перевод
    var now = u.nodeType === 3 ? norm(u.nodeValue) : ser(u).key, s = seen.get(u);
    if (s && s.out === now) return s;
    s = { key: now, out: now };
    if (u.nodeType === 3) s.raw = u.nodeValue; else { s.parts = ser(u).parts; s.nodes = Array.prototype.slice.call(u.childNodes); }
    seen.set(u, s); return s;
  }
  function show(u, count) {
    var s = state(u);
    if (!CYR.test(s.key)) return;
    var t = lang === "ru" ? null : tr(s.key);
    if (count) { count.all += s.key.length; if (t !== null) count.done += s.key.length; }
    if (t === null) {
      if (s.out !== s.key) { if (u.nodeType === 3) u.nodeValue = s.raw; else { u.textContent = ""; s.nodes.forEach(function (n) { u.appendChild(n); }); } s.out = s.key; }
      return;
    }
    if (u.nodeType === 3) u.nodeValue = s.raw.match(/^\s*/)[0] + t + s.raw.match(/\s*$/)[0]; else build(u, t, s.parts);
    s.out = u.nodeType === 3 ? norm(u.nodeValue) : ser(u).key;
  }
  function attrs(root) {
    attrUnits(root).forEach(function (p) {
      var e = p[0], a = p[1], st = e.__fhA = e.__fhA || {}, v = e.getAttribute(a);
      if (!st[a] || st[a].out !== v) st[a] = { ru: v, out: v };
      if (!CYR.test(st[a].ru)) return;
      var t = lang === "ru" ? null : tr(norm(st[a].ru)); t = t === null ? st[a].ru : t;
      if (t !== v) e.setAttribute(a, t); st[a].out = t;
    });
  }
  var NOTE = { kz: "Бұл беттің мәтіні әзірге тек орыс тілінде.", en: "This page is currently available in Russian only." };
  var titleRu = document.title, titleOut = titleRu;
  function render() {
    obs.disconnect();
    if (document.title !== titleOut) titleRu = document.title;
    var a = areas(), c = { all: 0, done: 0 };
    a.chrome.forEach(function (r) { units(r, true, []).forEach(function (u) { show(u); }); attrs(r); });
    a.body.forEach(function (r) { units(r, false, []).forEach(function (u) { show(u, c); }); attrs(r); });
    var t = lang === "ru" || own ? null : tr(norm(titleRu));
    if (!own) { titleOut = t === null ? titleRu : t; document.title = titleOut; html.lang = lang === "kz" ? "kk" : lang; }
    var need = lang !== "ru" && c.all > 0 && c.done / c.all < 0.7, n = document.querySelector(".lang-note");
    if (need) {
      if (!n) {
        n = document.createElement("p"); n.className = "lang-note";
        var h = document.querySelector("main h1, h1"), at = h || a.body[0];
        if (at && at.parentNode) at.parentNode.insertBefore(n, at); else if (a.chrome[0]) a.chrome[0].after(n);
      }
      n.lang = lang === "kz" ? "kk" : "en"; n.textContent = NOTE[lang];
    } else if (n) n.remove();
    press(lang);
    if (lang !== "ru") obs.observe(document.body, { childList: true, characterData: true, subtree: true });
  }
  var obs = new MutationObserver(function () { render(); });
  function press(l) { document.querySelectorAll(".lng-sw button").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-lang") === l ? "true" : "false"); }); }

  /* ---------- загрузка словарей: до 3 попыток, при сбое — снова по клику ---------- */
  function files() {
    var p = location.pathname.replace(/index\.html$/, "").replace(/^\/|\/$/g, ""), s = new URLSearchParams(location.search).get("slug");
    if (/^(blog\/post|events\/event)\.html$/.test(p) && s && /^[\w-]+$/.test(s)) p = p.split("/")[0] + "/" + s;
    if (html.hasAttribute("data-i18n")) p = html.getAttribute("data-i18n");
    return ["common"].concat(own || html.hasAttribute("data-ru-only") ? [] : [p.replace(/\//g, "--")]);
  }
  function load(f, n) {
    if (loaded[f]) return Promise.resolve();
    return fetch("/js/i18n/" + f + ".json").then(function (r) {
      if (r.status === 404) return {};
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (j) { for (var k in j) D[norm(k)] = j[k]; loaded[f] = 1; }).catch(function (e) {
      if (n >= 2) throw e;
      return new Promise(function (ok) { setTimeout(ok, 700 * (n + 1)); }).then(function () { return load(f, n + 1); });
    });
  }
  var want = null;
  function set(l) {
    want = l;
    if (l === "ru") { lang = l; render(); return; }
    Promise.all(files().map(function (f) { return load(f, 0); })).then(function () { if (want === l) { lang = l; render(); } }).catch(function () {});
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".lng-sw button"), a = !b && e.target.closest && e.target.closest("a[href]");
    if (a) { for (var k in alt) if (a.origin === location.origin && a.pathname === alt[k] && a.pathname !== location.pathname) save(k); return; }
    if (!b) return;
    var l = b.getAttribute("data-lang"); save(l);
    if (window.ym) try { window.ym(99098822, "reachGoal", "lang_switch", { lang: l }); } catch (er) {}
    if (l !== pageLang && (alt[l] || pageLang !== "ru")) { go(l); return; }
    if (pageLang === "ru") set(l);
  });

  var q = valid(new URLSearchParams(location.search).get("lang")), inside = document.referrer.indexOf(location.origin + "/") === 0;
  var start = q || valid(get());
  if (pageLang === "ru" && start && start !== "ru") {
    if (!alt[start]) set(start);
    else if (q || inside) go(start, true);
  }
  window.__fhLang = { units: units, areas: areas, ser: ser, attrUnits: attrUnits, norm: norm };
})();
