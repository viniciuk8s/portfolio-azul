/* ==========================================================================
   @Viniciuk8s — rastreamento de conversões no Google Analytics 4 (leve, sem dependências)
   --------------------------------------------------------------------------
   · Captura cliques em qualquer elemento com data-ga-event (CTAs do hero, cards do portfólio, links de WhatsApp) e
     envia o evento com event_category (data-ga-category), event_label (data-ga-label) e o link (link_url).
   · O envio do formulário de orçamento é disparado pelo main.js só quando o envio é válido
     (window.viniciukTrack('generate_lead', …)) — clicar nos campos não conta como conversão.
   · Com GA_ID preenchido: carrega o gtag.js depois que a página termina de carregar (em tempo ocioso — não pesa no
     LCP nem no PageSpeed) e envia os eventos pelo gtag. Sem GA_ID: os eventos vão para o dataLayer no formato do
     Google Tag Manager ({ event: 'cta_click', … }), para quem usa o GTM.
   [TROCAR] GA_ID → ID de medição do GA4 (Admin → Fluxos de dados → "G-XXXXXXXXXX").
   [LGPD] Antes de ativar, avalie um aviso de cookies/consentimento (Consent Mode do Google).
   ========================================================================== */
(() => {
  'use strict';

  const GA_ID = '';                                   // ex.: 'G-XXXXXXXXXX'
  window.dataLayer = window.dataLayer || [];

  if (GA_ID) {
    window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
    const load = () => {
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
      document.head.append(s);
    };
    const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(load, { timeout: 3000 }) : setTimeout(load, 1500));
    if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });
  }

  // Envia um evento: pelo gtag (GA4) ou, sem GA_ID, para o dataLayer (GTM)
  const track = (name, params = {}) => {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
    if (GA_ID && window.gtag) window.gtag('event', name, clean);
    else window.dataLayer.push({ event: name, ...clean });
  };
  window.viniciukTrack = track;

  // Cliques em elementos marcados com data-ga-event (o <form> é tratado no envio, pelo main.js)
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-ga-event]');
    if (!el || el.tagName === 'FORM') return;
    track(el.dataset.gaEvent, {
      event_category: el.dataset.gaCategory,
      event_label: el.dataset.gaLabel,
      link_url: el.href || undefined
    });
  }, { passive: true, capture: true });
})();
