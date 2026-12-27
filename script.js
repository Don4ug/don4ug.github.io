/* =====================================================================
   Портфолио: собирает разделы из data.js, открывает фото на весь экран,
   загружает видео только по клику, анимирует появление блоков.
   Контент меняется в data.js, этот файл трогать не нужно.
   ===================================================================== */
(() => {
  'use strict';

  const DATA = window.PORTFOLIO || {};
  if (!window.PORTFOLIO) {
    console.warn('data.js не загрузился или в нем ошибка (например, пропущена запятая или кавычка).');
  }

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const str = (v) => (v === undefined || v === null ? '' : String(v)).trim();
  const esc = (v) => str(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const list = (key) => (Array.isArray(DATA[key]) ? DATA[key].filter((x) => x && typeof x === 'object') : []);
  const isWide = () => window.matchMedia('(min-width: 900px)').matches;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ICON = {
    arrow: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>',
    file: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    award: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="6"/><path d="m8.6 13.9-1.6 7.1 5-2.7 5 2.7-1.6-7.1"/></svg>',
  };

  /* ---------- Пути к файлам ---------- */

  // "forum.jpg" -> "assets/photos/forum.jpg"; полные ссылки (https://...) остаются как есть
  function asset(folder, file) {
    let f = str(file);
    if (!f) return '';
    if (/^(https?:)?\/\//i.test(f) || /^(data|blob):/i.test(f)) return f;
    if (/^assets\//i.test(f)) return encodeURI(f);
    f = f.replace(/^\.?\/+/, '').replace(new RegExp('^' + folder + '/', 'i'), '');
    return encodeURI(`assets/${folder}/${f}`);
  }

  // Запасные варианты имени, если расширение записано в другом регистре: .JPG, .jpeg и т.п.
  function variants(url) {
    if (!url || /^(data|blob):/i.test(url)) return [];
    const m = url.match(/^(.+)\.([a-z0-9]{2,5})$/i);
    if (!m) return [];
    const exts = /^jpe?g$/i.test(m[2]) ? ['jpg', 'JPG', 'jpeg', 'JPEG'] : [m[2].toLowerCase(), m[2].toUpperCase()];
    return [...new Set(exts.map((e) => `${m[1]}.${e}`))].filter((u) => u !== url);
  }

  function withFallback(img, onFail) {
    const queue = variants(img.getAttribute('src'));
    const onError = () => {
      const next = queue.shift();
      if (next) { img.src = next; return; }
      img.removeEventListener('error', onError);
      if (onFail) onFail(img);
    };
    img.addEventListener('error', onError);
  }

  // Файл указан в data.js, но не загружен на сайт: карточку убираем
  function ifMissing(url, cb) {
    if (!url || /^(https?:)?\/\//i.test(url) || location.protocol === 'file:') return;
    fetch(url, { method: 'HEAD' })
      .then((r) => { if (r.status === 404) cb(); })
      .catch(() => {});
  }

  function removeItem(el) {
    if (!el || !el.isConnected) return;
    el.remove();
    refresh();
  }

  /* ---------- Фото на первом экране ---------- */

  function initHeroPhoto() {
    const fig = $('.hero__photo');
    const img = fig && $('img', fig);
    if (!img) return;
    // Частые ошибки: me.JPG, me.jpeg, me.png или me.jpg.jpg при скрытых расширениях Windows
    const candidates = ['assets/me.JPG', 'assets/me.jpeg', 'assets/me.png', 'assets/me.webp', 'assets/me.jpg.jpg'];
    const tryNext = () => {
      const next = candidates.shift();
      if (next) img.src = next;
      else { fig.classList.add('is-empty'); img.onerror = null; }
    };
    img.onerror = tryNext;
    img.onload = () => fig.classList.remove('is-empty');
    if (img.complete && img.naturalWidth === 0) tryNext();
  }

  /* ---------- Выступления ---------- */

  function youtubeId(url) {
    const u = str(url);
    if (!u) return '';
    if (/^[\w-]{11}$/.test(u)) return u;
    const m = u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/i);
    return m ? m[1] : '';
  }

  function normVideo(v, verticalByDefault = false) {
    const id = youtubeId(v.youtube);
    const file = id ? '' : asset('video', v.file);
    if (!id && !file) return null;
    const vertical = verticalByDefault ? v.vertical !== false : v.vertical === true;
    return {
      id,
      file,
      poster: id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : asset('video', v.poster),
      title: str(v.title),
      place: str(v.role) || str(v.place),
      main: v.main === true,
      vertical: vertical || /\/shorts\//i.test(str(v.youtube)),
    };
  }

  function videoCard(v, big, i) {
    const el = document.createElement('article');
    el.className = `video-card item reveal${big ? ' video-card--big' : ''}${v.vertical ? ' is-vertical' : ''}`;
    el.style.setProperty('--d', big ? 0 : i % 3);
    const label = v.title ? `Смотреть видео: ${v.title}` : 'Смотреть видео';
    el.innerHTML = `
      <div class="video-card__frame">
        <button class="video-card__play" type="button" aria-label="${esc(label)}">
          ${v.poster ? `<img src="${esc(v.poster)}" alt="" loading="lazy" decoding="async">` : ''}
          <span class="play" aria-hidden="true"></span>
        </button>
      </div>
      ${v.title || v.place ? `<div class="video-card__info">
        ${v.title ? `<h3 class="video-card__title">${esc(v.title)}</h3>` : ''}
        ${v.place ? `<p class="video-card__meta">${esc(v.place)}</p>` : ''}
      </div>` : ''}`;

    const img = $('.video-card__play img', el);
    if (img && v.id) {
      if (big && !v.vertical) {
        // Для крупного видео берем обложку в высоком качестве, если YouTube ее отдает
        const hq = img.src;
        const toHq = () => { if (img.src !== hq) img.src = hq; };
        img.addEventListener('load', () => { if (img.naturalWidth <= 120) toHq(); });
        img.addEventListener('error', toHq);
        img.src = `https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`;
      }
    } else if (img) {
      withFallback(img, () => img.remove());
    }

    $('.video-card__play', el).addEventListener('click', () => playVideo(el, v), { once: true });
    if (v.file) ifMissing(v.file, () => removeItem(el));
    return el;
  }

  function playVideo(card, v) {
    const frame = $('.video-card__frame', card);
    if (v.id) {
      frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&playsinline=1"
        title="${esc(v.title || 'Видео')}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
    } else {
      const video = document.createElement('video');
      video.src = v.file;
      video.controls = true;
      video.playsInline = true;
      video.preload = 'auto';
      if (v.poster) video.poster = v.poster;
      frame.innerHTML = '';
      frame.appendChild(video);
      const p = video.play();
      if (p && p.catch) p.catch(() => {});
    }
    card.classList.add('is-playing');
  }

  function renderTalks() {
    const featured = $('#talks-featured');
    const grid = $('#talks-list');
    list('videos').map((v) => normVideo(v)).filter(Boolean).forEach((v, i) => {
      (i === 0 ? featured : grid).appendChild(videoCard(v, i === 0, i));
    });
  }

  /* ---------- Медиапроекты ---------- */

  // Видеоработы: с пометкой main: true — крупно в начале раздела, остальные — сеткой ниже
  function renderVideoworks() {
    const main = $('#media-main');
    const grid = $('#media-videos');
    list('videoworks').map((v) => normVideo(v, true)).filter(Boolean).forEach((v, i) => {
      (v.main && main ? main : grid).appendChild(videoCard(v, false, i));
    });
  }

  // Название площадки по ссылке: instagram.com -> Instagram и т.п.
  function platformOf(link) {
    let host = '';
    try { host = new URL(link, location.href).hostname.replace(/^www\.|^m\./, ''); } catch (_) { return ''; }
    if (/instagram\.com$/.test(host)) return 'Instagram';
    if (/(facebook\.com|fb\.watch)$/.test(host)) return 'Facebook';
    if (/(youtube\.com|youtu\.be)$/.test(host)) return 'YouTube';
    if (/tiktok\.com$/.test(host)) return 'TikTok';
    if (/t\.me$/.test(host)) return 'Telegram';
    if (/vk\.com$/.test(host)) return 'VK';
    return host === location.hostname ? '' : host;
  }

  // Ссылки на работы: карточки с обложкой, площадкой и кнопкой «Смотреть»
  function renderMedia() {
    const root = $('#media-list');
    list('media').filter((m) => str(m.link)).forEach((m, i) => {
      const link = str(m.link);
      const cover = asset('works', m.cover);
      const platform = str(m.platform) || platformOf(link);
      const meta = [str(m.type), str(m.source), str(m.year)].filter(Boolean).join(' · ');
      const a = document.createElement('a');
      a.className = `work item reveal${cover ? '' : ' work--text'}`;
      a.href = link;
      a.target = '_blank';
      a.rel = 'noopener';
      a.style.setProperty('--d', i % 4);
      a.setAttribute('aria-label', `${str(m.title) || 'Материал'}${platform ? `, ${platform}` : ''} (откроется в новой вкладке)`);
      a.innerHTML = `
        ${cover ? `<span class="work__cover">
          <img src="${esc(cover)}" alt="" loading="lazy" decoding="async">
          ${platform ? `<span class="work__platform">${esc(platform)}</span>` : ''}
          <span class="work__play" aria-hidden="true"></span>
        </span>` : ''}
        <span class="work__body">
          ${!cover && platform ? `<span class="tag">${esc(platform)}</span>` : ''}
          ${meta ? `<span class="work__meta">${esc(meta)}</span>` : ''}
          <span class="work__title">${esc(m.title || 'Материал')}</span>
          ${str(m.text) ? `<span class="work__meta">${esc(m.text)}</span>` : ''}
          <span class="work__cta">Смотреть${ICON.arrow}</span>
        </span>`;
      const img = $('.work__cover img', a);
      if (img) {
        withFallback(img, () => {
          $('.work__cover', a).remove();
          a.classList.add('work--text');
        });
      }
      root.appendChild(a);
    });
  }

  // Коллаж «рваных» фото в разделе «Обо мне»: фото 2–4 из списка photos
  function renderCollage() {
    const root = $('#about-collage');
    if (!root) return;
    const pics = list('photos').filter((p) => str(p.file)).slice(1, 4);
    root.innerHTML = pics.map((p, i) => `
      <figure class="torn torn--${i + 1}">
        <img src="${esc(asset('photos', p.file))}" alt="" loading="lazy" decoding="async">
      </figure>`).join('');
    $$('img', root).forEach((img) => withFallback(img, () => img.closest('.torn').remove()));
  }

  /* ---------- Фото с мероприятий ---------- */

  function renderPhotos() {
    const root = $('#photos-list');
    const limit = isWide() ? 9 : 7;
    root.dataset.limit = String(limit);
    list('photos').filter((p) => str(p.file)).forEach((p, i) => {
      const caption = str(p.caption);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile item reveal';
      b.dataset.lb = 'photos';
      b.dataset.caption = caption;
      b.style.setProperty('--d', i % 4);
      b.setAttribute('aria-label', caption ? `Открыть фото: ${caption}` : 'Открыть фото');
      if (i >= limit) b.hidden = true;
      b.innerHTML = `<img src="${esc(asset('photos', p.file))}" alt="${esc(caption)}" loading="lazy" decoding="async">
        ${caption ? `<span class="tile__caption" aria-hidden="true">${esc(caption)}</span>` : ''}`;
      withFallback($('img', b), () => removeItem(b));
      root.appendChild(b);
    });

    const more = $('#photos-more');
    more.addEventListener('click', () => {
      root.dataset.expanded = '1';
      $$('.item[hidden]', root).forEach((el) => { el.hidden = false; });
      more.hidden = true;
      layoutGallery();
      observeReveal();
    });

    let raf = 0;
    window.addEventListener('resize', () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(layoutGallery);
    });
  }

  // Чтобы в конце сетки не оставалось пустых клеток, последнее фото растягивается
  function layoutGallery() {
    const root = $('#photos-list');
    if (!root) return;
    const tiles = $$('.tile', root);
    tiles.forEach((t) => {
      t.classList.remove('tile--wide', 'tile--row');
      t.style.gridColumn = '';
    });
    const shown = tiles.filter((t) => !t.hidden);
    if (shown.length < 2) return;
    const w = window.innerWidth;
    const cols = w >= 900 ? 4 : w >= 640 ? 3 : 2;
    const firstCells = cols === 2 ? 2 : 4;
    const rem = (firstCells + shown.length - 1) % cols;
    if (!rem) return;
    const last = shown[shown.length - 1];
    const span = cols - rem + 1;
    last.style.gridColumn = `span ${span}`;
    last.classList.add(span === cols ? 'tile--row' : 'tile--wide');
  }

  /* ---------- Презентации ---------- */

  function renderPresentations() {
    const root = $('#presentations-list');
    list('presentations').filter((p) => str(p.file)).forEach((p, i) => {
      const pdf = asset('presentations', p.file);
      const cover = asset('presentations', p.cover);
      const title = str(p.title) || 'Презентация';
      const card = document.createElement('article');
      card.className = 'pres-card item reveal';
      card.style.setProperty('--d', i % 3);
      card.innerHTML = `
        <a class="pres-card__cover" href="${esc(pdf)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">
          <span class="pres-card__ph">${ICON.file}<span>PDF</span></span>
          ${cover ? `<img src="${esc(cover)}" alt="" loading="lazy" decoding="async">` : ''}
        </a>
        <div class="pres-card__body">
          <h3 class="pres-card__title">${esc(title)}</h3>
          ${str(p.text) ? `<p class="pres-card__text">${esc(p.text)}</p>` : ''}
          <a class="btn btn--primary btn--small" href="${esc(pdf)}" target="_blank" rel="noopener">${ICON.file}Открыть PDF</a>
        </div>`;
      const img = $('.pres-card__cover img', card);
      if (img) withFallback(img, () => img.remove());
      ifMissing(pdf, () => removeItem(card));
      root.appendChild(card);
    });
  }

  /* ---------- Обо мне в СМИ ---------- */

  // "https://www.ztgzt.kz/..." -> "Читать на ztgzt.kz"
  function readLabel(link) {
    try {
      const host = new URL(link, location.href).hostname.replace(/^www\./, '');
      return host && host !== location.hostname ? `Читать на ${host}` : 'Читать материал';
    } catch (_) {
      return 'Читать материал';
    }
  }

  function renderPress() {
    const root = $('#press-list');
    list('press').filter((p) => str(p.file)).forEach((p, i) => {
      const caption = str(p.caption);
      const link = str(p.link);
      const card = document.createElement('article');
      card.className = 'press-card item reveal';
      card.style.setProperty('--d', i % 3);
      card.innerHTML = `
        <button class="press-card__shot" type="button" data-lb="press" data-caption="${esc(caption)}"
          aria-label="${esc(caption ? `Открыть скриншот: ${caption}` : 'Открыть скриншот')}">
          <img src="${esc(asset('press', p.file))}" alt="${esc(caption)}" loading="lazy" decoding="async">
        </button>
        ${caption || link ? `<div class="press-card__body">
          ${caption && link ? `<a class="press-card__caption" href="${esc(link)}" target="_blank" rel="noopener">${esc(caption)}</a>` : ''}
          ${caption && !link ? `<p class="press-card__caption">${esc(caption)}</p>` : ''}
          ${link ? `<a class="link-arrow" href="${esc(link)}" target="_blank" rel="noopener">${esc(readLabel(link))}${ICON.arrow}</a>` : ''}
        </div>` : ''}`;
      withFallback($('img', card), () => removeItem(card));
      root.appendChild(card);
    });
  }

  /* ---------- Награды ---------- */

  function renderAwards() {
    const root = $('#awards-list');
    list('awards').filter((a) => str(a.title)).forEach((a, i) => {
      const title = str(a.title);
      const text = str(a.text);
      const year = str(a.year);
      const file = asset('awards', a.file);
      const caption = [title, text, year].filter(Boolean).join(' · ');
      const card = document.createElement('article');
      card.className = `award item reveal${file ? ' award--scan' : ''}`;
      card.style.setProperty('--d', i % 3);
      card.innerHTML = `
        ${file ? `<button class="award__scan" type="button" data-lb="awards" data-caption="${esc(caption)}" aria-label="${esc(`Открыть скан: ${title}`)}">
          <img src="${esc(file)}" alt="${esc(title)}" loading="lazy" decoding="async">
        </button>` : ''}
        <div class="award__head">
          <span class="award__icon" aria-hidden="true">${ICON.award}</span>
          ${year ? `<span class="award__year">${esc(year)}</span>` : ''}
        </div>
        <h3 class="award__title">${esc(title)}</h3>
        ${text ? `<p class="award__text">${esc(text)}</p>` : ''}`;
      const img = $('.award__scan img', card);
      if (img) {
        withFallback(img, () => {
          $('.award__scan', card).remove();
          card.classList.remove('award--scan');
        });
      }
      root.appendChild(card);
    });
  }

  /* ---------- Дипломы и сертификаты ---------- */

  function renderDiplomas() {
    const root = $('#diplomas-list');
    list('diplomas').filter((d) => str(d.file)).forEach((d, i) => {
      const caption = str(d.caption);
      const card = document.createElement('figure');
      card.className = 'diploma item reveal';
      card.style.setProperty('--d', i % 3);
      card.innerHTML = `
        <button class="diploma__img" type="button" data-lb="diplomas" data-caption="${esc(caption)}"
          aria-label="${esc(caption ? `Открыть: ${caption}` : 'Открыть диплом')}">
          <img src="${esc(asset('awards', d.file))}" alt="${esc(caption)}" loading="lazy" decoding="async">
        </button>
        ${caption ? `<figcaption class="diploma__caption">${esc(caption)}</figcaption>` : ''}`;
      withFallback($('img', card), () => removeItem(card));
      root.appendChild(card);
    });
  }

  /* ---------- Видимость разделов, номера, меню ---------- */

  function refresh() {
    // Если первое (крупное) видео пропало, его место занимает следующее
    const featured = $('#talks-featured');
    if (featured && !$('.item', featured)) {
      const next = $('#talks-list .item');
      if (next) { next.classList.add('video-card--big'); featured.appendChild(next); }
    }

    // Подзаголовки внутри разделов видны, только если под ними что-то есть
    [['#diplomas-title', '#diplomas-list'], ['#media-main-title', '#media-main'], ['#media-links-title', '#media-list'], ['#media-videos-title', '#media-videos']]
      .forEach(([title, listSel]) => {
        const t = $(title);
        if (t) t.hidden = !$(`${listSel} .item`);
      });

    $$('[data-dynamic]').forEach((sec) => {
      const empty = !$('.item', sec);
      sec.hidden = empty;
      $$(`#nav a[href="#${sec.id}"]`).forEach((a) => { a.hidden = empty; });
    });

    let n = 0;
    $$('main .section').forEach((sec) => {
      const num = $('.section__num', sec);
      if (!sec.hidden && num) num.textContent = String(++n).padStart(2, '0');
    });

    const photos = $('#photos-list');
    const more = $('#photos-more');
    if (photos && more) {
      // Если какое-то фото не загрузилось, на его место встает следующее
      if (!photos.dataset.expanded) {
        const limit = Number(photos.dataset.limit) || Infinity;
        $$('.item', photos).forEach((el, i) => { el.hidden = i >= limit; });
      }
      const total = $$('.item', photos).length;
      more.hidden = !$('.item[hidden]', photos);
      more.textContent = `Показать все фото (${total})`;
      layoutGallery();
    }

    const works = $('#works-link');
    const target = $$('[data-works]').find((s) => !s.hidden);
    if (works) works.href = target ? `#${target.id}` : '#about';
  }

  /* ---------- Появление блоков при прокрутке ---------- */

  let observer = null;
  function observeReveal() {
    const els = $$('.reveal:not(.is-in)');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-in'));
      return;
    }
    if (!observer) {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            observer.unobserve(e.target);
          }
        });
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    }
    els.forEach((el) => observer.observe(el));
  }

  /* ---------- Шапка и меню ---------- */

  function initHeader() {
    const header = $('#header');
    const burger = $('#burger');
    const nav = $('#nav');
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        header.classList.toggle('is-scrolled', window.scrollY > 8);
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    const setOpen = (open) => {
      header.classList.toggle('is-open', open);
      document.documentElement.classList.toggle('is-menu-open', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    };
    burger.addEventListener('click', () => setOpen(!header.classList.contains('is-open')));
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && header.classList.contains('is-open')) { setOpen(false); burger.focus(); }
    });
    const desktop = window.matchMedia('(min-width: 1180px)');
    const onChange = () => { if (desktop.matches) setOpen(false); };
    if (desktop.addEventListener) desktop.addEventListener('change', onChange);
  }

  /* ---------- Лайтбокс ---------- */

  const lb = {
    root: $('#lightbox'),
    stage: $('#lb-stage'),
    img: $('#lb-img'),
    caption: $('#lb-caption'),
    counter: $('#lb-counter'),
    prev: $('#lb-prev'),
    next: $('#lb-next'),
    close: $('#lb-close'),
    items: [],
    index: 0,
    opener: null,
    token: 0,
    busy: false,
    open: false,
  };

  function lbCollect(group) {
    return $$(`[data-lb="${group}"]`)
      .map((el) => {
        const img = $('img', el);
        return { el, src: img ? img.getAttribute('src') : '', caption: el.dataset.caption || '' };
      })
      .filter((it) => it.src);
  }

  function lbOpen(items, index, opener) {
    Object.assign(lb, { items, index, opener, open: true, busy: false });
    const multi = items.length > 1;
    lb.prev.hidden = !multi;
    lb.next.hidden = !multi;
    lb.root.hidden = false;
    document.documentElement.classList.add('is-locked');
    void lb.root.offsetWidth;
    lb.root.classList.add('is-open');
    lbShow(0);
    lb.close.focus({ preventScroll: true });
    try { history.pushState({ lightbox: true }, ''); } catch (_) { /* ничего */ }
  }

  function lbClose(fromHistory) {
    if (!lb.open) return;
    lb.open = false;
    lb.root.classList.remove('is-open');
    document.documentElement.classList.remove('is-locked');
    setTimeout(() => {
      if (lb.open) return;
      lb.root.hidden = true;
      lb.img.removeAttribute('src');
      lb.img.style.cssText = '';
    }, 260);
    if (lb.opener) lb.opener.focus({ preventScroll: true });
    if (!fromHistory && history.state && history.state.lightbox) history.back();
  }

  function lbShow(dir) {
    const it = lb.items[lb.index];
    const img = lb.img;
    const token = ++lb.token;
    const queue = variants(it.src);

    img.style.transition = 'none';
    img.style.opacity = '0';
    img.style.transform = dir ? `translateX(${dir * 48}px)` : 'scale(0.97)';
    void img.offsetWidth;

    lb.stage.classList.add('is-loading');
    lb.caption.textContent = it.caption;
    lb.counter.textContent = lb.items.length > 1 ? `${lb.index + 1} / ${lb.items.length}` : '';
    img.alt = it.caption;

    img.onload = () => {
      if (token !== lb.token) return;
      lb.stage.classList.remove('is-loading');
      requestAnimationFrame(() => {
        img.style.transition = 'opacity .3s ease, transform .4s cubic-bezier(.2,.7,.2,1)';
        img.style.opacity = '1';
        img.style.transform = 'none';
      });
    };
    img.onerror = () => {
      if (token !== lb.token) return;
      const next = queue.shift();
      if (next) { img.src = next; return; }
      lb.stage.classList.remove('is-loading');
      lb.caption.textContent = 'Не удалось загрузить изображение';
    };
    img.src = it.src;

    // Заранее подгружаем соседние фото, чтобы листание было мгновенным
    if (lb.items.length > 1) {
      [1, -1].forEach((s) => {
        const n = lb.items[(lb.index + s + lb.items.length) % lb.items.length];
        const pre = new Image();
        pre.src = n.src;
      });
    }
  }

  function lbGo(step, fromX = 0) {
    const n = lb.items.length;
    if (n < 2 || lb.busy) return;
    lb.busy = true;
    const img = lb.img;
    img.style.transition = 'opacity .18s ease, transform .2s ease-in';
    img.style.opacity = '0';
    img.style.transform = `translateX(${fromX + (step > 0 ? -80 : 80)}px)`;
    setTimeout(() => {
      lb.index = (lb.index + step + n) % n;
      lb.busy = false;
      if (lb.open) lbShow(step);
    }, 170);
  }

  function initLightbox() {
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-lb]');
      if (!trigger) return;
      const items = lbCollect(trigger.dataset.lb);
      const index = items.findIndex((it) => it.el === trigger);
      if (index >= 0) lbOpen(items, index, trigger);
    });

    lb.close.addEventListener('click', () => lbClose());
    lb.prev.addEventListener('click', () => lbGo(-1));
    lb.next.addEventListener('click', () => lbGo(1));
    window.addEventListener('popstate', () => { if (lb.open) lbClose(true); });

    document.addEventListener('keydown', (e) => {
      if (!lb.open) return;
      if (e.key === 'Escape') { e.preventDefault(); lbClose(); }
      else if (e.key === 'ArrowRight') lbGo(1);
      else if (e.key === 'ArrowLeft') lbGo(-1);
      else if (e.key === 'Tab') {
        const f = [lb.close, lb.prev, lb.next].filter((b) => !b.hidden);
        const i = f.indexOf(document.activeElement);
        e.preventDefault();
        f[e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length].focus();
      }
    });

    // Свайп: влево/вправо — листать, вверх/вниз — закрыть, тап по фону — закрыть
    let drag = null;
    const reset = () => {
      lb.img.style.transition = 'transform .25s ease';
      lb.img.style.transform = 'none';
      lb.root.style.removeProperty('--fade');
    };

    lb.stage.addEventListener('pointerdown', (e) => {
      if (!lb.open || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (drag) { drag = null; reset(); return; } // второй палец: это зум, а не свайп
      if (window.visualViewport && window.visualViewport.scale > 1.01) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, axis: '', t: performance.now(), onImg: e.target === lb.img };
      if (e.pointerType === 'mouse') e.preventDefault();
    });

    lb.stage.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.dx = e.clientX - drag.x;
      drag.dy = e.clientY - drag.y;
      if (!drag.axis) {
        if (Math.hypot(drag.dx, drag.dy) < 8) return;
        drag.axis = Math.abs(drag.dx) > Math.abs(drag.dy) ? 'x' : 'y';
        try { lb.stage.setPointerCapture(drag.id); } catch (_) { /* ничего */ }
        lb.img.style.transition = 'none';
      }
      if (drag.axis === 'x') {
        lb.img.style.transform = `translateX(${drag.dx}px)`;
      } else {
        lb.img.style.transform = `translateY(${drag.dy}px)`;
        lb.root.style.setProperty('--fade', Math.max(0.35, 1 - Math.abs(drag.dy) / 420).toFixed(3));
      }
    });

    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      const fast = performance.now() - d.t < 300;
      if (d.axis === 'x' && lb.items.length > 1 && (Math.abs(d.dx) > 60 || (fast && Math.abs(d.dx) > 24))) {
        lb.root.style.removeProperty('--fade');
        lbGo(d.dx < 0 ? 1 : -1, d.dx);
      } else if (d.axis === 'y' && (Math.abs(d.dy) > 110 || (fast && Math.abs(d.dy) > 50))) {
        lbClose();
      } else {
        reset();
        if (!d.axis && e.type === 'pointerup' && !d.onImg) lbClose();
      }
    };
    lb.stage.addEventListener('pointerup', end);
    lb.stage.addEventListener('pointercancel', end);
  }

  /* ---------- Запуск ---------- */

  function safely(fn) {
    try { fn(); } catch (err) { console.error(err); }
  }

  // Одновременно играет только одно видео
  document.addEventListener('play', (e) => {
    $$('video').forEach((v) => { if (v !== e.target) v.pause(); });
  }, true);

  safely(initHeader);
  safely(initHeroPhoto);
  [renderTalks, renderVideoworks, renderMedia, renderCollage, renderPhotos, renderPresentations, renderPress, renderAwards, renderDiplomas].forEach(safely);
  safely(refresh);
  safely(initLightbox);
  safely(observeReveal);

  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
