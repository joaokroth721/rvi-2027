// Conversa com o servidor e guarda os acessos deste aparelho.
const CHAVE = 'vi-acessos';
const lerAcessos = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) ?? {}; } catch { return {}; } };

export const acessos = {
  todos: lerAcessos,
  token: (id) => lerAcessos()[id]?.token,
  guardar(id, dados) {
    try { localStorage.setItem(CHAVE, JSON.stringify({ ...lerAcessos(), [id]: { ...lerAcessos()[id], ...dados } })); } catch { /* sem armazenamento */ }
  },
  esquecer(id) {
    const a = lerAcessos();
    delete a[id];
    try { localStorage.setItem(CHAVE, JSON.stringify(a)); } catch { /* sem armazenamento */ }
  },
};

async function pedir(metodo, caminho, corpo, token) {
  let r;
  try {
    r = await fetch(`api/${caminho}`, {
      method: metodo,
      headers: { ...(corpo && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: corpo && JSON.stringify(corpo),
    });
  } catch {
    throw Object.assign(new Error('Sem conexão. Verifique a internet e tente de novo.'), { status: 0 });
  }
  if (r.status === 204) return null;
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(dados.erro ?? 'Algo falhou. Tente de novo.'), { status: r.status });
  return dados;
}

export const criar = (d) => pedir('POST', 'equipes', d);
export const verConvite = (c) => pedir('GET', `convites/${encodeURIComponent(c)}`);
export const aceitarConvite = (c, d) => pedir('POST', `convites/${encodeURIComponent(c)}`, d);

export function apiEquipe(id, token) {
  const base = `equipes/${encodeURIComponent(id)}`;
  return {
    estado: (versao) => pedir('GET', base + (versao ? `?v=${versao}` : ''), null, token),
    acao: (a) => pedir('POST', `${base}/acoes`, a, token),
  };
}
