import { KM_TOTAL, TRECHOS, destino, saida, trecho } from './percurso.js';
import { CATEGORIAS, NIVEIS, RECUSA, categoria, conferir, emDisputa, interessados, pendente, recusas, tempoEstimado } from './dominio.js';
import { acessos, aceitarConvite, apiEquipe, criar, verConvite } from './api.js';
import { criarMapa } from './mapa.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), dialogo = $('#dialogo');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const km = (n) => `${n.toFixed(1).replace('.', ',')} km`;
const relogio = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const horas = (min) => `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const icone = (nome) => `<span class="vi-icone" aria-hidden="true"><img src="identidade/assets/Icones/${nome}.svg" alt=""></span>`;
const params = new URLSearchParams(location.search);
const DEMO = params.has('demo') || 'demo' in document.documentElement.dataset;

const S = { eq: null, api: null, aba: 'percurso', sel: null, atleta: null, mapa: null, ocupado: false };

/* ---------- Recados e diálogo ---------- */
let sumir;
function recado(texto, erro = false) {
  const r = $('#recado');
  r.innerHTML = `<div class="recado${erro ? ' recado--erro' : ''}">${erro ? icone('atencao') : ''}<p>${esc(texto)}</p></div>`;
  clearTimeout(sumir);
  sumir = setTimeout(() => { r.textContent = ''; }, 5000);
}
function abrir(titulo, corpo) {
  dialogo.innerHTML = `<div class="dialogo__topo"><h2 class="titulo" id="dialogo-titulo">${esc(titulo)}</h2>
    <button class="fechar" data-a="fechar" aria-label="Fechar">Fechar</button></div>${corpo}`;
  if (!dialogo.open) dialogo.showModal();
}
const confirmar = (titulo, texto, botao, dados) => abrir(titulo, `<p>${esc(texto)}</p>
  <div class="botoes"><button class="vi-botao" ${dados}>${esc(botao)}</button>
  <button class="vi-botao vi-botao--secundario" data-a="fechar">Voltar</button></div>`);

/* ---------- Formulários ---------- */
const campo = (nome, rotulo, extra, ajuda = '') => `<label class="campo"><span class="rotulo">${rotulo}</span><input name="${nome}" ${extra}>${ajuda ? `<small class="nota">${ajuda}</small>` : ''}</label>`;
const selCategoria = (v = 'part-a') => `<label class="campo"><span class="rotulo">Categoria</span><select name="categoria">
  ${CATEGORIAS.map((c) => `<option value="${c.id}"${c.id === v ? ' selected' : ''}>${c.nome} (${c.min === c.max ? c.min : `${c.min} a ${c.max}`} atletas)</option>`).join('')}</select></label>`;
const campoNome = (nome = '') => campo('nome', 'Seu nome', `required maxlength="40" autocomplete="name" value="${esc(nome)}"`);
// Ritmo e máximo de trechos ficam só em “Seus dados”, para entrar na equipe pedir apenas o nome.
const camposAtleta = (m) => campoNome(m.nome)
  + `<div class="dupla">${campo('ritmo', 'Ritmo no plano, min/km (opcional)', `inputmode="numeric" placeholder="5:30" pattern="\\d{1,2}:[0-5]\\d" title="Use minutos e segundos, como 5:30" value="${m.ritmo ? relogio(m.ritmo) : ''}"`, 'Em 5 km, como na inscrição.')}
    ${campo('maxTrechos', 'Máximo de trechos', `type="number" min="1" max="19" required value="${m.maxTrechos}"`, 'Quantos você aceita correr.')}</div>`;
function lerAtleta(f) {
  const r = f.ritmo.value.trim().match(/^(\d{1,2}):([0-5]\d)$/);
  return { nome: f.nome.value, ritmo: r ? r[1] * 60 + +r[2] : null, maxTrechos: Number(f.maxTrechos.value) };
}

/* ---------- Telas de abertura ---------- */
async function capa(conteudo) {
  document.body.classList.remove('na-equipe');
  app.innerHTML = `<main class="vi-capa vi-fundo-noite abertura" data-theme="escuro">
    <div class="curvas" aria-hidden="true"></div>
    <img class="logo" src="identidade/assets/Logos/logo-ouro.png" alt="Volta à Ilha, 30 anos, 140km" width="240">
    ${conteudo}</main>`;
  const curvas = await fetch('identidade/assets/Curvas/curvas-ouro.svg').then((r) => r.text()).catch(() => '');
  const c = $('.curvas');
  if (c) c.innerHTML = curvas;
}
function telaInicio(aviso) {
  const minhas = Object.entries(acessos.todos());
  capa(`<h1 class="manchete vi-texto-ouro">Monte sua equipe</h1>
    ${aviso ? `<p class="aviso-capa">${esc(aviso)}</p>` : ''}
    ${minhas.length ? `<nav class="minhas" aria-label="Suas equipes">${minhas.map(([id, a]) => `<a class="vi-botao" href="?equipe=${esc(id)}">Abrir ${esc(a.nome ?? 'equipe')}</a>`).join('')}</nav>` : ''}
    <form class="cartao" data-f="criar">
      <p>Crie a equipe, chame os atletas por link e decidam quem corre cada um dos 19 trechos.</p>
      ${campo('equipe', 'Nome da equipe', 'required maxlength="60"')}${selCategoria()}${campoNome()}
      <button class="vi-botao">Criar equipe</button>
      <p class="nota">Quem cria é o líder: convida, decide as disputas e aprova a escalação. Recebeu um convite? Abra o link que o líder enviou.</p>
    </form>`);
}
async function telaConvite(codigo) {
  let c;
  try { c = await verConvite(codigo); } catch (e) { return telaInicio(e.message); }
  if (acessos.token(c.id)) return location.replace(`?equipe=${c.id}`);
  capa(`<h1 class="manchete vi-texto-ouro">${esc(c.nome)}</h1>
    <form class="cartao" data-f="entrar" data-codigo="${esc(codigo)}" data-equipe="${esc(c.nome)}">
      <p>${esc(c.lider)} convidou você para a equipe. Categoria ${esc(categoria(c.categoria).nome)}, ${plural(c.membros, 'atleta', 'atletas')} até agora.</p>
      ${campoNome()}
      <button class="vi-botao">Entrar na equipe</button>
    </form>`);
}

/* ---------- Tela da equipe ---------- */
const nomeDe = (id) => S.eq.membros.find((m) => m.id === id)?.nome;
/** Escalação que esta pessoa deve ver: rascunho para o líder em decisão, aprovada para os demais. */
const escala = () => (S.eq.lider && S.eq.fase === 'decisao' ? S.eq.rascunho : S.eq.aprovada?.trechos) ?? {};
const nomeEscalado = (n) => { const e = escala()[n]; return e && (nomeDe(e.membro) ?? e.nome); };
const meu = (n) => S.eq.interesses[S.eq.eu]?.[n]?.nivel ?? 0;

async function telaEquipe() {
  document.body.classList.add('na-equipe');
  app.innerHTML = `<div id="demo"></div><header class="topo vi-fundo-noite" data-theme="escuro"></header>
    <main class="palco"><section class="mapa-area" aria-label="Mapa"><div class="mapa-caixa"></div>
      <button class="ver-ilha" data-a="ilha"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M6.5 10h7"/></svg>Afastar</button>
      <div class="mapa-pe"><p class="nota" id="mapa-legenda"></p></div></section>
      <section class="painel" id="painel" aria-label="Detalhes"></section></main>
    <nav class="vi-nav" aria-label="Seções"></nav>`;
  S.mapa = await criarMapa($('.mapa-caixa'), (n) => (n ? escolher(n) : ACOES.ilha()));
  desenhar();
  if (!DEMO) {
    setInterval(sincronizar, 4000);
    document.addEventListener('visibilitychange', sincronizar);
  }
}
// Redesenhar no meio de um toque perderia o clique ou fecharia uma lista aberta: a atualização espera o próximo ciclo.
let apertando = false, listaAberta = 0;
addEventListener('pointerdown', (e) => { apertando = true; listaAberta = e.target.closest?.('select') ? Date.now() : 0; }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { apertando = false; }, true);
addEventListener('change', () => { listaAberta = 0; }, true);
const interagindo = () => apertando || Date.now() - listaAberta < 20000;

async function sincronizar() {
  if (document.hidden || S.ocupado || interagindo()) return;
  try {
    const eq = await S.api.estado(S.eq.versao);
    if (eq && !S.ocupado && !interagindo() && eq.versao > S.eq.versao) { S.eq = eq; desenhar(); }
  } catch (e) {
    if (e.status === 401) { acessos.esquecer(S.eq.id); location.replace('./'); }
  }
}
// Ações seguidas entram em fila: nada se perde quando a rede demora.
let fila = Promise.resolve(), naFila = 0;
function agir(acao, ok) {
  naFila++;
  S.ocupado = true;
  const feita = fila.then(async () => {
    try {
      S.eq = await S.api.acao(acao);
      if (ok) recado(ok);
      return true;
    } catch (e) {
      recado(e.message, true);
      return false;
    } finally {
      S.ocupado = --naFila > 0;
      desenharQuandoLivre();
    }
  });
  fila = feita;
  return feita;
}
let espera;
function desenharQuandoLivre() {
  clearTimeout(espera);
  if (S.ocupado) return; // a última ação da fila redesenha
  if (interagindo()) espera = setTimeout(desenharQuandoLivre, 150);
  else desenhar();
}
function escolher(n) {
  S.sel = n;
  S.atleta = null;
  if (S.aba === 'equipe') S.aba = 'percurso';
  desenhar();
  if (innerWidth < 900) scrollTo({ top: 0 }); else $('#painel').scrollTop = 0;
}

function desenhar() {
  const { eq } = S;
  if (!DEMO) acessos.guardar(eq.id, { nome: eq.nome });
  if (S.atleta && !nomeDe(S.atleta)) S.atleta = null;
  document.title = `${eq.nome} · Escalação Volta à Ilha`;
  const focado = document.activeElement?.dataset?.k;

  if (DEMO) {
    $('#demo').innerHTML = `<div class="faixa-demo"><label>Demonstração com equipe fictícia. Ver como
      <select data-c="verComo" data-k="verComo">${eq.membros.map((m) => `<option value="${m.id}"${m.id === eq.eu ? ' selected' : ''}>${esc(m.nome)}${m.id === eq.liderId ? ' (líder)' : ''}</option>`).join('')}</select></label></div>`;
  }
  const fase = eq.fase === 'escolhas' ? 'Escolhas abertas' : eq.aprovada && (!eq.lider || !pendente(eq)) ? 'Escalação aprovada' : 'Líder definindo a escalação';
  $('.topo').innerHTML = `<img src="identidade/assets/Logos/logo-creme.png" alt="Volta à Ilha" width="120">
    <div><h1 class="subtitulo">${esc(eq.nome)}</h1><p class="nota">${fase}</p></div>
    <button class="vi-botao vi-botao--secundario" data-a="perfil" data-k="perfil">Seus dados</button>`;
  $('.vi-nav').innerHTML = [['percurso', 'Percurso'], ['escalacao', 'Escalação'], ['equipe', 'Equipe']]
    .map(([id, t]) => `<a href="#${id}" data-a="aba" data-v="${id}" data-k="aba-${id}"${S.aba === id ? ' aria-current="page"' : ''}>${t}</a>`).join('');
  document.body.classList.toggle('com-trecho', !!S.sel);

  $('#painel').innerHTML = S.sel ? vistaTrecho(S.sel) : { percurso: vistaPercurso, escalacao: vistaEscalacao, equipe: vistaEquipe }[S.aba]();

  const emEscala = S.aba === 'escalacao', quem = S.atleta ?? eq.eu;
  const temEscala = Object.keys(escala()).length > 0;
  const destaque = TRECHOS.map((t) => t.n).filter((n) => (temEscala && (emEscala || eq.fase === 'decisao') ? escala()[n]?.membro === quem : (eq.interesses[quem]?.[n]?.nivel ?? RECUSA) !== RECUSA));
  const abertos = emEscala && eq.lider && eq.fase === 'decisao' ? TRECHOS.map((t) => t.n).filter((n) => !escala()[n]) : [];
  S.mapa.atualizar({ sel: S.sel, destaque, abertos });
  const dono = quem === eq.eu ? 'seus trechos' : `trechos de ${nomeDe(quem)}`;
  $('#mapa-legenda').innerHTML = S.sel ? 'Toque de novo no trecho para ver a ilha inteira.' : (destaque.length ? `<span class="amostra amostra--ouro"></span>${esc(dono)} ` : '')
    + (abertos.length ? '<span class="amostra amostra--aberto"></span>sem corredor ' : '')
    + (!destaque.length && !abertos.length ? 'Toque em um trecho para ver os detalhes.' : '');
  $('.ver-ilha').hidden = !S.sel;
  if (focado) $(`[data-k="${CSS.escape(focado)}"]`)?.focus({ preventScroll: true });
}

const titulo = (n) => `${saida(n).nome} <span aria-hidden="true">→</span><span class="so-leitor"> até </span> ${destino(n).nome}`;
function resumoInteresse(n) {
  const q = interessados(S.eq, n).length;
  if (emDisputa(S.eq, n)) return `<strong class="disputa">Disputa: ${q} querem</strong>`;
  return q ? `${plural(q, 'interessado', 'interessados')}` : 'Ninguém ainda';
}

function vistaPercurso() {
  const { eq } = S, minhas = Object.entries(eq.interesses[eq.eu] ?? {}).sort((a, b) => a[1].nivel - b[1].nivel || a[0] - b[0]);
  const meusFinais = Object.entries(eq.aprovada?.trechos ?? {}).filter(([, e]) => e.membro === eq.eu).map(([n]) => +n);
  const final = eq.fase === 'decisao' && eq.aprovada && (!eq.lider || !pendente(eq));
  const topo = final
    ? `<h2 class="titulo">${meusFinais.length ? `Você corre ${meusFinais.length === 1 ? 'o trecho' : 'os trechos'} ${meusFinais.join(', ')}` : 'Você não está em nenhum trecho'}</h2>
       <p>${meusFinais.length ? `${km(meusFinais.reduce((s, n) => s + trecho(n).km, 0))} no total. O líder aprovou a escalação.` : 'Fale com o líder da equipe.'}</p>`
    : eq.fase === 'escolhas'
      ? `<h2 class="titulo">Onde você quer correr?</h2><p>Toque em um trecho no mapa ou na lista. Marque 1ª, 2ª e 3ª opção, “Topo correr” em quantos quiser e “Não quero correr” onde prefere ficar de fora.</p>
         ${minhas.length ? `<ul class="fichas">${minhas.map(([n, i]) => `<li><button class="ficha" data-a="trecho" data-v="${n}"><b>${NIVEIS[i.nivel]}</b> trecho ${n}</button></li>`).join('')}</ul>` : ''}`
      : `<h2 class="titulo">Escolhas encerradas</h2><p>${eq.lider ? 'Monte a escalação na aba Escalação e aprove.' : 'O líder está definindo quem corre cada trecho. A escalação aparece aqui quando for aprovada.'}</p>`;
  return `<div class="bloco">${topo}</div><ol class="lista">${TRECHOS.map((t) => `<li><button class="linha-trecho" data-a="trecho" data-v="${t.n}" data-k="t${t.n}">
    <span class="vi-aba">${t.n}</span><span class="linha-trecho__meio"><b>${titulo(t.n)}</b><small class="nota">${km(t.km)} · ${t.piso}</small></span>
    <span class="linha-trecho__fim nota">${final ? `<b>${esc(nomeEscalado(t.n))}</b>` : `${resumoInteresse(t.n)}${meu(t.n) ? `<b class="marca">${NIVEIS[meu(t.n)]}</b>` : ''}`}</span></button></li>`).join('')}</ol>
    <p class="nota bloco">19 trechos, ${km(KM_TOTAL)} na soma do regulamento.</p>`;
}

function grafico(t) {
  const teto = 200, L = 320, A = 90, x = (i) => (i / 48) * L, y = (h) => A - (h / teto) * A;
  const linha = t.altimetria.map((h, i) => `${x(i).toFixed(1)} ${y(h).toFixed(1)}`).join('L');
  const alto = Math.max(...t.altimetria);
  return `<figure class="altimetria"><svg viewBox="0 -4 ${L} ${A + 6}" preserveAspectRatio="none" role="img" aria-label="Altimetria do trecho ${t.n}">
    ${[50, 100, 150, 200].map((h) => `<path class="grade" d="M0 ${y(h)}H${L}"/>`).join('')}
    <path class="area" d="M0 ${A}L${linha}L${L} ${A}Z"/><path class="perfil" d="M${linha}"/></svg>
    <figcaption class="nota"><span>0 km</span><span>${alto >= 20 ? `Ponto mais alto: cerca de ${Math.round(alto / 10) * 10} m` : 'Praticamente plano'}</span><span>${km(t.km)}</span></figcaption></figure>`;
}
const opcoesAtleta = (n) => {
  const lista = interessados(S.eq, n), fora = recusas(S.eq, n), ids = new Set([...lista.map((i) => i.membro), ...fora].map((m) => m.id)), atual = escala()[n]?.membro;
  const op = (m, extra) => `<option value="${m.id}"${m.id === atual ? ' selected' : ''}>${esc(m.nome)}${extra}</option>`;
  return `<option value="">Sem corredor</option>${lista.length ? `<optgroup label="Marcaram interesse">${lista.map((i) => op(i.membro, ` (${NIVEIS[i.nivel]})`)).join('')}</optgroup>` : ''}
    <optgroup label="${lista.length ? 'Outros atletas' : 'Atletas'}">${S.eq.membros.filter((m) => !ids.has(m.id)).map((m) => op(m, '')).join('')}</optgroup>
    ${fora.length ? `<optgroup label="Não querem correr">${fora.map((m) => op(m, ' (não quer)')).join('')}</optgroup>` : ''}`;
};
const seletor = (n) => `<select data-c="atribuir" data-v="${n}" data-k="s${n}" aria-label="Quem corre o trecho ${n}">${opcoesAtleta(n)}</select>`;

function vistaTrecho(n) {
  const { eq } = S, t = trecho(n), lista = interessados(eq, n), fora = recusas(eq, n), escalado = nomeEscalado(n), decide = eq.lider && eq.fase === 'decisao';
  const onde = (nivel) => Object.entries(eq.interesses[eq.eu] ?? {}).find(([k, i]) => i.nivel === nivel && +k !== n)?.[0];
  const usados = [1, 2, 3].filter(onde).map((v) => `${NIVEIS[v]} está no trecho ${onde(v)}`);
  return `<article class="detalhe"><div class="detalhe__nav">
      <button data-a="fecharTrecho" data-k="voltar">Voltar</button>
      <button data-a="trecho" data-v="${n === 1 ? 19 : n - 1}" data-k="ant" aria-label="Trecho anterior">Anterior</button>
      <button data-a="trecho" data-v="${n === 19 ? 1 : n + 1}" data-k="prox" aria-label="Próximo trecho">Próximo</button></div>
    <div class="detalhe__titulo"><span class="vi-aba">${n}</span><div><h2 class="titulo">${titulo(n)}</h2>
      <p>${km(t.km)} · ${t.piso}${saida(n).local && n > 1 ? `<br><small class="nota">Saída: ${saida(n).local}</small>` : ''}</p></div></div>
    ${decide ? `<label class="campo decide"><span class="rotulo">Quem corre este trecho</span>${seletor(n)}</label>`
    : escalado ? `<p class="decide"><span class="rotulo">Quem corre</span> <b class="subtitulo">${esc(escalado)}</b></p>` : ''}
    ${eq.fase === 'escolhas' ? `<fieldset class="opcoes"><legend class="rotulo">Sua escolha</legend>
      <div>${[1, 2, 3, 4, RECUSA].map((v) => `<button data-a="interesse" data-v="${v}" data-k="o${v}" aria-pressed="${meu(n) === v}">${NIVEIS[v]}</button>`).join('')}</div></fieldset>
      <p class="nota">${meu(n) ? 'Toque de novo na opção marcada para retirar. ' : ''}${usados.length ? `${usados.join('; ')}. Se marcar aqui, lá vira “Topo correr”.` : ''}</p>` : ''}
    <section><h3 class="subtitulo">Quem quer correr</h3>${lista.length
    ? `${emDisputa(eq, n) ? `<p class="disputa">Disputa. ${eq.fase === 'escolhas' ? 'Conversem e ajustem as opções, ou o líder decide.' : 'A decisão é do líder.'}</p>` : ''}
       <ul class="quem">${lista.map((i) => `<li><span>${esc(i.membro.nome)}${i.membro.id === eq.eu ? ' (você)' : ''}</span><b>${NIVEIS[i.nivel]}</b></li>`).join('')}</ul>`
    : '<p>Ninguém marcou interesse ainda.</p>'}
      ${fora.length ? `<p class="fora"><b>${fora.length === 1 ? 'Não quer' : 'Não querem'} correr:</b> ${fora.map((m) => `${esc(m.nome)}${m.id === eq.eu ? ' (você)' : ''}`).join(', ')}</p>` : ''}</section>
    <section><h3 class="subtitulo">Altimetria</h3>${grafico(t)}</section>
    <section><h3 class="subtitulo">No percurso</h3><ul class="avisos">${t.avisos.map((a) => `<li>${icone(/Carro|Carros/.test(a) ? 'importante' : /Cuidado|16 anos|banana/.test(a) ? 'atencao' : 'sentido-em-frente')}<span>${a}</span></li>`).join('')}</ul>
      ${destino(n).fecha ? `<p class="nota">${n === 19 ? 'O portal de chegada' : `O posto ${n + 1}`} fecha às ${destino(n).fecha}.</p>` : ''}</section></article>`;
}

function vistaEscalacao() {
  const { eq } = S;
  if (!eq.lider) {
    if (!eq.aprovada) return `<div class="bloco"><h2 class="titulo">Escalação ainda não aprovada</h2><p>${eq.fase === 'escolhas' ? 'Primeiro, cada atleta marca onde quer correr.' : 'O líder está decidindo.'} Quando aprovar, a versão final aparece aqui para todos.</p></div>${disputas()}`;
    return `<div class="bloco"><h2 class="titulo">Escalação aprovada</h2><p>Versão ${eq.aprovada.numero}, ${new Date(eq.aprovada.em).toLocaleDateString('pt-BR')}.</p></div>${tabela(false)}`;
  }
  if (eq.fase === 'escolhas') {
    const sem = eq.membros.filter((m) => !Object.values(eq.interesses[m.id]).some((i) => i.nivel !== RECUSA));
    return `<div class="bloco"><h2 class="titulo">Atletas estão escolhendo</h2>
      <p>${sem.length ? `Falta marcar onde quer correr: ${sem.map((m) => esc(m.nome)).join(', ')}.` : 'Todos já marcaram onde querem correr.'} Quando encerrar, ninguém muda as opções e você monta a escalação.</p>
      ${eq.aprovada ? `<p>A versão ${eq.aprovada.numero} continua valendo até você aprovar outra.</p>` : ''}
      <button class="vi-botao" data-a="fase" data-v="decisao" data-k="fase">Encerrar escolhas</button></div>${disputas()}${semInteresse()}`;
  }
  const av = conferir(eq, eq.rascunho), aberto = av.some((a) => a.impede), vazio = !Object.keys(eq.rascunho).length, mudou = pendente(eq);
  const tempo = tempoEstimado(eq, eq.rascunho), cat = categoria(eq.categoria);
  const passo = vazio ? 'Comece pela sugestão' : !mudou ? 'Escalação aprovada' : aberto ? 'Defina os trechos abertos' : 'Pronta para aprovar';
  return `<div class="bloco"><h2 class="titulo">${passo}</h2>
    <p>${vazio ? 'A sugestão dá um trecho a cada atleta antes de repetir alguém, seguindo as opções marcadas. Depois você ajusta o que quiser.'
    : !mudou ? `Todos veem a versão ${eq.aprovada.numero}. Se mudar algo, aprove de novo para valer.`
      : eq.aprovada ? `Só você vê estas mudanças. A equipe ainda vê a versão ${eq.aprovada.numero}.` : 'Só você vê este rascunho. A equipe vê a escalação quando você aprovar.'}</p>
    <div class="botoes">${vazio ? '' : `<button class="vi-botao" data-a="aprovar" data-k="aprovar"${aberto || !mudou ? ' disabled' : ''}>Aprovar escalação</button>`}
      <button class="vi-botao${vazio ? '' : ' vi-botao--secundario'}" data-a="sugerir" data-k="sugerir">${vazio ? 'Gerar sugestão' : 'Sugerir de novo'}</button></div>
    ${vazio ? '' : '<p class="nota">“Sugerir de novo” mantém os trechos que você definiu à mão.</p>'}</div>
    ${vazio ? '' : `<div class="bloco"><h3 class="subtitulo">Confira</h3><ul class="avisos">${av.map((a) => `<li${a.impede ? ' class="impede"' : ''}>${icone(a.impede ? 'atencao' : 'importante')}<span>${esc(a.texto)}</span></li>`).join('') || '<li><span>Nada a corrigir.</span></li>'}</ul>
      <p class="nota">${tempo && cat.limite ? `Tempo estimado: ${horas(tempo)}. Limite da categoria: ${horas(cat.limite)}. A conta usa só o ritmo no plano, sem morro, areia nem a travessia.` : cat.limite ? `Limite da categoria: ${horas(cat.limite)}. A estimativa aparece quando todos os escalados informarem o ritmo.` : ''}</p></div>`}
    ${tabela(true)}${vazio ? '' : carga()}
    <div class="bloco botoes"><button class="vi-botao vi-botao--secundario" data-a="fase" data-v="escolhas" data-k="fase">Reabrir escolhas</button>
      ${vazio ? '' : '<button class="vi-botao vi-botao--secundario" data-a="limpar" data-k="limpar">Limpar rascunho</button>'}</div>`;
}
function tabela(edita) {
  return `<ol class="lista">${TRECHOS.map((t) => {
    const r = escala()[t.n], i = r && S.eq.interesses[r.membro]?.[t.n], outros = interessados(S.eq, t.n).filter((x) => x.membro.id !== r?.membro && x.nivel <= 3);
    const porque = !edita ? '' : !r ? `<span class="impede">Sem corredor. ${interessados(S.eq, t.n).length ? 'Interessados já no limite.' : 'Ninguém marcou.'}</span>`
      : `${r.origem === 'lider' ? 'Você definiu' : 'Sugestão'}${i ? `, ${NIVEIS[i.nivel]}` : ''}${outros.length ? `. Também queriam: ${outros.map((o) => `${esc(o.membro.nome)} (${NIVEIS[o.nivel]})`).join(', ')}` : ''}`;
    return `<li class="linha-escala${edita && !r ? ' aberta' : ''}"><button class="vi-aba" data-a="trecho" data-v="${t.n}" data-k="t${t.n}" aria-label="Ver trecho ${t.n} no mapa">${t.n}</button>
      <div><b>${titulo(t.n)}</b><small class="nota">${km(t.km)}${porque ? ` · ${porque}` : ''}</small></div>
      ${edita ? seletor(t.n) : `<b class="corredor${r?.membro === S.eq.eu ? ' marca' : ''}">${esc(nomeEscalado(t.n))}</b>`}</li>`;
  }).join('')}</ol>`;
}
function carga() {
  const linhas = S.eq.membros.map((m) => {
    const ns = TRECHOS.filter((t) => escala()[t.n]?.membro === m.id);
    return { m, ns, total: ns.reduce((s, t) => s + t.km, 0) };
  }).sort((a, b) => b.total - a.total), maior = linhas[0].total || 1;
  return `<div class="bloco"><h3 class="subtitulo">Quanto cada um corre</h3><ul class="carga">${linhas.map(({ m, ns, total }) => `<li><span>${esc(m.nome)}</span>
    <i style="width:${(total / maior) * 100}%"></i><small class="nota">${ns.length ? `${km(total)}, ${ns.length === 1 ? 'trecho' : 'trechos'} ${ns.map((t) => t.n).join(', ')}` : 'sem trecho'}</small></li>`).join('')}</ul></div>`;
}
function disputas() {
  const ds = TRECHOS.filter((t) => emDisputa(S.eq, t.n));
  return `<div class="bloco"><h3 class="subtitulo">Trechos em disputa</h3>${ds.length ? `<ul class="disputas">${ds.map((t) => `<li><button class="linha-trecho" data-a="trecho" data-v="${t.n}" data-k="d${t.n}"><span class="vi-aba">${t.n}</span>
    <span class="linha-trecho__meio"><b>${titulo(t.n)}</b><small class="nota">${interessados(S.eq, t.n).map((i) => `${esc(i.membro.nome)} (${NIVEIS[i.nivel]})`).join(', ')}</small></span></button></li>`).join('')}</ul>` : '<p>Nenhum por enquanto.</p>'}</div>`;
}
function semInteresse() {
  const ns = TRECHOS.filter((t) => !interessados(S.eq, t.n).length).map((t) => t.n);
  return ns.length ? `<div class="bloco"><h3 class="subtitulo">Ninguém marcou</h3><p>${ns.length === 1 ? 'Trecho' : 'Trechos'} ${ns.join(', ')}. Peça à equipe para olhar.</p></div>` : '';
}

const linkConvite = () => new URL(`?convite=${S.eq.convite}`, location.origin + location.pathname).href;
const copiavel = (id, link) => `<div class="copiar"><input id="${id}" readonly value="${esc(link)}" aria-label="Link"><button class="vi-botao" data-a="copiar" data-v="${id}">Copiar link</button></div>`;
function vistaEquipe() {
  const { eq } = S, cat = categoria(eq.categoria);
  return `${eq.lider ? `<div class="bloco"><h2 class="titulo">Convide os atletas</h2><p>Quem abrir este link entra na equipe.</p>
      ${DEMO ? '<p class="nota">Na demonstração o link não funciona.</p>' : copiavel('link-convite', linkConvite())}
      <div class="botoes">${DEMO ? '' : `<a class="vi-botao vi-botao--secundario" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Entre na equipe ${eq.nome} da Volta à Ilha 2027 e escolha seus trechos: ${linkConvite()}`)}">Enviar no WhatsApp</a>`}
      <button class="vi-botao vi-botao--secundario" data-a="novoConvite" data-k="novoConvite">Trocar link</button></div></div>` : ''}
    <div class="bloco"><h2 class="titulo">${plural(eq.membros.length, 'atleta', 'atletas')}</h2><p>${cat.nome}: ${cat.min === cat.max ? cat.min : `de ${cat.min} a ${cat.max}`} atletas. Toque em um nome para ver os trechos no mapa.</p>
      ${eq.lider ? '<button class="vi-botao vi-botao--secundario" data-a="editarEquipe" data-k="editarEquipe">Editar equipe</button>' : ''}</div>
    <ul class="lista">${eq.membros.map((m) => {
    const niveis = Object.values(eq.interesses[m.id]).map((i) => i.nivel), nao = niveis.filter((v) => v === RECUSA).length, n = niveis.length - nao;
    return `<li class="atleta"><button class="linha-trecho" data-a="atleta" data-v="${m.id}" data-k="m${m.id}" aria-pressed="${S.atleta === m.id}"><span class="linha-trecho__meio"><b>${esc(m.nome)}${m.id === eq.eu ? ' (você)' : ''}${m.id === eq.liderId ? ' · Líder' : ''}</b>
      <small class="nota">${n ? `${plural(n, 'trecho marcado', 'trechos marcados')}` : 'Ainda não marcou onde quer correr'}${nao ? ` · não quer ${nao}` : ''} · corre até ${m.maxTrechos}${m.ritmo ? ` · ${relogio(m.ritmo)}/km` : ''}</small></span></button>
      ${eq.lider && m.id !== eq.eu ? `<button class="mais" data-a="membro" data-v="${m.id}" data-k="g${m.id}" aria-label="Gerenciar ${esc(m.nome)}">Gerenciar</button>` : ''}</li>`;
  }).join('')}</ul>`;
}

