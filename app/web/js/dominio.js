// Regras da equipe. Módulo puro, usado pelo servidor e pelo modo demonstração.
import { TRECHOS } from './percurso.js';

export const CATEGORIAS = [
  { id: 'elite-m', nome: 'Elite masculina', min: 8, max: 9, limite: 750 },
  { id: 'elite-x', nome: 'Elite mista', min: 8, max: 10, limite: 825, nota: 'Mulheres devem correr os trechos 1, 2, 3, 4, 9 e 10.' },
  { id: 'elite-f', nome: 'Elite feminina', min: 8, max: 9, limite: 870 },
  { id: 'vet-45', nome: 'Veterana 45', min: 8, max: 9, limite: 865 },
  { id: 'vet-60', nome: 'Veterana 60', min: 8, max: 9, limite: 915 },
  { id: 'vet-70', nome: 'Veterana 70', min: 8, max: 9, limite: 975 },
  { id: 'dupla-m', nome: 'Dupla masculina', min: 2, max: 2, limite: 915 },
  { id: 'dupla-x', nome: 'Dupla mista', min: 2, max: 2, limite: 915 },
  { id: 'dupla-f', nome: 'Dupla feminina', min: 2, max: 2, limite: 975 },
  { id: 'quarteto-m', nome: 'Quarteto masculino', min: 4, max: 4, limite: 870 },
  { id: 'quarteto-f', nome: 'Quarteto feminino', min: 4, max: 4, limite: 915 },
  { id: 'part-a', nome: 'Participação A', min: 8, max: 15, limite: 780 },
  { id: 'part-b', nome: 'Participação B', min: 8, max: 15, limite: 870 },
  { id: 'part-c', nome: 'Participação C', min: 8, max: 15, limite: 960 },
  { id: 'part-r', nome: 'Participação R', min: 8, max: 15, limite: null, nota: 'A equipe larga em 2 grupos ao mesmo tempo: trechos 1 a 5 e trecho 6 em diante. Quem corre do 1 ao 5 só reencontra a equipe depois.' },
];
export const categoria = (id) => CATEGORIAS.find((c) => c.id === id);

export const NIVEIS = { 1: '1ª opção', 2: '2ª opção', 3: '3ª opção', 4: 'Topo correr', 5: 'Não quero correr' };
export const RECUSA = 5;
const LIMITE_MEMBROS = 20;

export class ErroRegra extends Error {
  constructor(msg, status = 400) { super(msg); this.status = status; }
}
const exigir = (cond, msg, status) => { if (!cond) throw new ErroRegra(msg, status); };

export function codigo(tamanho = 10) {
  const letras = 'abcdefghjkmnpqrstuvwxyz0123456789'.slice(0, 32);
  return [...crypto.getRandomValues(new Uint8Array(tamanho))].map((b) => letras[b % 32]).join('');
}

const texto = (v, max, campo) => {
  const t = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  exigir(t.length > 0, `Informe ${campo}.`);
  exigir(t.length <= max, `Use até ${max} letras em ${campo}.`);
  return t;
};
const chave = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function dadosAtleta(d, equipe, id) {
  const nome = texto(d?.nome, 40, 'seu nome');
  exigir(!equipe.membros.some((m) => m.id !== id && chave(m.nome) === chave(nome)),
    `Já existe ${nome} nesta equipe. Se é você, abra o seu link pessoal. Se não, acrescente o sobrenome.`, 409);
  const ritmo = d.ritmo ?? null;
  exigir(ritmo === null || (Number.isInteger(ritmo) && ritmo >= 150 && ritmo <= 900), 'Informe o ritmo entre 2:30 e 15:00 por km.');
  const maxTrechos = d.maxTrechos ?? 2;
  exigir(Number.isInteger(maxTrechos) && maxTrechos >= 1 && maxTrechos <= 19, 'Informe de 1 a 19 trechos.');
  return { nome, ritmo, maxTrechos };
}

