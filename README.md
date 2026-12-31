# Estudioso

Planejador de estudos com React, Laravel e PostgreSQL.

## Executar com Docker

Requer Docker Desktop com o Compose disponível:

```bash
docker compose up --build
```

Abra `http://localhost:5174`. A API Laravel fica em `http://localhost:8001/api` e o PostgreSQL é provisionado internamente no Compose.

O backend não executa migrations nem seeds automaticamente ao iniciar. Em uma instalação nova, inicialize o banco com `docker compose exec backend php artisan migrate --seed --force`. Quando novas migrations forem adicionadas a uma instalação existente, aplique-as com `docker compose exec backend php artisan migrate --force`.

Os PDFs enviados ficam em `backend/storage/app/public`, persistidos fora do container para sobreviverem a rebuilds. Antes de recriar um container existente pela primeira vez com esse volume, copie os arquivos atuais para essa pasta com `docker compose cp backend:/var/www/html/storage/app/public/. ./backend/storage/app/public/`. Se algum PDF já não existir no container, será necessário enviá-lo novamente.

## Desenvolvimento local

- Backend: `cd backend`, configure o `.env` para PostgreSQL, execute `composer install`, `php artisan migrate --seed` e `php artisan serve`.
- Frontend: `cd frontend`, execute `npm install` e `npm run dev`.

O Vite encaminha chamadas `/api` para `http://localhost:8000` no desenvolvimento local.

## Recursos

- Dashboard com período, agenda semanal, sessões, progresso e horas.
- Cadastro de planos, sessões, fases e materiais por link ou PDF (até 30 MB), com importação de links por Excel.
- Importação de fases e sessões por planilhas Excel (.xlsx).
- Download de backup PostgreSQL em formato `.dump`.
- Exclusão de planos com remoção das sessões, fases e materiais vinculados.
- Calendário semanal, redistribuição de todas as sessões pendentes nos dias definidos, edição e atualização de status das sessões.
- API JSON em `/api/dashboard`, `/api/backup` (download do backup PostgreSQL), `/api/plans` (incluindo `DELETE /api/plans/{id}`), `/api/sessions` (incluindo `DELETE /api/sessions`, `POST /api/sessions/import`, `PATCH /api/sessions/{id}` e `POST /api/sessions/replan`), `/api/phases` (incluindo `POST /api/phases/import`) e `/api/materials`.
