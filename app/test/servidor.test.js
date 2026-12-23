import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarServidor } from '../servidor.js';

const subir = (arquivo) => new Promise((ok) => {
  const s = criarServidor(arquivo).listen(0, () => {
    const base = `http://localhost:${s.address().port}`;
    const pedir = async (metodo, caminho, corpo, token) => {
      const r = await fetch(base + caminho, { method: metodo, body: corpo && JSON.stringify(corpo), headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const t = await r.text();
      return { status: r.status, corpo: t.startsWith('{') ? JSON.parse(t) : t };
    };
    ok({ pedir, base, fechar: () => new Promise((f) => { s.close(f); s.closeAllConnections(); }) });
  });
});

test('criar, convidar, entrar, trocar acesso, remover e guardar em disco', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'rvi-'));
  let s = await subir(join(pasta, 'e.db'));
  const { id, token } = (await s.pedir('POST', '/api/equipes', { nome: 'Ilhéus', categoria: 'part-a', lider: { nome: 'Lia' } })).corpo;
  const eq = (await s.pedir('GET', `/api/equipes/${id}`, null, token)).corpo;
  assert.equal(eq.lider, true);
  assert.equal((await s.pedir('GET', `/api/convites/${eq.convite}`)).corpo.nome, 'Ilhéus');
  const ana = (await s.pedir('POST', `/api/convites/${eq.convite}`, { nome: 'Ana' })).corpo;
  assert.equal((await s.pedir('POST', `/api/convites/${eq.convite}`, { nome: 'ana' })).status, 409);

  const acoes = `/api/equipes/${id}/acoes`;
  assert.equal((await s.pedir('POST', acoes, { tipo: 'interesse', trecho: 4, nivel: 1 }, ana.token)).status, 200);
  assert.equal((await s.pedir('POST', acoes, { tipo: 'fase', fase: 'decisao' }, ana.token)).status, 403);
  assert.equal((await s.pedir('GET', `/api/equipes/${id}`)).status, 401);
  const visto = (await s.pedir('GET', `/api/equipes/${id}`, null, token)).corpo;
  assert.equal(visto.interesses[visto.membros[1].id][4].nivel, 1);
  assert.equal((await s.pedir('GET', `/api/equipes/${id}?v=${visto.versao}`, null, token)).status, 204);
  await s.fechar();

  s = await subir(join(pasta, 'e.db'));
  const anaId = visto.membros[1].id;
  assert.equal((await s.pedir('POST', acoes, { tipo: 'novoAcesso', membro: anaId }, ana.token)).status, 403);
  const novo = (await s.pedir('POST', acoes, { tipo: 'novoAcesso', membro: anaId }, token)).corpo.token;
  assert.equal((await s.pedir('GET', `/api/equipes/${id}`, null, ana.token)).status, 401);
  assert.equal((await s.pedir('GET', `/api/equipes/${id}`, null, novo)).status, 200);
  await s.pedir('POST', acoes, { tipo: 'remover', membro: anaId }, token);
  assert.equal((await s.pedir('GET', `/api/equipes/${id}`, null, novo)).status, 401);
  await s.pedir('POST', acoes, { tipo: 'convite' }, token);
  assert.equal((await s.pedir('GET', `/api/convites/${eq.convite}`)).status, 404);
  await s.fechar();
  rmSync(pasta, { recursive: true });
});

test('arquivos: serve o app e não sai das pastas públicas', async () => {
  const s = await subir();
  for (const c of ['/js/percurso.js', '/identidade/tokens.css']) assert.equal((await s.pedir('GET', c)).status, 200);
  for (const c of ['/..%2fservidor.js', '/identidade/..%2f..%2fapp%2fservidor.js', '/%2e%2e/package.json']) {
    assert.equal((await s.pedir('GET', c)).status, 404, c);
  }
  assert.equal((await s.pedir('POST', '/api/equipes', { nome: 'x' })).status, 400);
  assert.equal((await s.pedir('POST', '/api/equipes', { nome: 'x'.repeat(20000) })).status, 413);
  await s.fechar();
});