export function criarEquipe(d, agora) {
  const nome = texto(d?.nome, 60, 'o nome da equipe');
  exigir(categoria(d.categoria), 'Escolha uma categoria.');
  const eq = {
    id: codigo(12), nome, categoria: d.categoria, convite: codigo(), fase: 'escolhas', versao: 1,
    liderId: null, membros: [], interesses: {}, rascunho: {}, aprovada: null,
  };
  eq.liderId = entrar(eq, d.lider, agora).id;
  return eq;
}

export function entrar(eq, d, agora) {
  exigir(eq.membros.length < LIMITE_MEMBROS, 'A equipe está cheia. Fale com o líder.', 409);
  const m = { id: codigo(8), ...dadosAtleta(d, eq, null), em: agora };
  eq.membros.push(m);
  eq.interesses[m.id] = {};
  return m;
}

const SO_LIDER = new Set(['fase', 'sugerir', 'atribuir', 'limpar', 'aprovar', 'remover', 'convite', 'equipe', 'transferir']);

/** Aplica uma ação à equipe (altera `eq`). Lança ErroRegra se não for permitida. */
export function aplicar(eq, autorId, acao, agora) {
  const autor = eq.membros.find((m) => m.id === autorId);
  exigir(autor, 'Você não faz mais parte desta equipe.', 403);
  exigir(!SO_LIDER.has(acao?.tipo) || eq.liderId === autorId, 'Só o líder da equipe pode fazer isso.', 403);
  const membro = (id) => { const m = eq.membros.find((x) => x.id === id); exigir(m, 'Atleta não encontrado.', 404); return m; };
  const trechoOk = (n) => exigir(Number.isInteger(n) && n >= 1 && n <= TRECHOS.length, 'Trecho inválido.');
  const emDecisao = () => exigir(eq.fase === 'decisao', 'Encerre as escolhas antes de montar a escalação.', 409);

  switch (acao?.tipo) {
    case 'interesse': {
      exigir(eq.fase === 'escolhas', 'As escolhas estão encerradas. Fale com o líder.', 409);
      trechoOk(acao.trecho);
      exigir([0, 1, 2, 3, 4, RECUSA].includes(acao.nivel), 'Opção inválida.');
      const meus = eq.interesses[autorId];
      // Cada opção numerada vale para um trecho só: a anterior vira "Topo correr".
      if (acao.nivel >= 1 && acao.nivel <= 3) {
        for (const i of Object.values(meus)) if (i.nivel === acao.nivel) i.nivel = 4;
      }
      if (acao.nivel === 0) delete meus[acao.trecho];
      else {
        const antes = meus[acao.trecho];
        const mantem = antes && (antes.nivel === RECUSA) === (acao.nivel === RECUSA);
        meus[acao.trecho] = { nivel: acao.nivel, em: mantem ? antes.em : agora };
      }
      break;
    }
    case 'perfil': Object.assign(autor, dadosAtleta(acao, eq, autorId)); break;
    case 'fase':
      exigir(['escolhas', 'decisao'].includes(acao.fase), 'Fase inválida.');
      eq.fase = acao.fase;
      break;
    case 'sugerir': emDecisao(); eq.rascunho = sugerir(eq); break;
    case 'atribuir':
      emDecisao(); trechoOk(acao.trecho);
      if (acao.membro === null) delete eq.rascunho[acao.trecho];
      else eq.rascunho[acao.trecho] = { membro: membro(acao.membro).id, origem: 'lider' };
      break;
    case 'limpar': emDecisao(); eq.rascunho = {}; break;
    case 'aprovar': {
      emDecisao();
      const abertos = TRECHOS.filter((t) => !eq.rascunho[t.n]).length;
      exigir(!abertos, `Defina quem corre os ${abertos} trechos abertos antes de aprovar.`, 409);
      eq.aprovada = {
        em: agora, numero: (eq.aprovada?.numero ?? 0) + 1,
        trechos: Object.fromEntries(TRECHOS.map((t) => {
          const m = membro(eq.rascunho[t.n].membro);
          return [t.n, { membro: m.id, nome: m.nome }];
        })),
      };
      break;
    }
    case 'remover': {
      const m = membro(acao.membro);
      exigir(m.id !== eq.liderId, 'Passe a liderança antes de sair da equipe.', 409);
      eq.membros = eq.membros.filter((x) => x !== m);
      delete eq.interesses[m.id];
      for (const n of Object.keys(eq.rascunho)) if (eq.rascunho[n].membro === m.id) delete eq.rascunho[n];
      break;
    }
    case 'transferir': eq.liderId = membro(acao.membro).id; break;
    case 'convite': eq.convite = codigo(); break;
    case 'equipe':
      exigir(categoria(acao.categoria), 'Escolha uma categoria.');
      eq.nome = texto(acao.nome, 60, 'o nome da equipe');
      eq.categoria = acao.categoria;
      break;
    default: throw new ErroRegra('Ação desconhecida.');
  }
  eq.versao++;
}

