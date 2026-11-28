# web

React + Vite + TypeScript, sem biblioteca de componentes. Central de ocorrências e Consulta do passageiro.

```sh
npm install
npm run dev      # http://localhost:5173, /api vai para a API local na porta 8765
npm run build
```

## Telas

| Rota | Tela |
| --- | --- |
| `/` | Página de apresentação do produto |
| `/central` | Início da Central: campo de pergunta e sugestões de casos |
| `/decidir` | Fila de casos pendentes, do mais grave para o menos grave |
| `/caso/:id` | Caso em andamento: passos dos agentes, rascunho do aviso e decisão |
| `/mapa` | Acompanhamento: um alfinete por caso; ao abrir, traçado, trecho sem ônibus, pontos, ônibus, replay animado dos 20 minutos anteriores, prédios em 3D e voo até o ponto |
| `/casos` | Tabela de casos com a trilha de etapas, abas e busca |
| `/decisoes` | Decisões registradas |
| `/ponto/:stopId` | Consulta do passageiro (página pública do ponto, atualiza a cada 5 s) |

## Ligando na API

Por padrão a interface usa dados de demonstração (`src/api/mock.ts`) e mostra o selo "Dados de demonstração". Para usar a API:

```sh
VITE_USE_MOCK=false npm run dev
```

`VITE_API_URL` é opcional. Sem ela, as chamadas vão para `/api` no mesmo domínio.

Todo o acesso a dados passa por `src/api/client.ts`:

| Função | Rota | Situação no servidor |
| --- | --- | --- |
| `listAlerts()` | `GET /api/alerts` | Existe |
| `reviewAlert()` | `POST /api/alerts/{id}/review` | Existe |
| `stopNotices()` | `GET /api/stops/{id}/notices` | Existe |
| `investigate()` | `POST /api/alerts/{id}/investigate` | Não existe. O servidor tem `POST /api/investigations` |
| `alertGeo()` | `GET /api/alerts/{id}/geo` | Não existe |
| `alertReplay()` | `GET /api/alerts/{id}/replay` | Não existe |

### Falta adaptar ao servidor atual

A interface foi escrita sobre as rotas de `alerts`. O servidor hoje também expõe `occurrences`, `investigations`, `reviews`, `stops/{id}/arrivals` e `stops/{id}/alerts`, que a interface ainda não usa. O trabalho de ligação fica todo em `src/api/client.ts`:

- listar por `GET /api/occurrences` e converter para o tipo `Alert` (ou trocar o tipo);
- investigar por `POST /api/investigations` e converter a resposta em eventos (`InvestigationEvent`);
- decidir por `POST /api/reviews`, que já aceita `approve`, `adjust`, `reject` e `needs_verification`;
- na consulta do passageiro, usar `stops/{id}/alerts` e `stops/{id}/arrivals`.

`GET /api/alerts` exige o cabeçalho `x-review-token`. A interface envia o valor guardado em `sessionStorage.review_token`. Ainda não há tela para informar o token.

### Formato da investigação

`investigate()` espera uma resposta em fluxo, com um JSON por linha. Os tipos estão em `src/api/types.ts` (`InvestigationEvent`):

```json
{"type":"text","agent":"investigador","text":"..."}
{"type":"group","id":"g1","agent":"investigador","title":"Investigador consultou os dados"}
{"type":"tool_start","id":"t1","group":"g1","source":"GPS","tool":"onibus_da_linha","label":"371"}
{"type":"tool_end","id":"t1"}
{"type":"thinking","seconds":5,"tokens":137}
{"type":"draft","draft":{"title":"...","rows":[{"label":"Sem passar","value":"12min05s"}],"steps":["..."],"message":"..."}}
{"type":"done"}
```

### Formato da geometria

`alertGeo()` espera `{ "shape": [[lat, lon], ...], "stop": { "lat", "lon", "name" }, "vehicles": [{ "id", "lat", "lon", "age" }] }`. `age` é a idade do sinal em segundos no instante do replay.

### Formato do replay

`alertReplay()` espera `{ "start", "end", "vehicles": [{ "id", "p": [[segundos desde start, lat, lon], ...] }] }`, com `start` e `end` em epoch (segundos). O mapa interpola as posições e anima os ônibus.

## Dados de demonstração

`src/data/demo.json` foi gerado a partir dos dados da SMTR fornecidos pela organização: GTFS (traçados e pontos), GPS e passagens históricas. O caso 371 usa o replay das 10h56 do caso adicional. Os outros cinco são os maiores intervalos da janela de 21/11 às 11h10. `src/data/replay.json` traz as posições dos ônibus nos 20 minutos antes de cada caso, uma amostra a cada 15 s, e é carregado só quando o mapa abre um caso. Os passos dos agentes no modo de demonstração são um roteiro fixo.

O mapa usa Leaflet. Com `VITE_MAPBOX_TOKEN` definido (veja `.env.example`), carrega o estilo claro do Mapbox. Sem o token, usa os blocos públicos do OpenStreetMap em tons de cinza. O token fica em `.env.local`, que não vai para o repositório. No deploy, defina a variável no painel da hospedagem.

O tema claro ou escuro é escolhido pelo botão no topo e fica guardado no navegador.

## Pendências conhecidas

- O motivo escolhido ao rejeitar não é enviado: a rota de revisão só aceita `approved` ou `rejected`.
- O campo de pergunta do início só abre o caso da linha digitada. O campo de orientação do caso ainda não envia nada.
- A consulta do passageiro mostra avisos aprovados. Previsão de chegada depende de uma rota que ainda não existe.
- A etapa de cada caso (trilha da tabela e atividade do mapa) vive só na sessão do navegador. O servidor ainda não guarda em que etapa a investigação está.
- Antes da entrega, o modo de demonstração precisa estar desligado no deploy.
