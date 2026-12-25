'use strict';
// Vercel Node function. No secrets, email, or raw client IP in logs/responses.
const {createHmac} = require('node:crypto');
const {isIP} = require('node:net');
const PATHS = new Set(['/calculators/board-foot/','/calculators/lumber-cost/','/calculators/price-comparison/','/calculators/linear-feet/','/calculators/shiplap/','/calculators/project-estimator/']);
const bodyLimit = 1024;
function normalizedNetwork(raw) {
  // Vercel's single overwritten x-vercel-forwarded-for value only.
  if (typeof raw !== 'string' || raw !== raw.trim() || raw.includes('%') || !isIP(raw)) return null;
  if (isIP(raw) === 4) return raw;
  // WHATWG URL normalizes IPv6 spelling; use /64 to prevent trivial address rotation.
  const ip = new URL('http://[' + raw + ']/').hostname.slice(1,-1);
  const [before, after] = ip.split('::');
  const a = before ? before.split(':') : [], b = after ? after.split(':') : [];
  const groups = after === undefined ? a : [...a,...Array(8-a.length-b.length).fill('0'),...b];
  if (groups.length !== 8) return null;
  const n = groups.map(x=>parseInt(x,16));
  if (n.slice(0,5).every(x=>x===0) && n[5]===65535) return [n[6]>>8,n[6]&255,n[7]>>8,n[7]&255].join('.');
  return n.slice(0,4).map(x=>x.toString(16)).join(':')+'::/64';
}
function keyForNetwork(ip, secret, now) {
  // Rotate on UTC days. Rate table cleans expired hashes automatically.
  return createHmac('sha256',secret).update(now.toISOString().slice(0,10)+'|'+ip).digest('hex');
}
function config(env) {
  const {BFI_PRINT_SUPABASE_URL:url,BFI_PRINT_SUPABASE_KEY:key,BFI_PRINT_RATE_SECRET:secret,BFI_PRINT_ALLOWED_ORIGIN:origin} = env;
  try {
    const db = new URL(url), site = new URL(origin);
    if (db.protocol !== 'https:' || !/^[a-z0-9]+\.supabase\.co$/.test(db.hostname) || db.origin !== url || db.username || db.password) return null;
    if (site.protocol !== 'https:' || site.origin !== origin || site.username || site.password) return null;
    if (typeof key !== 'string' || !(/^(sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_=-]+\.[A-Za-z0-9_=-]+\.[A-Za-z0-9_=-]+)$/.test(key)) || typeof secret !== 'string' || secret.length < 32) return null;
    return {url,key,secret,origin};
  } catch { return null; }
}
function createHandler({env=process.env,fetcher=globalThis.fetch,now=()=>new Date()}={}) {
  return async function handler(req,res) {
    const finish=(status,body)=>{
      res.setHeader('Cache-Control','no-store');
      res.setHeader('X-Content-Type-Options','nosniff');
      return res.status(status).json(body);
    };
    if (req.method !== 'POST') {res.setHeader('Allow','POST');return finish(405,false);}
    const settings = config(env);
    if (!settings) return finish(503,false);
    if (req.headers.origin !== settings.origin || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return finish(403,false);
    if (typeof req.headers['content-type'] !== 'string' || req.headers['content-type'].split(';')[0].trim().toLowerCase() !== 'application/json') return finish(415,false);
    const len = req.headers['content-length'];
    if (len !== undefined && (!/^\d+$/.test(String(len)) || Number(len)>bodyLimit)) return finish(413,false);
    let body;
    try {
      if (typeof req.body === 'string' && Buffer.byteLength(req.body)>bodyLimit) return finish(413,false);
      body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!body || Array.isArray(body) || typeof body !== 'object') return finish(400,false);
      if (Buffer.byteLength(JSON.stringify(body))>bodyLimit) return finish(413,false);
    } catch { return finish(400,false); }
    if (Object.keys(body).sort().join(',') !== 'p_email,p_source_page' || typeof body.p_email !== 'string' || typeof body.p_source_page !== 'string') return finish(400,false);
    const email = body.p_email.trim().toLowerCase();
    if (email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !PATHS.has(body.p_source_page)) return finish(400,false);
    const network = normalizedNetwork(req.headers['x-vercel-forwarded-for']);
    if (!network) return finish(503,false); // do not trust arbitrary client headers as fallback
    const networkHash = keyForNetwork(network,settings.secret,now());
    const headers = {'apikey':settings.key,'Content-Type':'application/json'};
    if (settings.key.startsWith('eyJ')) headers.Authorization = 'Bearer '+settings.key;
    const abort=new AbortController(), timer=setTimeout(()=>abort.abort(),8000);
    try {
      const response=await fetcher(settings.url+'/rest/v1/rpc/bfi_prepare_calculator_print_v2',{
        method:'POST', headers, signal:abort.signal,
        body:JSON.stringify({p_email:email,p_source_page:body.p_source_page === '/calculators/project-estimator/' ? '/calculators/' : body.p_source_page,p_network_hash:networkHash})
      });
      if (!response.ok) return finish(503,false);
      const verdict=await response.json();
      if (verdict===true) return finish(200,true);
      if (verdict===false) return finish(429,false);
      return finish(503,false);
    } catch { return finish(503,false); }
    finally { clearTimeout(timer); }
  };
}
module.exports=createHandler();
module.exports.createHandler=createHandler;
module.exports.normalizedNetwork=normalizedNetwork;
module.exports.keyForNetwork=keyForNetwork;