/** O que cada pessoa pode ver. O rascunho e o convite são só do líder. */
export function visao(eq, membroId) {
  const lider = eq.liderId === membroId;
  return {
    id: eq.id, nome: eq.nome, categoria: eq.categoria, fase: eq.fase, versao: eq.versao, liderId: eq.liderId,
    eu: membroId, lider,
    membros: eq.membros.map(({ id, nome, ritmo, maxTrechos }) => ({ id, nome, ritmo, maxTrechos })),
    interesses: eq.interesses, aprovada: eq.aprovada,
    ...(lider ? { convite: eq.convite, rascunho: eq.rascunho } : {}),
  };
}

/** Quem prefere não correr o trecho. */
export const recusas = (eq, n) => eq.membros.filter((m) => eq.interesses[m.id]?.[n]?.nivel === RECUSA);

/** Quem quer o trecho, da opção mais forte para a mais fraca. Recusa não conta. */
export function interessados(eq, n) {
  return eq.membros
    .filter((m) => (eq.interesses[m.id]?.[n]?.nivel ?? RECUSA) !== RECUSA)
    .map((m) => ({ membro: m, ...eq.interesses[m.id][n] }))
    .sort((a, b) => a.nivel - b.nivel || a.em - b.em);
}

/** Há disputa quando duas ou mais pessoas marcaram o trecho como 1ª, 2ª ou 3ª opção. */
export const emDisputa = (eq, n) => interessados(eq, n).filter((i) => i.nivel <= 3).length > 1;

export const pendente = (eq) => !eq.aprovada
  || TRECHOS.some((t) => eq.rascunho?.[t.n]?.membro !== eq.aprovada.trechos[t.n].membro);

const PESO = { 1: 100, 2: 70, 3: 50, 4: 20 };

/**
 * Monta a escalação em rodadas. Em cada rodada, cada atleta recebe no máximo um trecho,
 * e a combinação escolhida é a que atende mais gente e, depois, as opções mais fortes.
 * Assim todos recebem um trecho antes de alguém receber o segundo.
 * - Trechos definidos pelo líder não mudam. - O limite de trechos de cada um é respeitado.
 * - Ninguém é escalado onde não marcou interesse: o trecho fica aberto para o líder.
 */
export function sugerir(eq) {
  const res = Object.fromEntries(Object.entries(eq.rascunho).filter(([, r]) => r.origem === 'lider'));
  const doAtleta = (id) => Object.keys(res).filter((n) => res[n].membro === id).map(Number);
  const menorCarga = () => Math.min(...eq.membros.filter((m) => doAtleta(m.id).length < m.maxTrechos).map((m) => doAtleta(m.id).length));

  for (let rodada = menorCarga(); rodada < TRECHOS.length; rodada++) {
    const abertos = TRECHOS.filter((t) => !res[t.n]);
    const aptos = eq.membros.filter((m) => { const q = doAtleta(m.id).length; return q <= rodada && q < m.maxTrechos; });
    if (!abertos.length || !aptos.length) { if (!abertos.length) break; continue; }
    const pesos = aptos.map((m) => {
      const meus = doAtleta(m.id);
      const km = meus.reduce((s, n) => s + TRECHOS[n - 1].km, 0);
      return abertos.map((t) => {
        const i = eq.interesses[m.id]?.[t.n];
        if (!i || i.nivel === RECUSA) return 0;
        const colado = meus.some((n) => Math.abs(n - t.n) === 1);
        const ordem = interessados(eq, t.n).findIndex((x) => x.membro.id === m.id);
        return 1000 + PESO[i.nivel] - km * 0.3 - (colado ? 15 : 0) - ordem * 0.01;
      });
    });
    casar(pesos).forEach((j, i) => {
      if (j >= 0) res[abertos[j].n] = { membro: aptos[i].id, origem: 'sugestao' };
    });
  }
  return res;
}

