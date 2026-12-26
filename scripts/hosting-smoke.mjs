import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
const volume=await mkdtemp(join(tmpdir(),'shadow-railway-'));
const socket=createServer();
await new Promise((res,rej)=>socket.once('error',rej).listen(0,'127.0.0.1',res));
const port=socket.address().port;await new Promise(res=>socket.close(res));
const password=randomBytes(24).toString('hex'),stockKey=randomBytes(32).toString('hex');
const env={...process.env,PATH:process.env.PATH,RAILWAY_PROJECT_ID:'test-project',RAILWAY_VOLUME_MOUNT_PATH:volume,PORT:String(port),STOCK_KEY:stockKey,ADMIN_PASSWORD:password,DISCORD_TOKEN:'',DISCORD_CLIENT_ID:'',DISCORD_GUILD_ID:'',OWNER_USER_IDS:'',RAZORPAY_KEY_ID:'',RAZORPAY_KEY_SECRET:'',RAZORPAY_WEBHOOK_SECRET:'',REQUIRE_2FA:'false',ADMIN_TOTP_SECRET:'',BACKUP_INTERVAL_MINUTES:'0'};
for(const key of ['HOST','DB_PATH','BACKUP_DIR','SECURE_COOKIE'])delete env[key];
const proc=spawn(process.execPath,['src/index.js'],{env,stdio:['ignore','pipe','pipe']});
let output='';proc.stdout.on('data',b=>output+=b);proc.stderr.on('data',b=>output+=b);
try{
 const base='http://127.0.0.1:'+port;
 let health;
 for(let i=0;i<80;i++){try{health=await fetch(base+'/health');if(health.ok)break}catch{}if(proc.exitCode!==null)throw Error('App exited early: '+output);await new Promise(r=>setTimeout(r,100))}
 assert.ok(health?.ok,'Health endpoint is unavailable: '+output);assert.equal((await health.json()).ok,true);
 assert.ok((await stat(join(volume,'store.sqlite'))).isFile());
 const root=await fetch(base+'/');assert.equal(root.status,200);assert.match(await root.text(),/Shadow Store|Vikku Commerce/i);
 const login=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'owner',password})});
 assert.equal(login.status,200);const cookie=login.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);
 const state=await fetch(base+'/api/state',{headers:{Cookie:cookie.split(';')[0]}});assert.equal(state.status,200);assert.equal((await state.json()).role,'owner');
 console.log('PASS: Railway-like container starts, health and dashboard respond, volume database created, secure owner login works.');
}finally{if(proc.exitCode===null){proc.kill('SIGTERM');await new Promise(r=>proc.once('exit',r))}await rm(volume,{recursive:true,force:true})}
