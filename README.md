# APEKS GNSS

Репозиторий интернет-магазина геодезического оборудования APEKS GNSS. Код разделён по веткам; в `main` хранятся только конфигурация репозитория, документация и CI/CD-пайплайн.

## Структура веток

- `frontend` — витрина на Vue 3 + Vite + Tailwind CSS + визуальный редактор разделов сайта. При пуше в ветку `frontend` GitHub Actions (`.github/workflows/deploy.yml`) автоматически собирает проект и публикует его на GitHub Pages: https://nowa-nn.github.io/apeks-gnss/
- `backend` — бэкенд на Medusa v2 (`backend/`) и конфигурация деплоя (`deploy/`). Сервер на `130.49.149.59` отслеживает ветку `backend` через `apeks-update.timer`, автоматически собирает релиз, выполняет миграции и перезапускает `apeks-medusa.service`.

## Основные адреса

- Витрина: https://nowa-nn.github.io/apeks-gnss/
- Medusa API / Health: https://130.49.149.59/health
- Админка Medusa: https://130.49.149.59/app
