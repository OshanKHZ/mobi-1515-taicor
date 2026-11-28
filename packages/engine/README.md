# engine

Preparação dos dados, previsão, detecção, simulação e CSVs da banca. Python 3.11+.

```sh
python3 -m venv .venv && .venv/bin/pip install -r packages/engine/requirements.txt   # na raiz
.venv/bin/python scripts/fetch_data.py
.venv/bin/python -m pytest packages/engine
```

Os dados vêm de `.references/builders-day-rio/mobilidade` (ver [docs/data-inventory.md](../../docs/data-inventory.md)).
O parser oficial `scripts/chegadas_observadas.py` é reusado via `engine.data.reference()` para que as passagens batam com as dos jurados.

## Previsão de chegada e CSVs da banca

```sh
cd packages/engine
../../.venv/bin/python -m engine.predict --caso adicional   # out/previsoes-caso-adicional.csv
../../.venv/bin/python -m engine.predict --caso principal   # out/previsoes-caso-principal.csv
../../.venv/bin/python -m engine.predict --caso exemplo     # nota nos 5 exemplos com gabarito
```

`out/` fica fora do git; os arquivos seguem o cabeçalho de `referencias/modelo-previsoes.csv` (checado ao gravar) e mantêm a ordem dos pedidos.

**Método.** Para cada traçado (`shape_id`), a mediana do tempo entre pontos consecutivos nas chegadas observadas do histórico vira um perfil de tempo acumulado. No pedido, a última corrida do veículo no mesmo traçado com GPS disponível em `feita_em` (regra causal de `engine.replay`) é projetada no traçado; a previsão é o instante do último registro mais o tempo do perfil entre essa posição e o ponto. Trechos com menos de 3 amostras usam a velocidade mediana da rede. Se o ponto não está à frente no traçado atual, cai para distância em linha reta × 1,3.

**Resultados (acerto em até 2 min).**

| Conjunto | Linha de base oficial | Este método |
| --- | --- | --- |
| 5 exemplos, 4.193 pedidos com resposta (perfil só de 07/11 e 14/11) | 40,3% | **78,1%** |
| Caso principal | 41,4% | gabarito com a banca |
| Caso adicional (371) | 29,0% | gabarito com a banca |

O ajuste pelo ritmo recente do veículo (observado ÷ perfil, 5 min) foi testado e caiu para 76,4%, então ficou fora.

**Limitações.** Não modela tempo parado em terminal nem troca de viagem: veículo no fim do traçado cai no fallback. O perfil ignora hora do dia (o histórico cobre só a mesma janela de sábado). Os exemplos são de 21/11, por isso o perfil da avaliação exclui esse dia; os CSVs oficiais usam os três sábados.

## Detector de intervalo (371 Malafaia)

```sh
../../.venv/bin/python -m engine.detect_headway   # cases/caso-371-malafaia.json
```

Reconstrói as passagens no ponto com o GPS disponível no replay (10h56), compara o tempo desde a última passagem com a mediana dos intervalos e sinaliza quando passa de 2×. Resultado: **725 s** sem passagem contra mediana de **296 s** (7 passagens). `signal_quality` olha o veículo mais próximo antes do ponto: `ok` (fix com até 2 min), `possible_gps_gap` (fix antigo: o ônibus pode estar mais perto) ou `no_vehicle_upstream`. O JSON em `cases/` é pequeno, versionado e servido pela API.

## Conexão em risco (898 → 809, Santa Cruz)

```sh
../../.venv/bin/python -m engine.connection   # cases/caso-898-809-santa-cruz.json
```

Nas passagens de 21/11, procura a primeira chegada da 898 na Estação Santa Cruz :: Norte que perdeu a 809 por até 5 min e ficaria 10+ min esperando a próxima. Resultado: 898 chegou **85 s** depois da 809; próxima 809 em **1.096 s** (18min16s). O GTFS confirma que o traçado da 898 passa por Antônio Gomide depois do ponto, então a alternativa é continuar na 898 (chega 11h16, contra 11h35 esperando a próxima 809).

`wait_vs_transfer(case, minutos)` segura a 809 no ponto: com 3 min a baldeação funciona e cada pessoa que troca ganha **1.001 s** (16min41s); o custo é 3 min para quem já está na 809, então uma baldeação compensa até **5,6** passageiros a bordo. A saída da 809 é referência explícita da simulação (o GTFS só traz frequência: 3.600 s nesse horário de sábado, bem acima dos ~19 min observados). Quantas pessoas trocariam de ônibus é desconhecido.

## Casos materializados para a API

`just cases` recalcula `cases/caso-371-malafaia.json`, `cases/caso-898-809-santa-cruz.json` e `cases/arrivals-3053O00008C0.json` (próximas 371 no Malafaia às 10h56, só ônibus antes do ponto). A API lê esses arquivos; `engine/simulate.py` não tem dependências para a API importar sem numpy.