/* ---------- Eventos ---------- */
const ACOES = {
  fechar: () => dialogo.close(),
  aba: (v) => { S.aba = v; S.sel = null; S.atleta = null; desenhar(); $('#painel').scrollTop = 0; scrollTo({ top: 0 }); },
  trecho: (v) => escolher(+v),
  fecharTrecho: () => { S.sel = null; desenhar(); },
  ilha: () => { S.sel = null; desenhar(); if (innerWidth < 900) scrollTo({ top: 0 }); else $('#painel').scrollTop = 0; },
  atleta: (v) => { S.atleta = S.atleta === v ? null : v; desenhar(); },
  interesse: (v) => agir({ tipo: 'interesse', trecho: S.sel, nivel: meu(S.sel) === +v ? 0 : +v }),
  fase: (v) => agir({ tipo: 'fase', fase: v }, v === 'decisao' ? 'Escolhas encerradas.' : 'Escolhas reabertas.'),
  sugerir: () => agir({ tipo: 'sugerir' }, 'Sugestão pronta. Confira e ajuste.'),
  limpar: () => confirmar('Limpar rascunho', 'Todos os trechos ficam sem corredor, inclusive os que você definiu à mão. A versão aprovada, se houver, não muda.', 'Limpar rascunho', 'data-a="limparSim"'),
  limparSim: () => { dialogo.close(); return agir({ tipo: 'limpar' }); },
  aprovar: () => confirmar('Aprovar escalação', 'Esta passa a ser a versão final que toda a equipe vê. Você ainda pode mudar e aprovar outra depois.', 'Aprovar escalação', 'data-a="aprovarSim"'),
  aprovarSim: () => { dialogo.close(); return agir({ tipo: 'aprovar' }, 'Escalação aprovada. A equipe já vê.'); },
  novoConvite: () => confirmar('Trocar link de convite', 'O link atual para de funcionar. Quem já entrou continua na equipe.', 'Trocar link', 'data-a="novoConviteSim"'),
  novoConviteSim: () => { dialogo.close(); return agir({ tipo: 'convite' }, 'Link novo criado.'); },
  copiar: async (v) => {
    const i = $(`#${v}`);
    try { await navigator.clipboard.writeText(i.value); recado('Link copiado.'); } catch { i.select(); recado('Copie o link selecionado.'); }
  },
  perfil: () => {
    const m = S.eq.membros.find((x) => x.id === S.eq.eu);
    abrir('Seus dados', `<form data-f="perfil">${camposAtleta(m)}<button class="vi-botao">Salvar dados</button></form>
      ${DEMO ? '' : `<h3 class="subtitulo">Seu link pessoal</h3><p>Guarde para abrir a equipe em outro aparelho. Não compartilhe: quem tem o link entra como você.</p>${copiavel('link-pessoal', linkPessoal(acessos.token(S.eq.id)))}`}`);
  },
  editarEquipe: () => abrir('Editar equipe', `<form data-f="equipe">${campo('equipe', 'Nome da equipe', `required maxlength="60" value="${esc(S.eq.nome)}"`)}${selCategoria(S.eq.categoria)}<button class="vi-botao">Salvar equipe</button></form>`),
  membro: (v) => abrir(nomeDe(v), `<div class="pilha">
    <button class="vi-botao vi-botao--secundario" data-a="novoAcesso" data-v="${v}">Gerar novo link pessoal</button><p class="nota">Para quem trocou de aparelho ou perdeu o acesso. O link anterior deixa de valer.</p>
    <button class="vi-botao vi-botao--secundario" data-a="transferir" data-v="${v}">Passar a liderança</button><p class="nota">Você continua na equipe, sem poder decidir.</p>
    <button class="vi-botao vi-botao--secundario perigo" data-a="remover" data-v="${v}">Remover da equipe</button><p class="nota">As escolhas são apagadas e os trechos no rascunho ficam abertos.</p></div>`),
  novoAcesso: async (v) => {
    try {
      const { token } = await S.api.acao({ tipo: 'novoAcesso', membro: v });
      abrir(`Link de ${nomeDe(v)}`, `<p>Envie só para ${esc(nomeDe(v))}. Quem abrir entra como essa pessoa.</p>${DEMO ? '<p class="nota">Na demonstração o link não funciona.</p>' : copiavel('link-novo', linkPessoal(token))}`);
    } catch (e) { recado(e.message, true); }
  },
  transferir: (v) => confirmar('Passar a liderança', `${nomeDe(v)} passa a decidir e aprovar a escalação.`, 'Passar a liderança', `data-a="transferirSim" data-v="${v}"`),
  transferirSim: (v) => { dialogo.close(); return agir({ tipo: 'transferir', membro: v }, `${nomeDe(v)} agora lidera a equipe.`); },
  remover: (v) => confirmar(`Remover ${nomeDe(v)}`, 'A pessoa perde o acesso e as escolhas dela são apagadas.', 'Remover da equipe', `data-a="removerSim" data-v="${v}"`),
  removerSim: (v) => { dialogo.close(); return agir({ tipo: 'remover', membro: v }, 'Atleta fora da equipe.'); },
};
const linkPessoal = (token) => new URL(`?equipe=${S.eq.id}#acesso=${token}`, location.origin + location.pathname).href;

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  e.preventDefault();
  ACOES[b.dataset.a](b.dataset.v);
});
document.addEventListener('change', (e) => {
  const { c, v } = e.target.dataset;
  if (c === 'atribuir') agir({ tipo: 'atribuir', trecho: +v, membro: e.target.value || null });
  if (c === 'verComo') { S.eq = S.api.verComo(e.target.value); S.atleta = null; desenhar(); }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, botao = f.querySelector('button');
  botao.disabled = true;
  try {
    if (f.dataset.f === 'criar') {
      const r = await criar({ nome: f.equipe.value, categoria: f.categoria.value, lider: { nome: f.nome.value } });
      acessos.guardar(r.id, { token: r.token, nome: f.equipe.value });
      location.assign(`?equipe=${r.id}`);
    } else if (f.dataset.f === 'entrar') {
      const r = await aceitarConvite(f.dataset.codigo, { nome: f.nome.value });
      acessos.guardar(r.id, { token: r.token, nome: f.dataset.equipe });
      location.replace(`?equipe=${r.id}`);
    } else if (f.dataset.f === 'perfil') {
      if (await agir({ tipo: 'perfil', ...lerAtleta(f) }, 'Dados salvos.')) dialogo.close();
    } else if (f.dataset.f === 'equipe') {
      if (await agir({ tipo: 'equipe', nome: f.equipe.value, categoria: f.categoria.value }, 'Equipe salva.')) dialogo.close();
    }
  } catch (erro) { recado(erro.message, true); } finally { botao.disabled = false; }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && S.sel && !dialogo.open) ACOES.fecharTrecho();
});

/* ---------- Início ---------- */
async function iniciar() {
  if (DEMO) {
    const { apiDemo } = await import('./demo.js');
    S.api = apiDemo();
    S.eq = await S.api.estado();
    return telaEquipe();
  }
  const id = params.get('equipe');
  if (params.has('convite')) return telaConvite(params.get('convite'));
  if (!id) return telaInicio();
  const acesso = location.hash.match(/^#acesso=([\w-]+)$/)?.[1];
  if (acesso) {
    acessos.guardar(id, { token: acesso });
    history.replaceState(null, '', `?equipe=${encodeURIComponent(id)}`); // tira o acesso do endereço visível
  }
  if (!acessos.token(id)) return telaInicio('Abra a equipe pelo link de convite ou pelo seu link pessoal.');
  S.api = apiEquipe(id, acessos.token(id));
  try { S.eq = await S.api.estado(); } catch (e) {
    if (e.status === 401) acessos.esquecer(id);
    return telaInicio(e.message);
  }
  return telaEquipe();
}
iniciar();
