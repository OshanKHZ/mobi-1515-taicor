# Vídeo de apresentação — Urca (Central de Mobilidade)

PT-BR, 16:9, 1920×1080, 30 fps. Pipeline híbrido:

- **Remotion** (`remotion/`): as 5 cenas com microanimações, sobre capturas reais do `packages/web` (modo demonstração). Render mudo.
- **Showtime**: alinhamento da voz ao roteiro, cues, trilha composta, SFX, ducking, mix/master e QA.

Cola entre os dois: **Remotion renderiza mudo; o Showtime faz o áudio** e o `build.sh` junta (stream copy do vídeo + AAC). Nenhum tempo é digitado à mão: tudo sai das palavras do VO.

```
script.txt                  roteiro canônico (marcadores = cenas, não falados)
voice/narration.md          o mesmo roteiro no formato do showtime
voice/scratch/              take de rascunho (showtime, pf_dora) — só para timing até o WAV real
voice/take/                 take do Voice Studio masterizado + vo.words.json (gerado pelo build)
remotion/public/events.json revelações e SFX: cada evento = palavra-chave dentro da cena
remotion/public/cues.json   gerado: janelas das cenas + tempo de cada palavra (relógio do filme)
remotion/public/shots/      capturas reais (capture/capture.mjs)
audio/mix.json              gerado: voz −16 LUFS, bed −20 com duck, SFX com align: hit
tools/cues.py, tools/mix.py geradores
build.sh                    pipeline inteiro
showtime-out/<job>/         renders finais + relatórios de QA (fora do git)
```

## Marca e design

- Logo: `remotion/public/brand/urca-*.svg`, copiados de `packages/web/src/assets/` do PR #32 (`feat/web-qrcodes`). `src/logoPaths.ts` separa ondas e letras; `src/Logo.tsx` monta a logo (ondas em wipe, letras sobem uma a uma).
- Tokens do `packages/web/src/index.css` do PR #32: azul `#0e7aff`, navy `#0B1B33`, títulos em Plus Jakarta Sans (OFL, `remotion/public/fonts/plus-jakarta-sans/`), corpo em Inter.
- Telas: capturadas do front do PR #32 rodando local em modo demonstração. O mapa 3D da página do ponto não aparece sem `VITE_MAPBOX_TOKEN`; o vídeo usa o aviso, a fila "Próximos ônibus" e o "Pergunte à Urca".
- Transições (tabela `SCENES` em `src/Film.tsx`, espelhada em `ENTER` de `tools/mix.py`): wipe azul em marca e caso 1 (com whoosh), zoom em plataforma e fechamento, push em caso 2 (swoosh). End card em azul cheio com a logo branca e a linha do evento (Builders Day Rio · 28/11/2026 · Trilha Prefeitura do Rio).

Recapturar as telas do PR:

```bash
git fetch origin pull/32/head:pr-32 && git worktree add /tmp/pr32 pr-32
(cd /tmp/pr32/packages/web && npm ci && npx vite --port 5174)   # outro terminal
(cd capture && PW_CHANNEL=chrome node capture.mjs http://localhost:5174)
```

## Regerar

Com o WAV do Voice Studio salvo em `voice/take.wav` (o texto falado precisa bater com `script.txt`):

```bash
./build.sh voice/take.wav
```

Faz: `showtime voice master` → `showtime voice align -f script.txt --lang pt` → `tools/cues.py` → `tools/mix.py` → `showtime audio mix` → `remotion render` (mudo) → mux → `showtime qa`. Se o take divergir do roteiro, `cues.py` para com `word count X != script Y` — reexporte o take em vez de editar o roteiro.

Outros comandos:

```bash
./build.sh --scratch                         # mesmo pipeline com o take de rascunho
node capture/capture.mjs                     # recapturar telas (precisa do web em :5173; PW_CHANNEL=chrome usa o Chrome instalado)
(cd remotion && npm run studio)              # ajustar cenas no Remotion Studio
```

Cenas cortam no meio da pausa entre blocos do VO (dip de 6 frames + push leve); nunca no meio da frase.

## Storyboard medido (take do Voice Studio, filme 81,86 s)

| Cena | Janela | On-screen | Revela em (palavra) | SFX |
|---|---|---|---|---|
| abertura | 0,00–10,91 | texto cinético palavra a palavra: "Onde o ônibus estava?" riscado → "Vale continuar esperando?" + chip "Conexão em risco"; parada/relógio sobre ruas | onde…estava, saber, vale, continuar, esperando, conexão | — |
| marca | 10,91–20,92 | fundo navy; logo Urca se monta em "Urca" (swell); "nome de um bairro do Rio"; chips segurança · clareza · cuidado · orientação | urca, rio, segurança, clareza, cuidado, orientação | whoosh (wipe azul), swell, tick ×4 |
| plataforma | 20,92–36,31 | hub: GPS · Histórico · Qualidade do sinal → tile azul da Urca ("motor + agentes") → Prever, Detectar, Investigar, Decidir → "Avisar · aviso no ponto" | gps, histórico, sinal, estima, aponta, investiga, revisa, aviso | swoosh (zoom), tick ×4, notification |
| caso1 | 36,31–54,73 | tela real do caso 371 (investigando → rascunho → publicado); 12min05s vs mediana 4min56s; zoom no "Aprovar e publicar"; celular com o aviso no ponto Malafaia | malafaia, doze, mediana, investiga, aprova, espera | swoosh, paper-swipe, click, paper-swipe |
| caso2 | 54,73–69,66 | 898 em Estação Santa Cruz — Norte; 809 perdida por 85 s; esperar (11h35) vs continuar na 898 até Antônio Gomide (11h16); 18min41s | santa, risco, simulação, continuar, gomide, economizar | swoosh, success |
| fechamento | 69,66–81,86 | Prever · Detectar · Investigar · Decidir · Avisar → disco azul cobre a tela, logo branca se monta, "Informação que muda a viagem." / "No ponto certo, na hora certa." + linha do Builders Day | prever…avisar, urca, informação, ponto | swoosh (zoom), tick ×5, logo-sting |

Take: `voice/take.wav` (Voice Studio, 79,8 s; fora do git — peça o WAV ao time para regerar). Alinhado ao `script.txt` (sem os marcadores) com `showtime voice align --lang pt`; conferido contra a transcrição local, diferença ≤0,25 s nas palavras-chave. Roteiro anterior em `voice/script-v1.txt`.

## Fontes dos números

- 371 Malafaia: `packages/web/src/data/demo.json` (`gap_seconds` 725 = 12min05s, `median_seconds` 296 = 4min56s, replay 10h56).
- 898→809: `packages/engine/cases/caso-898-809-santa-cruz.json`. A alternativa "continuar na 898 até Antônio Gomide" chega 11h16min31s contra 11h35min12s esperando a próxima 809: **18min41s** (`alternative.saves_seconds` 1121). Os **16min41s** (1001 s) são outra coisa: o ganho por baldeação se a 809 for **segurada 3 min** (`simulation.gain_seconds_per_transfer`). A narração ("mais de dezesseis minutos") vale para os dois; a tela mostra 18min41s, o valor da alternativa que a voz descreve.
- Telas: capturas do `packages/web` em modo demonstração (selo "Dados de demonstração" visível).

Fonte: Inter (OFL, `remotion/public/fonts/inter-LICENSE`). Trilha e SFX: gerados localmente pelo showtime (sem atribuição).
