/* KRYGA: логіка магазину та анімації. Без збирачів: звичайний скрипт, працює з GitHub Pages і локально. */
{
  'use strict';

  const D = window.KRYGA_DATA;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGSAP = !!(window.gsap && window.ScrollTrigger);
  const motion = hasGSAP && !reduced;
  const byId = Object.fromEntries(D.products.map(p => [p.id, p]));

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => n.toLocaleString('uk-UA').replace(/\s/g, ' ') + ' ₴';
  const minus = n => (n < 0 ? '−' : '') + Math.abs(Math.round(n));
  const short = id => (byId[id].name.match(/«(.+)»/) || [, byId[id].name])[1];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* приватний режим */ } }
  };

  const state = {
    cart: store.get('kryga-cart-v1', []).filter(l => l && byId[l.id] && l.qty > 0),
    fav: new Set(store.get('kryga-fav-v1', []).filter(id => byId[id])),
    filter: 'all',
    dtab: 'cart',
    shipPct: 0
  };

  root.classList.add('gsap-on');
  try { history.scrollRestoration = 'manual'; } catch (e) { /* старі браузери */ }
  window.scrollTo(0, 0);

  /* ---------------- Плавний скрол ---------------- */
  let lenis = null;
  if (hasGSAP) {
    gsap.registerPlugin(ScrollTrigger);
    if (window.Flip) gsap.registerPlugin(Flip);
    ScrollTrigger.config({ ignoreMobileResize: true });
  }
  if (motion && window.Lenis) {
    lenis = new Lenis({ lerp: 0.095, smoothWheel: true, wheelMultiplier: 1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  function scrollToY(y, opts = {}) {
    if (lenis) lenis.scrollTo(y, { duration: opts.duration || 1.5, immediate: !!opts.immediate });
    else window.scrollTo({ top: y, behavior: reduced || opts.immediate ? 'auto' : 'smooth' });
  }
  function scrollToHash(hash) {
    if (hash === '#top' || hash === '#') return scrollToY(0);
    const t = $(hash);
    if (!t) return;
    const y = t.getBoundingClientRect().top + window.scrollY - (hash === '#lookbook' ? 0 : 76);
    scrollToY(Math.max(0, y));
  }

  /* ---------------- Шапка ---------------- */
  const topbar = $('#topbar');
  function measureTop() { root.style.setProperty('--top-h', topbar.offsetHeight + 'px'); }
  measureTop();

  let lastY = 0;
  function onScroll() {
    const y = window.scrollY;
    topbar.classList.toggle('is-scrolled', y > 8);
    if (!current) {
      if (y > lastY + 4 && y > 160) topbar.classList.add('is-hidden');
      else if (y < lastY - 4 || y < 40) topbar.classList.remove('is-hidden');
    }
    lastY = y;
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  const annItems = $$('.announce p');
  let annI = 0;
  setInterval(() => {
    if (document.hidden || annItems.length < 2) return;
    const a = annItems[annI];
    annI = (annI + 1) % annItems.length;
    const b = annItems[annI];
    a.classList.remove('is-in'); a.classList.add('is-out');
    b.classList.remove('is-out'); b.classList.add('is-in');
    setTimeout(() => a.classList.remove('is-out'), 950);
  }, 4800);

  /* ---------------- Тексти: розбивка на слова ---------------- */
  function splitWords(el) {
    if (el.dataset.splitDone) return $$('.w > span', el);
    const txt = el.textContent.trim().replace(/\s+/g, ' ');
    el.setAttribute('aria-label', txt);
    el.innerHTML = txt.split(' ').map(w => `<span class="w" aria-hidden="true"><span>${esc(w)}</span></span>`).join(' ');
    el.dataset.splitDone = '1';
    return $$('.w > span', el);
  }
  function splitScrub(el) {
    const out = [];
    Array.from(el.childNodes).forEach(node => {
      if (node.nodeType === 3) {
        const frag = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(part); return; }
          const s = document.createElement('span');
          s.className = 'sw';
          s.textContent = part;
          frag.append(s);
          out.push(s);
        });
        node.replaceWith(frag);
      } else if (node.nodeType === 1) {
        node.classList.add('sw');
        out.push(node);
      }
    });
    return out;
  }

  /* ---------------- Тости ---------------- */
  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg, action) {
    toastEl.innerHTML = `<i></i><span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
    if (action) toastEl.querySelector('button').addEventListener('click', () => { toastEl.classList.remove('is-on'); action.fn(); });
    toastEl.classList.remove('is-on');
    void toastEl.offsetWidth;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), action ? 4200 : 3000);
  }

  /* ---------------- Лічильники кошика й обраного ---------------- */
  const cartCount = () => state.cart.reduce((s, l) => s + l.qty, 0);
  const cartSum = () => state.cart.reduce((s, l) => s + byId[l.id].price * l.qty, 0);
  function updateCounts() {
    const c = cartCount(), f = state.fav.size;
    $$('[data-count="cart"]').forEach(b => { b.textContent = c; b.classList.toggle('is-on', c > 0); });
    $$('[data-count="fav"]').forEach(b => { b.textContent = f; b.classList.toggle('is-on', f > 0); });
    $$('[data-count-txt="cart"]').forEach(b => { b.textContent = c; });
    $$('[data-count-txt="fav"]').forEach(b => { b.textContent = f; });
  }
  function bump(el) { if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  const saveCart = () => store.set('kryga-cart-v1', state.cart);
  const saveFav = () => store.set('kryga-fav-v1', [...state.fav]);

  /* ---------------- Каталог ---------------- */
  const grid = $('#grid');
  function cardHTML(p) {
    const multi = p.sizes.length > 1;
    const sizes = multi
      ? p.sizes.map(s => `<button class="size" type="button" data-add="${p.id}" data-size="${esc(s)}">${esc(s)}</button>`).join('')
      : `<button class="size" type="button" data-add="${p.id}" data-size="${esc(p.sizes[0])}">Додати в кошик</button>`;
    const on = state.fav.has(p.id);
    return `<article class="card" data-cat="${p.cat}" data-id="${p.id}">
      <div class="card__media${p.white ? ' is-white' : ''}" data-cursor="Дивитись">
        <img class="img1" src="${p.img}" alt="${esc(p.name)}, ${esc(p.color.toLowerCase())}" loading="lazy" decoding="async" style="object-position:${p.pos}">
        ${p.imgs && p.imgs[1] ? `<img class="img2" src="${p.imgs[1]}" alt="" loading="lazy" decoding="async" style="object-position:${p.pos}">` : ''}
        <button class="card__open" type="button" data-qv="${p.id}" aria-label="Швидкий перегляд: ${esc(p.name)}"></button>
        ${p.badge ? `<span class="card__badge${p.old ? ' card__badge--sale' : ''}">${esc(p.badge)}</span>` : ''}
        <button class="fav${on ? ' is-on' : ''}" type="button" data-fav="${p.id}" aria-pressed="${on}" aria-label="В обране: ${esc(p.name)}"><svg><use href="#i-heart"/></svg></button>
        <div class="card__quick"><p>${multi ? 'Швидко додати розмір' : 'Один розмір'}</p><div class="sizes">${sizes}</div></div>
        <button class="card__plus" type="button" data-qv="${p.id}" aria-label="Обрати розмір: ${esc(p.name)}"><svg><use href="#i-plus"/></svg></button>
      </div>
      <div class="card__info">
        <div class="card__row"><h3 class="card__name">${esc(p.name)}</h3><p class="price">${p.old ? `<s>${fmt(p.old)}</s>` : ''}${fmt(p.price)}</p></div>
        <div class="card__meta"><span>${esc(p.color)}</span>${p.temp ? `<span class="temp"><svg><use href="#i-flake"/></svg>до ${minus(p.temp)}°</span>` : ''}</div>
      </div>
    </article>`;
  }
  grid.innerHTML = D.products.map(cardHTML).join('');

  const tabsInk = $('.tabs__ink');
  function moveInk() {
    const a = $('.tab.is-active');
    if (!a || !tabsInk) return;
    tabsInk.style.width = a.offsetWidth + 'px';
    tabsInk.style.transform = `translateX(${a.offsetLeft}px)`;
  }
  moveInk();

  let cardsShown = !motion;
  function showCardsNow() {
    if (cardsShown) return;
    cardsShown = true;
    gsap.killTweensOf($$('.card', grid));
    gsap.set($$('.card', grid), { opacity: 1, y: 0 });
  }

  function setFilter(cat, animate = true) {
    if (!D.cats[cat]) cat = 'all';
    state.filter = cat;
    $$('.tab').forEach(t => {
      const on = t.dataset.tab === cat;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on);
    });
    moveInk();
    const cards = $$('.card', grid);
    const apply = () => cards.forEach(c => c.classList.toggle('is-hidden', cat !== 'all' && c.dataset.cat !== cat));
    if (motion && window.Flip && animate) {
      showCardsNow();
      const st = Flip.getState(cards);
      apply();
      Flip.from(st, {
        duration: 0.8, ease: 'power3.inOut', absolute: true, scale: true,
        onEnter: els => gsap.fromTo(els, { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.7, ease: 'power3.out', delay: 0.2 }),
        onLeave: els => gsap.to(els, { opacity: 0, scale: 0.94, duration: 0.35, ease: 'power2.in' }),
        onComplete: () => ScrollTrigger.refresh()
      });
    } else {
      if (motion) showCardsNow();
      apply();
      if (hasGSAP) ScrollTrigger.refresh();
    }
  }

  /* ---------------- Шари: кошик, швидкий перегляд, пошук, меню ---------------- */
  const scrim = $('#scrim');
  const drawer = $('#drawer'), qv = $('#qv'), search = $('#search'), mmenu = $('#mmenu'), burger = $('.burger');
  let current = null, lastFocus = null;

  /* рамку фокуса показуємо тим, хто ходить клавіатурою; після кліку мишею вона не потрібна */
  let viaKeys = false;
  addEventListener('keydown', e => { if (!e.metaKey && !e.ctrlKey && !e.altKey) viaKeys = true; }, true);
  addEventListener('pointerdown', () => { viaKeys = false; }, true);
  function softFocus(t) {
    if (!t || !t.focus) return;
    if (!viaKeys && !t.matches('input, textarea')) {
      t.classList.add('no-ring');
      t.addEventListener('blur', () => t.classList.remove('no-ring'), { once: true });
    }
    t.focus({ preventScroll: true });
  }

  function lock() { if (lenis) lenis.stop(); root.classList.add('is-locked'); }
  function unlock() { if (lenis) lenis.start(); root.classList.remove('is-locked'); }

  function openLayer(el, opts = {}) {
    if (current && current !== el) closeLayer(true);
    if (current === el) return;
    lastFocus = document.activeElement;
    clearTimeout(el._t); clearTimeout(scrim._t);
    el.hidden = false;
    const useScrim = opts.scrim !== false;
    if (useScrim) scrim.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.classList.add('is-open');
      if (useScrim) scrim.classList.add('is-open');
    }));
    current = el;
    topbar.classList.remove('is-hidden');
    lock();
    const f = opts.focus ? $(opts.focus, el) : null;
    setTimeout(() => softFocus(f || el), 60);
  }

  function closeLayer(instant) {
    const el = current;
    if (!el) return;
    current = null;
    el.classList.remove('is-open');
    scrim.classList.remove('is-open');
    const done = () => { el.hidden = true; if (!current) scrim.hidden = true; };
    if (instant) done();
    else { el._t = setTimeout(done, 700); scrim._t = setTimeout(() => { if (!current) scrim.hidden = true; }, 700); }
    if (el === mmenu) { burger.setAttribute('aria-expanded', 'false'); burger.setAttribute('aria-label', 'Відкрити меню'); }
    unlock();
    if (!instant && lastFocus && document.contains(lastFocus)) softFocus(lastFocus);
  }

  function toggleMenu() {
    if (current === mmenu) return closeLayer();
    openLayer(mmenu, { scrim: false, focus: 'a' });
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Закрити меню');
  }

  document.addEventListener('keydown', e => {
    if (!current) return;
    if (e.key === 'Escape') { e.preventDefault(); closeLayer(); return; }
    if (e.key !== 'Tab') return;
    let f = $$('a[href], button:not([disabled]), input, summary, [tabindex]:not([tabindex="-1"])', current).filter(x => x.getClientRects().length);
    if (current === mmenu) f = [burger, ...f];
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !current.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---- кошик / обране ---- */
  function emptyHTML(icon, title, text, btn) {
    return `<div class="empty"><svg><use href="#i-${icon}"/></svg><b>${title}</b><p>${text}</p>
      <button class="btn btn--line" type="button" data-goto><span class="btn__w"><span class="btn__t" data-t="${btn}">${btn}</span></span></button></div>`;
  }

  function renderDrawer() {
    $$('.dtab').forEach(b => {
      const on = b.dataset.dtab === state.dtab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on);
    });
    const body = $('#drawerBody'), foot = $('#drawerFoot');
    if (state.dtab === 'fav') {
      const list = [...state.fav].map(id => byId[id]);
      body.innerHTML = list.length ? list.map(p => `<div class="dline">
          <div class="dline__img"><img src="${p.img}" alt="" style="object-position:${p.pos}"></div>
          <div>
            <div class="dline__top"><p class="dline__name">${esc(p.name)}</p><p class="price">${fmt(p.price)}</p></div>
            <p class="dline__meta">${esc(p.color)}</p>
            <div class="dline__ctl"><button class="btn btn--line" type="button" data-qv="${p.id}" style="height:40px;padding:0 18px"><span class="btn__w"><span class="btn__t" data-t="Обрати розмір">Обрати розмір</span></span></button>
            <button class="link" type="button" data-fav="${p.id}">Прибрати</button></div>
          </div></div>`).join('')
        : emptyHTML('heart', 'Тут поки порожньо', 'Натискай сердечко на товарах, щоб зберегти їх на потім.', 'До каталогу');
      foot.innerHTML = '';
      return;
    }
    if (!state.cart.length) {
      body.innerHTML = emptyHTML('bag', 'Кошик порожній', 'Почни з бестселерів сезону: там є все, щоб пережити справжню зиму.', 'До каталогу');
      foot.innerHTML = '';
      state.shipPct = 0;
      return;
    }
    body.innerHTML = state.cart.map((l, i) => {
      const p = byId[l.id];
      return `<div class="dline">
        <div class="dline__img"><img src="${p.img}" alt="" style="object-position:${p.pos}"></div>
        <div>
          <div class="dline__top"><p class="dline__name">${esc(p.name)}</p><p class="price">${fmt(p.price * l.qty)}</p></div>
          <p class="dline__meta">${esc(p.color)}, ${l.size === 'Один розмір' ? 'один розмір' : 'розмір ' + esc(l.size)}</p>
          <div class="dline__ctl">
            <div class="qty">
              <button type="button" data-qty="${i}" data-d="-1" aria-label="Менше: ${esc(p.name)}"><svg><use href="#i-minus"/></svg></button>
              <output aria-live="polite">${l.qty}</output>
              <button type="button" data-qty="${i}" data-d="1" aria-label="Більше: ${esc(p.name)}"><svg><use href="#i-plus"/></svg></button>
            </div>
            <button class="link" type="button" data-rm="${i}">Видалити</button>
          </div>
        </div></div>`;
    }).join('');
    const sum = cartSum(), left = D.freeShipping - sum, pct = clamp(sum / D.freeShipping, 0, 1);
    foot.innerHTML = `<div class="ship">${left > 0 ? `До безкоштовної доставки залишилось <b>${fmt(left)}</b>` : '<b>Безкоштовна доставка</b> вже твоя'}
        <div class="ship__bar"><span style="transform:scaleX(${state.shipPct})"></span></div></div>
      <div class="total"><span>Разом</span><span class="price">${fmt(sum)}</span></div>
      <button class="btn" type="button" data-checkout><span class="btn__w"><span class="btn__t" data-t="Оформити замовлення">Оформити замовлення</span></span></button>
      <p class="note" id="checkoutNote" hidden>Це демо-магазин для портфоліо, тож оплату не підключено. У робочій версії тут буде оформлення з доставкою Новою поштою та оплатою карткою.</p>`;
    const bar = $('.ship__bar span', foot);
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transform = `scaleX(${pct})`; }));
    state.shipPct = pct;
  }

  function openDrawer(tab) {
    state.dtab = tab;
    renderDrawer();
    openLayer(drawer, { focus: '.dtab.is-active' });
  }

  function addToCart(id, size, srcEl) {
    const p = byId[id];
    if (!p) return;
    const line = state.cart.find(l => l.id === id && l.size === size);
    if (line) line.qty++;
    else state.cart.push({ id, size, qty: 1 });
    saveCart();
    if (srcEl && motion) flyToCart(p, srcEl);
    else { updateCounts(); bump($('[data-count="cart"]')); }
    if (current === drawer) renderDrawer();
    toast(`«${short(id)}»${size === 'Один розмір' ? '' : ', ' + size} у кошику`, { label: 'Відкрити', fn: () => openDrawer('cart') });
  }

  function flyToCart(p, src) {
    const btn = $('[data-open="cart"]');
    const wasHidden = topbar.classList.contains('is-hidden');
    topbar.classList.remove('is-hidden');
    const a = src.getBoundingClientRect(), b = btn.getBoundingClientRect();
    const off = wasHidden ? topbar.offsetHeight : 0;
    const el = document.createElement('div');
    el.className = 'flyer';
    el.innerHTML = `<img src="${p.img}" alt="" style="object-position:${p.pos}">`;
    document.body.append(el);
    const sx = a.left + a.width / 2 - 32, sy = a.top + a.height / 2 - 40;
    const ex = b.left + b.width / 2 - 32, ey = b.top + off + b.height / 2 - 40;
    gsap.set(el, { x: sx, y: sy, scale: 1.2, opacity: 0 });
    gsap.to(el, { opacity: 1, scale: 1, duration: 0.2 });
    gsap.to(el, { x: ex, duration: 0.9, ease: 'power2.inOut' });
    gsap.to(el, { y: ey, duration: 0.9, ease: 'power3.out' });
    gsap.to(el, {
      scale: 0.2, opacity: 0.6, duration: 0.9, ease: 'power3.in',
      onComplete: () => { el.remove(); updateCounts(); bump($('[data-count="cart"]')); }
    });
  }

  function changeQty(i, d) {
    const l = state.cart[i];
    if (!l) return;
    l.qty += d;
    if (l.qty <= 0) state.cart.splice(i, 1);
    saveCart(); updateCounts(); renderDrawer();
  }
  function removeLine(i) {
    const l = state.cart[i];
    if (!l) return;
    state.cart.splice(i, 1);
    saveCart(); updateCounts(); renderDrawer();
    toast(`«${short(l.id)}» прибрано з кошика`, { label: 'Повернути', fn: () => { state.cart.splice(i, 0, l); saveCart(); updateCounts(); renderDrawer(); } });
  }

  function toggleFav(id, btn) {
    const on = !state.fav.has(id);
    if (on) state.fav.add(id); else state.fav.delete(id);
    saveFav(); updateCounts();
    $$(`[data-fav="${id}"]`).forEach(b => {
      if (b.classList.contains('link')) return;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on);
    });
    if (on && btn && motion) gsap.fromTo(btn.querySelector('svg'), { scale: 0.5 }, { scale: 1, duration: 0.7, ease: 'back.out(3)' });
    if (on) bump($('[data-count="fav"]'));
    if (current === drawer) renderDrawer();
    else toast(on ? `«${short(id)}» в обраному` : `«${short(id)}» прибрано з обраного`, on ? { label: 'Переглянути', fn: () => openDrawer('fav') } : null);
  }

  /* ---- швидкий перегляд ---- */
  let qvState = { id: null, size: null };
  const SIZE_GUIDE = {
    XS: ['82–86', '64–68'], S: ['86–90', '68–72'], M: ['90–96', '72–78'], L: ['96–102', '78–84'], XL: ['102–108', '84–90'], XXL: ['108–114', '90–96']
  };
  const FOOT = { 36: '23,0', 37: '23,7', 38: '24,3', 39: '25,0', 40: '25,7', 41: '26,3', 42: '27,0', 43: '27,7', 44: '28,3', 45: '29,0' };
  function sizeTable(p) {
    if (p.cat === 'shoes') {
      return `<table class="stable"><thead><tr><th>Розмір EU</th><th>Довжина стопи, см</th></tr></thead><tbody>${p.sizes.map(s => `<tr><td>${s}</td><td>${FOOT[s]}</td></tr>`).join('')}</tbody></table>`;
    }
    return `<table class="stable"><thead><tr><th>Розмір</th><th>Груди, см</th><th>Талія, см</th></tr></thead><tbody>${p.sizes.map(s => `<tr><td>${s}</td><td>${SIZE_GUIDE[s][0]}</td><td>${SIZE_GUIDE[s][1]}</td></tr>`).join('')}</tbody></table>`;
  }
  function qvHTML(p) {
    const imgs = p.imgs || [p.img];
    const multi = p.sizes.length > 1;
    const on = state.fav.has(p.id);
    const plus = '<svg><use href="#i-plus"/></svg>';
    return `<div class="qv__gallery">
        <div class="qv__main"><img id="qvImg" src="${imgs[0]}" alt="${esc(p.name)}, ${esc(p.color.toLowerCase())}" style="object-position:${p.pos}"></div>
        ${imgs.length > 1 ? `<div class="qv__thumbs">${imgs.map((s, i) => `<button class="qv__thumb${i ? '' : ' is-active'}" type="button" data-qvimg="${i}" aria-label="Фото ${i + 1}"><img src="${s}" alt="" style="object-position:${p.pos}"></button>`).join('')}</div>` : ''}
      </div>
      <div class="qv__info">
        <div><p class="qv__cat">${esc(D.cats[p.cat])}, ${esc(p.gender.toLowerCase())}</p><h2 class="qv__title" id="qvTitle">${esc(p.name)}</h2></div>
        <p class="qv__price price">${p.old ? `<s>${fmt(p.old)}</s>` : ''}${fmt(p.price)}</p>
        ${p.temp ? `<div class="specs"><div class="spec"><b>до ${minus(p.temp)}°</b><span>Комфорт</span></div><div class="spec"><b>${esc(p.fill)}</b><span>Пружність пуху</span></div><div class="spec"><b>${esc(p.down.replace(' пуху', ''))}</b><span>Наповнювач</span></div></div>` : ''}
        <p class="qv__row"><span>Колір: <b>${esc(p.color)}</b></span></p>
        <div>
          <div class="qv__row"><span>${multi ? 'Розмір' : 'Розмір: <b>один розмір</b>'}</span>${multi ? '<button class="link" type="button" data-sizeguide aria-expanded="false">Таблиця розмірів</button>' : ''}</div>
          ${multi ? `<div class="sizes" id="qvSizes" role="radiogroup" aria-label="Розмір">${p.sizes.map(s => `<button class="size" type="button" role="radio" aria-checked="false" data-qvsize="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
          <p class="qv__err" id="qvErr" aria-live="polite"></p>
          ${multi ? `<div id="qvGuide" hidden>${sizeTable(p)}</div>` : ''}
        </div>
        <div class="qv__actions">
          <button class="btn" type="button" data-qvadd><span class="btn__w"><span class="btn__t" data-t="Додати в кошик">Додати в кошик</span></span></button>
          <button class="round qv__fav${on ? ' is-on' : ''}" type="button" data-fav="${p.id}" aria-pressed="${on}" aria-label="В обране"><svg><use href="#i-heart"/></svg></button>
        </div>
        <div>
          <details class="acc" open><summary>Опис${plus}</summary><p>${esc(p.desc)}</p></details>
          <details class="acc"><summary>Склад і догляд${plus}</summary><p>${esc(p.comp)}</p></details>
          <details class="acc"><summary>Доставка й повернення${plus}</summary><p>Відправляємо Новою поштою за 1–2 дні, безкоштовно від 3 000 ₴. Обмін і повернення протягом 30 днів, зворотна доставка за наш рахунок.</p></details>
        </div>
      </div>`;
  }
  function openQV(id) {
    const p = byId[id];
    if (!p) return;
    qvState = { id, size: p.sizes.length === 1 ? p.sizes[0] : null };
    $('#qvContent').innerHTML = qvHTML(p);
    $('.qv__box').scrollTop = 0;
    openLayer(qv, { focus: '.qv__close' });
  }

  /* ---- пошук ---- */
  const sInput = $('#searchInput'), sRes = $('#searchRes');
  function doSearch(q) {
    q = q.trim().toLowerCase();
    if (!q) { sRes.innerHTML = ''; return; }
    const words = q.split(/\s+/).map(w => (w.length > 4 ? w.slice(0, -2) : w));
    const hits = D.products.filter(p => {
      const hay = `${p.name} ${p.color} ${D.cats[p.cat]} ${p.keys}`.toLowerCase();
      return words.every(w => hay.includes(w));
    });
    sRes.innerHTML = hits.length
      ? hits.map(p => `<button class="sres" type="button" data-qv="${p.id}"><img src="${p.img}" alt="" style="object-position:${p.pos}"><span><b>${esc(p.name)}</b><span>${esc(p.color)}, ${fmt(p.price)}</span></span></button>`).join('')
      : `<p class="search__empty">За запитом «${esc(q)}» нічого не знайшли. Спробуй «пуховик» або «черевики».</p>`;
  }
  sInput.addEventListener('input', () => doSearch(sInput.value));
  function openSearch() { openLayer(search, { focus: '#searchInput' }); }

  /* ---------------- Кліки ---------------- */
  document.addEventListener('click', e => {
    const el = e.target.closest('button, a');
    if (!el) { if (e.target === scrim) closeLayer(); return; }
    const ds = el.dataset;

    if ('demo' in ds) { e.preventDefault(); toast('Це демо: розділ з’явиться в робочій версії магазину'); return; }
    if (ds.open) {
      e.preventDefault();
      if (ds.open === 'cart' || ds.open === 'fav') openDrawer(ds.open);
      else if (ds.open === 'search') openSearch();
      else if (ds.open === 'menu') toggleMenu();
      return;
    }
    if ('close' in ds) { closeLayer(); return; }
    if (ds.qv) { openQV(ds.qv); return; }
    if (ds.add) { addToCart(ds.add, ds.size, el.closest('.card').querySelector('.card__media')); return; }
    if (ds.fav) { toggleFav(ds.fav, el); return; }
    if (ds.tab) { setFilter(ds.tab); return; }
    if (ds.dtab) { state.dtab = ds.dtab; renderDrawer(); return; }
    if (ds.qty) { changeQty(+ds.qty, +ds.d); return; }
    if (ds.rm) { removeLine(+ds.rm); return; }
    if ('checkout' in ds) {
      const n = $('#checkoutNote');
      if (n) { n.hidden = false; if (motion) gsap.from(n, { opacity: 0, y: 8, duration: 0.5, ease: 'power3.out' }); }
      return;
    }
    if (ds.qvsize) {
      qvState.size = ds.qvsize;
      $$('[data-qvsize]', qv).forEach(b => { const on = b === el; b.classList.toggle('is-active', on); b.setAttribute('aria-checked', on); });
      $('#qvErr').textContent = '';
      return;
    }
    if ('qvadd' in ds) {
      if (!qvState.size) {
        $('#qvErr').textContent = 'Обери розмір, щоб додати товар у кошик.';
        const s = $('#qvSizes');
        if (s) { s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); }
        return;
      }
      const id = qvState.id, size = qvState.size, img = $('#qvImg');
      if (motion) flyToCart(byId[id], img);
      const line = state.cart.find(l => l.id === id && l.size === size);
      if (line) line.qty++; else state.cart.push({ id, size, qty: 1 });
      saveCart();
      if (!motion) updateCounts();
      closeLayer();
      toast(`«${short(id)}»${size === 'Один розмір' ? '' : ', ' + size} у кошику`, { label: 'Відкрити', fn: () => openDrawer('cart') });
      return;
    }
    if (ds.qvimg) {
      const p = byId[qvState.id], img = $('#qvImg'), i = +ds.qvimg;
      $$('.qv__thumb', qv).forEach((b, k) => b.classList.toggle('is-active', k === i));
      img.src = p.imgs[i];
      if (motion) gsap.fromTo(img, { opacity: 0.2, scale: 1.04 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'power3.out' });
      return;
    }
    if ('sizeguide' in ds) {
      const g = $('#qvGuide');
      g.hidden = !g.hidden;
      el.setAttribute('aria-expanded', String(!g.hidden));
      return;
    }
    if (ds.q) { sInput.value = ds.q; doSearch(ds.q); sInput.focus(); return; }
    if (ds.look) { lookStep(+ds.look); return; }
    if (ds.copy) {
      const code = ds.copy;
      try {
        navigator.clipboard.writeText(code).then(() => toast('Промокод скопійовано'), () => toast(`Скопіюй вручну: ${code}`));
      } catch (err) { toast(`Скопіюй вручну: ${code}`); }
      return;
    }
    if ('goto' in ds) { closeLayer(); setTimeout(() => scrollToHash('#catalog'), 60); return; }

    const href = el.getAttribute('href');
    if (el.tagName === 'A' && href && href.startsWith('#')) {
      e.preventDefault();
      if (ds.filter) setFilter(ds.filter, false);
      const wasOpen = !!current;
      if (wasOpen) closeLayer();
      setTimeout(() => scrollToHash(href), wasOpen ? 80 : 0);
    }
  });

  /* ---------------- Термопідбір ---------------- */
  const range = $('#tRange'), tNum = $('#tNum'), tMood = $('#tMood'), bars = $('#tBars'), tCard = $('#tCard'), thermoSec = $('#thermo');
  bars.innerHTML = D.thermo.map(m => {
    const left = Math.abs(m.warm) / 35 * 100, width = (Math.abs(m.limit) - Math.abs(m.warm)) / 35 * 100;
    return `<div class="bar" data-m="${m.id}"><span class="bar__name">«${esc(short(m.id))}»</span><span class="bar__track"><span class="bar__fill" style="left:${left}%;width:${width}%"></span></span><span class="bar__lim">до ${minus(m.limit)}°</span></div>`;
  }).join('') + '<span class="bars__marker" aria-hidden="true"></span>';

  /* тепла пісочна → морозна інеєва → льодовикова: так середина шкали не сіріє */
  const STOPS = [[0, [243, 229, 211]], [0.45, [228, 237, 242]], [1, [196, 220, 235]]];
  const mixColor = k => {
    const j = k <= STOPS[1][0] ? 0 : 1;
    const [a, ca] = STOPS[j], [b, cb] = STOPS[j + 1];
    const f = clamp((k - a) / (b - a), 0, 1);
    return `rgb(${ca.map((c, i) => Math.round(c + (cb[i] - c) * f)).join(',')})`;
  };
  const pick = t => D.thermo.find(m => t >= m.limit) || D.thermo[D.thermo.length - 1];

  function cardInner(p) {
    const on = state.fav.has(p.id);
    return `<div class="tcard__in">
      <div class="tcard__media"><img src="${p.img}" alt="${esc(p.name)}, ${esc(p.color.toLowerCase())}" style="object-position:${p.pos}"><span class="tcard__tag"><span class="dot"></span>Рекомендуємо</span></div>
      <div class="tcard__body">
        <div class="tcard__top"><h3 class="tcard__name">${esc(p.name)}</h3><p class="price">${fmt(p.price)}</p></div>
        <div class="specs"><div class="spec"><b>до ${minus(p.temp)}°</b><span>Комфорт</span></div><div class="spec"><b>${esc(p.fill)}</b><span>Пух</span></div><div class="spec"><b>${esc(p.down.replace(' пуху', ''))}</b><span>Наповнювач</span></div></div>
        <div class="tcard__btns">
          <button class="btn" type="button" data-qv="${p.id}"><span class="btn__w"><span class="btn__t" data-t="Обрати розмір">Обрати розмір</span></span></button>
          <button class="round${on ? ' is-on' : ''}" type="button" data-fav="${p.id}" aria-pressed="${on}" aria-label="В обране: ${esc(p.name)}"><svg><use href="#i-heart"/></svg></button>
        </div>
      </div></div>`;
  }

  let curModel = null, swapping = false, pending = null;
  function swapCard(id) {
    if (!motion || !tCard.firstElementChild) { curModel = id; tCard.innerHTML = cardInner(byId[id]); return; }
    curModel = id;
    if (swapping) { pending = id; return; }
    swapping = true;
    gsap.to(tCard.firstElementChild, {
      opacity: 0, y: 10, duration: 0.18, ease: 'power2.in',
      onComplete: () => {
        const target = pending || id;
        pending = null;
        curModel = target;
        tCard.innerHTML = cardInner(byId[target]);
        gsap.fromTo(tCard.firstElementChild, { opacity: 0, y: -10 }, {
          opacity: 1, y: 0, duration: 0.45, ease: 'power3.out',
          onComplete: () => {
            swapping = false;
            if (pending && pending !== curModel) { const n = pending; pending = null; swapCard(n); } else pending = null;
          }
        });
      }
    });
  }

  function setTemp(v) {
    const t = -Math.round(v);
    tNum.textContent = minus(t);
    range.setAttribute('aria-valuetext', t === 0 ? '0 градусів' : `мінус ${-t} градусів`);
    const mood = D.moods.find(m => t <= m.from && t >= m.to);
    if (mood) tMood.textContent = mood.text;
    bars.style.setProperty('--p', (v / 35).toFixed(4));
    const best = pick(t);
    $$('.bar', bars).forEach(b => {
      const m = D.thermo.find(x => x.id === b.dataset.m);
      b.classList.toggle('is-best', m === best);
      b.classList.toggle('is-fit', m !== best && t <= m.warm && t >= m.limit);
    });
    thermoSec.style.backgroundColor = mixColor(v / 35);
    if (best.id !== curModel) swapCard(best.id);
  }

  let touched = false, sweep = null;
  range.addEventListener('input', () => {
    touched = true;
    if (sweep) { sweep.kill(); sweep = null; }
    setTemp(+range.value);
  });

  /* ---------------- Підписка ---------------- */
  const newsForm = $('#newsForm'), newsNote = $('#newsNote'), newsEmail = $('#newsEmail');
  newsEmail.addEventListener('input', () => {
    newsForm.classList.remove('is-error');
    newsNote.classList.remove('is-error');
    newsNote.textContent = 'Натискаючи кнопку, ти погоджуєшся з політикою конфіденційності.';
  });
  newsForm.addEventListener('submit', e => {
    e.preventDefault();
    const v = newsEmail.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
      newsForm.classList.add('is-error');
      newsNote.classList.add('is-error');
      newsNote.textContent = v ? 'Здається, в адресі є помилка. Перевір, будь ласка.' : 'Впиши пошту, щоб отримати промокод.';
      newsForm.classList.remove('shake'); void newsForm.offsetWidth; newsForm.classList.add('shake');
      newsEmail.focus();
      return;
    }
    const done = document.createElement('div');
    done.className = 'news__done';
    done.innerHTML = '<p>Готово! Твій промокод на −10%:</p><span class="code">KRYGA10<button type="button" data-copy="KRYGA10">Копіювати</button></span>';
    newsForm.replaceWith(done);
    newsNote.textContent = 'Промокод діє на перше замовлення до 31 січня 2027 року.';
    if (motion) gsap.from(done, { opacity: 0, y: 16, duration: 0.8, ease: 'expo.out' });
  });

  /* ---------------- Лукбук ---------------- */
  const look = $('#lookbook'), track = $('#lookTrack'), vp = $('#lookViewport'), lookBar = $('.look__progress span');
  let lookST = null, lookTween = null;
  const lookDist = () => Math.max(0, track.scrollWidth - vp.clientWidth);
  function lookStep(d) {
    const items = $$('.look__item, .look__end', track);
    const pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
    const lefts = items.map(i => i.offsetLeft - pad);
    if (lookST && lookTween) {
      const dist = lookDist();
      const cur = -gsap.getProperty(track, 'x');
      let target = d > 0 ? lefts.find(l => l > cur + 12) : lefts.slice().reverse().find(l => l < cur - 12);
      if (target == null) target = d > 0 ? dist : 0;
      target = clamp(target, 0, dist);
      scrollToY(lookST.start + (dist ? target / dist : 0) * (lookST.end - lookST.start), { duration: 1.2 });
    } else {
      const cur = vp.scrollLeft;
      let target = d > 0 ? lefts.find(l => l > cur + 12) : lefts.slice().reverse().find(l => l < cur - 12);
      if (target == null) target = d > 0 ? vp.scrollWidth : 0;
      vp.scrollTo({ left: target, behavior: reduced ? 'auto' : 'smooth' });
    }
  }
  vp.addEventListener('scroll', () => {
    if (lookST) return;
    const max = vp.scrollWidth - vp.clientWidth;
    lookBar.style.transform = `scaleX(${max > 0 ? vp.scrollLeft / max : 0})`;
  }, { passive: true });
  vp.addEventListener('keydown', e => {
    if (!lookST) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); lookStep(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); lookStep(-1); }
  });

  /* ---------------- Сніг у героя ---------------- */
  function initSnow() {
    const cv = $('.snow');
    if (!cv || reduced) return;
    const ctx = cv.getContext('2d');
    let w = 0, h = 0, flakes = [], running = false, inView = true, last = 0, raf = 0;
    const mk = init => {
      const z = Math.random();
      return { x: Math.random() * w, y: init ? Math.random() * h : -6, r: 0.6 + z * 2.1, s: 16 + z * 52, a: 0.3 + z * 0.6, p: Math.random() * 6.28, sw: 0.2 + Math.random() * 0.5 };
    };
    function size() {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = r.width; h = r.height;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(clamp(w * h / 15000, 24, 110));
      flakes = Array.from({ length: n }, () => mk(true));
    }
    function frame(t) {
      if (!running) return;
      const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016);
      last = t;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      for (const f of flakes) {
        f.y += f.s * dt;
        f.p += dt * 0.9;
        f.x += Math.sin(f.p) * f.sw;
        if (f.y > h + 6 || f.x < -10 || f.x > w + 10) Object.assign(f, mk(false));
        ctx.globalAlpha = f.a;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.283);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    }
    const update = () => {
      const should = inView && !document.hidden;
      if (should && !running) { running = true; last = 0; raf = requestAnimationFrame(frame); }
      else if (!should && running) { running = false; cancelAnimationFrame(raf); }
    };
    size();
    const snowRO = new ResizeObserver(() => size());
    snowRO.observe(cv);
    const snowIO = new IntersectionObserver(([en]) => { inView = en.isIntersecting; update(); });
    snowIO.observe($('.hero'));
    document.addEventListener('visibilitychange', update);
    update();
  }

  /* ---------------- Курсор-підказка ---------------- */
  function initCursor() {
    if (!finePointer || !motion) return;
    const cur = $('#cursor'), lab = cur.firstElementChild;
    const xTo = gsap.quickTo(cur, 'x', { duration: 0.5, ease: 'power3' });
    const yTo = gsap.quickTo(cur, 'y', { duration: 0.5, ease: 'power3' });
    window.addEventListener('pointermove', e => { xTo(e.clientX); yTo(e.clientY); }, { passive: true });
    document.addEventListener('pointerover', e => {
      const host = e.target.closest('[data-cursor]');
      const blocked = e.target.closest('button:not(.card__open), .card__quick');
      if (host && !blocked) { lab.textContent = host.dataset.cursor; cur.classList.add('is-on'); }
      else cur.classList.remove('is-on');
    });
    document.addEventListener('pointerleave', () => cur.classList.remove('is-on'));
    window.addEventListener('scroll', () => { if (!document.querySelector('[data-cursor]:hover')) cur.classList.remove('is-on'); }, { passive: true });
  }

  /* ---------------- Анімації ---------------- */
  const hero = $('.hero'), media = $('.hero__media'), zoom = $('.hero__zoom'), heroImg = $('.hero__zoom img'), mast = $('.mast');
  const markA = $('.hero .mark__p--a'), markB = $('.hero .mark__p--b'), heroLetters = $$('.hero .mark__p span');
  const copy = $('.hero__copy'), cue = $('.hero__cue');
  const heroBits = ['.hero__label', '.hero__sub', '.hero__cta'];
  let heroWords = [];

  const gutter = () => clamp(window.innerWidth * 0.032, 16, 44);
  const clipTop = () => mast.offsetHeight + 14;
  function setClipVar() { root.style.setProperty('--clip-t', clipTop() + 'px'); }
  setClipVar();

  function prepHero() {
    heroWords = splitWords($('.hero__title'));
    gsap.set(heroLetters, { yPercent: 105 });
    gsap.set(heroWords, { yPercent: 110 });
    gsap.set(heroBits, { opacity: 0, y: 22 });
    gsap.set(heroImg, { scale: 1.2 });
  }
  function heroIntro(delay = 0) {
    const pair = i => (i % 5) * 0.055;
    return gsap.timeline({ delay })
      .to(heroLetters, { yPercent: 0, duration: 1.35, ease: 'expo.out', stagger: pair }, 0)
      .to(heroImg, { scale: 1, duration: 2.4, ease: 'expo.out' }, 0)
      .to(heroWords, { yPercent: 0, duration: 1.25, ease: 'expo.out', stagger: 0.07 }, 0.3)
      .to(heroBits, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08 }, 0.5);
  }

  function decodeImg(img) {
    if (img.complete && img.naturalWidth) return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
    return new Promise(res => { img.addEventListener('load', res, { once: true }); img.addEventListener('error', res, { once: true }); });
  }

  function runPreloader() {
    const pl = $('#pl');
    pl.style.animation = 'none';
    if (lenis) lenis.stop();
    const halves = $$('.pl__half', pl), temps = $$('[data-pl-temp]', pl), bar = $('[data-pl-bar]', pl), letters = $$('.pl__mark span', pl);
    const jobs = [document.fonts ? document.fonts.ready : Promise.resolve(), decodeImg(heroImg)];
    let done = 0;
    jobs.forEach(j => Promise.resolve(j).catch(() => {}).then(() => { done++; }));
    const t0 = performance.now(), minT = 1.35, maxT = 4.5, prog = { v: 0 };
    gsap.fromTo(letters, { yPercent: 115, y: 0 }, { yPercent: 0, duration: 1.15, ease: 'expo.out', stagger: i => (i % 5) * 0.06, delay: 0.1 });

    return new Promise(resolve => {
      const tick = () => {
        const el = (performance.now() - t0) / 1000;
        const goal = el > maxT ? 1 : Math.min(done / jobs.length, el / minT);
        prog.v += (goal - prog.v) * 0.14;
        if (goal >= 1 && prog.v > 0.994) prog.v = 1;
        const deg = Math.round(prog.v * 26);
        temps.forEach(t => { t.textContent = (deg ? '−' : '') + deg + '°'; });
        bar.style.transform = `scaleX(${prog.v})`;
        if (prog.v >= 1) { gsap.ticker.remove(tick); resolve(); }
      };
      gsap.ticker.add(tick);
    }).then(() => new Promise(resolve => {
      gsap.timeline({ onComplete: () => { pl.remove(); resolve(); } })
        .to(bar, { opacity: 0, duration: 0.3 }, 0)
        .to(halves[1], { x: 12, y: 10, rotation: 0.6, duration: 0.5, ease: 'power3.out' }, 0.05)
        .to(halves[0], { x: -4, y: -5, rotation: -0.2, duration: 0.5, ease: 'power3.out' }, 0.05)
        .add(() => {
          root.classList.remove('has-intro');
          if (lenis) lenis.start();
          heroIntro(0);
        }, 0.6)
        .to(halves[0], { yPercent: -102, duration: 1.15, ease: 'expo.inOut' }, 0.55)
        .to(halves[1], { yPercent: 102, duration: 1.15, ease: 'expo.inOut' }, 0.55);
    }));
  }

  function initMotion() {
    const mm = gsap.matchMedia();

    /* герой: на ноутбуці фото розкривається на весь екран, логотип тріскає й відпливає */
    mm.add({ desk: '(min-width: 900px)', mob: '(max-width: 899px)' }, ctx => {
      if (ctx.conditions.desk) {
        gsap.timeline({ scrollTrigger: { trigger: hero, start: 'top top', end: '+=100%', pin: true, scrub: 0.9, invalidateOnRefresh: true } })
          .fromTo(media, { clipPath: () => `inset(${clipTop()}px ${gutter()}px ${gutter()}px ${gutter()}px round 18px)` }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', ease: 'power1.inOut' }, 0)
          .fromTo(zoom, { scale: 1.12 }, { scale: 1, ease: 'none' }, 0)
          .to(mast, { yPercent: -30, opacity: 0, ease: 'power1.in' }, 0)
          .to(markB, { x: 18, y: 12, rotation: 1.1, ease: 'none' }, 0)
          .to(markA, { y: -6, rotation: -0.35, ease: 'none' }, 0)
          .fromTo(cue, { opacity: 1 }, { opacity: 0, ease: 'none', duration: 0.3 }, 0)
          .to(copy, { y: () => -window.innerHeight * 0.05, ease: 'none' }, 0);
      } else {
        gsap.to(zoom, { yPercent: 9, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
        gsap.to(markB, { x: 8, y: 6, rotation: 1.4, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: '45% top', scrub: true } });
      }
    });

    /* лукбук: горизонтальна стрічка, закріплена на ноутбуці */
    mm.add('(min-width: 900px)', () => {
      look.classList.add('is-pinned');
      vp.scrollLeft = 0;
      lookTween = gsap.to(track, {
        x: () => -lookDist(), ease: 'none',
        scrollTrigger: {
          trigger: look, start: 'top top', end: () => '+=' + lookDist(), pin: true, scrub: 0.9, invalidateOnRefresh: true,
          onUpdate: self => { lookBar.style.transform = `scaleX(${self.progress})`; }
        }
      });
      lookST = lookTween.scrollTrigger;
      $$('.look__img img', track).forEach(img => {
        gsap.fromTo(img, { xPercent: -6 }, { xPercent: 6, ease: 'none', scrollTrigger: { trigger: img.parentElement, containerAnimation: lookTween, start: 'left right', end: 'right left', scrub: true } });
      });
      return () => { look.classList.remove('is-pinned'); lookST = null; lookTween = null; lookBar.style.transform = 'scaleX(0)'; };
    });

    /* заголовки: слова піднімаються з-під лінії */
    $$('[data-split]').forEach(el => {
      if (el.closest('.hero')) return;
      const w = splitWords(el);
      gsap.set(w, { yPercent: 110 });
      ScrollTrigger.create({ trigger: el, start: 'top 88%', once: true, onEnter: () => gsap.to(w, { yPercent: 0, duration: 1.2, ease: 'expo.out', stagger: 0.06 }) });
    });

    /* блоки: м'який підйом */
    const ups = $$('[data-reveal="up"]');
    gsap.set(ups, { opacity: 0, y: 36 });
    ScrollTrigger.batch(ups, { start: 'top 90%', once: true, onEnter: b => gsap.to(b, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.09, overwrite: true }) });

    /* фото: шторка знизу вгору */
    $$('[data-reveal="img"]').forEach(el => {
      const img = el.querySelector('img');
      const row = el.closest('.cats__row');
      const idx = row ? $$('[data-reveal="img"]', row).indexOf(el) : 0;
      const info = el.parentElement.querySelector('.cat__info');
      gsap.set(el, { clipPath: 'inset(100% 0% 0% 0%)' });
      gsap.set(img, { scale: 1.25 });
      if (info) gsap.set(info, { opacity: 0, y: 20 });
      ScrollTrigger.create({
        trigger: row || el, start: 'top 82%', once: true,
        onEnter: () => {
          const d = idx * 0.12;
          gsap.to(el, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.inOut', delay: d });
          gsap.to(img, { scale: 1, duration: 2, ease: 'expo.out', delay: d + 0.15 });
          if (info) gsap.to(info, { opacity: 1, y: 0, duration: 1, ease: 'expo.out', delay: d + 0.7 });
        }
      });
    });

    /* маніфест: слова проявляються разом зі скролом */
    const intro = $('[data-scrub-words]');
    if (intro) {
      const ws = splitScrub(intro);
      gsap.set(ws, { opacity: 0.14 });
      gsap.to(ws, { opacity: 1, ease: 'none', stagger: 0.12, scrollTrigger: { trigger: intro, start: 'top 80%', end: 'bottom 48%', scrub: 0.6 } });
    }

    /* цифри */
    $$('[data-count-to]').forEach(el => {
      const to = +el.dataset.countTo, o = { v: 0 };
      el.textContent = '0';
      ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => gsap.to(o, { v: to, duration: 1.9, ease: 'power3.out', onUpdate: () => { el.textContent = minus(o.v); } }) });
    });

    /* картки товарів */
    const cards = $$('.card', grid);
    gsap.set(cards, { opacity: 0, y: 48 });
    ScrollTrigger.batch(cards, {
      start: 'top 92%', once: true,
      onEnter: b => { if (!cardsShown) gsap.to(b, { opacity: 1, y: 0, duration: 1.15, ease: 'expo.out', stagger: 0.08, overwrite: true }); }
    });
    ScrollTrigger.create({ trigger: grid, start: 'bottom 60%', once: true, onEnter: () => { cardsShown = true; } });

    /* термопідбір: повзунок сам «охолоджується» при першій появі */
    const sw = { v: 0 };
    range.value = 0;
    setTemp(0);
    ScrollTrigger.create({
      trigger: thermoSec, start: 'top 62%', once: true,
      onEnter: () => {
        if (touched) return;
        sweep = gsap.to(sw, { v: 18, duration: 2.1, delay: 0.25, ease: 'power3.inOut', onUpdate: () => { range.value = Math.round(sw.v); setTemp(sw.v); }, onComplete: () => { sweep = null; } });
      }
    });

    /* футер: великий знак піднімається й тріскає */
    const fm = $('[data-mark-ftr]');
    if (fm) {
      const sp = $$('.mark__p span', fm);
      gsap.set(sp, { yPercent: 102 });
      gsap.timeline({ scrollTrigger: { trigger: '.ftr__mast', start: 'top 98%', end: 'bottom bottom', scrub: 0.8 } })
        .to(sp, { yPercent: 0, ease: 'power2.out', duration: 0.6, stagger: i => (i % 5) * 0.07 })
        .to($('.mark__p--b', fm), { x: 5, y: 9, rotation: 0.35, ease: 'none', duration: 0.35 }, '>-0.05')
        .to($('.mark__p--a', fm), { y: -3, rotation: -0.12, ease: 'none', duration: 0.35 }, '<');
    }
  }

  /* ---------------- Старт ---------------- */
  updateCounts();
  if (motion) {
    prepHero();
    initMotion();
    let introPlayed = false;
    try { introPlayed = !!sessionStorage.getItem('kryga-intro'); } catch (e) { /* без сховища */ }
    if (root.classList.contains('has-intro') && !introPlayed) {
      runPreloader().then(() => { try { sessionStorage.setItem('kryga-intro', '1'); } catch (e) { /* без сховища */ } });
    } else {
      root.classList.remove('has-intro');
      heroIntro(0.1);
    }
  } else {
    root.classList.remove('has-intro');
    setTemp(18);
  }
  initSnow();
  initCursor();

  const refreshAll = () => { measureTop(); setClipVar(); moveInk(); if (hasGSAP) ScrollTrigger.refresh(); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refreshAll);
  window.addEventListener('load', refreshAll);
  let rT = 0;
  window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { measureTop(); setClipVar(); moveInk(); }, 120); });
}
