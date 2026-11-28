# Central de Mobilidade Urca

<a href="https://youtu.be/XsXgk00W4B8"><img src="video/apresentacao-60s/poster.jpg" alt="Assista ao vídeo de apresentação da Urca no YouTube" width="100%"></a>

**▶ [Assista ao vídeo de apresentação da Urca no YouTube](https://youtu.be/XsXgk00W4B8)** (1min22s, PT-BR). Como foi feito e como regerar: [video/apresentacao-60s](video/apresentacao-60s/README.md).

Um ponto no mapa mostra onde o ônibus estava. Para quem espera na parada, a informação que muda a viagem é **quando vale continuar esperando e o que fazer se a conexão ficar em risco**. Para a equipe da central, publicar essa informação exige juntar posição, sentido, histórico de passagens e qualidade do sinal. Uma lacuna no GPS, por exemplo, pode esconder um ônibus que já está chegando.

A **Central de Mobilidade** reúne essas evidências em um fluxo de trabalho. O motor estima chegadas e sinaliza ocorrências. Um agente consulta os dados que faltam para sustentar uma recomendação. A equipe revisa a proposta e o aviso aprovado aparece na consulta do ponto ou da conexão afetada.

**Demonstração local** · Usuário `demo` · Senha `demo`. A equipe entra em `/login`. O passageiro abre a página do ponto sem conta.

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

- **Prever chegadas.** Estimar a próxima passagem e mostrar quando o GPS foi atualizado.
- **Detectar ocorrências.** Sinalizar um intervalo fora do habitual ou uma conexão em risco, com ponto, sentido e horário.
- **Investigar evidências.** Consultar passagens, posição e trajetos para decidir se já há base para propor um aviso ou se o caso pede verificação.
- **Revisar e publicar.** Registrar a decisão humana e exibir o aviso aprovado na consulta do ponto ou da conexão.
- **Comparar alternativas.** Verificar se outro trajeto atende ao destino e simular o efeito de esperar antes de liberar uma saída.
- **Acompanhar o aviso.** Consultar a frota da linha e registrar quem retirou o aviso, quando e por quê.

## Arquitetura

O engine identifica ocorrências a partir das passagens observadas. A API coordena a investigação e registra no PostgreSQL as evidências, a versão revisada e a identidade de quem decidiu. A web oferece a fila da central e a consulta pública do passageiro. Na consulta à frota ao vivo, a API compartilha o cache da SMTR entre instâncias e informa o horário e a cobertura da leitura.

## Estrutura do projeto

| Diretório | Responsabilidade |
| --- | --- |
| `packages/engine/` | Previsão de chegadas, detecção de intervalos e simulação de conexões. |
| `packages/server/` | API, investigação, acesso e persistência. |
| `packages/web/` | Interface da central e páginas públicas dos pontos. |
| `infra/` | Serviços de desenvolvimento local. |

O [dicionário de dados](packages/server/storage/dictionary.yaml) descreve as tabelas e colunas em português.

## Quickstart

Com Python, Node.js, Docker e just instalados, execute na raiz:

```sh
just setup
just db up
just db migrate
just db demo-user
just dev
```

Em um `.env` existente, habilite `DEMO_LOGIN_ENABLED=true` antes de provisionar a conta. Em outro terminal, inicie a web:

```sh
cd packages/web
npm ci
npm run dev
```

Abra a URL indicada pelo Vite e entre em `/login`. A API usa o Postgres local. Para hospedar, configure a conexão do ambiente em `DATABASE_URL`, a origem da web em `WEB_ORIGINS` e a origem da API em `VITE_API_URL`. Contas em bancos remotos exigem uma senha própria no provisionamento. Use `VITE_USE_MOCK=false` para persistir as decisões.

## Como usar

1. Abra o caso da **371 no Malafaia** e compare o tempo sem passagem com o intervalo habitual naquele ponto e sentido.
2. Revise e publique o aviso. Em outra janela, abra `/ponto/3053O00008C0` para conferir o texto que o passageiro recebe. A revisão registra a versão, o horário e a conta `demo:demo`.
3. No caso **898 → 809 em Santa Cruz**, compare esperar a conexão com seguir pela 898 até Antônio Gomide. A quantidade de passageiros que faria a troca é uma hipótese da simulação.
4. Em **Mapa → Frota ao vivo**, consulte a linha e confira o horário da última posição GPS.

## Dados e avaliação

O replay usa GPS da frota, trajetos e pontos em GTFS e passagens históricas da SMTR. Cada previsão considera os registros disponíveis até o instante simulado. A avaliação compara o horário previsto com a passagem reconstruída a partir do GPS. Para baixar a base, execute `just data`. [Dados e regras do Builders Day](https://github.com/jucmaluco/builders-day-rio/tree/main/mobilidade)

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
- **Python, FastAPI, Pydantic, React, Vite e TypeScript** como ferramentas de desenvolvimento. **Vercel e Neon** como infraestrutura de hospedagem.
- **IA no desenvolvimento:** apoio à análise da base, aos testes exploratórios, ao desenho do fluxo e à documentação. No produto, o agente atua na investigação e a equipe revisa a decisão de publicação.
