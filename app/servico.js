// API da escalação, comum ao servidor Node e ao Cloudflare. Quem chama fornece o banco:
// `sql(consulta, ...valores)` devolve as linhas e `gravando(fn)` executa `fn` em uma transação. Ambos síncronos.
import { Buffer } from 'node:buffer';
import { createHash, randomBytes } from 'node:crypto';
import { ErroRegra, aplicar, criarEquipe, entrar, visao } from './web/js/dominio.js';

const LIMITE_CORPO = 10_000;
const hash = (t) => createHash('sha256').update(t).digest('hex');

export function criarApi({ sql, gravando }) {
  sql('CREATE TABLE IF NOT EXISTS equipes (id TEXT PRIMARY KEY, convite TEXT NOT NULL UNIQUE, dados TEXT NOT NULL)');
  sql('CREATE TABLE IF NOT EXISTS acessos (hash TEXT PRIMARY KEY, equipe TEXT NOT NULL, membro TEXT NOT NULL)');
  const porId = (id) => sql('SELECT dados FROM equipes WHERE id = ?', id)[0];
  const tirarAcesso = (equipe, membro) => sql('DELETE FROM acessos WHERE equipe = ? AND membro = ?', equipe, membro);
  const salvar = (eq) => sql(`INSERT INTO equipes (id, convite, dados) VALUES (?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET convite = excluded.convite, dados = excluded.dados`, eq.id, eq.convite, JSON.stringify(eq));
  const ler = (linha, msg) => { if (!linha) throw new ErroRegra(msg, 404); return JSON.parse(linha.dados); };
  const darAcesso = (eq, membro) => {
    const token = randomBytes(24).toString('base64url');
    sql('INSERT INTO acessos (hash, equipe, membro) VALUES (?, ?, ?)', hash(token), eq.id, membro);
    return token;
  };

  return function api(metodo, partes, corpo, token, versao) {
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
      const convidado = () => ler(sql('SELECT dados FROM equipes WHERE convite = ?', id)[0], 'Este convite não vale mais. Peça um novo ao líder.');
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
      const eu = token && sql('SELECT membro FROM acessos WHERE hash = ? AND equipe = ?', hash(token), id)[0]?.membro;
      if (!eu) throw new ErroRegra('Seu acesso a esta equipe não vale mais. Peça um novo link ao líder.', 401);
      if (metodo === 'GET' && !sub) {
        const eq = ler(porId(id), 'Equipe não encontrada.');
        return String(eq.versao) === versao ? null : visao(eq, eu);
      }
      if (metodo === 'POST' && sub === 'acoes') {
        return gravando(() => {
          const eq = ler(porId(id), 'Equipe não encontrada.');
          // Link pessoal novo: vale para quem trocou de aparelho e invalida os anteriores.
          if (corpo.tipo === 'novoAcesso') {
            if (eq.liderId !== eu) throw new ErroRegra('Só o líder da equipe pode fazer isso.', 403);
            if (corpo.membro === eu || !eq.membros.some((m) => m.id === corpo.membro)) throw new ErroRegra('Atleta não encontrado.', 404);
            tirarAcesso(id, corpo.membro);
            return { token: darAcesso(eq, corpo.membro) };
          }
          aplicar(eq, eu, corpo, agora);
          if (corpo.tipo === 'remover') tirarAcesso(id, corpo.membro);
          salvar(eq);
          return visao(eq, eu);
        });
      }
    }
    throw new ErroRegra('Endereço não encontrado.', 404);
  };
}

/** Junta o corpo do pedido (partes de bytes) e confere tamanho e formato. */
export async function lerCorpo(partes) {
  const blocos = [];
  let tamanho = 0;
  for await (const parte of partes ?? []) {
    tamanho += parte.length;
    if (tamanho > LIMITE_CORPO) throw new ErroRegra('Pedido grande demais.', 413);
    blocos.push(parte);
  }
  try {
    const v = JSON.parse(Buffer.concat(blocos).toString('utf8'));
    if (v && typeof v === 'object') return v;
  } catch { /* responde abaixo */ }
  throw new ErroRegra('Pedido inválido.');
}

/** Executa um pedido e devolve { status, corpo }. */
export async function atender(api, { metodo, url, autorizacao, partes }) {
  try {
    const { pathname, searchParams } = new URL(url, 'http://local');
    const caminho = decodeURIComponent(pathname);
    const corpo = metodo === 'POST' ? await lerCorpo(partes) : null;
    const r = api(metodo, caminho.slice('/api/'.length).split('/'), corpo, autorizacao?.replace(/^Bearer /, ''), searchParams.get('v'));
    return r === null ? { status: 204, corpo: null } : { status: 200, corpo: r };
  } catch (e) {
    if (e instanceof ErroRegra) return { status: e.status, corpo: { erro: e.message } };
    if (e instanceof URIError || e.code === 'ERR_INVALID_URL') return { status: 400, corpo: { erro: 'Endereço inválido.' } };
    console.error(e);
    return { status: 500, corpo: { erro: 'Algo falhou no servidor. Tente de novo.' } };
  }
}
