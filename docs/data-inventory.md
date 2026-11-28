# Inventário dos dados

Fonte: [builders-day-rio/mobilidade](https://github.com/jucmaluco/builders-day-rio/tree/main/mobilidade) (SMTR, Prefeitura do Rio). Baixe com:

```sh
.venv/bin/python scripts/fetch_data.py   # ou: just data
```

O script faz um clone esparso em `.references/builders-day-rio/mobilidade` (gitignored, ~100 MB) e confere os arquivos abaixo. O engine lê desse caminho; `MOBILIDADE_DATA` sobrescreve.

## Quem usa o quê

| Arquivo | 371 Malafaia | 898 → 809 | CSVs da banca |
| --- | --- | --- | --- |
| `caso-adicional/gps.jsonl.gz` (linha 371, sábado A, 10h–11h10) | GPS do replay às 10h56 | | `previsoes-caso-adicional.csv` |
| `caso-adicional/pedidos-de-previsao.csv` (226 pedidos) | | | `previsoes-caso-adicional.csv` |
| `caso-principal/gps-sabado-{a,b}.jsonl.xz` | | | `previsoes-caso-principal.csv` |
| `caso-principal/pedidos-de-previsao.csv` (42.480 pedidos) | | | `previsoes-caso-principal.csv` |
| `historico/chegadas-observadas-2026-11-21.csv.gz` | | passagens 898 e 809 em Santa Cruz — Norte e Antônio Gomide | tempos por trecho |
| `historico/chegadas-observadas-2026-11-{07,14}.csv.gz` | | | tempos por trecho |
| `referencias/gtfs_schedule.zip` | pontos e traçado `n2a4` | confirma que a 898 atende Antônio Gomide | pontos e traçados |
| `referencias/modelo-previsoes.csv` | | | schema de saída |
| `scripts/chegadas_observadas.py` | reconstrução das passagens (reusado pelo engine) | | posições dos veículos |
| `scripts/baseline_previsao.py`, `scripts/avaliar_previsao.py` | | | baseline e nota nos `exemplos/` |
| `exemplos/linha-*/` (GPS, pedidos e gabarito) | | | validação local da previsão |

## Identificadores dos casos

- **371 Malafaia:** ponto `3053O00008C0`, traçado `n2a4` (sentido Praça da República), replay `2026-01-03T10:56-03:00`.
- **898 → 809:** Estação Santa Cruz :: Norte `5149O00193C9`; Antônio Gomide `5149O00083C0`. 898 no traçado `f4a56dcd-…` (Campo Grande), 809 no traçado `O0809AAA0AVDU01` (Sagrado Coração). Janela em 2026-11-21 (UTC): 809 às 14:06:02, 898 às 14:07:27, próxima 809 às 14:25:43.

## Regra de causalidade

Um registro de GPS está disponível em T se `datetime < T` **e** `minuto_utc < T` (minuto em que o servidor recebeu). Ver `packages/engine/engine/replay.py`.
