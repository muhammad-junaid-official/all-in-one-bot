import worker from './worker.mjs';
import schema from './schema.mjs';
import { Readable } from 'node:stream';
const requirements=['FIREBASE_API_KEY','SAAS_ADMIN_EMAIL','VAULT_KEY'];
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
function missingConfig(env){
 const gateway=Boolean(env.D1_GATEWAY_URL||env.D1_GATEWAY_TOKEN);
 const missing=[...requirements,...(gateway?['D1_GATEWAY_URL','D1_GATEWAY_TOKEN']:['CF_ACCOUNT_ID','CF_D1_DATABASE_ID','CF_D1_TOKEN'])].filter(k=>!String(env[k]||'').trim());
 if(gateway&&env.D1_GATEWAY_URL&&!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\/query$/i.test(env.D1_GATEWAY_URL))missing.push('D1_GATEWAY_URL (invalid)');
 if(env.CF_ACCOUNT_ID&&!/^[a-f0-9]{32}$/i.test(env.CF_ACCOUNT_ID))missing.push('CF_ACCOUNT_ID (invalid)');
 if(env.CF_D1_DATABASE_ID&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(env.CF_D1_DATABASE_ID))missing.push('CF_D1_DATABASE_ID (invalid)');
 if(env.VAULT_KEY&&Buffer.from(env.VAULT_KEY,'base64').length!==32)missing.push('VAULT_KEY (invalid)');
 return missing;
}
export function makeD1(env,fetcher=fetch){
 const endpoint=env.D1_GATEWAY_URL||('https://api.cloudflare.com/client/v4/accounts/'+env.CF_ACCOUNT_ID+'/d1/database/'+env.CF_D1_DATABASE_ID+'/query');
 async function query(body){
  let response,data;
  try{
   response=await fetcher(endpoint,{method:'POST',headers:{Authorization:'Bearer '+(env.D1_GATEWAY_TOKEN||env.CF_D1_TOKEN),'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});
   data=await response.json();
  }catch{throw new Error('Persistent database request failed.');}
  if(!response.ok||!data.success||!Array.isArray(data.result)||data.result.some(x=>!x.success))throw new Error('Persistent database query failed. Review D1 connection and permissions.');
  return data.result;
 }
 class Statement{
  constructor(sql,params=[]){this.sql=sql;this.params=params;}
  bind(...params){return new Statement(this.sql,params.map(p=>p===undefined?null:p));}
  payload(){return {sql:this.sql,params:this.params};}
  async all(){return (await query(this.payload()))[0];}
  async first(column){const r=(await this.all()).results?.[0]??null;return column&&r?r[column]:r;}
  async run(){return this.all();}
 }
 return {prepare:sql=>new Statement(sql),batch:statements=>query({batch:statements.map(s=>s.payload())}),exec:sql=>query({sql})};
}
let initialization;
function ensureDB(db){
 if(!initialization)initialization=db.exec(schema).catch(e=>{initialization=undefined;throw e;});
 return initialization;
}
const setupPage=()=>new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Zavron Publisher | Deployment setup</title><style>body{font:16px/1.6 system-ui;background:#f5f7fa;color:#16283a;margin:0;display:grid;min-height:100vh;place-items:center}.card{background:white;border:1px solid #e0e6ee;border-radius:16px;max-width:570px;padding:36px;margin:20px;box-shadow:0 10px 40px #18273b12}b{color:#087f73}h1{line-height:1.2;font-size:30px;margin:12px 0}p{color:#506377}.tag{display:inline-block;color:#a26108;background:#fff1d5;padding:4px 10px;border-radius:20px;font-size:13px}a{color:#087f73}code{font-size:13px}</style></head><body><main class="card"><b>Zavron Publisher</b><h1>All-in-One Bot</h1><span class="tag">Deployment setup required</span><p>The Vercel server is running. Your database, secure vault and authentication must be configured before accounts or publishing can be enabled.</p><p>No example traffic, users or article records have been created. Contact the site administrator to finish setup.</p><a href="/api/health">Check deployment health</a></main></body></html>`,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}});
export async function dispatch(request,env=process.env){
 const url=new URL(request.url),path=url.pathname,missing=missingConfig(env);
 if(path==='/api/health'&&request.method==='GET'){
  if(missing.length)return json({status:'setup_required',runtime:'vercel-node',database:'not configured',auth:'not configured',missing});
  try{const db=makeD1(env);await ensureDB(db);await db.prepare('SELECT 1 AS ready').first();return json({status:'ready',runtime:'vercel-node',database:'connected',auth:'configured',signupEnabled:env.SAAS_SIGNUP_ENABLED==='true'});}catch{return json({status:'database_unavailable',runtime:'vercel-node'},503);}
 }
 if(missing.length){
  if(path==='/'||path==='/portal')return setupPage();
  return json({error:'Deployment setup required. Contact the site administrator.'},503);
 }
 const db=makeD1(env);
 // Do not allow managed-host identity header authentication on a public Vercel host.
 const runtime={DB:db,AUTH_MODE:'firebase',FIREBASE_API_KEY:env.FIREBASE_API_KEY,SAAS_ADMIN_EMAIL:env.SAAS_ADMIN_EMAIL,VAULT_KEY:env.VAULT_KEY,SAAS_SIGNUP_ENABLED:env.SAAS_SIGNUP_ENABLED==='true'?'true':'false'};
 try{if(path.startsWith('/api/'))await ensureDB(db);return await worker.fetch(request,runtime);}catch{return json({error:'Backend temporarily unavailable.'},503);}
}
export default async function handler(req,res){
 try{
  const host=String(req.headers.host||'');
  if(!/^[a-z0-9.-]+(?::[0-9]+)?$/i.test(host))throw new Error('Invalid host');
  const url=new URL(req.url,'https://'+host);
  if(url.pathname==='/bot'&&url.searchParams.has('__bot_path')){
   const route=url.searchParams.get('__bot_path')||'';
   if(route.startsWith('/')||route.includes('\\')||route.startsWith('..'))throw new Error('Invalid route');
   url.pathname='/'+route;url.searchParams.delete('__bot_path');
  }
  // Preserve original origin and only pass verified request properties; framework rewrites may pass a routed path.
  const headers=new Headers();
  for(const [k,v] of Object.entries(req.headers))if(v!=null&&!k.toLowerCase().startsWith('oai-authenticated-'))headers.set(k,Array.isArray(v)?v.join(', '):v);
  const init={method:req.method||'GET',headers};
  if(!['GET','HEAD'].includes(init.method)){const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>2*1024*1024){res.statusCode=413;res.end('Request too large');return;}chunks.push(c);}init.body=Buffer.concat(chunks);}
  const response=await dispatch(new Request(url,init));res.statusCode=response.status;
  for(const [k,v] of response.headers)res.setHeader(k,v);
  if(req.method==='HEAD'||!response.body){res.end();return;}
  Readable.fromWeb(response.body).pipe(res);
 }catch{if(!res.headersSent){res.statusCode=500;res.setHeader('content-type','application/json');res.end(JSON.stringify({error:'Server error.'}));}else res.end();}
}
