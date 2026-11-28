# Avaliação das previsões

Na revisão `eaf9d5f`, o previsor acertou 2.946 de 4.193 pedidos avaliáveis (70,3%) nos cinco exemplos públicos, com erro mediano de 1min07s. O algoritmo de referência acertou 1.688 (40,3%). Um acerto corresponde a erro absoluto de até dois minutos. O treino excluiu o dia avaliado.

Para reproduzir, disponibilize o pacote do desafio no diretório indicado no README, rode `just demo-setup` e execute `python -m tools.forecasts --examples` na venv. Para cada linha, use `avaliar_previsao.py` do pacote oficial com `--previsoes`, `--chegadas` e `--pedidos` correspondentes. Divida a soma dos acertos pela soma dos pedidos com chegada conhecida.
