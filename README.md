# Central de Mobilidade Urca

<a href="https://youtu.be/XsXgk00W4B8"><img src="video/apresentacao-60s/poster.jpg" alt="Assista ao vídeo de apresentação da Urca no YouTube" width="100%"></a>

**▶ [Assista ao vídeo de apresentação da Urca no YouTube](https://youtu.be/XsXgk00W4B8)** (1min22s, PT-BR). Como foi feito e como regerar: [video/apresentacao-60s](video/apresentacao-60s/README.md).

Um ponto no mapa mostra onde o ônibus estava. Para quem espera na parada, a informação que muda a viagem é **quando vale continuar esperando e o que fazer se a conexão ficar em risco**. Para a equipe da central, publicar essa informação exige juntar posição, sentido, histórico de passagens e qualidade do sinal. Uma lacuna no GPS, por exemplo, pode esconder um ônibus que já está chegando.

A **Central de Mobilidade** reúne essas evidências em um fluxo de trabalho. O motor estima chegadas e sinaliza ocorrências. Um agente consulta os dados que faltam para sustentar uma recomendação. A equipe revisa a proposta e o aviso aprovado aparece na consulta do ponto ou da conexão afetada.

**Demonstração local** · Usuário `demo` · Senha `demo`. A equipe entra em `/login`. O passageiro abre a página do ponto sem conta.

## Índice

- [Funcionalidades](#funcionalidades)
- [Arquitetura](#arquitetura)
- [Quickstart](#quickstart)
- [Configuração](#configuração)
- [Como usar](#como-usar)
- [Fluxo de execução](#fluxo-de-execução)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Dados e avaliação](#dados-e-avaliação)

## Funcionalidades

- **Prever chegadas.** Estimar a próxima passagem e mostrar quando o GPS foi atualizado.
- **Detectar ocorrências.** Sinalizar um intervalo fora do habitual ou uma conexão em risco, com ponto, sentido e horário.
- **Investigar evidências.** Consultar passagens, posição e trajetos para decidir se já há base para propor um aviso ou se o caso pede verificação.
- **Revisar e publicar.** Registrar a decisão humana e exibir o aviso aprovado na consulta do ponto ou da conexão.
- **Comparar alternativas.** Verificar se outro trajeto atende ao destino e simular o efeito de esperar antes de liberar uma saída.
- **Acompanhar o aviso.** Consultar a frota da linha e registrar quem retirou o aviso, quando e por quê.

## Arquitetura

O engine identifica ocorrências a partir das passagens observadas. A API coordena a investigação e registra no PostgreSQL as evidências, a versão revisada e a identidade de quem decidiu. A web oferece a fila da central e a consulta pública do passageiro. Na consulta à frota ao vivo, a API compartilha o cache da SMTR entre instâncias e informa o horário e a cobertura da leitura. A web é instalável como PWA, com leitor de QR e ponto mais próximo pelo GPS do celular (exigem HTTPS).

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

Abra a URL indicada pelo Vite e entre em `/login`. A API usa o Postgres local.

## Configuração

Para hospedar, configure a conexão do ambiente em `DATABASE_URL`, a origem da web em `WEB_ORIGINS` e a origem da API em `VITE_API_URL`. Contas em bancos remotos exigem uma senha própria no provisionamento. Use `VITE_USE_MOCK=false` para persistir as decisões.

## Como usar

1. Entre em `/login` e abra `/caso/371-malafaia`. Com a ocorrência pendente, a investigação começa ao abrir o caso. Compare o intervalo observado com o habitual.
2. Quando aparecer uma proposta, abra o cartão **Rascunho**, confira o texto e clique em **Aprovar e publicar**. Em outra janela, abra `/ponto/3053O00008C0`. O passageiro vê o aviso sem login. A decisão fica registrada no banco com horário, versão e conta.
3. Abra `/caso/898-809-santa-cruz`. Compare continuar na 898 com esperar a 809 e use os botões **Segurar 1, 3 ou 5 min** para simular a espera. A quantidade de pessoas que faria a baldeação é desconhecida.
4. Em `/mapa/frota`, consulte uma linha. A tela mostra a última posição GPS quando há leitura e informa se a cobertura é parcial ou a fonte está indisponível.

## Fluxo de execução

O replay fornece a ocorrência e as evidências disponíveis naquele instante. A central abre o caso, o agente prepara uma proposta e uma pessoa decide se o aviso pode ser publicado. Após a aprovação, a página pública do ponto consulta a API a cada cinco segundos. A busca da frota ao vivo usa uma fonte separada do replay.

## Estrutura do projeto

| Diretório | Responsabilidade |
| --- | --- |
| `packages/engine/` | Previsão de chegadas, detecção de intervalos e simulação de conexões. |
| `packages/server/` | API, investigação, acesso e persistência. |
| `packages/web/` | Interface da central e páginas públicas dos pontos. |
| `infra/` | Serviços de desenvolvimento local. |

O [dicionário de dados](packages/server/storage/dictionary.yaml) descreve as tabelas e colunas em português.

## Dados e avaliação

O replay usa GPS da frota, trajetos e pontos em GTFS e passagens históricas da SMTR. Cada previsão considera os registros disponíveis até o instante simulado. A avaliação compara o horário previsto com a passagem reconstruída a partir do GPS. Para baixar a base, execute `just data`. [Dados e regras do Builders Day](https://github.com/jucmaluco/builders-day-rio/tree/main/mobilidade)
