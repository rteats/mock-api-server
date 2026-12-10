# Конструктор тестовых API — сервер

Курсовая работа: сервер для создания mock-эндпоинтов без изменения исходного кода. Разработан с использованием ChatGPT.

## Запуск

Требуется Node.js 22 или Docker. Локально:

```sh
npm start
npm test
```

Сборка и запуск Docker:

```sh
docker build -t mock-api-server .
docker run --rm -p 127.0.0.1:8080:8080 mock-api-server
```

После публикации (образ должен быть public):

```sh
docker run --rm -p 127.0.0.1:8080:8080 ghcr.io/rteats/mock-api-server:latest
```

## API

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/health` | Проверка доступности |
| GET | `/api/routes` | Список маршрутов |
| POST | `/api/routes` | Создание |
| GET | `/api/routes/{id}` | Просмотр |
| PUT | `/api/routes/{id}` | Редактирование |
| DELETE | `/api/routes/{id}` | Удаление |
| GET/POST/PUT/PATCH/DELETE | `/mock/{path}` | Вызов настроенного API |

Пример создания (в Windows PowerShell используйте `Invoke-RestMethod`):

```powershell
Invoke-RestMethod -Uri http://localhost:8080/api/routes -Method Post -ContentType 'application/json' -Body '{"method":"GET","path":"/users","status":200,"body":[{"id":1}],"delay":0}'
Invoke-RestMethod http://localhost:8080/mock/users
```

Уникальность: метод + путь. Ответ — произвольный JSON, HTTP 200–599, задержка 0–5000 мс. Коды 204, 205, 304 возвращаются без тела. До 100 маршрутов; тело управляющего запроса до 64 КиБ. Хранилище в памяти: после перезапуска маршруты исчезают. CORS открыт для подключения фронтенда с Pages. Авторизации нет: используйте только локально и не публикуйте порт в интернет.

## Документация и CI/CD

- Swagger UI: https://rteats.github.io/mock-api-server/ (после публикации).
- `docs/openapi.json` — OpenAPI 3.1, `docs/index.html` — Swagger UI.
- `npm test` — интеграционные HTTP-тесты.
- PR: тесты, сборка Docker, запуск контейнера и проверка `/health`.
- `main`: после тестов публикация документации в GitHub Pages и Docker-образа в GHCR (`latest` и SHA коммита).
- Для Pages выберите Settings → Pages → Source: GitHub Actions. В About укажите URL документации. После первого push образа откройте Package settings → Change visibility → Public.
