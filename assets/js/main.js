/* ==========================================================================
   @Viniciuk8s — interações do portfólio (sem dependências)
   1. Menu mobile (painel lateral com 80% da largura)
   2. Scroll spy do menu
   3. Portfólio: filtro de categoria · faixa de cards (setas)
   4. Botão magnético (CTA principal, com lerp)
   5. Título do hero digitado como num terminal · abas do hero (Mobile, Sites, Automação)
   6. Tema claro/escuro (botão no header)
   7. Formulário de orçamento (validação, máscara, envio pelo WhatsApp e evento generate_lead do GA4)
      (o FAQ usa <details>/<summary> nativos, sem JavaScript)
   8. Revelação em cascata ao rolar (fade-up): portfólio e Sobre mim
   9. Ano automático no rodapé
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var desktopMq = window.matchMedia('(min-width: 961px)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');   // mouse/trackpad

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }

  /* ------------------------------------------------------------------
     1) Menu mobile — painel lateral (drawer) com 80% da largura, aberto pelo hambúrguer
        - estado: .is-menu-open no header (o CSS desliza o painel, mostra o fundo escurecido e faz a cascata)
        - acessibilidade: aria-expanded e aria-label ("Abrir/Fechar menu") no hambúrguer; painel fechado com
          aria-hidden + inert (fora do Tab e dos leitores de tela); ao abrir, o foco vai para o 1º link
        - fecha: no X, no fundo escurecido (os 20% livres), com Esc (o foco volta ao hambúrguer), ao escolher
          um link de seção ou ao alargar a tela para o desktop (matchMedia) — no desktop o menu é a barra comum
        - trava a rolagem da página enquanto aberto (no <html>: no <body> quebraria o header sticky) e deixa o
          conteúdo atrás inerte
     ------------------------------------------------------------------ */
  function initMobileMenu() {
    const header = $('.site-header');
    const toggle = $('.menu-toggle');
    const panel = $('#header-menu');
    const backdrop = $('[data-menu-backdrop]');
    const main = $('main');
    if (!header || !toggle || !panel) return;

    const isOpen = () => header.classList.contains('is-menu-open');

    // No mobile o painel fechado fica fora da árvore de acessibilidade; no desktop ele é a barra de navegação
    const syncHidden = () => {
      const hidden = !desktopMq.matches && !isOpen();
      panel.inert = hidden;
      if (hidden) panel.setAttribute('aria-hidden', 'true'); else panel.removeAttribute('aria-hidden');
    };

    const setOpen = (open, { returnFocus = false } = {}) => {
      header.classList.toggle('is-menu-open', open);
      root.classList.toggle('is-locked', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
      if (main) main.inert = open;
      syncHidden();
      if (open) {
        const first = $('.nav-link', panel);
        if (first) requestAnimationFrame(() => first.focus({ preventScroll: true }));
      } else if (returnFocus) {
        toggle.focus();
      }
    };

    toggle.addEventListener('click', () => setOpen(!isOpen()));
    if (backdrop) backdrop.addEventListener('click', () => setOpen(false));
    panel.addEventListener('click', (e) => {
      if (isOpen() && e.target.closest('a[href^="#"]')) setOpen(false);
    });
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) setOpen(false, { returnFocus: true });
    });
    desktopMq.addEventListener('change', () => { if (isOpen()) setOpen(false); else syncHidden(); });

    syncHidden();
  }

  /* ------------------------------------------------------------------
     2) Scroll spy — marca a âncora do bloco em leitura (aria-current): o último cujo topo já passou da
        linha de leitura (45% da altura da tela) e ainda a atravessa; entre seções sem link, nenhum fica
        marcado. Funciona com seções de qualquer altura. Leitura agrupada em requestAnimationFrame.
     ------------------------------------------------------------------ */
  function initScrollSpy() {
    var items = $$('[data-spy]').map(function (link) {
      return { link: link, el: doc.getElementById(link.getAttribute('data-spy')) };
    }).filter(function (item) { return item.el; });
    if (!items.length) return;
    var raf = 0, current = null;

    function update() {
      raf = 0;
      var line = window.innerHeight * .45, best = null, bestTop = -Infinity;
      items.forEach(function (item) {
        var r = item.el.getBoundingClientRect();
        if (r.top <= line && r.bottom > line && r.top > bestTop) { best = item; bestTop = r.top; }
      });
      if (best === current) return;
      if (current) current.link.removeAttribute('aria-current');
      if (best) best.link.setAttribute('aria-current', 'true');
      current = best;
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(update); }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
  }

  /* ------------------------------------------------------------------
     3) Portfólio — faixa de cards (rolagem horizontal com scroll-snap no CSS)
        - As setas rolam um card por vez e desativam no começo e no fim da faixa; com movimento
          reduzido, a rolagem é instantânea. Swipe, trackpad e teclado (← → com a faixa em foco) são
          nativos da rolagem.
        - Filtro de categoria ([data-projects-filter], acima das setas): os botões (aria-pressed) mostram só os cards
          com o data-category escolhido. Os que saem esmaecem e encolhem de leve (200ms); em seguida os da categoria
          surgem no lugar deles, em cascata (subindo 14px e aparecendo, 420ms + 70ms por card), e a faixa volta ao início.
          O resultado é anunciado para leitores de tela (aria-live). Movimento reduzido: troca direta, sem animação.
          Só opacity e transform (Web Animations API — não briga com a revelação ao rolar nem com o hover).
        - .is-ready mostra o filtro e as setas; sem JavaScript a faixa continua rolável.
     ------------------------------------------------------------------ */
  function initProjects(section) {
    var track = $('[data-projects-track]', section);
    var prev = $('[data-projects-prev]', section);
    var next = $('[data-projects-next]', section);
    if (!track || !prev || !next) return;
    var raf = 0;
    var cards = $$('.project-card', track);

    function step() {                        // largura de um card visível + o espaço entre eles
      var card = cards.find(function (c) { return !c.hidden; });
      var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return card ? card.getBoundingClientRect().width + gap : track.clientWidth;
    }
    function update() {
      raf = 0;
      var max = track.scrollWidth - track.clientWidth - 2;
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max;
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(update); }
    function go(dir) { track.scrollBy({ left: dir * step(), behavior: reducedMotion.matches ? 'auto' : 'smooth' }); }

    prev.addEventListener('click', function () { go(-1); });
    next.addEventListener('click', function () { go(1); });
    track.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);

    initProjectFilter(section, track, cards, update);
    section.classList.add('is-ready');
    update();
  }

  function initProjectFilter(section, track, cards, update) {
    const group = $('[data-projects-filter]', section);
    if (!group) return;
    const buttons = $$('[data-filter]', group);
    const status = $('[data-projects-status]', section);
    const names = { todos: 'todas as categorias', web: 'Web', mobile: 'Mobile', automacao: 'Automação' };
    const EASE_OUT = 'cubic-bezier(.4, 0, .2, 1)', EASE_IN = 'cubic-bezier(.16, 1, .3, 1)';
    let current = 'todos';
    let token = 0;

    const matches = (card, cat) => cat === 'todos' || card.dataset.category === cat;
    const stop = () => cards.forEach((c) => c.getAnimations().forEach((a) => a.cancel()));

    const swap = (cat) => {
      stop();
      cards.forEach((c) => { c.hidden = !matches(c, cat); c.classList.add('is-visible'); });
      track.scrollLeft = 0;
      const shown = cards.filter((c) => !c.hidden);
      if (!reducedMotion.matches) {
        shown.forEach((c, i) => c.animate(
          [{ opacity: 0, transform: 'translateY(14px) scale(.97)' }, { opacity: 1, transform: 'none' }],
          { duration: 420, delay: i * 70, easing: EASE_IN, fill: 'backwards' }
        ));
      }
      if (status) status.textContent = `${shown.length} ${shown.length === 1 ? 'projeto' : 'projetos'} em ${names[cat] || cat}.`;
      update();
    };

    const select = (cat) => {
      if (cat === current) return;
      current = cat;
      const run = ++token;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === cat)));
      const leaving = cards.filter((c) => !c.hidden);
      if (reducedMotion.matches || !leaving.length) { swap(cat); return; }
      stop();
      Promise.all(leaving.map((c) => c.animate(
        [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }],
        { duration: 200, easing: EASE_OUT, fill: 'forwards' }
      ).finished)).then(() => { if (run === token) swap(cat); }, () => {});
    };

    buttons.forEach((b) => b.addEventListener('click', () => select(b.dataset.filter)));
  }

  /* ------------------------------------------------------------------
     4) Botão magnético (CTA principal, .btn--primary): acompanha o cursor num raio de até 6px (4px na vertical) e
        volta suavemente ao centro ao sair. A posição é interpolada (lerp) a cada quadro com requestAnimationFrame —
        o laço para sozinho quando o botão assenta. Usa a propriedade translate (não transform), então não briga
        com o hover. Só com ponteiro fino (mouse/trackpad) e sem movimento reduzido; se isso mudar (ex.: tablet com
        teclado e mouse, ou a preferência do sistema), os eventos são removidos ou recolocados.
     ------------------------------------------------------------------ */
  function initMagnetic() {
    var buttons = $$('.btn--primary');
    if (!buttons.length) return;
    var RADIUS = 6;                          // deslocamento máximo, em px
    var LERP = 0.18;                         // fração da distância percorrida a cada quadro
    var cleanups = [];

    function attach(el) {
      var x = 0, y = 0, tx = 0, ty = 0, raf = 0;
      function tick() {
        x += (tx - x) * LERP;
        y += (ty - y) * LERP;
        if (Math.abs(tx - x) < 0.05 && Math.abs(ty - y) < 0.05) { x = tx; y = ty; }
        el.style.translate = x || y ? x.toFixed(2) + 'px ' + y.toFixed(2) + 'px' : '';
        raf = x === tx && y === ty ? 0 : requestAnimationFrame(tick);
      }
      function run() { if (!raf) raf = requestAnimationFrame(tick); }
      function move(e) {
        var r = el.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - 0.5) * 2 * RADIUS;
        ty = ((e.clientY - r.top) / r.height - 0.5) * 2 * RADIUS * 0.7;
        run();
      }
      function leave() { tx = 0; ty = 0; run(); }
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerleave', leave);
      return function () {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerleave', leave);
        cancelAnimationFrame(raf);
        el.style.translate = '';
      };
    }
    function sync() {
      cleanups.splice(0).forEach(function (off) { off(); });
      if (finePointer.matches && !reducedMotion.matches) cleanups = buttons.map(attach);
    }
    sync();
    finePointer.addEventListener('change', sync);
    reducedMotion.addEventListener('change', sync);
  }

  /* ------------------------------------------------------------------
     5) Título do hero digitado como num terminal
        O título (.hero__title) é dividido em 1 <span> por caractere (dentro de um contêiner
        aria-hidden) e o texto completo vai para o aria-label do título — leitores de tela leem a
        frase inteira. Ao carregar a página ele é "digitado", com um cursor que pisca no fim. Os caracteres já ocupam o lugar desde o início
        (visibility), então nada pula no layout. Movimento reduzido: o texto aparece pronto.
     ------------------------------------------------------------------ */
  function initTyping() {
    var titles = $$('.hero__title');
    if (!titles.length) return;

    titles.forEach(function (title) {
      var chars = [];
      var visual = doc.createElement('span');
      visual.className = 'type';
      visual.setAttribute('aria-hidden', 'true');
      (function split(src, dest) {                     // preserva os spans (ex.: .text-primary)
        Array.prototype.forEach.call(src.childNodes, function (node) {
          if (node.nodeType === 3) {
            node.textContent.split('').forEach(function (ch) {
              var s = doc.createElement('span');
              s.className = 'type__char';
              s.textContent = ch;
              dest.appendChild(s);
              chars.push(s);
            });
          } else if (node.nodeType === 1) {
            var clone = node.cloneNode(false);
            dest.appendChild(clone);
            split(node, clone);
          }
        });
      })(title, visual);
      var caret = doc.createElement('span');
      caret.className = 'type__caret';
      title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim());
      title.textContent = '';
      title.appendChild(visual);
      chars[chars.length - 1].after(caret);           // sem JS de digitação, o cursor fica no fim
      title._typing = { chars: chars, caret: caret, timer: 0 };
    });

    function finish(title) {
      var t = title._typing;
      clearTimeout(t.timer);
      t.chars.forEach(function (c) { c.classList.add('is-on'); });
      t.chars[t.chars.length - 1].after(t.caret);
      title.classList.remove('is-typing');
    }

    function type(title) {
      var t = title._typing;
      if (reducedMotion.matches) { finish(title); return; }
      clearTimeout(t.timer);
      t.chars.forEach(function (c) { c.classList.remove('is-on'); });
      t.chars[0].before(t.caret);
      title.classList.add('is-typing');
      var i = 0;
      (function next() {
        if (i >= t.chars.length) { title.classList.remove('is-typing'); return; }
        var c = t.chars[i++];
        c.classList.add('is-on');
        c.after(t.caret);
        // ritmo de digitação: rápido, com pequenas variações e pausa curta nos espaços
        t.timer = setTimeout(next, c.textContent === ' ' ? 70 : 28 + Math.random() * 34);
      })();
    }

    // Ao carregar, digita só o título do painel visível do hero; os demais são digitados quando a aba é escolhida
    titles.forEach(function (title) {
      var panel = title.closest('[data-hero-panel]');
      if (!panel || panel.classList.contains('is-active')) setTimeout(function () { type(title); }, 350);
    });
    return { type: type };
  }

  /* ------------------------------------------------------------------
     5b) Hero com abas (Mobile · Sites · Automação) — botões em .hero__actions (role="tab")
         - clique ou setas ← → / Home / End (com a aba em foco) trocam o painel: .is-active no painel (o CSS faz
           o esmaecimento), aria-selected e tabindex nas abas (só a selecionada entra no Tab), inert nos painéis
           ocultos (fora do Tab e dos leitores de tela)
         - o título do painel que entra é digitado de novo
         - Sites: na primeira vez que o painel aparece, a tampa do notebook 3D abre (com movimento reduzido, já
           aparece aberto)
         - .is-ready mostra as abas; sem JavaScript fica só o painel Mobile
     ------------------------------------------------------------------ */
  function initHero(section, typing) {
    var tabs = $$('[role="tab"]', section);
    if (!tabs.length) return;
    var OPEN_MS = 2300;                      // transição mais longa da abertura do notebook (2s) + folga

    function panelOf(tab) { return doc.getElementById(tab.getAttribute('aria-controls')); }

    // Notebook: começa fechado e abre na primeira exibição do painel
    var laptops = reducedMotion.matches ? [] : $$('.laptop', section);
    laptops.forEach(function (scene) { scene.classList.add('is-closed'); });
    function openLaptops(panel) {
      $$('.laptop.is-closed', panel).forEach(function (scene) {
        scene.classList.add('is-opening');
        setTimeout(function () {             // espera o painel começar a aparecer
          scene.classList.remove('is-closed');
          setTimeout(function () { scene.classList.remove('is-opening'); }, OPEN_MS);
        }, 250);
      });
    }

    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        var panel = panelOf(t);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (!panel) return;
        var was = panel.classList.contains('is-active');
        panel.classList.toggle('is-active', on);
        panel.inert = !on;
        if (on && !was) {
          var title = $('.hero__title', panel);
          if (title && typing) typing.type(title);
          openLaptops(panel);
        }
      });
      if (focus) tab.focus();
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab, false); });
      tab.addEventListener('keydown', function (e) {
        var next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        select(tabs[(next + tabs.length) % tabs.length], true);
      });
    });

    tabs.forEach(function (t) { var panel = panelOf(t); if (panel) panel.inert = t.getAttribute('aria-selected') !== 'true'; });
    section.classList.add('is-ready');
  }

  /* ------------------------------------------------------------------
     6) Tema claro/escuro
        A página abre sempre no escuro (<html data-theme="dark">); o botão do header alterna o tema durante a visita,
        atualiza o theme-color da barra do navegador, o ícone/rótulo do botão e troca os logos de tecnologia com partes escuras pela versão
        do tema escuro (data-src-dark). A troca é suave (fusão de ~0,45s).
     ------------------------------------------------------------------ */
  function initThemeToggle() {
    var btn = $('[data-theme-toggle]');
    var meta = $('meta[name="theme-color"]');
    var logos = $$('img[data-src-dark]');
    logos.forEach(function (img) { img.setAttribute('data-src-light', img.getAttribute('src')); });

    function apply(dark) {
      if (dark) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
      if (meta) meta.setAttribute('content', dark ? '#191919' : '#FFFFFF');
      logos.forEach(function (img) { img.setAttribute('src', img.getAttribute(dark ? 'data-src-dark' : 'data-src-light')); });
      if (btn) {
        btn.setAttribute('aria-pressed', String(dark));
        btn.setAttribute('aria-label', dark ? 'Ativar tema claro' : 'Ativar tema escuro');
        btn.title = dark ? 'Tema claro' : 'Tema escuro';
      }
    }
    apply(root.getAttribute('data-theme') === 'dark');
    if (!btn) return;
    // Troca suave: View Transitions (as duas versões da página se fundem, ~0,45s); sem esse recurso, as cores
    // de fundo, texto e bordas fazem transição pelo CSS (.is-theme-fading). Movimento reduzido: troca direta.
    btn.addEventListener('click', function () {
      var dark = root.getAttribute('data-theme') !== 'dark';
      if (reducedMotion.matches) { apply(dark); return; }
      if (doc.startViewTransition) { doc.startViewTransition(function () { apply(dark); }); return; }
      root.classList.add('is-theme-fading');
      apply(dark);
      setTimeout(function () { root.classList.remove('is-theme-fading'); }, 500);
    });
  }

  /* ------------------------------------------------------------------
     7) Formulário de orçamento ([data-quote])
         - máscara do WhatsApp: "(84) 9 0000-0000" (só dígitos, até 11)
         - validação no envio e, depois do primeiro erro, a cada digitação; a mensagem aparece abaixo do campo
           (aria-invalid + aria-describedby + aria-live) e o foco vai para o primeiro campo com problema
         - envio: monta a mensagem com os dados e abre o WhatsApp numa nova aba (wa.me) — por um link temporário
           com target="_blank" e rel="noopener", disparado no próprio clique (não é barrado como pop-up).
           Nada é gravado no site. Depois do envio válido, dispara o evento de conversão do GA4 (generate_lead).
     ------------------------------------------------------------------ */
  function initQuote(form) {
    const number = form.dataset.whatsapp;
    const status = $('[data-quote-status]', form);
    const submit = $('.quote__submit', form);
    const digits = (v) => v.replace(/\D/g, '');

    const formatPhone = (v) => {
      const d = digits(v).slice(0, 11);
      if (d.length <= 2) return d.length ? `(${d}` : '';
      if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
      if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
      return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7)}`;
    };

    const rules = {
      nome: (v) => (v.trim().length >= 2 ? '' : 'Informe seu nome.'),
      whatsapp: (v) => ([10, 11].includes(digits(v).length) ? '' : 'Informe um WhatsApp válido, com DDD.'),
      servico: (v) => (v ? '' : 'Escolha o tipo de projeto.'),
      resumo: (v) => (v.trim().length >= 20 ? '' : 'Descreva o projeto em pelo menos 20 caracteres.')
    };

    const check = (field) => {
      const rule = rules[field.name];
      if (!rule) return true;
      const msg = rule(field.value);
      const out = $('#' + (field.getAttribute('aria-describedby') || '').split(' ')[0], form);   // 1º id = mensagem de erro
      field.setAttribute('aria-invalid', String(Boolean(msg)));
      if (out) out.textContent = msg;
      return !msg;
    };

    const phone = $('[data-mask="phone"]', form);
    if (phone) phone.addEventListener('input', () => { phone.value = formatPhone(phone.value); });

    // Depois que um campo mostrou erro, ele é revalidado a cada alteração
    form.addEventListener('input', (e) => { if (e.target.getAttribute('aria-invalid') === 'true') check(e.target); });
    form.addEventListener('change', (e) => { if (e.target.getAttribute('aria-invalid') === 'true') check(e.target); });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const invalid = Object.keys(rules).map((name) => form.elements[name]).filter((field) => !check(field));
      status.classList.remove('is-success', 'is-error');
      if (invalid.length) {
        status.classList.add('is-error');
        status.textContent = invalid.length === 1 ? 'Revise o campo destacado.' : 'Revise os campos destacados.';
        invalid[0].focus();
        return;
      }

      const data = Object.fromEntries(new FormData(form));
      const social = data.social.trim();
      const text = [
        'Olá! Quero solicitar um orçamento.',
        '',
        `*Nome:* ${data.nome.trim()}`,
        `*WhatsApp:* ${data.whatsapp}`,
        ...(social ? [`*Instagram:* ${social}`] : []),
        `*Serviço:* ${data.servico}`,
        `*Resumo do projeto:* ${data.resumo.trim()}`
      ].join('\n');
      const url = `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

      submit.setAttribute('aria-busy', 'true');
      const link = Object.assign(doc.createElement('a'), { href: url, target: '_blank', rel: 'noopener noreferrer' });
      link.click();
      status.classList.add('is-success');
      status.textContent = 'Pronto! O WhatsApp abriu com a sua mensagem — é só tocar em enviar.';
      // GA4: conversão (generate_lead) com os data-ga-* do formulário — analytics.js
      if (window.viniciukTrack) {
        window.viniciukTrack(form.dataset.gaEvent || 'generate_lead', {
          event_category: form.dataset.gaCategory, event_label: form.dataset.gaLabel, servico: data.servico
        });
      }
      form.reset();
      setTimeout(() => submit.removeAttribute('aria-busy'), 1200);
    });

    form.classList.add('is-ready');
  }

  /* ------------------------------------------------------------------
     8) Revelação ao rolar, em cada [data-reveal-root] (portfólio e Sobre mim): cada [data-reveal] ganha
         .is-visible quando entra na tela (o CSS faz o fade-up com o atraso em cascata --d). Sem
         IntersectionObserver ou com movimento reduzido, nada é escondido.
     ------------------------------------------------------------------ */
  function initReveal(section) {
    if (reducedMotion.matches || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-visible');
        io.unobserve(e.target);
      });
    }, { threshold: .2, rootMargin: '0px 0px -8% 0px' });
    $$('[data-reveal]', section).forEach(function (el) { io.observe(el); });
    section.classList.add('reveal-ready');
  }

  /* ------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------ */
  function boot() {
    initMobileMenu();
    initScrollSpy();
    $$('[data-projects]').forEach(initProjects);
    $$('[data-quote]').forEach(initQuote);
    $$('[data-reveal-root]').forEach(initReveal);
    initThemeToggle();
    initMagnetic();
    var typing = initTyping();
    $$('[data-hero]').forEach(function (hero) { initHero(hero, typing); });

    // 9) Ano automático no rodapé
    var year = $('[data-year]');
    if (year) year.textContent = new Date().getFullYear();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
