# TPACK App - Documentação Completa

Este README documenta o projeto TPACK App de forma completa: arquitetura, modelos de dados, componentes do frontend, rotas da API, fluxo de autenticação, configuração do banco de dados, envio de e-mails, scripts úteis e instruções para rodar o projeto em ambiente de desenvolvimento.

## Sumário

- [Visão geral](#visão-geral)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Modelos (Mongoose) - campos e observações](#modelos-mongoose---campos-e-observações)
- [Componentes React/Next.js](#componentes-reactnextjs)
- [Pages (rotas) e comportamento](#pages-rotas-e-comportamento)
- [API - Endpoints detalhados](#api---endpoints-detalhados)
- [Autenticação e proteção de rotas](#autenticação-e-proteção-de-rotas)
- [Conexão com MongoDB](#conexão-com-mongodb)
- [Sistema de e-mails](#sistema-de-e-mails)
- [Scripts úteis](#scripts-úteis)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Como rodar localmente](#como-rodar-localmente)
- [Arquivos de upload e processamento](#arquivos-de-upload-e-processamento)

---

## Visão geral

TPACK App é uma aplicação Next.js com backend integrado via API Routes, usando MongoDB através do Mongoose para persistência. O sistema permite criar rodadas de avaliação, enviar questionários para professores via e-mail e armazenar respostas com análises estatísticas detalhadas. A autenticação é feita via JWT, armazenado no `localStorage` do cliente.

**Tecnologias principais:**
- Frontend: Next.js (React), CSS Modules
- Backend: Next.js API Routes + Mongoose (MongoDB)
- Autenticação: JSON Web Tokens (jsonwebtoken)
- E-mails: Nodemailer (SMTP Gmail)
- Upload de arquivos: Formidable + CSV parsing
- Análises: Estatísticas descritivas (média, mediana, moda, desvio padrão, coeficiente de variação)

---

## Estrutura do projeto

```
src/
├── models/           # Modelos Mongoose
│   ├── User.ts
│   ├── Professor.ts
│   ├── Question.ts
│   ├── Choice.ts
│   ├── Questionnaire.ts
│   ├── Answer.ts
│   ├── Round.ts
│   └── Session.ts
├── pages/            # Páginas Next.js
│   ├── api/          # API Routes
│   │   ├── answers.ts
│   │   ├── choices.ts
│   │   ├── get-answers.ts
│   │   ├── get-questionnaires.ts
│   │   ├── login.ts
│   │   ├── professors.ts
│   │   ├── questionnaires.ts
│   │   ├── questions.ts
│   │   ├── register.ts
│   │   ├── report.ts
│   │   ├── resendQuestionnaire.ts
│   │   ├── rounds.ts
│   │   ├── sendConfirmationEmail.ts
│   │   ├── sendEmails.ts
│   │   ├── sessions.ts
│   │   └── uploadProfessors.ts
│   └── ...           # Páginas de interface
├── components/       # Componentes reutilizáveis
├── contexts/         # Contextos globais
├── utils/            # Utilitários
└── styles/           # CSS Modules
```

---

## Modelos (Mongoose) - campos e observações detalhadas

### `User` (`src/models/User.ts`)
```typescript
interface IUser extends Document {
  email: string;                    // obrigatório, único
  password: string;                 // hash da senha (bcrypt)
  professors: ObjectId[];           // referências a Professor
  rounds: ObjectId[];               // referências a Round
}
```

**Schema especial:**
- **Email único:** `unique: true` previne duplicatas
- **Referências bidirecionais:** Arrays de ObjectIds para professores e rodadas
- **Modelo singleton:** `mongoose.models.User || mongoose.model()` previne recompilação

### `Professor` (`src/models/Professor.ts`)
```typescript
interface IProfessor extends Document {
  email: string;                    // obrigatório
  userId: ObjectId;                 // referência ao User proprietário
  answeredSurveys: AnsweredSurvey[]; // histórico de questionários
}

interface AnsweredSurvey {
  surveyId: ObjectId;               // referência a Questionnaire
  responses: Map<string, Mixed>;     // mapa de respostas por questão
  submittedAt: Date;                // timestamp da submissão
}
```

**Características técnicas:**
- **Schema aninhado:** `AnsweredSurveySchema` como subdocumento
- **Map type:** `responses` usa MongoDB Map para chave-valor dinâmico
- **Duplo armazenamento:** Dados salvos tanto em `Professor.answeredSurveys` quanto em `Answer` collection
- **Mixed schema:** `Schema.Types.Mixed` permite strings ou arrays

**Observação importante:** Embora documentado, não há índice composto explícito no código atual - apenas constraints de aplicação.

### `Round` (`src/models/Round.ts`)
```typescript
interface IRound extends Document {
  roundNumber: number;              // número sequencial
  sentDate: Date;                   // data de envio (default: Date.now)
  status: 'open' | 'closed' | 'finalized'; // enum de status
  description?: string;             // descrição opcional
  userId: ObjectId;                 // referência ao User criador
}
```

**Índices e constraints:**
- **Índice composto único:** `{ userId: 1, roundNumber: 1 }` - previne numeração duplicada por usuário
- **Default values:** `sentDate: Date.now`, `status: 'open'`
- **Enum validation:** Status restrito a 3 valores específicos

### `Questionnaire` (`src/models/Questionnaire.ts`)
```typescript
interface IQuestionnaire extends Document {
  title: string;                    // título do questionário
  description: string;              // descrição (campo obrigatório)
  userId: ObjectId;                 // criador (ref User)
  professorId: ObjectId;            // professor destinatário (ref Professor)
  questions: ObjectId[];            // array de Question IDs
  completed: boolean;               // status de conclusão (default: false)
  sentDate: Date;                   // data de envio
  responseDate?: Date;              // data de resposta (opcional)
  roundId: ObjectId;                // referência à Round
}
```

**Relacionamentos:**
- **Múltiplas referências:** User, Professor, Round, Questions
- **Estado temporal:** `sentDate` sempre presente, `responseDate` apenas após submissão
- **Array de referências:** `questions[]` permite questionários dinâmicos

### `Question` (`src/models/Question.ts`)
```typescript
interface IQuestion extends Document {
  session_id: ObjectId;             // referência a Session (categoria TPACK)
  text: string;                     // texto da pergunta
  type: QuestionType;               // enum de 6 tipos
  note?: string;                    // observações adicionais (opcional)
  order: number;                    // ordem de exibição
  choices?: ObjectId[];             // alternativas (opcional, ref Choice)
}

type QuestionType = 'multiple_choice' | 'single_choice' | 'scale' | 'number' | 'text' | 'intro';
```

**Tipos de questão detalhados:**
- **`intro`:** Tela de apresentação, sem resposta
- **`multiple_choice`:** Checkbox, permite múltiplas seleções, requer `choices`
- **`single_choice`:** Radio button, uma seleção apenas, requer `choices`
- **`scale`:** Range slider (1-5), não usa `choices`
- **`number`:** Input numérico livre
- **`text`:** Textarea para respostas abertas

**Referências condicionais:**
- **`choices`:** Opcional, usado apenas para `multiple_choice` e `single_choice`
- **`session_id`:** Obrigatório, categoriza por domínio TPACK

### `Choice` (`src/models/Choice.ts`)
```typescript
interface IChoice extends Document {
  question_id: ObjectId;            // referência a Question
  text: string;                     // texto da alternativa
  level?: number;                   // nível da alternativa (sistema de níveis)
  nextLevel?: number;               // próximo nível (navegação condicional)
}
```

**Sistema de níveis:**
- **`level`:** Categorização hierárquica das alternativas
- **`nextLevel`:** Permite navegação condicional (não implementada no frontend atual)
- **Defaults null:** Campos opcionais com `default: null`

### `Answer` (`src/models/Answer.ts`)
```typescript
interface IAnswer extends Document {
  questionnaireId: ObjectId;        // referência a Questionnaire
  professorId: ObjectId;            // professor que respondeu (ref Professor)
  questionId: ObjectId;             // questão específica (ref Question)
  userId: ObjectId;                 // administrador/criador (ref User)
  answer: string | string[];        // resposta (Mixed type)
  submittedAt: Date;                // timestamp da resposta
}
```

**Tipos de resposta por tipo de questão:**
- **`scale`:** string numérica (ex: "4.2")
- **`text`:** string livre
- **`single_choice`:** string com texto da escolha
- **`multiple_choice`:** array de strings com IDs das choices
- **Mixed Schema:** `Schema.Types.Mixed` suporta ambos os formatos

**Relacionamentos múltiplos:**
- **4 referências:** Questionnaire, Professor, Question, User
- **Rastreabilidade completa:** Cada resposta vinculada a todos os contextos

### `Session` (`src/models/Session.ts`)
```typescript
interface ISession extends Document {
  title: string;                    // nome da sessão TPACK
  order: number;                    // ordem de exibição
  description?: string;             // descrição opcional
}
```

**Sessões TPACK implementadas (7 domínios):**
1. **Conhecimento pedagógico tecnológico do conteúdo (TPACK)**
2. **Conhecimento do conteúdo tecnológico (TCK)**
3. **Conhecimento pedagógico tecnológico (TPK)**
4. **Conhecimento pedagógico do conteúdo (PCK)**
5. **Conhecimento em tecnologia (TK)**
6. **Conhecimento de conteúdo (CK)**
7. **Conhecimento pedagógico (PK)**

**Características:**
- **Order field:** Controla sequência de exibição no frontend
- **Sem referências:** Modelo independente, usado apenas para categorização

## Relacionamentos entre modelos

```
User (1) ←→ (N) Professor
User (1) ←→ (N) Round
Round (1) ←→ (N) Questionnaire
Professor (1) ←→ (N) Questionnaire
Questionnaire (1) ←→ (N) Answer
Session (1) ←→ (N) Question
Question (1) ←→ (N) Choice
Question (1) ←→ (N) Answer
```

## Patterns técnicos dos modelos

**Singleton pattern:**
- Todos os modelos usam `mongoose.models.X || mongoose.model()` para prevenir recompilação

**Schema validation:**
- Enums rigorosos para campos de status e type
- Required fields claramente definidos
- Default values onde apropriado

**Referential integrity:**
- Múltiplas referências entre modelos
- ObjectId com referência explícita via `ref`
- Arrays de referências para relacionamentos 1:N

**Performance considerations:**
- Índice composto único em Round
- Schema.Types.Mixed para flexibilidade
- Subdocumentos aninhados (AnsweredSurvey)

---

## API - Endpoints detalhados

### **POST `/api/login`**
**Autenticação de usuários**

```typescript
// Request
{
  email: string,
  password: string
}

// Response (200)
{
  token: string // JWT válido por 30 dias
}

// Response (400)
{
  message: "Usuário não encontrado" | "Senha incorreta"
}
```

### **POST `/api/register`**
**Cadastro de novos usuários**

```typescript
// Request
{
  email: string,
  password: string
}

// Response (201)
{
  message: "Usuário registrado com sucesso",
  token: string // JWT válido por 30 dias
}

// Response (400)
{
  message: "Usuário já existe"
}
```

### **GET/POST `/api/professors`**
**Gestão de professores**

**Headers obrigatórios:** `Authorization: Bearer <token>`

```typescript
// GET - Listar professores
// Query params opcionais:
// - professorIds: string[] (IDs específicos para buscar)

// Response (200)
{
  professors: [
    {
      _id: string,
      email: string,
      userId: string
    }
  ]
}

// POST - Adicionar professor
// Request
{
  email: string
}

// PUT - Editar professor
// Query: ?id=<professorId>
// Request
{
  email: string
}

// DELETE - Remover professor
// Query: ?id=<professorId>
```

### **POST `/api/uploadProfessors`**
**Upload de professores via CSV**

**Headers:** `Authorization: Bearer <token>`
**Content-Type:** `multipart/form-data`

```typescript
// CSV deve ter coluna 'email'
// Response (200)
{
  message: string,
  success: boolean,
  results: string[], // sucessos
  errors: string[]   // erros
}
```

### **GET/POST `/api/questionnaires`**
**Gestão de questionários**

```typescript
// GET - Listar questionários
// Query params:
// - userId: string (opcional, extraído do token se não fornecido)
// - roundId: string (filtrar por rodada)
// - professorId: string (filtrar por professor)

// Response (200)
{
  questionnaires: Questionnaire[],
  count: number
}

// POST - Criar questionário
// Request
{
  title: string,
  description?: string,
  userId: string,
  questions: ObjectId[],
  round: string, // será convertido para roundId
  professorId: string
}
```

### **GET `/api/questions`**
**Obter perguntas do questionário**

**Query params obrigatórios:** `token=<questionnaire_token>`

```typescript
// Response (200)
Question[] // com choices populadas

// Response (401)
{
  message: "Token não fornecido." | "O link deste questionário expirou."
}

// Response (400)
{
  message: "Este questionário já foi respondido!"
}
```

### **GET `/api/choices`**
**Listar todas as alternativas**

```typescript
// Response (200)
Choice[]
```

### **GET `/api/sessions`**
**Listar sessões TPACK ordenadas**

```typescript
// Response (200)
Session[] // ordenadas por campo 'order'
```

### **GET/POST `/api/answers`**
**Gestão de respostas**

```typescript
// GET - Contar professores por questionários
// Query: questionnaireIds=id1,id2,id3
// Response (200)
{
  professorCount: number
}

// POST - Enviar respostas
// Headers: Authorization: Bearer <questionnaire_token>
// Request
{
  answers: {
    [questionId: string]: string | string[]
  }
}

// Response (201)
{
  ...newAnswers,
  professorEmail: string
}
```

### **GET `/api/get-answers`**
**Obter respostas formatadas**

```typescript
// Query params obrigatórios:
// - questionnaireId: string
// - professorId: string

// Response (200)
{
  message: "Respostas encontradas",
  answers: [
    {
      questionText: string,
      answer: string // formatado e traduzido
    }
  ],
  questionnaireTitle: string,
  professorEmail: string,
  sentDate: Date,
  responseDate?: Date
}
```

### **GET `/api/get-questionnaires`**
**Obter questionários de um professor**

```typescript
// Query: professorId=<id>
// Response (200)
{
  questionnaires: [
    {
      _id: string,
      title: string,
      responseDate: Date
    }
  ]
}
```

### **POST `/api/sendEmails`**
**Enviar questionários para professores**

**Headers:** `Authorization: Bearer <token>`

```typescript
// Request
{
  professorIds: string[]
}

// Comportamento:
// 1. Cria nova Round automaticamente
// 2. Para cada professor:
//    - Cria Questionnaire
//    - Gera token JWT (48h) com questionnaireId
//    - Envia e-mail com link: FRONTEND_URL/survey?token=<token>

// Response (200)
{
  message: "E-mails enviados com sucesso"
}
```

### **POST `/api/resendQuestionnaire`**
**Reenviar questionário específico**

**Headers:** `Authorization: Bearer <token>`

```typescript
// Request
{
  professorId: string,
  roundId: string,
  questionnaireId?: string // será deletado se fornecido
}

// Comportamento:
// 1. Deleta questionário anterior (se existir)
// 2. Cria novo questionário na mesma rodada
// 3. Gera novo token (48h)
// 4. Envia e-mail

// Response (200)
{
  message: "Questionário reenviado com sucesso",
  newQuestionnaire: Questionnaire
}
```

### **POST `/api/sendConfirmationEmail`**
**Enviar confirmação de recebimento**

```typescript
// Request
{
  to: string,
  questionnaireId?: string // não utilizado atualmente
}

// Envia e-mail HTML de confirmação
// Response (200)
{
  message: "E-mail de confirmação enviado com sucesso"
}
```

### **GET `/api/rounds`**
**Listar rodadas do usuário**

**Headers:** `Authorization: Bearer <token>`

```typescript
// Response (200)
Round[] // filtradas por userId do token
```

### **GET `/api/report`**
**Relatório estatístico detalhado**

**Headers:** `Authorization: Bearer <token>`
**Query:** `roundId=<id>`

```typescript
// Response (200)
{
  round: Round,
  questionnaires: Questionnaire[],
  answers: Answer[],
  questions: Question[],
  sessions: Session[],
  sessionAverages: [
    {
      sessionId: ObjectId,
      questionAverages: [
        {
          questionId: ObjectId,
          average: number,        // média aritmética
          stdDeviation: number,   // desvio padrão
          median: number,         // mediana
          mode: number[],         // moda (pode ser múltipla)
          range: number,          // amplitude
          cv: number             // coeficiente de variação (%)
        }
      ]
    }
  ]
}
```

**Análises estatísticas calculadas:**
- **Média:** soma dos valores / quantidade
- **Desvio padrão:** √(Σ(xi - μ)² / n)
- **Mediana:** valor central ordenado
- **Moda:** valor(es) mais frequente(s)
- **Amplitude:** valor máximo - valor mínimo
- **Coeficiente de Variação:** (desvio padrão / média) × 100

---

## Sistema de e-mails

### Configuração SMTP
- **Host:** smtp.gmail.com
- **Porta:** 465 (SSL/TLS)
- **Autenticação:** EMAIL_USER + EMAIL_PASS

### Templates de e-mail

#### 1. Convite para questionário (`sendEmail`)
- **Assunto:** "Convite para Avaliação TPACK"
- **Conteúdo:** Link personalizado com token JWT
- **Validade do token:** 48 horas
- **Link:** `{FRONTEND_URL}/survey?token={jwt_token}`

#### 2. Confirmação de recebimento (`sendConfirmationEmail`)
- **Assunto:** "Confirmação de Recebimento - Questionário TPACK"
- **Conteúdo:** HTML responsivo com suporte a dark mode
- **Estilo:** Design moderno com blur effects e gradientes

### Variáveis obrigatórias:
```env
EMAIL_USER=seu.email@gmail.com
EMAIL_PASS=sua_senha_ou_app_password
FRONTEND_URL=http://localhost:3000
```

### Tokens JWT para questionários:
```typescript
// Payload do token
{
  userId: string,
  questionnaireId: string,
  exp: number // 48 horas
}
```

---

## Autenticação e proteção de rotas

### Fluxo de autenticação
1. **Login:** POST `/api/login` → JWT (30 dias)
2. **Armazenamento:** `localStorage.setItem('token', jwt)`
3. **Verificação:** Componente `ProtectedRoute` verifica token + expiração
4. **APIs protegidas:** Header `Authorization: Bearer <token>`

### Tipos de token
- **Usuário:** Gerado no login/register, válido por 30 dias
- **Questionário:** Gerado para cada questionário, válido por 48h

### APIs que requerem autenticação:
- `/api/professors` (CRUD)
- `/api/questionnaires` (criação e listagem com filtro)
- `/api/sendEmails`
- `/api/resendQuestionnaire`
- `/api/rounds`
- `/api/report`
- `/api/uploadProfessors`

### APIs públicas:
- `/api/login`
- `/api/register`
- `/api/questions` (com token de questionário)
- `/api/answers` (POST com token de questionário)
- `/api/choices`
- `/api/sessions`
- `/api/get-answers`
- `/api/get-questionnaires`
- `/api/sendConfirmationEmail`

---

## Arquivos de upload e processamento

### Upload de professores via CSV

**Endpoint:** `POST /api/uploadProfessors`

**Configuração especial:**
```typescript
export const config = {
  api: {
    bodyParser: false, // Desabilita parser padrão para multipart
  },
};
```

**Processamento:**
1. **Biblioteca:** `formidable` para parsing de arquivos
2. **Parser CSV:** `csv-parse` com opções:
   ```typescript
   {
     columns: true,        // Primeira linha como headers
     skip_empty_lines: true,
     trim: true           // Remove espaços
   }
   ```
3. **Validações:**
   - Campo 'email' obrigatório
   - Duplicação por usuário (email + userId único)
4. **Resultado:** Log detalhado de sucessos e erros

**Formato CSV esperado:**
```csv
email
professor1@email.com
professor2@email.com
```

---

## Scripts úteis

```json
{
  "dev": "next dev",
  "build": "next build", 
  "start": "next start",
  "clear-db": "npx tsx src/tasks/clearDatabase.ts",
  "populate-questions": "npx tsx src/tasks/populateQuestions.ts",
  "populate-users": "npx tsx src/tasks/populateUsers.ts"
}
```

### Execução de tasks:
```bash
# Popular dados iniciais
npm run populate-questions
npm run populate-users

# Limpar banco (CUIDADO!)
npm run clear-db

# Desenvolvimento
npm run dev
```

---

## Variáveis de ambiente

### `.env` completo:
```env
# MongoDB
DB_URI=mongodb+srv://user:pass@cluster.mongodb.net/tpack?retryWrites=true&w=majority

# JWT
JWT_SECRET=sua_chave_super_secreta_aqui

# Email (Gmail SMTP)
EMAIL_USER=seu.email@gmail.com
EMAIL_PASS=sua_senha_ou_app_password

# Frontend URL (para links nos e-mails)
FRONTEND_URL=http://localhost:3000

# Opcional - Node environment
NODE_ENV=development
```

### Segurança:
- **JWT_SECRET:** Use uma chave forte e única
- **EMAIL_PASS:** Prefira App Password do Gmail
- **DB_URI:** Nunca commitir credenciais reais
- **Arquivo .env:** Adicionar ao `.gitignore`

---

## Como rodar localmente

### 1. Pré-requisitos
- Node.js 16+
- MongoDB (local ou Atlas)
- Conta Gmail com App Password

### 2. Instalação
```bash
git clone <repo-url>
cd tpack-app
npm install
```

### 3. Configuração
```bash
# Criar .env na raiz com as variáveis listadas acima
cp .env.example .env
# Editar .env com suas credenciais
```

### 4. Banco de dados
```bash
# Popular dados iniciais (opcional)
npm run populate-questions
npm run populate-users
```

### 5. Execução
```bash
# Desenvolvimento
npm run dev

# Produção
npm run build
npm start
```

### 6. Acesso
- **Frontend:** http://localhost:3000
- **API:** http://localhost:3000/api/*
- **Primeiro acesso:** Registrar usuário em `/register`

---

## Considerações técnicas importantes

### Limitações atuais:
1. **localStorage:** Vulnerável a XSS - considere cookies HttpOnly
2. **CORS:** Não configurado explicitamente
3. **Rate limiting:** Não implementado
4. **Logs:** Apenas console.log básico
5. **Validação:** Validações mínimas nos endpoints

### Melhorias sugeridas:
1. **Middleware de autenticação** centralizado
2. **Validação de schemas** com Joi/Zod
3. **Sistema de logs** estruturado
4. **Testes unitários** e de integração
5. **Docker** para deploy consistente
6. **Backup automatizado** do MongoDB

### Performance:
- **Índices MongoDB:** Já configurados para queries principais
- **Lean queries:** Utilizadas onde apropriado
- **Populate seletivo:** Campos específicos quando necessário

---

## Troubleshooting comum

### 1. Erro de conexão MongoDB
```
Verificar DB_URI no .env
Testar conectividade de rede
Validar credenciais no MongoDB Atlas
```

### 2. E-mails não enviados
```
Verificar EMAIL_USER e EMAIL_PASS
Ativar "App Password" no Gmail
Verificar configurações de segurança do Gmail
```

### 3. Token expirado
```
Tokens de usuário: 30 dias
Tokens de questionário: 48h
Limpar localStorage e fazer login novamente
```

### 4. Upload CSV falhando
```
Verificar formato CSV (deve ter coluna 'email')
Verificar tamanho do arquivo
Checar logs do servidor para detalhes
```

---

## Estrutura de dados das sessões TPACK

O sistema trabalha com 7 sessões principais baseadas no framework TPACK:

1. **Conhecimento pedagógico tecnológico do conteúdo (TPACK)**
2. **Conhecimento do conteúdo tecnológico (TCK)**  
3. **Conhecimento pedagógico tecnológico (TPK)**
4. **Conhecimento pedagógico do conteúdo (PCK)**
5. **Conhecimento em tecnologia (TK)**
6. **Conhecimento de conteúdo (CK)**
7. **Conhecimento pedagógico (PK)**

Cada sessão contém questões específicas com diferentes tipos:
- `multiple_choice`: Múltipla escolha
- `single_choice`: Escolha única  
- `scale`: Escala numérica
- `number`: Entrada numérica
- `text`: Texto livre
- `intro`: Texto introdutório (sem resposta)