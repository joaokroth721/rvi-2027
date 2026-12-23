// Mapa interativo: 19 trechos clicáveis sobre a ilha oficial, com aproximação animada.
import { POSTOS, TRECHOS, VIEWBOX, destino, saida } from './percurso.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (nome, attrs = {}, pai) => {
  const e = document.createElementNS(NS, nome);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  pai?.append(e);
  return e;
};

/** aoEscolher(n) recebe o trecho tocado, ou null quando o toque pede para afastar. */
export async function criarMapa(caixa, aoEscolher) {
  const svg = el('svg', { role: 'group', 'aria-label': 'Mapa do percurso com 19 trechos', class: 'mapa' });
  const fundo = el('g', { 'aria-hidden': 'true' }, svg);
  const linhas = el('g', {}, svg);
  const foco = el('g', { class: 'foco', 'aria-hidden': 'true' }, svg);
  const postos = el('g', { class: 'postos', 'aria-hidden': 'true' }, svg);

  const grupos = TRECHOS.map((t) => {
    const g = el('g', {
      class: 'trecho', tabindex: '0', role: 'button', 'data-n': t.n,
      'aria-label': `Trecho ${t.n}, ${saida(t.n).nome} até ${destino(t.n).nome}`,
    }, linhas);
    for (const r of t.rota) {
      el('path', { d: r.d, class: `linha ${r.tipo}` }, g);
      el('path', { d: r.d, class: 'alvo' }, g);
    }
    el('title', {}, g).textContent = `Trecho ${t.n}: ${saida(t.n).nome} até ${destino(t.n).nome}`;
    return g;
  });
  const marcas = POSTOS.map((p) => {
    const g = el('g', {}, postos);
    el('circle', { r: 10 }, g);
    el('text', { y: 4.2, 'text-anchor': 'middle' }, g).textContent = p.n;
    return g;
  });
  caixa.append(svg);

  let caixaVista = [...VIEWBOX], quadro = 0, selecionado = null;
  const desenhar = (v) => {
    caixaVista = v;
    svg.setAttribute('viewBox', v.map((x) => x.toFixed(2)).join(' '));
    // Postos têm tamanho quase fixo na tela, em qualquer aproximação.
    const px = Math.min(svg.clientWidth / v[2], svg.clientHeight / v[3]) || 1;
    const raio = Math.min(13, Math.max(8, 9 * px));
    marcas.forEach((g, i) => g.setAttribute('transform', `translate(${POSTOS[i].x} ${POSTOS[i].y}) scale(${raio / 10 / px})`));
  };
  const irPara = (alvo) => {
    cancelAnimationFrame(quadro);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return desenhar(alvo);
    const de = caixaVista, t0 = performance.now();
    const passo = (t) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 200)), s = 1 - (1 - k) ** 3;
      desenhar(de.map((x, i) => x + (alvo[i] - x) * s));
      if (k < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
  };
  const vistaDe = (n) => {
    if (!n) return [...VIEWBOX];
    const b = grupos[n - 1].getBBox(), lado = Math.max(b.width, b.height, 70) * 1.55;
    return [b.x + b.width / 2 - lado / 2, b.y + b.height / 2 - lado / 2, lado, lado];
  };

  // Tocar de novo no trecho em foco, ou fora de qualquer trecho, volta para a ilha inteira.
  const tocar = (g) => {
    const n = g ? Number(g.dataset.n) : null;
    if (n !== selecionado) aoEscolher(n);
    else if (n) aoEscolher(null);
  };
  svg.addEventListener('click', (e) => tocar(e.target.closest('.trecho')));
  svg.addEventListener('keydown', (e) => {
    const g = e.target.closest('.trecho');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tocar(g); }
  });
  new ResizeObserver(() => desenhar(caixaVista)).observe(svg);
  desenhar(caixaVista);

  fetch('identidade/assets/Mapa/ilha-percurso.svg').then((r) => r.text()).then((s) => {
    const [terra, rua] = new DOMParser().parseFromString(s, 'image/svg+xml').querySelectorAll('path');
    el('path', { d: terra.getAttribute('d'), class: 'terra', 'fill-rule': 'evenodd' }, fundo);
    el('path', { d: rua.getAttribute('d'), class: 'rua', 'fill-rule': 'evenodd' }, fundo);
  }).catch(() => { /* sem o fundo, as linhas continuam utilizáveis */ });

  return {
    /** sel: trecho em foco. destaque: trechos em dourado. abertos: trechos sem corredor. */
    atualizar({ sel = null, destaque = [], abertos = [] }) {
      svg.classList.toggle('com-foco', !!sel);
      grupos.forEach((g, i) => {
        g.classList.toggle('destaque', destaque.includes(i + 1));
        g.classList.toggle('aberto', abertos.includes(i + 1));
        g.classList.toggle('atual', sel === i + 1);
        g.setAttribute('aria-pressed', String(sel === i + 1));
      });
      marcas.forEach((g, i) => g.classList.toggle('ponta', !!sel && (i + 1 === sel || i + 1 === (sel % 19) + 1)));
      foco.replaceChildren();
      if (sel) {
        for (const classe of ['contorno', 'miolo']) {
          for (const r of TRECHOS[sel - 1].rota) el('path', { d: r.d, class: `${classe} ${r.tipo}` }, foco);
        }
      }
      if (sel !== selecionado) { selecionado = sel; irPara(vistaDe(sel)); }
    },
  };
}
