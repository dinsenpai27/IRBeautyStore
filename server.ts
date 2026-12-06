import 'reflect-metadata';
import express, { NextFunction, Request, Response } from 'express';
import * as path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createNestExpressApp } from './server/nest-bootstrap.ts';

async function bootstrap() {
  const expressApp = express();
  const port = 3000;
  const isProd = process.env.NODE_ENV === 'production';

  // Serve frontend (Vite in dev, dist/ in production) for all non-/api routes
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    expressApp.use((req: Request, res: Response, next: NextFunction) => {
      if (req.originalUrl.startsWith('/api')) {
        return next();
      }
      return vite.middlewares(req, res, next);
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const staticMiddleware = express.static(distPath);

    expressApp.use((req: Request, res: Response, next: NextFunction) => {
      if (req.originalUrl.startsWith('/api')) {
        return next();
      }
      return staticMiddleware(req, res, (err) => {
        if (err) return next(err);
        if (!req.path.includes('.')) {
          return res.sendFile(path.join(distPath, 'index.html'));
        }
        return next();
      });
    });
  }

  await createNestExpressApp(expressApp);

  expressApp.listen(port, '0.0.0.0', () => {
    console.log(`KasirKu NestJS + Vite server listening on http://0.0.0.0:${port}`);
    console.log(`Swagger API Docs available at http://0.0.0.0:${port}/api/docs`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to bootstrap KasirKu server:', err);
  process.exit(1);
});
