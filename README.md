# APEKS GNSS

Репозиторий интернет-магазина геодезического оборудования APEKS GNSS. Код разделён по веткам; в `main` хранятся только конфигурация репозитория, документация и CI/CD-пайплайн.

## Структура веток

- `frontend` — витрина на Vue 3 + Vite + Tailwind CSS + визуальный редактор разделов сайта. Собирается и раздаётся с VPS на `https://apeksgnss.ru` (резервная сборка GitHub Pages — `.github/workflows/deploy.yml`).
- `backend` — бэкенд на Medusa v2 (`backend/`) и конфигурация деплоя (`deploy/`). Сервер на `130.49.149.59` отслеживает ветки `backend` и `frontend` через `apeks-update.timer`, автоматически собирает релизы, выполняет миграции и перезапускает сервисы.

## Основные адреса

- Витрина: https://apeksgnss.ru
- Medusa API: https://api.apeksgnss.ru
- Админка Medusa: https://admin.apeksgnss.ru/app
