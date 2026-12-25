import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createApp } from './app';
import { getResearchConfig } from './provider';

const app = createApp();
const production = process.argv.includes('--production') || process.env.NODE_ENV === 'production';
if (production) {
  app.use(express.static(path.resolve('dist')));
  app.get('/{*path}', (_req, res) => res.sendFile(path.resolve('dist/index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
}
const port = Number(process.env.PORT || 3000);
app.listen(port, '0.0.0.0', () =>
  console.log(
    `OAuth Atlas: http://localhost:${port} | ${getResearchConfig().provider} research ${getResearchConfig().configured ? 'configured' : `needs ${getResearchConfig().keyVariable}`}`,
  ),
);
