import type { IncomingMessage, ServerResponse } from 'node:http';
import { DatabaseService } from '../server/database/database.service.ts';
import { createNestExpressApp } from '../server/nest-bootstrap.ts';

type ExpressRequestHandler = (req: IncomingMessage, res: ServerResponse) => void;

interface CachedBundle {
  handler: ExpressRequestHandler;
  db: DatabaseService;
}

let cachedBundle: CachedBundle | null = null;
let initPromise: Promise<CachedBundle> | null = null;

function restoreOriginalApiUrl(req: IncomingMessage) {
  const rawUrl = req.url || '/';
  const parsed = new URL(rawUrl, 'http://localhost');
  const forwardedPath = parsed.searchParams.get('__path');

  if (forwardedPath) {
    parsed.searchParams.delete('__path');
    const cleanPath = forwardedPath.startsWith('/') ? forwardedPath : `/${forwardedPath}`;
    const qs = parsed.searchParams.toString();
    req.url = qs ? `${cleanPath}?${qs}` : cleanPath;
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  restoreOriginalApiUrl(req);

  if (!cachedBundle) {
    if (!initPromise) {
      initPromise = createNestExpressApp().then(({ app, expressApp }) => {
        cachedBundle = {
          handler: expressApp as unknown as ExpressRequestHandler,
          db: app.get(DatabaseService),
        };
        return cachedBundle;
      });
    }
    cachedBundle = await initPromise;
  }

  if (cachedBundle.db.isPostgresEnabled && req.url && !req.url.startsWith('/api/docs')) {
    await cachedBundle.db.refreshFromPostgres();
  }

  return cachedBundle.handler(req, res);
}
