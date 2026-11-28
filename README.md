# Central de Mobilidade Urca

<a href="https://youtu.be/XsXgk00W4B8"><img src="video/apresentacao-60s/poster.jpg" alt="Assista ao vídeo de apresentação da Urca no YouTube" width="100%"></a>

**▶ [Assista ao vídeo de apresentação da Urca no YouTube](https://youtu.be/XsXgk00W4B8)** (1min22s, PT-BR). Como foi feito e como regerar: [video/apresentacao-60s](video/apresentacao-60s/README.md).

Um ponto no mapa mostra onde o ônibus estava. Para quem espera na parada, a informação que muda a viagem é **quando vale continuar esperando e o que fazer se a conexão ficar em risco**. Para a equipe da central, publicar essa informação exige juntar posição, sentido, histórico de passagens e qualidade do sinal. Uma lacuna no GPS, por exemplo, pode esconder um ônibus que já está chegando.

A **Central de Mobilidade** reúne essas evidências em um fluxo de trabalho. O motor estima chegadas e sinaliza ocorrências. Um agente consulta os dados que faltam para sustentar uma recomendação. A equipe revisa a proposta e o aviso aprovado aparece na consulta do ponto ou da conexão afetada.

## Funcionalidades

- **Prever chegadas.** Estimar a próxima passagem e mostrar quando o GPS foi atualizado.
- **Detectar ocorrências.** Sinalizar um intervalo fora do habitual ou uma conexão em risco, com ponto, sentido e horário.
- **Investigar evidências.** Consultar passagens, posição e trajetos para decidir se já há base para propor um aviso ou se o caso pede verificação.
- **Revisar e publicar.** Registrar a decisão humana e exibir o aviso aprovado na consulta do ponto ou da conexão.
- **Comparar alternativas.** Verificar se outro trajeto atende ao destino e simular o efeito de esperar antes de liberar uma saída.

## Índice

- [Funcionalidades](#funcionalidades)
- [Arquitetura](#arquitetura)
- [Quickstart](#quickstart)
- [Como usar](#como-usar)
- [Fluxo de execução](#fluxo-de-execução)
- [Dados e previsões](#dados-e-previsões)
- [Time e entrega](#time-e-entrega)
- [O que veio pronto](#o-que-veio-pronto)

## Arquitetura

| Pacote | Stack prevista | Responsabilidade |
| --- | --- | --- |
| `packages/engine` | Python | Preparação dos dados, previsão, detecção, simulação e geração dos CSVs em lote. |
| `packages/server` | FastAPI e Pydantic | API, ferramentas do agente, investigação, revisão e publicação. |
| `packages/web` | React, Vite e TypeScript | Central de ocorrências e consulta do passageiro. Instalável como PWA, com leitor de QR e ponto mais próximo pelo GPS do celular (exigem HTTPS). |

A aplicação será publicada na **Vercel**, com a interface e a API no mesmo domínio. O **PostgreSQL no Neon** guarda decisões e avisos publicados, que precisam aparecer em navegadores diferentes. A API recebe a conexão do banco pela variável `DATABASE_URL`. Os recortes de GPS e de trajetos são preparados em lote para o replay.

## Quickstart

Use Python 3.11, Docker Compose e [just](https://just.systems/). Quem usa uv pode instalar o just com `uv tool install rust-just`. Na raiz do repositório, rode:

```sh
just setup
just db up
just db migrate
just data
just dev
```

Se já estiver usando o Postgres nativo na porta 55432, pule `just db up`. Use `just dev` para iniciar a API, `just db logs` para acompanhar o Compose e `just db down` para pará-lo. Para recomeçar a demo, `just db reset` pede confirmação, recria as tabelas da aplicação no banco local e restaura a seed. Rode `just` para listar os comandos. `just data` baixa os dados oficiais para `.references/` (fora do git); o inventário está em [docs/data-inventory.md](docs/data-inventory.md).

Abra a [API local](http://127.0.0.1:8765/docs). Em `GET /api/alerts`, use o valor local de `REVIEW_TOKEN` do arquivo `.env` no cabeçalho `x-review-token`. Revise `371-malafaia` e consulte o resultado em `GET /api/stops/3053O00008C0/notices`. A carga inicial pode ser repetida e preserva decisões anteriores.

Se esta máquina já estiver usando o PostgreSQL nativo em `.local/pgdata`, use essa instância no lugar do Compose. Para retomá-la depois de parar o banco, rode `pg_ctl -D .local/pgdata -l .local/postgres.log -o "-p 55432 -h 127.0.0.1" -w start`.

### Neon e revisão

Em produção a API usa o PostgreSQL do **Neon** pela mesma variável `DATABASE_URL` (veja `.env.example`; use a connection string *pooled* com `sslmode=require`). Para aplicar as migrations e a seed no Neon, rode `DATABASE_URL='<url do Neon>' .venv/bin/python packages/server/storage/init_db.py` (é idempotente). Na Vercel, configure `DATABASE_URL` e `REVIEW_TOKEN` como variáveis do projeto, de preferência pela integração Neon do Marketplace.

Fluxo de revisão (cabeçalho `x-review-token`):

- `POST /api/reviews` com `occurrence_id` e `decision`: `approve` ou `adjust` (com `final_text`) gravam a decisão e publicam o aviso; `reject` e `needs_verification` só registram a decisão.
- `GET /api/stops/{stop_id}/alerts` e `GET /api/connections/{connection_id}/alerts` são públicos e mostram os avisos publicados, em qualquer navegador.
- `POST`/`GET /api/occurrences/{id}/trail` guardam as evidências consultadas na investigação.

Os testes do fluxo com banco rodam com `TEST_DATABASE_URL` apontando para um banco descartável já migrado (o teste apaga avisos e decisões dele).

### Agente de investigação

`POST /api/investigations` com `{"occurrence_id": "371-malafaia"}` (cabeçalho `x-review-token`) roda o agente em `packages/server/agent.py`. Ele usa o Claude (`claude-opus-5-5`, chave em `ANTHROPIC_API_KEY`) num loop de ferramentas só de leitura: `get_recent_passages`, `get_vehicle_positions`, `get_route_serves_stop` (GTFS materializado em `packages/engine/cases/route-stops.json`) e `simulate_wait`. Ele termina com `submit_proposal` (recomendação, rascunho do aviso, confiança, evidências e justificativa). O agente nunca publica: a decisão continua em `POST /api/reviews`. Cada ferramenta consultada vai para `evidence_trail`.

Sem chave, com erro da API, recusa ou sem proposta, a resposta vem com `mode: "deterministic"` e `fallback_reason`. Nesse caso, as mesmas ferramentas rodam em ordem fixa e a proposta sai das regras do detector, então a demo funciona offline.

## Como usar

Roteiro previsto para a demo em replay. Escopo, Definition of Done e checklist de ensaio em [docs/demo-scope.md](docs/demo-scope.md).

1. Na **Central**, abra a ocorrência da **371 no Malafaia** e clique em **Investigar**. Revise a sugestão e aprove um aviso.
2. Na **Consulta do Passageiro**, selecione o mesmo ponto e sentido e confira o aviso publicado.
3. Em **Santa Cruz**, abra a conexão **898 → 809** e confira a alternativa de continuar na **898** até Antônio Gomide.
4. No mesmo caso, use **Segurar N min** para comparar esperar vs sair: ganho por baldeação, atraso de quem já está na 809 e ponto de equilíbrio. O número de pessoas é estimativa; a base registra passagens de ônibus, não embarques.

Para rodar a interface localmente, com a API de pé (`just dev`), rode em `packages/web`: `VITE_USE_MOCK=false npm run dev`. Os caminhos do roteiro são `/caso/371-malafaia`, `/ponto/3053O00008C0` e `/caso/898-809-santa-cruz`. Sem `VITE_USE_MOCK=false`, a interface usa dados de demonstração: os casos vêm dos mesmos JSON do engine, mas aprovações não persistem e a simulação só mostra o tempo de 3 minutos. A demo oficial é com a API.

Antes de cada ensaio, rode `just db reset` (recria alertas 371 e 898) e depois `just rehearse`, que confere na API os números do checklist (intervalo, alternativa, simulação e investigação). Sem `ANTHROPIC_API_KEY`, a investigação usa a proposta determinística e informa `mode: deterministic`.

## Fluxo de execução

```mermaid
flowchart LR
    A["GPS, GTFS e histórico"] --> B["Motor de previsão e detecção"]
    B --> C["Caso para investigar"]
    C --> D["Agente consulta evidências"]
    D --> E["Pessoa revisa a proposta"]
    E -- "Aprova ou ajusta" --> F["Aviso na consulta do passageiro"]
    E -- "Pede verificação ou rejeita" --> G["Decisão registrada"]
    F --> G
```

O **motor** calcula. O **agente** escolhe o que investigar. A **pessoa responsável** toma a decisão. Por exemplo, se o sentido do veículo estiver em dúvida, o agente consulta a sequência de posições antes de sugerir um aviso. O histórico guarda quais evidências foram consultadas e qual foi a decisão humana.

No replay, cada previsão usa apenas GPS **registrado e recebido antes do instante simulado**. As passagens reconstruídas a partir do GPS servem para conferir o que aconteceu depois. Elas não medem embarques nem a demanda de baldeação.

## Dados e previsões

Os casos usam GPS, GTFS e passagens históricas fornecidos pela **SMTR, Prefeitura do Rio de Janeiro**, no [pacote de dados do Builders Day](https://github.com/jucmaluco/builders-day-rio/tree/main/mobilidade).

- **Previsão de chegada.** Em um teste exploratório com **4.193 pedidos rotulados** de cinco exemplos, o baseline de referência acertou **40,3%** dentro de dois minutos. O método com histórico por trecho e ajuste pelo GPS do primeiro ponto chegou a **78,2%** nessa amostra. A pontuação nos casos oficiais depende do gabarito da banca.

### 371 no Malafaia

- **Entrada:** `caso-adicional/gps.jsonl.gz`, linha **371**, ponto **Malafaia**, sentido **Praça da República**, replay às **10h56**.
- **Evidência conferida:** **12min05s sem passagem registrada**, frente a uma mediana recente de **4min56s** no mesmo ponto e sentido. A varredura usou os registros disponíveis naquele instante.

### 898 → 809 em Santa Cruz

- **Entrada:** `historico/chegadas-observadas-2026-11-21.csv.gz` e o GTFS fornecido. A conexão é na **Estação Santa Cruz — Norte**, com destino **Antônio Gomide**.
- **Evidência conferida:** a **898** passou **1min25s** depois da primeira **809**. A próxima passagem registrada da 809 veio **18min16s** depois da chegada da 898. O GTFS confirma que a própria **898** atende ao ponto Antônio Gomide.

A saída da 809 é uma **referência explícita da simulação**, pois o GTFS informa frequência. No cenário retrospectivo de três minutos, uma baldeação bem-sucedida economizaria **16min41s**, o suficiente para compensar o atraso de cerca de **5,6 pessoas afetadas na 809**. A base registra passagens de veículos. A quantidade de pessoas que faria a troca permanece desconhecida.

## Time e entrega

| Builders Day Rio | Informação |
| --- | --- |
| Trilha | Prefeitura do Rio — Monitor Inteligente da Mobilidade |
| Time | [em aberto] |
| Integrantes | [em aberto] |
| Deploy público | [em aberto] |

Os dois arquivos de previsão da entrega são `previsoes-caso-principal.csv` e `previsoes-caso-adicional.csv`.

## O que veio pronto

- **Dados, formatos de entrega e scripts de referência** fornecidos pela organização do Builders Day.
- **Python, FastAPI, Pydantic, React, Vite e TypeScript** como ferramentas de desenvolvimento. **Vercel e Neon** como infraestrutura prevista.
- **IA no desenvolvimento:** apoio à análise da base, aos testes exploratórios, ao desenho do fluxo e à documentação. No produto, o agente atua na investigação e a equipe revisa a decisão de publicação.
