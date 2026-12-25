# TPACK

Sistema para aplicar o questionário TPACK.xs e analisar os resultados em um único ambiente. Vem do TCC "Um Sistema de Avaliação e Gestão das Competências Docentes com Base no Modelo TPACK" (IFRS Campus Porto Alegre).

O que o sistema precisa fazer está em [docs/v2-especificacao.md](docs/v2-especificacao.md). As fórmulas e os limites estatísticos dessa especificação vêm do trabalho aprovado e não devem mudar sem uma decisão explícita.

## Como rodar

Requer Node.js 22, a partir da 22.12. É a versão dos testes e da Vercel. Não é preciso instalar Postgres nem Docker.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Preencha `BETTER_AUTH_SECRET` e `INVITATION_LINK_SECRET` em `.env.local`, com valores diferentes. Depois, deixe o banco local rodando em um terminal:

```bash
npm run db:local
```

Em outro terminal, aplique as migrations e o instrumento TPACK.xs e suba a aplicação:

```bash
npm run db:deploy
```

```bash
npm run dev
```

Com `EMAIL_TRANSPORT="console"`, os e-mails aparecem no terminal em vez de serem enviados. Para testar com banco e e-mails reais, siga [docs/configurar-neon-e-gmail.md](docs/configurar-neon-e-gmail.md). Para publicar, siga [docs/publicar-na-vercel.md](docs/publicar-na-vercel.md).

## Administrador da plataforma

O administrador aprova as escolas. Promova a sua conta com o comando abaixo, usando o banco configurado em `.env.local`:

```bash
npm run admin:promote -- pessoa@example.com "Nome da pessoa"
```

Se a conta ainda não existir, ela é criada sem senha. Defina a senha em "Esqueci a senha", na tela de login. Os administradores recebem um e-mail a cada nova solicitação confirmada pelo gestor.

## Comandos

| Comando              | O que faz                                          |
| -------------------- | -------------------------------------------------- |
| `npm run lint`       | ESLint, incluindo as regras de arquitetura         |
| `npm run typecheck`  | Checagem de tipos                                  |
| `npm test`           | Testes unitários e de integração, em Postgres real |
| `npm run test:e2e`   | Testes de navegador em Chrome, WebKit e celular    |
| `npm run db:migrate` | Cria uma migration a partir de mudanças no schema  |

Os testes de navegador precisam dos navegadores do Playwright:

```bash
npx playwright install chromium webkit
```

## Arquitetura

É um único app Next.js, dividido por funcionalidade:

```text
prisma/        schema e migrations
src/app/       só rotas e telas
src/modules/   regras de negócio, por funcionalidade
src/components/ componentes visuais compartilhados
src/lib/       banco, autenticação e ambiente
tests/         utilitários de teste e testes de navegador
```

A dependência tem uma só direção: tela, action, service e banco. O ESLint impede que telas acessem o banco e que módulos dependam de rotas.

As rotas e as server actions, com quem pode chamar cada uma, estão em [docs/rotas-e-acoes.md](docs/rotas-e-acoes.md).

Regras que valem para todo o código:

- **Acesso:** toda página e action do gestor chama `requireManager()`. O layout não basta, porque não é executado de novo em navegações internas.
- **Isolamento:** services de gestor recebem o `schoolId` devolvido por `requireManager()`, nunca um valor vindo do navegador.
- **Idioma:** o código é em inglês, e a interface e as URLs são em português.
- **Testes:** cada arquivo de teste fica ao lado do código. Testes que usam banco terminam em `.integration.test.ts`.

## Versões fixadas

- **Prisma 7:** a versão 8 ainda é candidata a lançamento, e o Better Auth aceita até a 7.
- **TypeScript 6:** o `typescript-eslint` ainda não aceita a versão 7.
- **ESLint 9:** os plugins do `eslint-config-next` foram testados com ela.
