// Versão para o Cloudflare Workers. Os arquivos do app saem direto dos assets; só /api/ chega aqui.
// Um único Durable Object guarda todas as equipes em SQLite e atende um pedido de cada vez.
import { DurableObject } from 'cloudflare:workers';
import { CABECALHOS } from './cabecalhos.js';
import { atender, criarApi } from './servico.js';

export class Equipes extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const { storage } = ctx;
    this.api = criarApi({
      sql: (consulta, ...valores) => storage.sql.exec(consulta, ...valores).toArray(),
      gravando: (fn) => storage.transactionSync(fn),
    });
  }

  async fetch(req) {
    const r = await atender(this.api, {
      metodo: req.method, url: req.url, autorizacao: req.headers.get('Authorization') ?? undefined, partes: req.body,
    });
    return new Response(r.corpo === null ? null : JSON.stringify(r.corpo), {
      status: r.status,
      headers: { ...CABECALHOS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}

export default {
  fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith('/api/')) return new Response('Página não encontrada.', { status: 404, headers: CABECALHOS });
    return env.EQUIPES.get(env.EQUIPES.idFromName('principal')).fetch(req);
  },
};