/** Emparelhamento de peso máximo (método húngaro). Peso 0 = par proibido. Devolve a coluna de cada linha, ou -1. */
export function casar(pesos) {
  const n = pesos.length, reais = pesos[0].length, m = reais + n; // n colunas extras = "ficar sem"
  const custo = (i, j) => (j < reais ? -pesos[i][j] : 0);
  const u = Array(n + 1).fill(0), v = Array(m + 1).fill(0), p = Array(m + 1).fill(0), ant = Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const min = Array(m + 1).fill(Infinity), usado = Array(m + 1).fill(false);
    do {
      usado[j0] = true;
      const i0 = p[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (usado[j]) continue;
        const c = custo(i0 - 1, j - 1) - u[i0] - v[j];
        if (c < min[j]) { min[j] = c; ant[j] = j0; }
        if (min[j] < delta) { delta = min[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) {
        if (usado[j]) { u[p[j]] += delta; v[j] -= delta; } else min[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = ant[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const saida = Array(n).fill(-1);
  for (let j = 1; j <= reais; j++) if (p[j] && pesos[p[j] - 1][j - 1] > 0) saida[p[j] - 1] = j - 1;
  return saida;
}

/** Tempo estimado em minutos, só com o ritmo no plano. null se faltar ritmo ou atleta. */
export function tempoEstimado(eq, escala) {
  let s = 0;
  for (const t of TRECHOS) {
    const ritmo = eq.membros.find((m) => m.id === escala[t.n]?.membro)?.ritmo;
    if (!ritmo) return null;
    s += ritmo * t.km;
  }
  return Math.round(s / 60);
}

/** Pontos que o líder deve conferir. Só trecho aberto impede a aprovação. */
export function conferir(eq, escala) {
  const av = [], cat = categoria(eq.categoria), q = eq.membros.length;
  const abertos = TRECHOS.filter((t) => !escala[t.n]).map((t) => t.n);
  if (abertos.length) av.push({ impede: true, texto: `Sem corredor: ${abertos.length === 1 ? 'trecho' : 'trechos'} ${abertos.join(', ')}.` });
  if (q < cat.min || q > cat.max) {
    av.push({ texto: `A categoria ${cat.nome} pede ${cat.min === cat.max ? cat.min : `de ${cat.min} a ${cat.max}`} atletas. A equipe tem ${q}.` });
  }
  if (cat.nota) av.push({ texto: cat.nota });
  for (const m of eq.membros) {
    const ns = TRECHOS.filter((t) => escala[t.n]?.membro === m.id).map((t) => t.n);
    if (!ns.length) av.push({ texto: `${m.nome} ainda não tem trecho. Todo atleta deve correr pelo menos um.` });
    if (ns.length > m.maxTrechos) av.push({ texto: `${m.nome} tem ${ns.length} trechos e pediu no máximo ${m.maxTrechos}.` });
    const colados = ns.filter((n) => ns.includes(n + 1));
    if (colados.length) av.push({ texto: `${m.nome} corre sem descanso: ${colados.map((n) => `${n} e ${n + 1}`).join('; ')}.` });
    const recusados = ns.filter((n) => eq.interesses[m.id]?.[n]?.nivel === RECUSA);
    if (recusados.length) av.push({ texto: `${m.nome} não quer correr: ${recusados.length === 1 ? 'trecho' : 'trechos'} ${recusados.join(', ')}.` });
    const semInteresse = ns.filter((n) => !eq.interesses[m.id]?.[n]);
    if (semInteresse.length) av.push({ texto: `${m.nome} não marcou interesse: ${semInteresse.length === 1 ? 'trecho' : 'trechos'} ${semInteresse.join(', ')}.` });
  }
  const tempo = tempoEstimado(eq, escala);
  if (tempo && cat.limite && tempo > cat.limite) av.push({ texto: 'O tempo estimado passa do limite da categoria.' });
  return av;
}
