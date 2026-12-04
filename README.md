# Razuk & Martins — Controle Financeiro

Sistema corporativo de controle de despesas (fixas e variáveis), rateio padrão/diferenciado, fornecedores, permissões por setor e sincronização em tempo real.

## Isolamento Multi-Projeto no Supabase
- **Schema exclusivo:** `rm_financeiro` (separado do `public` para não interferir com outros projetos no mesmo banco).
- **Bucket exclusivo:** `rm-financeiro-anexos`.
- **Segurança:** RLS ativo em todas as tabelas e controle de visibilidade do usuário `master_admin` oculto.

## Configuração Obrigatória no Painel do Supabase
1. Acesse **Project Settings → Data API → Exposed schemas** e adicione `rm_financeiro`.
2. (Opcional para criação direta de usuários com senha pela interface) Faça o deploy da Edge Function `supabase/functions/rm-admin-users/index.ts`.

## Deploy no Cloudflare Pages (via GitHub)
1. Suba o repositório para o GitHub (o `.gitignore` já protege `.env.local`).
2. No Cloudflare Pages, conecte o repositório com:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. Configure as variáveis de ambiente no Cloudflare Pages:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
