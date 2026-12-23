import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRECHOS, KM_TOTAL, POSTOS } from '../web/js/percurso.js';
import { aplicar, casar, conferir, criarEquipe, emDisputa, entrar, interessados, pendente, recusas, sugerir, visao } from '../web/js/dominio.js';

let relogio = 1;
function equipe(n = 3, maxTrechos = 2) {
  const eq = criarEquipe({ nome: 'Teste', categoria: 'part-a', lider: { nome: 'Líder', maxTrechos } }, relogio++);
  for (let i = 1; i < n; i++) entrar(eq, { nome: `Atleta ${i}`, maxTrechos }, relogio++);
  return { eq, ids: eq.membros.map((m) => m.id), faz: (id, a) => aplicar(eq, id, a, relogio++) };
}
const quer = (id, trecho, nivel) => [id, { tipo: 'interesse', trecho, nivel }];

test('percurso tem 19 trechos ligados e os dados do regulamento', () => {
  assert.equal(TRECHOS.length, 19);
  assert.equal(POSTOS.length, 19);
  assert.equal(KM_TOTAL.toFixed(1), '138.6');
  for (const t of TRECHOS) {
    assert.equal(t.altimetria.length, 49);
    const pts = t.rota.flatMap((r) => r.d.slice(1).split('L').map((p) => p.split(' ').map(Number)));
    const [a, b] = [POSTOS[t.n - 1], POSTOS[t.n % 19]];
    assert.ok(Math.hypot(pts[0][0] - a.x, pts[0][1] - a.y) < 1, `início ${t.n}`);
    assert.ok(Math.hypot(pts.at(-1)[0] - b.x, pts.at(-1)[1] - b.y) < 1, `fim ${t.n}`);
  }
});

test('cada opção numerada vale para um trecho só', () => {
  const { eq, ids: [a], faz } = equipe();
  faz(...quer(a, 3, 1)); faz(...quer(a, 7, 1));
  assert.equal(eq.interesses[a][7].nivel, 1);
  assert.equal(eq.interesses[a][3].nivel, 4);
  faz(...quer(a, 3, 0));
  assert.equal(eq.interesses[a][3], undefined);
});

test('disputa cede para quem não tem alternativa', () => {
  const { eq, ids: [a, b], faz } = equipe(2, 1);
  faz(...quer(a, 5, 1)); faz(...quer(b, 5, 1)); faz(...quer(a, 6, 2));
  assert.ok(emDisputa(eq, 5));
  const s = sugerir(eq);
  assert.equal(s[5].membro, b);
  assert.equal(s[6].membro, a);
});

test('todos recebem um trecho antes de alguém receber o segundo', () => {
  const { eq, ids: [a, b], faz } = equipe(2, 2);
  faz(...quer(a, 1, 1)); faz(...quer(a, 8, 2)); faz(...quer(b, 8, 4));
  const s = sugerir(eq);
  assert.equal(s[1].membro, a);
  assert.equal(s[8].membro, b);
});

test('sugestão respeita limite, interesse e decisões do líder', () => {
  const { eq, ids: [a, b, c], faz } = equipe(3, 2);
  for (const t of TRECHOS) faz(...quer(a, t.n, 4));
  faz(...quer(b, 10, 1));
  faz(a, { tipo: 'fase', fase: 'decisao' });
  faz(a, { tipo: 'atribuir', trecho: 10, membro: c });
  faz(a, { tipo: 'sugerir' });
  const de = (id) => Object.keys(eq.rascunho).filter((n) => eq.rascunho[n].membro === id);
  assert.deepEqual(de(c), ['10']);
  assert.equal(de(a).length, 2);
  assert.equal(de(b).length, 0);
});

test('recusa não é interesse, não gera disputa e nunca entra na sugestão', () => {
  const { eq, ids: [a, b], faz } = equipe(2, 5);
  faz(...quer(a, 16, 5)); faz(...quer(b, 16, 1));
  assert.equal(interessados(eq, 16).length, 1);
  assert.deepEqual(recusas(eq, 16).map((m) => m.id), [a]);
  assert.equal(emDisputa(eq, 16), false);
  faz(...quer(b, 16, 5)); faz(...quer(b, 2, 1));
  const s = sugerir(eq);
  assert.equal(s[16], undefined);
  assert.equal(s[2].membro, b);
  faz(a, { tipo: 'fase', fase: 'decisao' });
  faz(a, { tipo: 'atribuir', trecho: 16, membro: b });
  assert.ok(conferir(eq, eq.rascunho).some((x) => /Atleta 1 não quer correr: trecho 16/.test(x.texto)));
});

test('só o líder decide, e só aprova com tudo definido', () => {
  const { eq, ids: [a, b], faz } = equipe(2);
  for (const tipo of ['fase', 'sugerir', 'atribuir', 'aprovar', 'remover', 'convite', 'transferir', 'equipe', 'limpar']) {
    assert.throws(() => faz(b, { tipo }), { status: 403 });
  }
  assert.throws(() => faz(a, { tipo: 'aprovar' }), /Encerre/);
  faz(a, { tipo: 'fase', fase: 'decisao' });
  assert.throws(() => faz(...quer(b, 1, 1)), /encerradas/);
  assert.throws(() => faz(a, { tipo: 'aprovar' }), /19 trechos/);
  for (const t of TRECHOS) faz(a, { tipo: 'atribuir', trecho: t.n, membro: t.n % 2 ? a : b });
  assert.equal(pendente(eq), true);
  faz(a, { tipo: 'aprovar' });
  assert.equal(pendente(eq), false);
  // Mudança depois da aprovação só vale quando aprovada de novo.
  faz(a, { tipo: 'atribuir', trecho: 1, membro: b });
  assert.equal(visao(eq, b).aprovada.trechos[1].membro, a);
  assert.equal(visao(eq, b).rascunho, undefined);
  assert.equal(visao(eq, b).convite, undefined);
  assert.equal(pendente(eq), true);
  faz(a, { tipo: 'aprovar' });
  assert.equal(eq.aprovada.numero, 2);
  faz(a, { tipo: 'remover', membro: b });
  assert.ok(conferir(eq, eq.rascunho)[0].impede);
  assert.throws(() => faz(b, { tipo: 'perfil', nome: 'X' }), { status: 403 });
});

test('nome repetido é recusado, mesmo com acento ou caixa diferente', () => {
  const { eq } = equipe(1);
  assert.throws(() => entrar(eq, { nome: 'lider' }, 1), { status: 409 });
});

test('casar acha o ótimo (comparado com força bruta)', () => {
  const bruta = (p, i = 0, usados = new Set()) => {
    if (i === p.length) return 0;
    let melhor = bruta(p, i + 1, usados);
    p[i].forEach((w, j) => {
      if (w && !usados.has(j)) melhor = Math.max(melhor, w + bruta(p, i + 1, new Set([...usados, j])));
    });
    return melhor;
  };
  for (let k = 0; k < 300; k++) {
    const l = 1 + (k % 5), c = 1 + (k % 4);
    const p = Array.from({ length: l }, () => Array.from({ length: c }, () => (Math.random() < 0.4 ? 0 : 1 + Math.floor(Math.random() * 50))));
    const r = casar(p), usadas = r.filter((j) => j >= 0);
    assert.equal(new Set(usadas).size, usadas.length);
    assert.equal(r.reduce((s, j, i) => s + (j < 0 ? 0 : p[i][j]), 0), bruta(p));
  }
});
