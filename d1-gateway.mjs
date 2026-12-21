// Single-database gateway. Attach only the selected D1 database as DB and a generated secret GATEWAY_TOKEN.
// The production Vercel backend is the only authorized client; never expose this token to a browser.
const send=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function authorized(request,env){
 const got=request.headers.get('Authorization')||'';
 if(!env.GATEWAY_TOKEN||!got.startsWith('Bearer '))return false;
 const enc=new TextEncoder(),a=await crypto.subtle.digest('SHA-256',enc.encode(got.slice(7))),b=await crypto.subtle.digest('SHA-256',enc.encode(env.GATEWAY_TOKEN));
 const aa=new Uint8Array(a),bb=new Uint8Array(b);let delta=0;for(let i=0;i<aa.length;i++)delta|=aa[i]^bb[i];return delta===0;
}
export default {async fetch(request,env){
 if(new URL(request.url).pathname!=='/query'||request.method!=='POST')return send({success:false},404);
 if(!await authorized(request,env))return send({success:false},401);
 try{
  const body=await request.text();if(body.length>2*1024*1024)return send({success:false},413);
  const q=JSON.parse(body),items=Array.isArray(q.batch)?q.batch:[q];
  if(items.length<1||items.length>100)return send({success:false},400);
  if(items.some(x=>typeof x.sql!=='string'||x.sql.length>100000||x.params!=null&&!Array.isArray(x.params)))return send({success:false},400);
  // Vercel schema initialization sends a known SQL migration script. D1 prepared batch is atomic.
  if(!q.batch&&!q.params){
   const statements=q.sql.replace(/^\s*--[^\n]*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean);
   if(statements.length>100)return send({success:false},400);
   return send({success:true,result:await env.DB.batch(statements.map(s=>env.DB.prepare(s)))});
  }
  const prepared=items.map(x=>env.DB.prepare(x.sql).bind(...(x.params||[])));
  const result=q.batch?await env.DB.batch(prepared):[await prepared[0].all()];
  return send({success:true,result});
 }catch{return send({success:false},500);}
}};
