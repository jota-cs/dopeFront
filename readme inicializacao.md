# 🚀 Dope AI Studio (Projeto GeraEntretenimento)

Bem-vindo ao repositório do **Dope AI Studio**, uma plataforma de curadoria de conteúdo baseada em Inteligência Artificial (Google Gemini) e monitoramento de tendências (Reddit).

O projeto é estruturado como uma **Arquitetura Desacoplada (API Pura)**, separando rigorosamente o Back-end (Node.js + TypeScript + Prisma) do Front-end (React + Vite), com banco de dados gerenciado em nuvem (PostgreSQL no Supabase).

---

## 🌐 Links do Ambiente de Produção

* **Front-end (Vercel):** [https://dope-front.vercel.app/](https://dope-front.vercel.app/)
* **Back-end API (Render):** Web Service Node.js
* **Banco de Dados (Supabase):** PostgreSQL com PgBouncer

---

## ⚠️ AVISO CRÍTICO: Uso do Link na Vercel (Cold Start no Render)

A API em produção está hospedada no plano gratuito (*Free Tier*) da **Render**. Nesse plano, o container hiberna automaticamente após 15 minutos de inatividade para economizar recursos.

> **Importante:** Se o container da Render estiver suspenso, qualquer ação no front-end da Vercel (login, cadastro, chamadas do chat ou reddit) falhará ou ficará em espera infinita até a API acordar.

### Procedimento para reativar a API:
1. Acesse o painel da [Render](https://dashboard.render.com/).
2. Abra o serviço correspondente à API do **Dope AI**.
3. Se estiver em estado *Suspended*, acesse a URL pública direta da API no navegador para disparar a inicialização.
4. Aguarde de **40 a 60 segundos** para o *Cold Start* do container ser concluído.
5. Quando a API responder (ou exibir status *Available* no dashboard), abra normalmente o front-end: [https://dope-front.vercel.app/](https://dope-front.vercel.app/).

---

## 💻 Inicialização em Ambiente Local (Desenvolvimento)

Caso queira rodar e testar o projeto localmente na sua máquina:

### 1. Pré-requisitos
* Node.js (v18+) instalado
* Gerenciador de pacotes `npm`
* Acesso às credenciais do Supabase e chave de API do Gemini Studio

---

### 2. Configurando e Rodando o Back-end (API)

1. Acesse o diretório da API:
   ```bash
   cd DopeAI
   ```

2. Instale as dependências:
   ```bash
   npm install
   ```

3. Crie um arquivo `.env` na raiz da pasta do backend contendo:
   ```env
   # Porta do servidor
   PORT=3000

   # String de conexão do Supabase (Transaction Pooler - porta 6543)
   DATABASE_URL="postgresql://postgres.[PROJECT_REF]:[SENHA]@aws-0-[REGIAO].pooler.supabase.com:6543/postgres?pgbouncer=true"

   # Segredo do token JWT
   JWT_SECRET="seu_jwt_secret_aqui"

   # Chave da API do Google Gemini
   GEMINI_API_KEY="sua_chave_do_gemini_aqui"
   ```

4. Sincronize os modelos do Prisma e gere o client:
   ```bash
   npx prisma generate
   npx prisma migrate dev
   ```

5. Inicie o servidor em modo de desenvolvimento:
   ```bash
   npm run dev
   ```
   *A API estará escutando requisições em `http://localhost:3000`.*

---

### 3. Configurando e Rodando o Front-end (Web)

1. Em um novo terminal, acesse a pasta do front-end:
   ```bash
   cd dope-front
   ```

2. Instale as dependências:
   ```bash
   npm install
   ```

3. Crie um arquivo `.env` (ou `.env.local`) na raiz do front-end:
   * **Para conectar na API local:**
     ```env
     VITE_API_URL="http://localhost:3000"
     ```
   * **Para conectar diretamente na API do Render (se ela estiver ativa):**
     ```env
     VITE_API_URL="https://sua-api.onrender.com"
     ```

4. Inicie o servidor Vite:
   ```bash
   npm run dev
   ```
   *Acesse o painel no navegador através de `http://localhost:5173`.*

---

## 🧩 Visão Geral dos Módulos

| Módulo | Descrição | Integração |
| :--- | :--- | :--- |
| **Auth** | Login e cadastro com tokens JWT e senhas criptografadas | PostgreSQL (Supabase) via Prisma |
| **Chatbot** | Geração e curadoria de roteiros/ideias com persistência de histórico | Google Gemini API + Supabase |
| **Reddit** | Captura de tópicos em alta e filtragem por engajamento/comentários | Reddit API pública com resiliência e retry |