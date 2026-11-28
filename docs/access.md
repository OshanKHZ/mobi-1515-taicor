# Acesso da central

A API aceita o contrato JWT do Better Auth com assinatura EdDSA. A web mantém a sessão e envia o JWT individual pelo cabeçalho `Authorization: Bearer <token>`. O identificador `sub` vincula a conta aos papéis no PostgreSQL. Os avisos públicos do passageiro continuam disponíveis sem login.

## Ativação por ambiente

1. Aplique as migrations com `python packages/server/storage/init_db.py --migrate-only`. Esse comando preserva os dados e deixa a seed de demonstração de fora.
2. Na camada de servidor da web, configure Better Auth, o plugin de username e o plugin JWT. Crie as contas de demonstração e vincule seus identificadores aos papéis de cada ambiente.
3. Conceda um papel usando o identificador real da conta. Por exemplo, execute `INSERT INTO access.subject_roles (subject, role) VALUES ('<sub>', 'analyst') ON CONFLICT DO NOTHING`.
4. Confirme que a API consegue consultar o JWKS do emissor, inclusive em previews protegidos. Configure juntos `AUTH_ISSUER`, `AUTH_AUDIENCE` e `AUTH_JWKS_URL` na API. Use um único emissor confiável por ambiente.
5. Verifique com duas contas: ambas conseguem ler e investigar; somente o papel `reviewer` consegue revisar. A decisão registra o identificador em `reviewed_by`. Um JWT inválido retorna 401 e uma identidade sem permissão retorna 403.

Durante a transição, o cliente existente pode usar `REVIEW_TOKEN` somente enquanto as três configurações de identidade estão vazias. A primeira configuração de identidade desativa esse acesso compartilhado. Remova o segredo legado ao concluir a integração. O login, as sessões e as tabelas do Better Auth pertencem à próxima entrega da web.
