// Página do AIOffice: destaca o download do sistema do visitante, amplia as telas
// ao clicar e faz as seções entrarem com suavidade. Sem rede e sem dependências.
(() => {
  'use strict';

  // 1. Sistema do visitante
  const agente = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || '';
  const texto = `${agente} ${navigator.userAgent || ''}`.toLowerCase();
  const movel = /android|iphone|ipad|ipod/.test(texto);
  const so = movel ? '' : /win/.test(texto) ? 'win' : /linux|x11/.test(texto) ? 'linux' : '';
  if (so) {
    const acoes = document.querySelector('.heroi .acoes');
    if (acoes) {
      for (const botao of acoes.querySelectorAll('[data-so]')) {
        if (botao.dataset.so === so) acoes.prepend(botao);
        else botao.classList.replace('principal', 'fantasma');
      }
    }
    const cartao = document.querySelector(`.baixar-grade [data-so="${so}"]`);
    if (cartao) cartao.classList.add('sugerido');
  }

  // 2. Imagem ampliada
  const caixa = document.querySelector('dialog.zoom');
  if (caixa && typeof caixa.showModal === 'function') {
    const grande = caixa.querySelector('img');
    document.addEventListener('click', (evento) => {
      const img = evento.target.closest('main figure img');
      if (!img) return;
      grande.src = img.currentSrc || img.src;
      grande.alt = img.alt;
      caixa.showModal();
    });
    caixa.addEventListener('click', () => caixa.close());
  }

  // 3. Entrada suave
  const alvos = document.querySelectorAll('.par, .trio, .grade, .cartoes-tela, .cartoes, .baixar-grade, .avisos, .esquema');
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const olheiro = new IntersectionObserver((entradas) => {
      for (const entrada of entradas) {
        if (!entrada.isIntersecting) continue;
        entrada.target.classList.add('visto');
        olheiro.unobserve(entrada.target);
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    for (const alvo of alvos) {
      alvo.classList.add('surgir');
      olheiro.observe(alvo);
    }
  }
})();
