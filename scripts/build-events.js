#!/usr/bin/env node
// Статические страницы ивентов: /events/<slug>/index.html из content/events.json (18.12.2026).
// Зачем: у /events/event.html?slug=… заголовок и текст подставлялись скриптом, поэтому у всех ивентов
// был один title «Ивент — Flyhunt» (дубли в Яндекс Вебмастере), а ИИ-боты, которые не исполняют JS, видели «Загрузка…».
// Запуск: node scripts/build-events.js — после правки ивента в CMS. Шаблон (стили, шапка, подвал) берётся из events/event.html.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SITE = 'https://flyhunt.ai';

const items = (JSON.parse(fs.readFileSync(path.join(ROOT, 'content/events.json'), 'utf8')).items || []);
const tpl = fs.readFileSync(path.join(ROOT, 'events/event.html'), 'utf8');

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const fmtDate = iso => { const [y, m, d] = String(iso).split('-').map(Number); return `${d} ${months[m - 1]} ${y}`; };
const today = new Date().toISOString().slice(0, 10);

// Части шаблона: всё до </head>, шапка до <main>, подвал после </main> без скриптов страницы
const headStyles = tpl.slice(tpl.indexOf('<link rel="icon"'), tpl.indexOf('</head>'));
const bodyTop = tpl.slice(tpl.indexOf('<body>'), tpl.indexOf('<main'));
const footer = tpl.slice(tpl.indexOf('<footer'), tpl.indexOf('</footer>') + '</footer>'.length);

for (const e of items) {
  const url = `${SITE}/events/${e.slug}/`;
  const isPast = e.date < today;
  const title = `${e.title} — ${fmtDate(e.date)}, ${e.city} — Flyhunt`;
  const cover = e.cover ? SITE + e.cover : `${SITE}/images/landing/logo.png`;
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: e.title,
      description: e.excerpt || '',
      startDate: `${e.date}T${e.time || '00:00'}:00+05:00`,
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: /онлайн/i.test(e.format || '') ? 'https://schema.org/OnlineEventAttendanceMode' : 'https://schema.org/OfflineEventAttendanceMode',
      location: { '@type': 'Place', name: e.city, address: { '@type': 'PostalAddress', addressLocality: e.city, addressCountry: 'KZ' } },
      image: [cover],
      url,
      inLanguage: 'ru',
      organizer: { '@type': 'Organization', name: 'Flyhunt', url: SITE + '/' }
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Flyhunt', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'Ивенты', item: SITE + '/events/' },
        { '@type': 'ListItem', position: 3, name: e.title, item: url }
      ]
    }
  ];
  if (!isPast && e.registerUrl) ld[0].offers = { '@type': 'Offer', url: e.registerUrl, availability: 'https://schema.org/InStock' };

  const html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(e.excerpt)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(e.title)}">
<meta property="og:description" content="${esc(e.excerpt)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(cover)}">
${headStyles}<script type="application/ld+json">
${JSON.stringify(ld, null, 1)}
</script>
</head>
${bodyTop}<main class="container page-wrap">
  <a class="back" href="/events/">← Все ивенты</a>
  <article>
    <div class="ev-cover">${e.cover ? `<img src="${esc(e.cover)}" alt="${esc(e.title)}">` : 'AI×HR'}</div>
    <div class="event-badges"><span class="badge">${esc(e.format)}</span><span class="badge date"><time datetime="${esc(e.date)}T${esc(e.time)}">${fmtDate(e.date)} · ${esc(e.time)}</time></span><span class="badge">${esc(e.city)}</span></div>
    <h1>${esc(e.title)}</h1>
    <div class="ev-body">${e.body || ''}</div>
    ${isPast
      ? '<p class="ev-past">Этот ивент уже прошёл. Анонсы следующих встреч — в <a href="/#community">сообществе AI для HR</a>.</p><a class="btn-grad" href="/events/">Все ивенты</a>'
      : `<a class="btn-grad" href="${esc(e.registerUrl)}" target="_blank" rel="noopener">Зарегистрироваться в WhatsApp</a>`}
  </article>
</main>
${footer}
<script src="/js/nav.js"></script>
<script src="/js/site-lang.js" defer></script>
<script>document.getElementById('year').textContent = new Date().getFullYear();</script>
</body>
</html>
`;
  const dir = path.join(ROOT, 'events', e.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  console.log('ok', '/events/' + e.slug + '/');
}

// Список статических slug — для ссылок в списке ивентов и редиректа из event.html?slug=
fs.writeFileSync(path.join(ROOT, 'events/static-slugs.js'), 'window.FH_STATIC_EVENTS=' + JSON.stringify(items.map(e => e.slug)) + ';\n');
console.log('events:', items.length);
