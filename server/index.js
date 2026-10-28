import 'dotenv/config';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const server = createApp(config).listen(config.port, () => {
  console.log(`Сервер: http://localhost:${config.port}; режим: ${config.mode}`);
});
server.on('error', error => { console.error(`Ошибка запуска: ${error.code || 'unknown'}`); process.exitCode = 1; });
