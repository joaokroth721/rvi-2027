// Servidor da escalação: API JSON, arquivos do app e banco SQLite. Sem dependências externas.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CABECALHOS } from './cabecalhos.js';
import { atender, criarApi } from './servico.js';

const AQUI = dirname(fileURLToPath(import.meta.url));
const WEB = join(AQUI, 'web');
const IDENTIDADE = join(AQUI, '..', 'identidade-visual');
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
};

export function criarServidor(arquivo = ':memory:') {
  if (arquivo !== ':memory:') mkdirSync(dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec('PRAGMA journal_mode = WAL');
  const prontas = new Map();
  const api = criarApi({
    sql(consulta, ...valores) {
      if (!prontas.has(consulta)) prontas.set(consulta, db.prepare(consulta));
      return prontas.get(consulta).all(...valores);
    },
    gravando(fn) {
      db.exec('BEGIN IMMEDIATE');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  });

  async function estatico(caminho, res) {
    const ident = caminho.startsWith('/identidade/');
    const raiz = ident ? IDENTIDADE : WEB;
    const alvo = normalize(join(raiz, ident ? caminho.slice('/identidade'.length) : caminho === '/' ? 'index.html' : caminho));
    try {
      if (!alvo.startsWith(raiz + sep) || !TIPOS[extname(alvo)]) throw new Error();
      const dados = await readFile(alvo);
      res.writeHead(200, { ...CABECALHOS, 'Content-Type': TIPOS[extname(alvo)], 'Cache-Control': extname(alvo) === '.woff2' ? 'max-age=604800' : 'no-cache' });
      res.end(dados);
    } catch {
      res.writeHead(404, { ...CABECALHOS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Página não encontrada.');
    }
  }

  const servidor = createServer(async (req, res) => {
    let caminho;
    try { caminho = decodeURIComponent(new URL(req.url, 'http://local').pathname); } catch { caminho = '/api/'; }
    if (!caminho.startsWith('/api/')) return estatico(caminho, res);
    const r = await atender(api, { metodo: req.method, url: req.url, autorizacao: req.headers.authorization, partes: req });
    res.writeHead(r.status, { ...CABECALHOS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(r.corpo === null ? undefined : JSON.stringify(r.corpo));
  });
  servidor.on('close', () => db.close());
  return servidor;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const porta = Number(process.env.PORT ?? 3000);
  criarServidor(process.env.BANCO ?? join(AQUI, 'dados', 'equipes.db'))
    .listen(porta, () => console.log(`Escalação no ar: http://localhost:${porta}`));
}
