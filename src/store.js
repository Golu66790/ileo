import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, createCipheriv, createDecipheriv, createHmac } from 'node:crypto';
import { mkdirSync,chmodSync } from 'node:fs';
import { dirname } from 'node:path';
import { hashPassword,verifyPassword,decodeBase32 } from './security.js';
import {createCommunity} from './community.js';
import {catalogKeys} from './channels.js';
export const money = n => '₹'+(n/100).toFixed(2);
export const requireValue = (ok, message) => { if(!ok) throw new Error(message); };
const clean=(v,max=160)=>{requireValue(typeof v==='string' && v.trim().length>0 && v.trim().length<=max,'Invalid text');return v.trim()};
const int=(v,min,max)=>{requireValue(Number.isSafeInteger(v)&&v>=min&&v<=max,'Invalid number');return v};
export function createStore(path,key,{ownerGate=true,ownerIds=[]}={}){
  const ownerSet=new Set(ownerIds.map(String));
  const isOwner=actor=>actor==='web:owner'||(typeof actor==='string'&&actor.startsWith('discord:')&&ownerSet.has(actor.slice(8)));
  requireValue(/^[a-f0-9]{64}$/i.test(key||''),'STOCK_KEY must be 64 hexadecimal characters');
  if(path!==':memory:') mkdirSync(dirname(path),{recursive:true,mode:0o700});
  const db=new DatabaseSync(path);
  if(path!==':memory:')chmodSync(path,0o600);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, low INTEGER NOT NULL DEFAULT 3);
  CREATE TABLE IF NOT EXISTS coupons(code TEXT PRIMARY KEY, percent INTEGER NOT NULL, remaining INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, customer TEXT NOT NULL, product INTEGER NOT NULL REFERENCES products(id), name TEXT NOT NULL, quantity INTEGER NOT NULL, total INTEGER NOT NULL, cost INTEGER NOT NULL, coupon TEXT REFERENCES coupons(code), method TEXT NOT NULL, status TEXT NOT NULL, ref TEXT UNIQUE, link_id TEXT UNIQUE, link_url TEXT, created INTEGER NOT NULL, paid INTEGER, notified INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS stock(id INTEGER PRIMARY KEY, product INTEGER NOT NULL REFERENCES products(id), payload TEXT NOT NULL, order_id TEXT REFERENCES orders(id), state TEXT NOT NULL DEFAULT 'available');
  CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS tickets(channel TEXT PRIMARY KEY, customer TEXT NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL, topic TEXT NOT NULL);
  CREATE UNIQUE INDEX IF NOT EXISTS single_ticket ON tickets(customer) WHERE status='open';
  CREATE TABLE IF NOT EXISTS reviews(order_id TEXT PRIMARY KEY REFERENCES orders(id), rating INTEGER NOT NULL, comment TEXT NOT NULL, created INTEGER NOT NULL);
  `);
  db.exec(`CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS blocklist(customer TEXT PRIMARY KEY,reason TEXT NOT NULL,actor TEXT NOT NULL,created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS staff_accounts(username TEXT PRIMARY KEY,role TEXT NOT NULL,password_hash TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,revision INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS manual_approvals(order_id TEXT NOT NULL REFERENCES orders(id),actor TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(order_id,actor));
  CREATE TABLE IF NOT EXISTS refunds(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id),amount INTEGER NOT NULL,reference TEXT NOT NULL UNIQUE,reason TEXT NOT NULL,actor TEXT NOT NULL,at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS order_notes(id INTEGER PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id),actor TEXT NOT NULL,note TEXT NOT NULL,at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS watchers(customer TEXT NOT NULL,product INTEGER NOT NULL REFERENCES products(id),created INTEGER NOT NULL,PRIMARY KEY(customer,product));
  CREATE TABLE IF NOT EXISTS auth_totp(username TEXT PRIMARY KEY,counter INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS order_customer_status ON orders(customer,status,created);
  CREATE INDEX IF NOT EXISTS order_paid_date ON orders(status,paid);
  CREATE INDEX IF NOT EXISTS stock_lookup ON stock(product,state);
  `);
  const q=(s,...a)=>db.prepare(s).all(...a), one=(s,...a)=>db.prepare(s).get(...a), run=(s,...a)=>db.prepare(s).run(...a);
  function tx(fn){db.exec('BEGIN IMMEDIATE');try{const x=fn();db.exec('COMMIT');return x}catch(e){db.exec('ROLLBACK');throw e}}
  function column(table,name,definition){if(!q('PRAGMA table_info('+table+')').some(c=>c.name===name))db.exec('ALTER TABLE '+table+' ADD COLUMN '+name+' '+definition)}
  column('products','category',"TEXT NOT NULL DEFAULT 'General'");
  column('products','max_per_customer','INTEGER NOT NULL DEFAULT 0');
  column('products','featured','INTEGER NOT NULL DEFAULT 0');
  column('products','channel_key',"TEXT NOT NULL DEFAULT ''");
  column('orders','verified_at','INTEGER');
  column('orders','owner_confirmed_at','INTEGER');
  column('orders','owner_confirmed_by','TEXT');
  column('tickets','kind',"TEXT NOT NULL DEFAULT 'support'");
  column('stock','fingerprint','TEXT');
  column('staff_accounts','totp_cipher','TEXT');
  column('orders','dm_attempted','INTEGER NOT NULL DEFAULT 0');
  column('orders','role_done','INTEGER NOT NULL DEFAULT 0');
  column('orders','log_done','INTEGER NOT NULL DEFAULT 0');
  column('orders','notify_after','INTEGER NOT NULL DEFAULT 0');
  column('coupons','expires','INTEGER NOT NULL DEFAULT 0');
  column('coupons','min_total','INTEGER NOT NULL DEFAULT 0');
  column('coupons','per_customer','INTEGER NOT NULL DEFAULT 0');
  db.exec('CREATE INDEX IF NOT EXISTS stock_fingerprint ON stock(fingerprint)');
  const fingerprint=s=>createHmac('sha256',Buffer.from(key,'hex')).update('stock-v2\0'+s).digest('hex');
  function encrypt(s){const iv=randomBytes(12), c=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv);const data=Buffer.concat([c.update(s,'utf8'),c.final()]);return [iv,c.getAuthTag(),data].map(b=>b.toString('base64')).join('.')}
  function decrypt(s){const [iv,tag,data]=s.split('.').map(x=>Buffer.from(x,'base64'));const d=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv);d.setAuthTag(tag);return Buffer.concat([d.update(data),d.final()]).toString('utf8')}
  const keyCheck=fingerprint('database-key-check');const previous=one("SELECT value FROM settings WHERE key='keycheck'");requireValue(!previous||previous.value===keyCheck,'STOCK_KEY does not match this database');
  if(!previous){const existing=one('SELECT payload FROM stock LIMIT 1');if(existing)decrypt(existing.payload);run("INSERT INTO settings VALUES('keycheck',?)",keyCheck)}
  // Backfill keyed fingerprints without exposing or deleting existing stock.
  tx(()=>{for(const row of q('SELECT id,payload FROM stock WHERE fingerprint IS NULL'))run('UPDATE stock SET fingerprint=? WHERE id=?',fingerprint(decrypt(row.payload)),row.id)});
  const defaults={maintenance:0,maxPending:3,cooldown:0,minAccountDays:0,dualApproval:0};
  function settings(){const values={...defaults};for(const r of q('SELECT * FROM settings'))if(r.key in defaults)values[r.key]=Number(r.value);return values}
  function configure(actor,values){const current=settings();for(const [name,max] of Object.entries({maintenance:1,maxPending:10,cooldown:3600,minAccountDays:365,dualApproval:1}))if(values[name]!==undefined)current[name]=int(values[name],name==='maxPending'?1:0,max);return tx(()=>{for(const [name,value] of Object.entries(current))run('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',name,String(value));audit(actor,'settings.update',JSON.stringify(current));return current})}
  const audit=(actor,action,detail)=>{run('INSERT INTO audit(at,actor,action,detail) VALUES(?,?,?,?)',Date.now(),String(actor),action,String(detail));if(['product.write','stock.add','stock.remove','coupon.write','customer.block','customer.unblock','staff.write','staff.disable','order.note','refund.record','settings.update'].includes(action))community.enqueue('staff-logs','post',{message:action+' · '+String(actor)+' · '+String(detail).slice(0,300)})};
  const community=createCommunity(db,audit,tx);
  const emit=(route,kind,payload)=>community.enqueue(route,kind,payload);
  const order=id=>one('SELECT o.*,coalesce((SELECT sum(amount) FROM refunds WHERE order_id=o.id),0) AS refunded,(SELECT count(*) FROM manual_approvals WHERE order_id=o.id) AS approvals FROM orders o WHERE id=?',String(id));
  const products=()=>q(`SELECT p.*, (SELECT count(*) FROM stock s WHERE s.product=p.id AND state='available') AS available,
   (SELECT count(*) FROM stock s WHERE s.product=p.id AND state='reserved') AS reserved,
   (SELECT count(*) FROM stock s WHERE s.product=p.id AND state='sold') AS sold FROM products p ORDER BY p.featured DESC,p.id DESC`);
  function product(actor,{id,name,description,price,cost,active=1,low=3,category='General',max_per_customer=0,featured=0,channel_key=''}){
    name=clean(name,100);description=clean(description,500);price=int(price,100,100000000);cost=int(cost,0,100000000);low=int(low,0,10000);active=int(active,0,1);category=clean(category,50);max_per_customer=int(max_per_customer,0,10000);featured=int(featured,0,1);requireValue(channel_key===''||catalogKeys.has(channel_key),'Invalid catalog channel');
    return tx(()=>{let result;if(id){requireValue(one('SELECT id FROM products WHERE id=?',id),'Product not found');run('UPDATE products SET name=?,description=?,price=?,cost=?,active=?,low=?,category=?,max_per_customer=?,featured=?,channel_key=? WHERE id=?',name,description,price,cost,active,low,category,max_per_customer,featured,channel_key,id);result=id}else result=Number(run('INSERT INTO products(name,description,price,cost,active,low,category,max_per_customer,featured,channel_key) VALUES(?,?,?,?,?,?,?,?,?,?)',name,description,price,cost,active,low,category,max_per_customer,featured,channel_key).lastInsertRowid);audit(actor,'product.write',result);return result});
  }
  function addStock(actor,id,items){requireValue(Array.isArray(items)&&items.length>0&&items.length<=500,'Add 1–500 units');return tx(()=>{requireValue(one('SELECT id FROM products WHERE id=?',id),'Product not found');for(const i of items){const value=clean(i,4000),fp=fingerprint(value);requireValue(!one('SELECT id FROM stock WHERE fingerprint=?',fp),'Duplicate digital stock unit');run('INSERT INTO stock(product,payload,fingerprint) VALUES(?,?,?)',id,encrypt(value),fp)}audit(actor,'stock.add',id+':'+items.length);const p=one('SELECT name,channel_key FROM products WHERE id=?',id);emit(p.channel_key==='game-keys'?'restock-game-keys':'restock','restock',{name:p.name,quantity:items.length});return items.length})}
  function removeStock(actor,id,n){return tx(()=>{const rows=q("SELECT id FROM stock WHERE product=? AND state='available' ORDER BY id DESC LIMIT ?",id,int(n,1,500));requireValue(rows.length===n,'Not enough available units');for(const r of rows)run('DELETE FROM stock WHERE id=?',r.id);audit(actor,'stock.remove',id+':'+n)})}
  function coupon(actor,code,percent,remaining,active=1,expires=0,min_total=0,per_customer=0){code=clean(code,32).toUpperCase();requireValue(/^[A-Z0-9_-]+$/.test(code),'Invalid coupon');return tx(()=>{run('INSERT INTO coupons(code,percent,remaining,active,expires,min_total,per_customer) VALUES(?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET percent=excluded.percent,remaining=excluded.remaining,active=excluded.active,expires=excluded.expires,min_total=excluded.min_total,per_customer=excluded.per_customer',code,int(percent,1,90),int(remaining,0,100000),int(active,0,1),int(expires,0,8640000000000000),int(min_total,0,1000000000),int(per_customer,0,10000));audit(actor,'coupon.write',code)})}
  function buy(customer,productId,quantity,code,method,accountCreated=0){
    int(quantity,1,10);requireValue(['manual','razorpay'].includes(method),'Invalid method');
    return tx(()=>{const cfg=settings(),now=Date.now();requireValue(!cfg.maintenance,'Store is temporarily paused');requireValue(!one('SELECT customer FROM blocklist WHERE customer=?',customer),'Purchases unavailable for this account; contact support');
      requireValue(!cfg.minAccountDays||(accountCreated>0&&now-accountCreated>=cfg.minAccountDays*86400000),'Your Discord account is too new to purchase');
      requireValue(one("SELECT count(*) AS n FROM orders WHERE customer=? AND status IN ('pending','review','owner_review')",customer).n<cfg.maxPending,'Too many pending orders');
      requireValue(!cfg.cooldown||!one('SELECT id FROM orders WHERE customer=? AND created>?',customer,now-cfg.cooldown*1000),'Please wait before placing another order');
      const p=one('SELECT * FROM products WHERE id=? AND active=1',productId);requireValue(p,'Product unavailable');
      if(p.max_per_customer)requireValue(one("SELECT coalesce(sum(quantity),0) AS n FROM orders WHERE customer=? AND product=? AND status<>'cancelled'",customer,productId).n+quantity<=p.max_per_customer,'Customer purchase limit reached');
      const rows=q("SELECT id FROM stock WHERE product=? AND state='available' ORDER BY id LIMIT ?",productId,quantity);requireValue(rows.length===quantity,'Insufficient stock');
      let total=p.price*quantity;let c=null;if(code){c=one('SELECT * FROM coupons WHERE code=? AND active=1 AND remaining>0',String(code).trim().toUpperCase());requireValue(c&&(!c.expires||c.expires>now)&&total>=c.min_total,'Invalid, expired or ineligible coupon');if(c.per_customer)requireValue(one("SELECT count(*) AS n FROM orders WHERE customer=? AND coupon=? AND status<>'cancelled'",customer,c.code).n<c.per_customer,'Coupon customer limit reached');total=Math.max(100,Math.round(total*(100-c.percent)/100));run('UPDATE coupons SET remaining=remaining-1 WHERE code=?',c.code)}
      const id='VK-'+randomUUID().replaceAll('-','').slice(0,20);
      run("INSERT INTO orders(id,customer,product,name,quantity,total,cost,coupon,method,status,created) VALUES(?,?,?,?,?,?,?,?,?,'pending',?)",id,customer,productId,p.name,quantity,total,p.cost*quantity,c?.code??null,method,Date.now());
      for(const s of rows)run("UPDATE stock SET state='reserved',order_id=? WHERE id=?",id,s.id);audit(customer,'order.create',id);emit('order-management','order',{id,stage:'created'});return order(id);
    });
  }
  function setLink(id,link){requireValue(typeof link.id==='string'&&typeof link.short_url==='string'&&link.short_url.startsWith('https://'),'Gateway response invalid');const result=run("UPDATE orders SET link_id=?,link_url=? WHERE id=? AND method='razorpay' AND status='pending' AND (link_id IS NULL OR link_id=?)",link.id,link.short_url,id,link.id);requireValue(result.changes===1,'Order or payment link changed')}
  function submit(customer,id,ref){ref=clean(ref,80).toUpperCase();requireValue(/^[A-Z0-9_-]{6,80}$/.test(ref),'Enter a valid transaction reference');return tx(()=>{const o=order(id);requireValue(o?.customer===customer&&o.method==='manual'&&o.status==='pending','Order unavailable');requireValue(!one('SELECT id FROM orders WHERE ref=?',ref),'Reference already used');run("UPDATE orders SET ref=?,status='review' WHERE id=?",ref,id);audit(customer,'payment.submitted',id);emit('payment-management','payment',{id,stage:'submitted'});return order(id)})}
  function finalize(actor,id,ref,method){const o=order(id);requireValue(o&&o.method===method,'Order not found or incorrect method');
    if(o.status==='paid'){requireValue(o.ref===ref,'Conflicting payment reference');return o}
    requireValue(method==='manual'?['review','owner_review'].includes(o.status)&&o.ref===ref:['pending','owner_review'].includes(o.status),'Order cannot be paid');
    requireValue(!one('SELECT id FROM orders WHERE ref=? AND id<>?',ref,id),'Payment reference already used');
    const stock=run("UPDATE stock SET state='sold' WHERE order_id=? AND state='reserved'",id);requireValue(stock.changes===o.quantity,'Stock reservation inconsistency');
    run("UPDATE orders SET status='paid',ref=?,paid=? WHERE id=?",ref,Date.now(),id);audit(actor,'payment.approved',id);return order(id)
  }
  function queueOwner(actor,id,ref,method){const o=order(id);requireValue(o&&o.method===method,'Incorrect payment method');
    if(['paid','owner_review'].includes(o.status)){requireValue(o.ref===ref,'Conflicting reference');return o}
    requireValue(method==='manual'?o.status==='review'&&o.ref===ref:o.status==='pending','Order cannot be verified');
    requireValue(typeof ref==='string'&&ref.length>0&&!one('SELECT id FROM orders WHERE ref=? AND id<>?',ref,id),'Payment reference already used');
    run("UPDATE orders SET status='owner_review',ref=?,verified_at=? WHERE id=?",ref,Date.now(),id);audit(actor,'payment.ready_for_owner',id);emit('payment-management','payment',{id,stage:method==='razorpay'?'captured':'staff_reviewed'});return order(id)
  }
  function settle(actor,id,ref,method){return tx(()=>{if(ownerGate){requireValue(method==='razorpay'&&actor==='razorpay','Manual payments require owner confirmation');return queueOwner(actor,id,ref,method)}requireValue(method!=='manual'||!settings().dualApproval,'Use dual approval for manual payments');return finalize(actor,id,ref,method)})}
  function approveManual(actor,id){return tx(()=>{const o=order(id);requireValue(o?.method==='manual'&&o.status==='review'&&o.ref,'No manual payment awaiting review');requireValue(actor!=='discord:'+o.customer,'You cannot approve your own purchase');if(settings().dualApproval){const first=one('SELECT actor FROM manual_approvals WHERE order_id=? ORDER BY at LIMIT 1',id);if(first)requireValue(first.actor.split(':')[0]===actor.split(':')[0],'Second reviewer must use the same approval interface');requireValue(!one('SELECT actor FROM manual_approvals WHERE order_id=? AND actor=?',id,actor),'This reviewer already approved; another reviewer is required');run('INSERT INTO manual_approvals VALUES(?,?,?)',id,actor,Date.now());audit(actor,'payment.review',id);if(one('SELECT count(*) AS n FROM manual_approvals WHERE order_id=?',id).n<2)return order(id)}return ownerGate?queueOwner(actor,id,o.ref,'manual'):finalize(actor,id,o.ref,'manual')})}
  function confirmOwner(actor,id){return tx(()=>{requireValue(isOwner(actor),'Payment confirmation is restricted to the configured owner');const o=order(id);requireValue(o,'Order not found');if(o.status==='paid')return o;requireValue(actor!=='discord:'+o.customer,'You cannot confirm your own purchase');requireValue(o.ref,'Payment reference is missing');requireValue(o.method==='razorpay'?o.status==='owner_review'&&o.verified_at:o.status==='owner_review'||(o.status==='review'&&!settings().dualApproval),'Payment must be verified before owner confirmation');
    run('UPDATE orders SET owner_confirmed_by=?,owner_confirmed_at=?,verified_at=coalesce(verified_at,?) WHERE id=?',actor,Date.now(),Date.now(),id);
    const paid=finalize(actor,id,o.ref,o.method);audit(actor,'payment.owner_confirmed',id);
    for(const route of ['payment-management','order-management','staff-logs','completed-orders','proofs'])emit(route,'confirmed',{id});
    return paid
  })}
  function cancel(actor,id,{gatewayConfirmed=false}={}){return tx(()=>{const o=order(id);requireValue(o&&['pending','review'].includes(o.status),'Order cannot be cancelled');requireValue(o.method==='manual'||gatewayConfirmed,'Gateway cancellation must be confirmed first');run("UPDATE stock SET order_id=NULL,state='available' WHERE order_id=? AND state='reserved'",id);if(o.coupon)run('UPDATE coupons SET remaining=remaining+1 WHERE code=?',o.coupon);run("UPDATE orders SET status='cancelled' WHERE id=?",id);audit(actor,'order.cancel',id);emit('order-management','order',{id,stage:'cancelled'});return order(id)})}
  function delivery(customer,id){const o=order(id);requireValue(o?.customer===customer&&o.status==='paid'&&o.refunded<o.total,'Paid order not found or fully refunded');return q("SELECT payload FROM stock WHERE order_id=? AND state='sold' ORDER BY id",id).map(r=>decrypt(r.payload))}
  function invoice(customer,id){const o=order(id);requireValue(o?.customer===customer&&o.status==='paid','Paid order not found');return ['PAYMENT RECEIPT',o.id,'Customer Discord ID: '+o.customer,'Paid: '+new Date(o.paid).toISOString(),o.name+' × '+o.quantity,'Total: INR '+(o.total/100).toFixed(2),'Payment: '+o.method,'Reference: '+o.ref,'Recorded refunds: INR '+(o.refunded/100).toFixed(2),'This is a payment receipt, not a GST tax invoice.'].join('\n')}
  function review(customer,id,rating,comment){return tx(()=>{const o=order(id);requireValue(o?.customer===customer&&o.status==='paid','Paid order not found');run('INSERT INTO reviews VALUES(?,?,?,?)',id,int(rating,1,5),clean(comment,300),Date.now());audit(customer,'review.create',id);for(const route of ['vouches','customer-reviews'])emit(route,'review',{name:o.name,rating,comment:clean(comment,300)})})}
  function block(actor,customer,reason){customer=clean(customer,24);requireValue(/^\d{17,20}$/.test(customer),'Invalid Discord user ID');return tx(()=>{run('INSERT INTO blocklist VALUES(?,?,?,?) ON CONFLICT(customer) DO UPDATE SET reason=excluded.reason,actor=excluded.actor,created=excluded.created',customer,clean(reason,200),actor,Date.now());audit(actor,'customer.block',customer)})}
  function unblock(actor,customer){return tx(()=>{run('DELETE FROM blocklist WHERE customer=?',customer);audit(actor,'customer.unblock',customer)})}
  function refund(actor,id,amount,reference,reason){return tx(()=>{const o=order(id);requireValue(o?.status==='paid','Only paid orders can be refunded');int(amount,1,o.total-o.refunded);reference=clean(reference,100).toUpperCase();requireValue(!one('SELECT id FROM refunds WHERE reference=?',reference),'Refund reference already recorded');run('INSERT INTO refunds VALUES(?,?,?,?,?,?,?)',randomUUID(),id,amount,reference,clean(reason,240),actor,Date.now());audit(actor,'refund.record',id+':'+amount);emit('payment-management','payment',{id,stage:'refund_recorded'});return order(id)})}
  function note(actor,id,text){return tx(()=>{requireValue(order(id),'Order not found');run('INSERT INTO order_notes(order_id,actor,note,at) VALUES(?,?,?,?)',id,actor,clean(text,500),Date.now());audit(actor,'order.note',id)})}
  function setStaff(actor,username,role,password,totpSecret=''){username=clean(username,32).toLowerCase();requireValue(/^[a-z0-9_-]{3,32}$/.test(username)&&username!=='owner','Invalid or reserved username');requireValue(['finance','inventory','support','analyst'].includes(role),'Invalid role');const passwordHash=hashPassword(password);if(totpSecret)requireValue(decodeBase32(totpSecret).length>=16,'Authenticator secret must be at least 16 bytes');return tx(()=>{const secret=totpSecret?encrypt(totpSecret):null;run('INSERT INTO staff_accounts(username,role,password_hash,totp_cipher) VALUES(?,?,?,?) ON CONFLICT(username) DO UPDATE SET role=excluded.role,password_hash=excluded.password_hash,totp_cipher=coalesce(excluded.totp_cipher,staff_accounts.totp_cipher),active=1,revision=revision+1',username,role,passwordHash,secret);if(totpSecret)run('DELETE FROM auth_totp WHERE username=?',username);audit(actor,'staff.write',username+':'+role)})}
  function disableStaff(actor,username){return tx(()=>{requireValue(one('SELECT username FROM staff_accounts WHERE username=?',username),'Staff not found');run('UPDATE staff_accounts SET active=0,revision=revision+1 WHERE username=?',username);audit(actor,'staff.disable',username)})}
  function authStaff(username,password){const row=one('SELECT * FROM staff_accounts WHERE username=?',username);return row?.active&&verifyPassword(password,row.password_hash)?{username:row.username,role:row.role,revision:row.revision,totpSecret:row.totp_cipher?decrypt(row.totp_cipher):''}:null}
  function consumeTotp(username,counter){return tx(()=>{const old=one('SELECT counter FROM auth_totp WHERE username=?',username);if(old&&counter<=old.counter)return false;run('INSERT INTO auth_totp VALUES(?,?) ON CONFLICT(username) DO UPDATE SET counter=excluded.counter',username,counter);return true})}
  function watch(customer,id){return tx(()=>{requireValue(one('SELECT id FROM products WHERE id=? AND active=1',id),'Product unavailable');requireValue(one("SELECT count(*) AS n FROM watchers WHERE customer=?",customer).n<20||one('SELECT 1 FROM watchers WHERE customer=? AND product=?',customer,id),'Maximum 20 stock alerts');run('INSERT OR IGNORE INTO watchers VALUES(?,?,?)',customer,id,Date.now())})}
  const unwatch=(customer,id)=>run('DELETE FROM watchers WHERE customer=? AND product=?',customer,id);
  const watcherQueue=()=>q("SELECT w.*,p.name FROM watchers w JOIN products p ON p.id=w.product WHERE p.active=1 AND EXISTS(SELECT 1 FROM stock s WHERE s.product=p.id AND s.state='available') ORDER BY w.created LIMIT 30");
  const profile=customer=>one("SELECT count(*) AS orders,coalesce(sum(total),0) AS spend,coalesce(sum((SELECT coalesce(sum(amount),0) FROM refunds r WHERE r.order_id=o.id)),0) AS refunds FROM orders o WHERE customer=? AND status='paid'",customer);
  function report(days=30){days=int(days,1,366);const since=Date.now()-days*86400000;return {days,paid:one("SELECT count(*) AS orders,coalesce(sum(total),0) AS gross,coalesce(sum(cost),0) AS cost FROM orders WHERE status='paid' AND paid>=?",since),refunds:one('SELECT count(*) AS count,coalesce(sum(amount),0) AS amount FROM refunds WHERE at>=?',since),daily:q("SELECT date(paid/1000,'unixepoch') AS day,count(*) AS orders,sum(total) AS gross,sum(cost) AS cost FROM orders WHERE status='paid' AND paid>=? GROUP BY day ORDER BY day",since),top:q("SELECT name,sum(quantity) AS units,sum(total) AS gross FROM orders WHERE status='paid' AND paid>=? GROUP BY product,name ORDER BY gross DESC LIMIT 20",since)}}
  const orderList=(limit=500,offset=0)=>q("SELECT o.*,coalesce((SELECT sum(amount) FROM refunds WHERE order_id=o.id),0) AS refunded,(SELECT count(*) FROM manual_approvals WHERE order_id=o.id) AS approvals FROM orders o ORDER BY created DESC LIMIT ? OFFSET ?",int(limit,1,10000),int(offset,0,10000000));
  const stats=()=>({ownerPending:one("SELECT count(*) AS n FROM orders WHERE status='owner_review' OR (status='review' AND method='manual' AND ?=0)",settings().dualApproval).n,sales:one("SELECT count(*) AS orders,coalesce(sum(total),0) AS revenue,coalesce(sum(cost),0) AS cost FROM orders WHERE status='paid'"),pending:one("SELECT count(*) AS n FROM orders WHERE status IN ('pending','review','owner_review')").n,stock:one("SELECT count(*) AS n FROM stock WHERE state='available'").n,customers:one("SELECT count(DISTINCT customer) AS n FROM orders WHERE status='paid'").n,refunds:one('SELECT coalesce(sum(amount),0) AS amount FROM refunds').amount,stale:one("SELECT count(*) AS n FROM orders WHERE status IN ('pending','review','owner_review') AND created<?",Date.now()-86400000).n});
  return {db,community,isOwner,ownerGate,confirmOwner,products,product,addStock,removeStock,coupon,buy,order,setLink,submit,settle,approveManual,cancel,delivery,invoice,review,stats,audit,settings,configure,block,unblock,refund,note,setStaff,disableStaff,authStaff,consumeTotp,watch,unwatch,watcherQueue,profile,report,orderList,blocked:()=>q('SELECT * FROM blocklist ORDER BY created DESC'),staff:()=>q('SELECT username,role,active,revision,totp_cipher IS NOT NULL AS mfa FROM staff_accounts ORDER BY username'),staffInfo:username=>one('SELECT username,role,active,revision FROM staff_accounts WHERE username=?',username),refunds:()=>q('SELECT * FROM refunds ORDER BY at DESC LIMIT 500'),notes:()=>q('SELECT * FROM order_notes ORDER BY at DESC LIMIT 500'),
    orders:()=>orderList(),mine:customer=>q('SELECT * FROM orders WHERE customer=? ORDER BY created DESC LIMIT 20',customer),coupons:()=>q('SELECT * FROM coupons ORDER BY code'),logs:()=>q('SELECT * FROM audit ORDER BY id DESC LIMIT 200'),reviews:()=>q('SELECT r.*,o.name FROM reviews r JOIN orders o ON o.id=r.order_id ORDER BY r.created DESC LIMIT 100'),
    unnotified:()=>q("SELECT * FROM orders WHERE status='paid' AND notified=0 AND notify_after<=? AND total>coalesce((SELECT sum(amount) FROM refunds WHERE order_id=orders.id),0) ORDER BY paid LIMIT 50",Date.now()),notified:id=>run('UPDATE orders SET notified=1 WHERE id=?',id),deliveryAttempt:id=>run('UPDATE orders SET dm_attempted=1 WHERE id=?',id),roleDone:id=>run('UPDATE orders SET role_done=1 WHERE id=?',id),logDone:id=>run('UPDATE orders SET log_done=1 WHERE id=?',id),notifyLater:id=>run('UPDATE orders SET notify_after=? WHERE id=?',Date.now()+300000,id),
    ticket:customer=>one("SELECT * FROM tickets WHERE customer=? AND status='open'",customer),ticketByChannel:channel=>one("SELECT * FROM tickets WHERE channel=? AND status='open'",channel),tickets:()=>q('SELECT * FROM tickets ORDER BY created DESC LIMIT 100'),
    openTicket:(channel,customer,topic,kind='support')=>tx(()=>{requireValue(['support','purchase','custom'].includes(kind),'Invalid ticket type');run("INSERT INTO tickets(channel,customer,status,created,topic,kind) VALUES(?,?,'open',?,?,?)",channel,customer,Date.now(),clean(topic,100),kind);audit(customer,'ticket.open',channel);emit('ticket-logs','ticket',{channel,kind,stage:'opened'})}),
    closeTicket:(channel,actor)=>tx(()=>{run("UPDATE tickets SET status='closed' WHERE channel=?",channel);audit(actor,'ticket.close',channel);emit('ticket-logs','ticket',{channel,stage:'closed'})}),
    gatewayOrders:()=>q("SELECT * FROM orders WHERE method='razorpay' AND status='pending' AND link_id IS NOT NULL LIMIT 100")
  }
}
