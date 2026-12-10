import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const fail = (status, message) => Object.assign(new Error(message), { status });

export function validate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw fail(400, 'Ожидается объект JSON');
  const { method, path, status, body, delay = 0 } = data;
  if (!methods.includes(method)) throw fail(400, 'Недопустимый HTTP-метод');
  if (typeof path !== 'string' || !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(path) || path.length > 200) {
    throw fail(400, 'Путь должен иметь вид /users или /users/1');
  }
  if (!Number.isInteger(status) || status < 200 || status > 599) throw fail(400, 'Код ответа: целое число от 200 до 599');
  if (!Object.hasOwn(data, 'body')) throw fail(400, 'Укажите body');
  if (!Number.isInteger(delay) || delay < 0 || delay > 5000) throw fail(400, 'Задержка: от 0 до 5000 мс');
  return { method, path, status, body, delay };
}

async function readJson(req) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes <= 65536) chunks.push(chunk);
  }
  if (bytes > 65536) throw fail(413, 'Слишком большой запрос');
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw fail(400, 'Некорректный JSON'); }
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end([204, 205, 304].includes(status) ? undefined : JSON.stringify(body));
}

export function makeServer() {
  // отдельное хранилище для каждого экземпляра сервера
  const routes = new Map();
  return createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    if (req.method === 'OPTIONS') return send(res, 204);
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (path === '/health' && req.method === 'GET') return send(res, 200, { ok: true });
      if (path === '/api/routes' && req.method === 'GET') return send(res, 200, [...routes.values()]);
      if (path === '/api/routes' && req.method === 'POST') {
        const route = validate(await readJson(req));
        if ([...routes.values()].some(r => r.method === route.method && r.path === route.path)) throw fail(409, 'Такой маршрут уже существует');
        if (routes.size >= 100) throw fail(409, 'Достигнут предел в 100 маршрутов');
        const item = { id: randomUUID(), ...route };
        routes.set(item.id, item);
        return send(res, 201, item);
      }
      const match = /^\/api\/routes\/([^/]+)$/.exec(path);
      if (match && ['GET', 'PUT', 'DELETE'].includes(req.method)) {
        const id = match[1];
        if (!routes.has(id)) throw fail(404, 'Маршрут не найден');
        if (req.method === 'GET') return send(res, 200, routes.get(id));
        if (req.method === 'DELETE') { routes.delete(id); return send(res, 204); }
        const route = validate(await readJson(req));
        if (!routes.has(id)) throw fail(404, 'Маршрут не найден');
        if ([...routes.values()].some(r => r.id !== id && r.method === route.method && r.path === route.path)) throw fail(409, 'Такой маршрут уже существует');
        const item = { id, ...route };
        routes.set(id, item);
        return send(res, 200, item);
      }
      if (path.startsWith('/mock/')) {
        const route = [...routes.values()].find(r => r.method === req.method && r.path === path.slice(5));
        if (!route) throw fail(404, 'Тестовый маршрут не найден');
        await sleep(route.delay);
        return send(res, route.status, route.body);
      }
      throw fail(404, 'Маршрут не найден');
    } catch (error) {
      if (!res.headersSent) send(res, error.status || 500, { error: error.status ? error.message : 'Ошибка сервера' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 8080);
  makeServer().listen(port, '0.0.0.0', () => console.log(`Mock API: http://localhost:${port}`));
}
