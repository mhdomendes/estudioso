# Estudioso

Aplicação web para organizar planos de estudo, fases, materiais e sessões em um calendário semanal. O dashboard acompanha o progresso e o tempo dedicado aos estudos.

## Funcionalidades

- Dashboard com resumo de progresso, horas estudadas e sessões.
- Criação e organização de planos, fases e materiais.
- Planejamento semanal com sessões agendadas, duração, checklist e registro de progresso.
- Reorganização das sessões pendentes conforme os dias de estudo definidos.
- Materiais em links ou arquivos PDF (até 30 MB).
- Importação de fases e sessões por planilhas Excel (`.xlsx`) e de materiais por planilha.
- Backup do banco de dados PostgreSQL em formato `.dump`.

## Tecnologias

- **Frontend:** React, TypeScript e Vite.
- **Backend:** PHP 8.4 e Laravel 13.
- **Banco de dados:** PostgreSQL 16.
- **Ambiente com Docker:** Docker Compose.

## Executar com Docker

Requisitos: Docker Desktop com Docker Compose.

Na raiz do repositório, execute:

```bash
docker compose up --build
```

Acesse:

- Aplicação: <http://localhost:5174>
- API: <http://localhost:8001/api>

O PostgreSQL é iniciado pelo Compose e seus dados são mantidos no volume `postgres_data`. Em uma instalação nova, crie as tabelas e os dados iniciais:

```bash
docker compose exec backend php artisan migrate --seed --force
```

Depois de adicionar migrations a uma instalação existente, aplique-as com:

```bash
docker compose exec backend php artisan migrate --force
```

Os arquivos enviados ficam em `backend/storage/app/public`, montado no container para persistirem entre recriações. Se estiver migrando de uma instalação antiga que ainda guardava PDFs apenas no container, copie-os antes de recriá-lo:

```bash
docker compose cp backend:/var/www/html/storage/app/public/. ./backend/storage/app/public/
```

Se algum arquivo já não estiver no container, será necessário enviá-lo novamente pela aplicação.

Para parar os serviços, execute `docker compose down`. Os dados do banco permanecem no volume; para removê-los também, use `docker compose down --volumes`.

## Desenvolvimento local

Requisitos: PHP 8.3 ou superior, Composer, Node.js e npm, além de uma instância PostgreSQL acessível.

### Backend

No terminal, a partir da raiz do repositório:

```powershell
cd backend
composer install
Copy-Item .env.example .env
```

No `.env`, configure `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` e `DB_PASSWORD` para sua instância PostgreSQL. Em seguida:

```bash
php artisan key:generate
php artisan migrate --seed
php artisan serve
```

O backend ficará disponível em <http://localhost:8000>.

### Frontend

Em outro terminal:

```bash
cd frontend
npm install
npm run dev
```

Abra o endereço informado pelo Vite (por padrão, <http://localhost:5173>). Durante o desenvolvimento, o Vite encaminha as chamadas `/api` para `http://localhost:8000`.

### Verificações

Para executar os testes do backend:

```bash
cd backend
php artisan test
```

Para verificar e gerar a versão de produção do frontend:

```bash
cd frontend
npm run lint
npm run build
```

## API

Os endpoints estão sob o prefixo `/api`. Entre os principais grupos estão:

| Recurso | Endpoints |
| --- | --- |
| Dashboard e backup | `GET /dashboard`, `GET /backup` |
| Planos | `GET/POST /plans`, `PATCH/DELETE /plans/{id}` |
| Sessões | `GET/POST /sessions`, `PATCH /sessions/{id}`, `POST /sessions/import`, `POST /sessions/replan` |
| Fases | `GET/POST /phases`, `PATCH/DELETE /phases/{id}`, `POST /phases/import` |
| Materiais | `GET/POST /materials`, `PATCH/DELETE /materials/{id}`, `POST /materials/import` |

Consulte `backend/routes/api.php` para a lista completa de rotas.
