# Roteirização de Ordens de Serviço

App web de roteirização diária para equipes de campo usando Supabase.

## Arquitetura
- Frontend: React + Vite
- Banco de dados e autenticação: Supabase
- Importação de planilha diária e geocodificação de endereços
- Controle de acesso por equipe e administrador
- Roteirização manual e automática
- Integração com navegação externa (Google Maps / Waze)

## Estrutura inicial
- `supabase/schema.sql` : definição das tabelas
- `web/` : app React

## Próximo passo
1. Criar projeto Supabase e configurar `SUPABASE_URL` / `SUPABASE_ANON_KEY`
2. Executar `npm install` em `web`
3. Iniciar o app com `npm run dev`
4. Criar perfis de usuário no Supabase para associar cada login a um `team_id` e definir `role` como `team` ou `admin`
5. Como administrador, usar `ImportSheet` para subir a planilha de serviços

## Importação de usuários por planilha

1. Crie `supabase/.env` a partir de `supabase/.env.example`.
2. Insira `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` do projeto Supabase.
3. Use um XLSX ou CSV com colunas mínimas: `team_code`, `matricula`, `email`, `nome`.
4. Execute no root do projeto:
   - `npm install`
   - `npm run import-users supabase/usuarios.csv`

O script criará usuários com senha padrão `Tellus@<matricula>` e vinculará cada usuário à equipe correta.
