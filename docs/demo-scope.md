# Escopo da demo e Definition of Done

Contrato de "pronto" para a banca do Builders Day. Qualquer PR fora desta lista precisa de justificativa na descrição.

## Roteiro obrigatório (replay, horário simulado visível)

1. **Central** → ocorrência **371 no Malafaia** (sentido Praça da República, replay 10h56) → **Investigar** → revisar sugestão → **aprovar aviso**.
2. **Consulta do passageiro** → mesmo ponto (`3053O00008C0`) e sentido → aviso publicado aparece.
3. **Santa Cruz** → conexão **898 → 809** (Estação Santa Cruz — Norte) → alternativa **continuar na 898 até Antônio Gomide**.

## Entra no MVP

| Item | Pacote | Issue |
| --- | --- | --- |
| Dados oficiais baixados por script, sem dataset no git | `scripts`, `packages/engine` | #3 |
| Relógio de replay com regra causal do GPS (`datetime` e `minuto_utc` anteriores a T) | `packages/engine` | #4 |
| `previsoes-caso-principal.csv` e `previsoes-caso-adicional.csv` no formato de `modelo-previsoes.csv` | `packages/engine` | #5 |
| Detector de intervalo anômalo (371 Malafaia) | `packages/engine` | #6 |
| Detector + simulação de conexão (898 → 809) | `packages/engine` | #7 |
| API de ocorrências, evidências, simulação e chegadas | `packages/server` | #8 |
| Revisões, avisos e trilha de evidências no Postgres (Neon) | `packages/server` | #9 |
| Agente com tools para investigar | `packages/server` | #10 |
| Central e Consulta do passageiro | `packages/web` | #11, #12 |
| Deploy Vercel + Neon e ensaio | infra | #13 |

## Fica de fora

- GPS ao vivo. Tudo roda sobre casos materializados e replay offline.
- Autenticação forte. A revisão usa o `REVIEW_TOKEN` local.
- Mapa como feature principal. Se aparecer, é apoio à evidência.
- Agente sem tools (só chat). O agente precisa consultar dados via ferramentas e registrar a trilha.
- Contagem de pessoas afetadas como dado medido. A base registra passagens de veículos; pessoas são estimativa.
- Outras linhas e ocorrências além dos dois casos da demo.

## Definition of Done

- Os três passos do roteiro rodam no deploy público, de ponta a ponta, em navegadores diferentes.
- Os dois CSVs são gerados por comando reproduzível e validados com `scripts/avaliar_previsao.py` nos exemplos.
- Nenhuma previsão ou evidência usa GPS posterior ao horário simulado (teste automatizado).
- README com quickstart, time e link do deploy.
- Nenhum segredo, `.env` ou dataset grande no git.

## Checklist de ensaio

Tempo alvo: **5 minutos** de demo + 2 de folga.

| Passo | Quem clica | Tempo | Confere |
| --- | --- | --- | --- |
| Abrir a Central com o horário simulado 10h56 | Apresentador | 0:20 | Horário de replay visível |
| Abrir 371 Malafaia e clicar em Investigar | Apresentador | 1:00 | Gap 12min05s vs mediana 4min56s; trilha de tools consultadas |
| Aprovar o aviso | Apresentador | 0:30 | Decisão registrada |
| Abrir a Consulta em outro navegador, ponto Malafaia | Co-apresentador | 0:40 | Aviso publicado aparece |
| Abrir conexão 898 → 809 em Santa Cruz | Co-apresentador | 1:00 | Gap ~18min, alternativa 898 até Antônio Gomide |
| Mostrar simulação esperar vs sair | Co-apresentador | 0:40 | Ganho ~16min41s, pessoas = estimativa |
| Mostrar CSVs e nota nos exemplos | Apresentador | 0:30 | Arquivos gerados pelo comando |

Antes de cada ensaio: `just db reset` para recomeçar as decisões. Ter um plano B com o vídeo/screenshot do roteiro caso a rede caia.
