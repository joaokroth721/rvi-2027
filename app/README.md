# Escalação Volta à Ilha

App web para montar a equipe e definir quem corre cada um dos 19 trechos.

## Rodar

Precisa só do Node 22.13 ou mais novo. Não há dependências para instalar.

```bash
cd app && npm start
```

Abra `http://localhost:3000`. Para experimentar com uma equipe fictícia, abra `http://localhost:3000/?demo` e troque de pessoa na faixa do topo. Testes: `npm test`.

## Como a equipe decide

1. **Convite.** O líder cria a equipe e envia o link. Quem abre informa o nome, o ritmo (opcional) e quantos trechos aceita correr.
2. **Escolhas.** Cada atleta marca uma 1ª, uma 2ª e uma 3ª opção, “Topo correr” em quantos trechos quiser e “Não quero correr” onde prefere ficar de fora. Todos veem quem quer o quê. Há **disputa** quando duas ou mais pessoas têm o mesmo trecho entre a 1ª e a 3ª opção.
3. **Decisão.** O líder encerra as escolhas e gera uma sugestão. Ele pode trocar qualquer trecho, e só ele vê o rascunho.
4. **Aprovação.** A escalação só vale quando o líder aprova, com os 19 trechos definidos. Ele pode mudar depois, mas a equipe continua vendo a última versão aprovada até ele aprovar outra.

### Regra da sugestão

- Todos recebem um trecho antes de alguém receber o segundo.
- Em cada rodada, vale a combinação que atende mais gente e, depois, as opções mais fortes. Numa disputa, isso favorece quem não tem outra opção boa.
- A partir do segundo trecho, pesa a favor quem corre menos quilômetros e quem não emendaria dois trechos.
- Se tudo empatar, fica com quem marcou primeiro.
- O limite de trechos de cada atleta e as decisões do líder são respeitados.
- Ninguém é escalado onde marcou “Não quero correr” ou não marcou interesse: o trecho fica aberto para o líder. Se ele escalar alguém que não quer aquele trecho, o app avisa.

A lógica está em `web/js/dominio.js`, usada tanto pelo servidor quanto pela demonstração.

## Acesso

Não há senha. Cada pessoa recebe um link pessoal (em “Seus dados”) que abre a equipe em outro aparelho. Se alguém perder o acesso, o líder gera outro em Equipe, “Gerenciar”. O próprio líder deve guardar o seu link pessoal: ninguém mais pode recuperá-lo.

## Publicar

Para os links funcionarem para a equipe, o app precisa estar em um servidor com HTTPS e **disco permanente** (os dados ficam em um arquivo SQLite). Use uma única instância.

```bash
docker build -f app/Dockerfile -t escalacao .
```

| Variável | Uso | Padrão |
| --- | --- | --- |
| `PORT` | Porta | `3000` |
| `BANCO` | Arquivo do banco | `app/dados/equipes.db` |

## Dados do percurso

`web/js/percurso.js` vem do regulamento V6 e do mapa oficial. As distâncias são as da tabela da página 26 e somam 138,6 km. O trecho 7 tem 9,3 km nessa tabela e na altimetria, mas 10,4 km na Norma 15 (página 10). A altimetria foi lida dos gráficos e é aproximada.
