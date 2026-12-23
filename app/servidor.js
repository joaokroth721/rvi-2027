// Servidor da escalação: API JSON, arquivos do app e banco SQLite. Sem dependências externas.
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ErroRegra, aplicar, criarEquipe, entrar, visao } from './web/js/dominio.js';

const AQUI = dirname(fileURLToPath(import.meta.url));
const WEB = join(AQUI, 'web');
const IDENTIDADE = join(AQUI, '..', 'identidade-visual');
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
};
const CABECALHOS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const hash = (t) => createHash('sha256').update(t).digest('hex');

export function criarServidor(arquivo = ':memory:') {
  if (arquivo !== ':memory:') mkdirSync(dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS equipes (id TEXT PRIMARY KEY, convite TEXT NOT NULL UNIQUE, dados TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS acessos (hash TEXT PRIMARY KEY, equipe TEXT NOT NULL, membro TEXT NOT NULL);`);
  const q = {
    porId: db.prepare('SELECT dados FROM equipes WHERE id = ?'),
    porConvite: db.prepare('SELECT dados FROM equipes WHERE convite = ?'),
    salvar: db.prepare(`INSERT INTO equipes (id, convite, dados) VALUES (?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET convite = excluded.convite, dados = excluded.dados`),
    acesso: db.prepare('SELECT membro FROM acessos WHERE hash = ? AND equipe = ?'),
    novoAcesso: db.prepare('INSERT INTO acessos (hash, equipe, membro) VALUES (?, ?, ?)'),
    tirarAcesso: db.prepare('DELETE FROM acessos WHERE equipe = ? AND membro = ?'),
  };
  const salvar = (eq) => q.salvar.run(eq.id, eq.convite, JSON.stringify(eq));
  const ler = (linha, msg) => { if (!linha) throw new ErroRegra(msg, 404); return JSON.parse(linha.dados); };
  const darAcesso = (eq, membro) => {
    const token = randomBytes(24).toString('base64url');
    q.novoAcesso.run(hash(token), eq.id, membro);
    return token;
  };
  // Tudo aqui é síncrono: cada pedido lê, altera e grava sem se misturar com outro.
  const gravando = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };

  function api(metodo, partes, corpo, token, versao) {
    const agora = Date.now();
    const [recurso, id, sub] = partes;
    if (metodo === 'POST' && recurso === 'equipes' && !id) {
      return gravando(() => {
        const eq = criarEquipe(corpo, agora);
        salvar(eq);
        return { id: eq.id, token: darAcesso(eq, eq.liderId) };
      });
    }
    if (recurso === 'convites' && id && !sub) {
      const convidado = () => ler(q.porConvite.get(id), 'Este convite não vale mais. Peça um novo ao líder.');
      if (metodo === 'GET') {
        const eq = convidado();
        return { id: eq.id, nome: eq.nome, categoria: eq.categoria, membros: eq.membros.length, lider: eq.membros.find((m) => m.id === eq.liderId).nome };
      }
      if (metodo === 'POST') {
        return gravando(() => {
          const eq = convidado();
          const m = entrar(eq, corpo, agora);
          eq.versao++;
          salvar(eq);
          return { id: eq.id, token: darAcesso(eq, m.id) };
        });
      }
    }
    if (recurso === 'equipes' && id) {
      const eu = token && q.acesso.get(hash(token), id)?.membro;
      if (!eu) throw new ErroRegra('Seu acesso a esta equipe não vale mais. Peça um novo link ao líder.', 401);
      if (metodo === 'GET' && !sub) {
        const eq = ler(q.porId.get(id), 'Equipe não encontrada.');
        return String(eq.versao) === versao ? null : visao(eq, eu);
      }
      if (metodo === 'POST' && sub === 'acoes') {
        return gravando(() => {
          const eq = ler(q.porId.get(id), 'Equipe não encontrada.');
          // Link pessoal novo: vale para quem trocou de aparelho e invalida os anteriores.
          if (corpo.tipo === 'novoAcesso') {
            if (eq.liderId !== eu) throw new ErroRegra('Só o líder da equipe pode fazer isso.', 403);
            if (corpo.membro === eu || !eq.membros.some((m) => m.id === corpo.membro)) throw new ErroRegra('Atleta não encontrado.', 404);
            q.tirarAcesso.run(id, corpo.membro);
            return { token: darAcesso(eq, corpo.membro) };
          }
          aplicar(eq, eu, corpo, agora);
          if (corpo.tipo === 'remover') q.tirarAcesso.run(id, corpo.membro);
          salvar(eq);
          return visao(eq, eu);
        });
      }
    }
    throw new ErroRegra('Endereço não encontrado.', 404);
  }

  async function lerCorpo(req) {
    let s = '';
    for await (const parte of req) {
      s += parte;
      if (s.length > 10_000) throw new ErroRegra('Pedido grande demais.', 413);
    }
    try {
      const v = JSON.parse(s);
      if (v && typeof v === 'object') return v;
    } catch { /* responde abaixo */ }
    throw new ErroRegra('Pedido inválido.');
  }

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
    const json = (status, corpo) => {
      res.writeHead(status, { ...CABECALHOS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(corpo === null ? undefined : JSON.stringify(corpo));
    };
    try {
      const url = new URL(req.url, 'http://local');
      const caminho = decodeURIComponent(url.pathname);
      if (!caminho.startsWith('/api/')) return await estatico(caminho, res);
      const corpo = req.method === 'POST' ? await lerCorpo(req) : null;
      const token = req.headers.authorization?.replace(/^Bearer /, '');
      const r = api(req.method, caminho.slice(5).split('/'), corpo, token, url.searchParams.get('v'));
      json(r === null ? 204 : 200, r);
    } catch (e) {
      if (e instanceof ErroRegra) return json(e.status, { erro: e.message });
      if (e instanceof URIError || e.code === 'ERR_INVALID_URL') return json(400, { erro: 'Endereço inválido.' });
      console.error(e);
      json(500, { erro: 'Algo falhou no servidor. Tente de novo.' });
    }
  });
  servidor.on('close', () => db.close());
  return servidor;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const porta = Number(process.env.PORT ?? 3000);
  criarServidor(process.env.BANCO ?? join(AQUI, 'dados', 'equipes.db'))
    .listen(porta, () => console.log(`Escalação no ar: http://localhost:${porta}`));
}
