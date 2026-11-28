# Central de Mobilidade

Quando uma linha demora a passar, a equipe de operação precisa decidir se já pode avisar quem espera no ponto. Para tomar essa decisão, precisa saber quanto tempo passou desde o último ônibus, qual intervalo é habitual naquele sentido e se o GPS continua atualizado.

A **Central de Mobilidade** cruza essas evidências para detectar ocorrências na rede de ônibus do Rio. Um agente investiga cada alerta e encaminha à equipe um aviso para revisão ou uma dúvida concreta para verificar. O passageiro consulta os avisos aprovados para o seu ponto.

## Índice

- [Funcionalidades](#funcionalidades)
- [Arquitetura](#arquitetura)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Quickstart](#quickstart)
- [Como usar](#como-usar)
- [Dados e avaliação](#dados-e-avaliação)
- [Time e entrega](#time-e-entrega)
- [O que veio pronto](#o-que-veio-pronto)

## Funcionalidades

- **Prever chegadas.** Estimar, por veículo, o horário de passagem nos próximos pontos com base no GPS e no tempo de viagem entre paradas.
- **Detectar intervalos fora do habitual.** Comparar o tempo desde a última passagem com os intervalos observados no mesmo ponto e sentido.
- **Investigar ocorrências.** O agente consulta o histórico do ponto e a atualização do GPS. Quando faltam evidências, registra o que precisa ser verificado.
- **Revisar e publicar avisos.** A equipe pode aprovar o texto sugerido, editá-lo antes da aprovação ou rejeitá-lo. A consulta pública exibe o texto aprovado.
- **Rastrear decisões.** O histórico da ocorrência reúne as evidências e as decisões registradas. O ID da requisição permite localizar a operação nos logs da API.

## Arquitetura

O **engine** transforma observações da frota em previsões e sinais de intervalo. O **server** recebe esses sinais, coordena as consultas do agente e registra a revisão humana no **PostgreSQL**. Quando um aviso é aprovado, o passageiro pode consultá-lo pela API do ponto.

Hoje o fluxo funciona pela interface interativa da API. A aplicação web está prevista em React e TypeScript, com duas vistas: a fila de ocorrências da central e a consulta pública do passageiro.

## Estrutura do projeto

| Diretório | Responsabilidade |
| --- | --- |
| `packages/engine/` | Cálculo de previsões, detecção de intervalos e regras de revisão. |
| `packages/server/` | API FastAPI, triagem com ferramentas, persistência e auditoria. O [dicionário de dados](packages/server/storage/dictionary.yaml) descreve o que cada linha representa e o significado das colunas. Use `just db check` para conferi-lo contra o banco migrado. |
| `packages/web/` | Espaço reservado para a interface da central e do passageiro. |
| `infra/` | Infraestrutura local com Docker Compose. |
| `scripts/` | Preparação do ambiente de desenvolvimento. |
| `tools/` | Utilitários para reproduzir dados do desafio e exportar previsões. |
| `scenarios/` | Casos de validação do hackathon, com as entradas e os resultados esperados. |

## Quickstart

Este roteiro sobe a API com a ocorrência da 371 já carregada. Você precisa de Python 3.11, Docker com Compose, [just](https://just.systems/) e uma [chave da Groq](https://console.groq.com/keys) para a investigação.

1. Na raiz do repositório, prepare o ambiente:

   ```sh
   just setup
   ```

2. No arquivo `.env` criado pelo setup, adicione `GROQ_API_KEY` com a sua chave. O setup gera a senha do banco. Para integrar o login da web, configure `AUTH_ISSUER`, `AUTH_AUDIENCE` e `AUTH_JWKS_URL` com os valores do emissor Better Auth (JWT EdDSA).

3. Inicie o banco, carregue a ocorrência e suba a API:

   ```sh
   just db up
   just db seed
   just dev
   ```

Abra a [API local](http://127.0.0.1:8765/docs). Em **Authorize**, informe o JWT individual obtido pela web e execute `GET /api/alerts`. A API recebe `Authorization: Bearer <JWT>`. O administrador vincula o `sub` ao papel `analyst` ou `reviewer` em `access.subject_roles`. Ambos podem investigar, e apenas o segundo pode revisar. A resposta deve incluir `371-malafaia`.

## Como usar

A seed inclui um caso real da linha **371 no Malafaia**, sentido Praça da República. Às 10h56, haviam passado **12min05s** desde a última passagem registrada. A mediana dos intervalos anteriores era **4min56s**. Para decidir se cabe um aviso, use o mesmo token nas operações da central.

| Ação | O que observar |
| --- | --- |
| **Investigar** · `POST /api/alerts/{alert_id}/investigate` | Use `371-malafaia`. A resposta mostra as consultas do agente e a proposta de aviso ou o motivo para pedir verificação. |
| **Revisar** · `POST /api/alerts/{alert_id}/review` | Envie a decisão e o `proposal_version` exibido pela central. Exemplo para a versão 2: `{"decision":"approved","proposal_version":2}`. Use `message` para editar ou `rejected` para rejeitar. Em caso de `409`, recarregue e confira a proposta novamente. |
| **Consultar como passageiro** · `GET /api/stops/{stop_id}/notices` | Use `3053O00008C0`, o ponto Malafaia. Após a aprovação, o texto publicado aparece na resposta pública. |
| **Conferir a decisão** · `GET /api/alerts/{alert_id}/history` | A central vê a sequência de eventos da ocorrência. O ID da requisição permite localizar a operação no log da API. |

## Dados e avaliação

O projeto usa GPS da frota, trajetos e pontos em GTFS e passagens históricas da **SMTR, Prefeitura do Rio de Janeiro**. O replay considera apenas registros observados e recebidos antes do horário simulado. [Dados e regras do Builders Day](https://github.com/jucmaluco/builders-day-rio/tree/main/mobilidade)

As previsões são avaliadas pela proporção de chegadas estimadas a até dois minutos da passagem observada. A [avaliação nos exemplos públicos](docs/avaliacao-previsoes.md) registra a revisão testada, o resultado e como reproduzi-lo.

**Conexões em estudo.** Em Santa Cruz, a 898 passou **1min25s** depois da 809. A próxima 809 levou **18min16s** para passar. Ambas atendem ao ponto Antônio Gomide. O caso ilustra uma possível investigação de conexão; os registros disponíveis não informam quantas pessoas fariam a troca.

Para reproduzir os resultados do desafio, disponibilize o pacote oficial em `.references/builders-day-rio/mobilidade`. Use `just demo-setup` e `just replay` para reconstruir o caso da 371. Use `just forecasts` para gerar `previsoes-caso-principal.csv` e `previsoes-caso-adicional.csv` em `.local/forecasts`.

## Time e entrega

A configuração para publicar a primeira versão da API está no [guia de preview na Vercel e no Neon](docs/deploy.md).

| Builders Day Rio | Informação |
| --- | --- |
| Trilha | Prefeitura do Rio — Monitor Inteligente da Mobilidade |
| Time | [em aberto] |
| Integrantes | [em aberto] |
| Deploy público | [em aberto] |

## O que veio pronto

A organização forneceu os dados, os formatos de entrega, o cálculo de referência para chegadas e o script de reconstrução das passagens. O projeto acrescenta previsão por trecho, detecção de intervalos, investigação com ferramentas e revisão humana. A equipe também usou IA na análise dos dados, nos testes e na documentação.
