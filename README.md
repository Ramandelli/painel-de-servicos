# Painel Digital de Serviços

Agendamento e controle de serviços técnicos com **interface administrativa + painel para TV**: o painel exibe os serviços do dia em um monitor grande e se atualiza sozinho, em tempo real.

## Funcionalidades

- **Modo TV**: exibe os serviços do dia em monitor grande e se atualiza sozinho em tempo real via Supabase Realtime, com cache em memória para não bater no banco a cada quadro
- **Gestão de serviços, técnicos, empresas, cidades e usuários** com regras de acesso aplicadas no banco
- **Telas administrativas**: agenda, painel de serviços, login e gestão de usuários
- **Exportação de relatórios em DOCX e CSV** montados programaticamente a partir dos dados filtrados
- **Testes automatizados com Vitest + Playwright** cobrindo os fluxos críticos da aplicação
- **Instalador Windows (`.exe`)** gerado com electron-builder

## Stack

| Camada | Tecnologias |
| --- | --- |
| Desktop | Electron |
| Front-end | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, framer-motion |
| Backend | Supabase (banco + Realtime) |
| Relatórios | docx, file-saver |
| Testes | Vitest (unitários), Playwright (E2E) |

## Como rodar

```sh
npm install
npm run dev             # apenas a interface (Vite)
npm run electron:dev    # interface + janela Electron
npm run test            # testes unitários (Vitest)
npm run test:e2e        # testes E2E (Playwright)
npm run build           # build web de produção
npm run electron:build  # gera o instalador .exe (Windows)
```

## Estrutura

```
src/pages/      rotas da interface (TVPanel, Admin, Login, UserManagement...)
src/components/ componentes (shadcn/ui + domínio)
src/hooks/      hooks de dados e realtime
electron/       processo principal do Electron (main.cjs)
supabase/       migrations e regras do banco
e2e/            testes Playwright
```


## Credenciais

O repositório não inclui credenciais — **crie as suas**:

1. Crie um projeto em [supabase.com](https://supabase.com)
2. Em **Project Settings → API**, copie a *Project URL*, a *anon key* e o *Project ID*
3. Preencha o `.env` na raiz do projeto:

   ```env
   VITE_SUPABASE_PROJECT_ID=SEU_PROJECT_ID
   VITE_SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_SUPABASE_AQUI
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   ```

4. Aplique as migrations de `supabase/migrations/` no SQL Editor do Supabase (com **Realtime** habilitado nas tabelas do painel de TV)
