import { mkdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const dir='.vercel/output', fn=dir+'/functions/bot.func';
const source='all-in-one-bot-saas-v16.zip';
rmSync(dir,{recursive:true,force:true});
mkdirSync(fn,{recursive:true});
const extract=name=>execFileSync('unzip',['-p',source,name],{maxBuffer:8*1024*1024});
writeFileSync(fn+'/worker.mjs',extract('worker/index.js'));
const schema=extract('drizzle/0000_projects.sql').toString()+'\n'+extract('drizzle/0001_saas.sql').toString();
// The portable deployment must not grant admin rights from any existing project row.
const cleanSchema=schema.replace(/-- Preserve existing workspace ownership[^\n]*\nINSERT OR IGNORE INTO saas_accounts[\s\S]*?LIMIT 1;/,'');
writeFileSync(fn+'/schema.mjs','export default '+JSON.stringify(cleanSchema)+';\n');
copyFileSync('vercel-handler.mjs',fn+'/serve.mjs');
writeFileSync(fn+'/.vc-config.json',JSON.stringify({runtime:'nodejs22.x',handler:'serve.mjs',launcherType:'Nodejs',shouldAddHelpers:false,maxDuration:300}));
writeFileSync(dir+'/config.json',JSON.stringify({version:3,routes:[{src:'^/(.*)$',dest:'/bot?__bot_path=$1'}]}));
console.log('Created Vercel Build Output API v3 with server-side Firebase authentication and persistent D1 setup.');
