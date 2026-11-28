# Integração da web e publicação da API

A API FastAPI usa a raiz do repositório na Vercel. O workflow de entrega valida PRs e publica pushes em `staging` (preview) e `master` (produção). O deploy automático da integração Git está desativado em `vercel.json`.

## Configuração por ambiente

No GitHub, configure as variables `VERCEL_PROJECT_ID`, `VERCEL_ORG_ID` e os secrets `VERCEL_TOKEN`, `MIGRATION_DATABASE_URL` nos environments `preview` e `production`. A URL de migration é a conexão direta ao Neon. Para deploys protegidos, configure também `VERCEL_AUTOMATION_BYPASS_SECRET`.

Na Vercel, configure `DATABASE_URL` com a conexão pooled ao mesmo banco, `GROQ_API_KEY` para investigação, e `AUTH_ISSUER`, `AUTH_AUDIENCE`, `AUTH_JWKS_URL` para o JWT EdDSA emitido pelo serviço de login. Se o navegador acessar uma origem de API diferente da web, informe as origens exatas em `WEB_ORIGINS`, separadas por vírgula. Com proxy de mesma origem, deixe vazio.

O deploy aplica as migrations e verifica `/api/health`. Para carregar a ocorrência de demonstração em um banco de preview dedicado, rode `just db prepare-preview` e informe a conexão direta desse banco.

## Contrato para a central

Depois do login, a web envia `Authorization: Bearer <JWT>`. Para conceder um papel, um administrador vincula o identificador real da conta ao papel, por exemplo:

```sql
INSERT INTO access.subject_roles (subject, role)
VALUES ('<sub da conta de demonstração>', 'analyst')
ON CONFLICT DO NOTHING;
```

Use `reviewer` para a conta que poderá decidir. Uma identidade sem papel recebe 403 nas operações da central.

| Operação | Como consumir |
| --- | --- |
| Listar | `GET /api/alerts`. O horário da observação está em `observed_time`. |
| Investigar | `POST /api/alerts/{id}/investigate`. Leia uma resposta JSON final. Exiba `steps` e use `decision` para mostrar a proposta (`propose`) ou a pendência (`verify`). |
| Revisar | `POST /api/alerts/{id}/review` recebe `decision` (`approved` ou `rejected`) e o `proposal_version` exibido. Envie `message` para editar a aprovação. Em 409, recarregue antes de decidir. |
| Auditar | `GET /api/alerts/{id}/history` retorna os eventos da ocorrência. |
| Consultar o ponto | `GET /api/stops/{stop_id}/notices` retorna os avisos aprovados, com `observed_time`, sem autenticação. |

A investigação responde em JSON. Mapa e replay permanecem no modo de demonstração do cliente.
