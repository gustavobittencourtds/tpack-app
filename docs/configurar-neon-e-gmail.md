# Configurar o Neon e o Gmail

Este guia prepara o primeiro teste do sistema com banco e e-mails reais, na sua própria máquina. As telas e os nomes nos serviços podem mudar com o tempo.

**Nunca envie senhas ou URLs de conexão por chat e nunca as coloque em arquivos que vão para o Git.** Elas ficam só no `.env.local`, que o Git ignora.

## 1. Criar o banco no Neon

1. Crie uma conta em [neon.tech](https://neon.tech) e um novo projeto.
2. Escolha a região mais próxima do Brasil disponível.
3. Na tela de conexão do projeto, copie as duas URLs:
   - a **com pool** (o endereço tem `-pooler`);
   - a **direta** (sem `-pooler`).

## 2. Criar a senha de app do Gmail

1. Na conta Google que enviará os e-mails, ative a verificação em duas etapas.
2. Crie uma senha de app em [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
3. Copie a senha de 16 caracteres. Ela não é a senha da sua conta.

Prefira uma conta exclusiva para o sistema, em vez da sua conta pessoal.

## 3. Preencher o `.env.local`

Abra o arquivo `.env.local`, na raiz do projeto, e altere estas linhas. Mantenha os segredos que já estão lá.

```bash
DATABASE_URL="URL_COM_POOL"
DIRECT_URL="URL_DIRETA"
EMAIL_TRANSPORT="smtp"
EMAIL_USER="conta@gmail.com"
EMAIL_PASS="SENHA_DE_APP"
```

## 4. Preparar o banco

Este comando cria as tabelas e o instrumento TPACK.xs no Neon:

```bash
npm run db:deploy
```

Depois, torne a sua conta administradora:

```bash
npm run admin:promote -- seu-email@example.com "Seu nome"
```

Suba o sistema:

```bash
npm run dev
```

Abra `http://localhost:3000/entrar`, clique em "Esqueci a senha" e defina a sua senha pelo e-mail recebido. Se esse e-mail chegar, o Gmail está funcionando.

## 5. Testar o fluxo real

Use só endereços seus como professores, porque os e-mails serão enviados de verdade.

1. Saia da conta de administrador e solicite acesso para uma escola de teste em `/cadastro`, com outro e-mail seu.
2. Entre como administrador e aprove a escola em `/admin`.
3. Entre como gestor, cadastre um professor com um e-mail seu e envie uma rodada.
4. Abra o link recebido no celular e responda ao questionário.

Os links usam `APP_URL`. Com `http://localhost:3000`, eles só abrem no próprio computador. Para abrir no celular, use o endereço da máquina na rede, como `http://192.168.0.10:3000`, em `APP_URL`, e rode `npm run dev -- -H 0.0.0.0`.

## 6. Voltar para o modo local

Para não enviar e-mails reais durante o desenvolvimento, restaure `EMAIL_TRANSPORT="console"` e as URLs locais, que estão em `.env.example`. Os testes automatizados nunca usam estas configurações.
