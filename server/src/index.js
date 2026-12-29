import { app } from './app.js';
import { config } from './config.js';
import { aiConfigured } from './ai.js';
import { startPush } from './push.js';

startPush();

app.listen(config.port, () => {
  console.log(`NOVA AI server: http://localhost:${config.port}`);
  if (!aiConfigured()) console.log('AI is not configured. Add AI_API_KEY to server/.env to enable chat.');
});
