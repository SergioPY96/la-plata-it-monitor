import cors from 'cors';

export function branchesCors(allowedOrigins, {methods=['GET'],allowedHeaders=['Accept']}={}) {
  const allowed = new Set(allowedOrigins);
  const middleware = cors({
    origin: (origin, callback) => callback(null, origin && allowed.has(origin) ? origin : false),
    methods,
    allowedHeaders,
    credentials: false,
    maxAge: 600
  });
  return (req, res, next) => {
    res.vary('Origin');
    const origin = req.get('Origin');
    if (origin && !allowed.has(origin)) {
      return res.status(403).json({ error: 'Origen no autorizado.' });
    }
    return middleware(req, res, next);
  };
}
