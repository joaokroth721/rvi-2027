// Modo demonstração: mesma lógica do servidor, com uma equipe fictícia na memória da página.
import { aplicar, criarEquipe, entrar, visao } from './dominio.js';

const PESSOAS = [
  // nome, ritmo em s/km, máximo de trechos, [1ª, 2ª, 3ª], topo, não quer
  ['Marina', 330, 2, [7, 16, 5], [8], [12]],
  ['Caio', 300, 3, [16, 7, 12], [1, 4]],
  ['Bianca', 345, 2, [16, 3, 10], [9], [6, 11]],
  ['Rafael', 315, 3, [1, 19, 18], [17, 2]],
  ['Luísa', 360, 2, [13, 11, 9], [6], [16, 7]],
  ['Téo', 325, 2, [4, 5, 12], [3]],
  ['Helena', 375, 2, [9, 13, 2], [6, 19], [16]],
  ['Igor', 310, 3, [7, 14, 15], [18]],
  ['Sofia', 340, 2, [4, 1, 17], [10]],
];

export function apiDemo() {
  const eq = criarEquipe({ nome: 'Maré Cheia', categoria: 'part-b', lider: { nome: PESSOAS[0][0] } }, 1);
  PESSOAS.forEach(([nome, ritmo, maxTrechos, opcoes, topo, nao = []], i) => {
    const m = i ? entrar(eq, { nome }, i) : eq.membros[0];
    aplicar(eq, m.id, { tipo: 'perfil', nome, ritmo, maxTrechos }, i);
    opcoes.forEach((trecho, k) => aplicar(eq, m.id, { tipo: 'interesse', trecho, nivel: k + 1 }, i * 10 + k));
    topo.forEach((trecho, k) => aplicar(eq, m.id, { tipo: 'interesse', trecho, nivel: 4 }, i * 10 + 5 + k));
    nao.forEach((trecho, k) => aplicar(eq, m.id, { tipo: 'interesse', trecho, nivel: 5 }, i * 10 + 8 + k));
  });
  let eu = eq.liderId;
  const ver = () => structuredClone(visao(eq, eu));
  return {
    estado: async (versao) => (versao === eq.versao ? null : ver()),
    acao: async (a) => {
      if (a.tipo === 'novoAcesso') return { token: 'demonstracao' };
      aplicar(eq, eu, a, Date.now());
      return ver();
    },
    verComo: (id) => { eu = id; return ver(); },
  };
}
