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
    if(origin==='http://127.0.0.1:1430'){
      const requested=req.method==='OPTIONS'?req.get('Access-Control-Request-Method'):req.method;
      if(!['GET','OPTIONS'].includes(requested||'OPTIONS'))return res.status(403).json({error:'El origen de desarrollo admite exclusivamente consultas GET.',category:'development_read_only'});
      return cors({origin,methods:['GET'],allowedHeaders:['Accept','Authorization'],credentials:false,maxAge:600})(req,res,next);
    }
    return middleware(req, res, next);
  };
}
