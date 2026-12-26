import {createServer} from 'node:http';
import {randomBytes,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {requireValue} from './store.js';
import {routes} from './channels.js';
import {safeEqual,roles,permitted,verifyTotp,csvCell,decodeBase32} from './security.js';
const publicDir=new URL('../public/',import.meta.url);
const assets={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
const hash=s=>createHash('sha256').update(String(s)).digest('hex');
const cookie=(token,secure,age=28800)=>'session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':'');
export function createWeb(env,store,pay){
 requireValue((env.ADMIN_PASSWORD||'').length>=24&&(env.ADMIN_PASSWORD||'').length<=256,'ADMIN_PASSWORD must have 24–256 characters');
 const secure=env.SECURE_COOKIE==='true',requireMfa=env.REQUIRE_2FA==='true';
 requireValue(!requireMfa||env.ADMIN_TOTP_SECRET,'ADMIN_TOTP_SECRET is required when REQUIRE_2FA=true');
 if(env.ADMIN_TOTP_SECRET)requireValue(decodeBase32(env.ADMIN_TOTP_SECRET).length>=16,'ADMIN_TOTP_SECRET must decode to at least 16 bytes');
 const sessions=new Map(),attempts=new Map(),apiHits=new Map();
 function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
 async function body(req){const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>256000)throw new Error('Request too large');chunks.push(c)}return Buffer.concat(chunks)}
 async function json(req){requireValue(String(req.headers['content-type']||'').split(';')[0]==='application/json','JSON content type required');const data=JSON.parse(await body(req));requireValue(data&&typeof data==='object'&&!Array.isArray(data),'Invalid JSON object');return data}
 function bump(map,k,limit,window){const now=Date.now();let a=map.get(k);if(!a||a.until<=now)a={count:0,until:now+window};a.count++;map.set(k,a);return a.count<=limit}
 function invalidate(username){for(const [k,v] of sessions)if(v.username===username)sessions.delete(k)}
 function sessionOk(session){if(!session||session.expires<Date.now()||session.idle<Date.now())return false;if(session.username==='owner')return true;const member=store.staffInfo(session.username);return member?.active===1&&member.revision===session.revision&&member.role===session.role}
 function access(session,page){return roles[session.role]?.includes(page)}
 function stateFor(session){const p=x=>access(session,x),stats=store.stats(),financial=p('reports');return {csrf:session.csrf,name:env.STORE_NAME||'Shadow Store',user:session.username,role:session.role,pages:roles[session.role],stats:financial?stats:{stock:p('products')?stats.stock:null,pending:null,sales:{revenue:null,cost:null,orders:null},customers:null},products:p('products')?store.products():[],orders:p('orders')?store.orders():[],coupons:p('coupons')?store.coupons():[],logs:p('logs')?store.logs():[],tickets:p('tickets')?store.tickets():[],reviews:p('customers')?store.reviews():[],gateway:pay.enabled,manual:!!env.MANUAL_UPI,settings:p('security')?store.settings():null,blocked:p('security')?store.blocked():[],team:p('team')?store.staff():[],report:financial?store.report(30):null,refunds:p('orders')?store.refunds():[],notes:p('orders')?store.notes():[],dualApproval:!!store.settings().dualApproval,ownerMfa:Boolean(env.ADMIN_TOTP_SECRET),requireMfa,ownerGate:store.ownerGate,channelRoutes:p('channels')?store.community.bindings():routes.filter(r=>r.mode==='catalog').map(r=>({...r,channel:null})),outbox:p('channels')?store.community.outbox():[],outboxPending:p('channels')?store.community.pending():null,polls:p('channels')?store.community.polls():[]}}
 const server=createServer({requestTimeout:20000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
   res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
   if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
   try{const url=new URL(req.url,'http://localhost'),path=url.pathname,method=req.method;
   if(method==='GET'&&Object.hasOwn(assets,path)){const [file,mime]=assets[path];res.writeHead(200,{'Content-Type':mime});return res.end(readFileSync(fileURLToPath(new URL(file,publicDir))))}
   if(method==='GET'&&path==='/health')return send(res,200,{ok:true});
   if(method==='POST'&&path==='/webhooks/razorpay'){const raw=await body(req);try{await pay.webhook(raw,req.headers['x-razorpay-signature']);return send(res,200,{ok:true})}catch(e){console.error('Webhook rejected:',e.message);return send(res,e.message==='Invalid webhook signature'?401:409,{error:'Webhook not accepted'})}}
   if(path.startsWith('/api/')&&req.headers['sec-fetch-site']==='cross-site')return send(res,403,{error:'Cross-site request blocked'});
   if(path==='/api/login'&&method==='POST'){
    const ip=req.socket.remoteAddress,now=Date.now();
    if(!bump(attempts,'ip:'+ip,10,600000))return send(res,429,{error:'Too many attempts; retry later'});
    const b=await json(req),username=String(b.username||'owner').toLowerCase().trim();
    if(!/^[a-z0-9_-]{3,32}$/.test(username)||typeof b.password!=='string'||b.password.length>256)return send(res,401,{error:'Invalid login'});
    if(!bump(attempts,'user:'+username,8,600000))return send(res,429,{error:'Too many attempts; retry later'});
    let identity=username==='owner'?(safeEqual(b.password,env.ADMIN_PASSWORD)?{username:'owner',role:'owner',revision:1,totpSecret:env.ADMIN_TOTP_SECRET||''}:null):store.authStaff(username,b.password);
    if(identity&&(identity.totpSecret||requireMfa)){const c=identity.totpSecret&&verifyTotp(identity.totpSecret,b.code);if(c===false||c===''||!store.consumeTotp(username,c))identity=null}
    if(!identity){store.audit('auth','login.failed',username);return send(res,401,{error:'Invalid login or authenticator code'})}
    attempts.delete('user:'+username);attempts.delete('ip:'+ip);invalidate(username);
    const token=randomBytes(32).toString('hex'),csrf=randomBytes(24).toString('hex');sessions.set(hash(token),{username,role:identity.role,revision:identity.revision,csrf,expires:now+28800000,idle:now+1800000});res.setHeader('Set-Cookie',cookie(token,secure));store.audit('web:'+username,'login.success',identity.role);return send(res,200,{csrf});
   }
   const token=(req.headers.cookie||'').match(/(?:^|;\s*)session=([a-f0-9]{64})(?:;|$)/)?.[1],tokenHash=token?hash(token):null;const session=sessions.get(tokenHash);
   if(!sessionOk(session)){if(tokenHash)sessions.delete(tokenHash);return send(res,401,{error:'Sign in required'})}
   if(!bump(apiHits,session.username,180,60000))return send(res,429,{error:'Request limit reached'});
   session.idle=Date.now()+1800000;
   if(method==='GET'&&path==='/api/state')return send(res,200,stateFor(session));
   if(method==='GET'&&path==='/api/report'){if(!access(session,'reports'))return send(res,403,{error:'Not permitted'});return send(res,200,store.report(Number(url.searchParams.get('days')||30)))}
   if(method==='GET'&&path==='/api/export'){
    if(!access(session,'orders'))return send(res,403,{error:'Not permitted'});
    const columns=['id','customer','name','quantity','total','cost','refunded','method','status','created','paid','owner_confirmed_by','owner_confirmed_at'];
    const rows=store.orderList(10000);const csv=[columns.map(csvCell).join(','),...rows.map(r=>columns.map(k=>csvCell(r[k])).join(','))].join('\r\n');
    store.audit('web:'+session.username,'orders.export',rows.length);res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="vikku-orders.csv"'});return res.end(csv);
   }
   if(method==='POST'&&!safeEqual(req.headers['x-csrf-token'],session.csrf))return send(res,403,{error:'CSRF validation failed'});
   if(method==='POST'&&path==='/api/logout'){sessions.delete(tokenHash);res.setHeader('Set-Cookie',cookie('',secure,0));store.audit('web:'+session.username,'logout','session');return send(res,200,{ok:true})}
   if(method==='POST'&&path==='/api/action'){const b=await json(req);if(!permitted(session.role,b.action))return send(res,403,{error:'Not permitted for this staff role'});const actor='web:'+session.username;let message='Changes saved.';switch(b.action){
     case 'product':store.product(actor,b);break;
     case 'stock':store.addStock(actor,b.id,b.items);break;
     case 'remove':store.removeStock(actor,b.id,b.quantity);break;
     case 'coupon':store.coupon(actor,b.code,b.percent,b.remaining,b.active,b.expires,b.min_total,b.per_customer);break;
     case 'approve':{const result=store.approveManual(actor,b.id);message=result.status==='owner_review'?'Staff review complete. Awaiting owner confirmation.':result.status==='paid'?'Payment approved.':'First review saved. A different reviewer must check using the dashboard.';break}
     case 'confirmOwner':{const result=store.confirmOwner(actor,b.id);message='Owner confirmed '+result.id+'. Staff notifications queued and delivery unlocked.';break}
     case 'bindChannel':store.community.bind(actor,b.route,b.channel);break;
     case 'channelPost':store.community.post(actor,b.route,b.message,b.delay||0);break;
     case 'cancel':{const o=store.order(b.id);requireValue(o,'Order not found');if(o.method==='razorpay')await pay.cancel(actor,o);else store.cancel(actor,o.id);break}
     case 'attach':{const o=store.order(b.id);requireValue(o,'Order not found');await pay.attach(o,b.linkId);store.audit(actor,'gateway.attach',o.id);break}
     case 'reconcile':{const o=store.order(b.id);requireValue(o,'Order not found');await pay.reconcile(o);break}
     case 'refund':store.refund(actor,b.id,b.amount,b.reference,b.reason);message='External refund recorded; no transfer was initiated.';break;
     case 'note':store.note(actor,b.id,b.note);break;
     case 'block':store.block(actor,b.customer,b.reason);break;
     case 'unblock':store.unblock(actor,b.id);break;
     case 'settings':store.configure(actor,b);break;
     case 'staff':{if(requireMfa)requireValue(b.totpSecret||store.staff().some(x=>x.username===String(b.username).toLowerCase()&&x.mfa),'Authenticator secret required');store.setStaff(actor,b.username,b.role,b.password,b.totpSecret);invalidate(String(b.username).toLowerCase());break}
     case 'disableStaff':store.disableStaff(actor,b.id);invalidate(b.id);break;
   }return send(res,200,{ok:true,message})}
   return send(res,404,{error:'Not found'});
   }catch(e){console.error('Web operation:',e.message);if(!res.headersSent)send(res,400,{error:e.message.length<180?e.message:'Request failed'});else res.end()}
 });
 const prune=setInterval(()=>{const now=Date.now();for(const [k,v] of sessions)if(v.expires<now||v.idle<now)sessions.delete(k);for(const m of [attempts,apiHits])for(const [k,v] of m)if(v.until<now)m.delete(k)},60000);prune.unref();server.on('close',()=>clearInterval(prune));return server;
}
