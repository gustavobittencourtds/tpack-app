# Publicar na Vercel

O sistema roda na Vercel, na região de São Paulo (`gru1`), perto do banco do Neon (`sa-east-1`).

**Antes de tudo:** o plano gratuito da Vercel só permite uso não comercial. Se o sistema for cobrado, use um plano pago.

## Variáveis de ambiente

Configure em Settings > Environment Variables, **somente para Production**. Sem elas, implantações de preview falham no build em vez de usar o banco de produção.

| Variável                 | Valor                                                           |
| ------------------------ | --------------------------------------------------------------- |
| `DATABASE_URL`           | URL do Neon **com pool** (`-pooler`), com `sslmode=verify-full` |
| `DIRECT_URL`             | URL do Neon direta, usada só por migrations                     |
| `BETTER_AUTH_SECRET`     | Um valor novo, gerado com `openssl rand -base64 32`             |
| `INVITATION_LINK_SECRET` | Outro valor novo, gerado do mesmo jeito                         |
| `APP_URL`                | O endereço público, como `https://tpack.vercel.app`             |
| `EMAIL_TRANSPORT`        | `smtp`                                                          |
| `EMAIL_USER`             | A conta do Gmail que envia os e-mails                           |
| `EMAIL_PASS`             | A senha de app dessa conta                                      |
| `CRON_SECRET`            | Um terceiro valor novo. Protege a tarefa diária dos lembretes   |

Use segredos de produção diferentes dos locais. Trocar `INVITATION_LINK_SECRET` depois invalida todos os links já enviados aos professores, e trocar `BETTER_AUTH_SECRET` encerra todas as sessões.

## Tarefa diária

O `vercel.json` agenda `/api/cron/lembretes` para as 12h UTC (9h em Brasília), que envia os lembretes automáticos das rodadas. A Vercel manda o `CRON_SECRET` no cabeçalho, e sem essa variável o build de produção falha.

No plano gratuito, cada tarefa roda no máximo uma vez por dia, em algum momento da hora marcada. As execuções aparecem em Settings > Cron Jobs, no painel do projeto.

## Banco de dados

O build não aplica migrations, para uma implantação nunca alterar o banco sozinha. Antes de publicar uma versão com migration nova, aplique-a a partir da sua máquina, com o `.env.local` apontando para o Neon:

```bash
npm run db:deploy
```

## Publicar

```bash
npm i -g vercel
```

```bash
vercel login
```

O projeto é o `tpack-v2`, da equipe TPACK, em https://tpack-v2.vercel.app. Numa máquina nova, ligue a pasta a ele uma vez:

```bash
vercel link --yes --project tpack-v2
```

```bash
vercel deploy --prod
```

O arquivo `.vercelignore` impede o envio do `.env`, do `.env.local` e de outros arquivos locais. O `vercel.json` fixa o framework Next.js e a região, e o `engines` do `package.json` fixa o Node 22, a versão dos testes.

## Depois de publicar

1. Confira que `APP_URL` é o mesmo endereço que abre o sistema. Os links dos e-mails usam esse valor.
2. Entre como administrador e confira a área de administração.
3. Envie uma rodada de teste para um e-mail seu e responda pelo celular.
