import type { IncomingMessage, ServerResponse } from 'node:http';
import { createNestExpressApp } from '../server/nest-bootstrap.ts';

type ExpressRequestHandler = (req: IncomingMessage, res: ServerResponse) => void;

let cachedHandler: ExpressRequestHandler | null = null;
let initPromise: Promise<ExpressRequestHandler> | null = null;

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

  if (!cachedHandler) {
    if (!initPromise) {
      initPromise = createNestExpressApp().then(({ expressApp }) => {
        cachedHandler = expressApp as unknown as ExpressRequestHandler;
        return cachedHandler;
      });
    }
    cachedHandler = await initPromise;
  }

  return cachedHandler(req, res);
}
