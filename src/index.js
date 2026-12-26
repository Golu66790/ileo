import {createStore} from './store.js';
import {gateway} from './payment.js';
import {createWeb} from './web.js';
import {backup} from './backup.js';
import {join} from 'node:path';
const env={...process.env};
const railway=Boolean(env.RAILWAY_PROJECT_ID||env.RAILWAY_ENVIRONMENT_ID||env.RAILWAY_SERVICE_ID||env.RAILWAY_VOLUME_MOUNT_PATH);
const volume=env.RAILWAY_VOLUME_MOUNT_PATH;
if(railway){
 env.HOST ||= '0.0.0.0';
 env.SECURE_COOKIE ||= 'true';
 if(!volume&&!env.DB_PATH)console.warn('No Railway volume detected. Store data can be lost on redeployment; attach a persistent volume.');
}
if(volume){
 env.DB_PATH ||= join(volume,'store.sqlite');
 env.BACKUP_DIR ||= join(volume,'backups');
}
const port=Number(env.PORT||3000);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be a valid listening port (1–65535)');
const owners=(env.OWNER_USER_IDS||'').split(',').map(x=>x.trim()).filter(Boolean);
if(owners.some(x=>!/^\d{17,20}$/.test(x)))throw new Error('OWNER_USER_IDS must contain Discord user IDs');
if(env.DISCORD_TOKEN&&!owners.length)throw new Error('Set OWNER_USER_IDS to your personal Discord user ID before starting bot');
const store=createStore(env.DB_PATH||'data/store.sqlite',env.STOCK_KEY,{ownerIds:owners});
const pay=gateway(env,store);
const server=createWeb(env,store,pay);
let bot;
if(env.DISCORD_TOKEN){if(!env.DISCORD_GUILD_ID||!env.DISCORD_CLIENT_ID)throw new Error('Configure guild and client IDs');const {startBot}=await import('./bot.js');bot=await startBot(env,store,pay)}
else console.log('Dashboard-only mode: Discord token not configured');
server.listen(port,env.HOST||'127.0.0.1',()=>console.log('Store dashboard listening on port '+port));
let busy=false;
const timer=setInterval(async()=>{if(busy||!pay.enabled)return;busy=true;try{for(const o of store.gatewayOrders())try{await pay.reconcile(o)}catch(e){console.error('Reconciliation:',o.id,e.message)}}finally{busy=false}},60000);
const minutes=Number(env.BACKUP_INTERVAL_MINUTES||0);
if(!Number.isInteger(minutes)||minutes<0||minutes>10080)throw new Error('Invalid backup interval');
const backupTimer=minutes?setInterval(()=>{try{console.log('Backup saved:',backup(store,env.BACKUP_DIR||'backups',Number(env.BACKUP_KEEP||14)));store.community.enqueue('backup','post',{message:'Scheduled local database backup completed. No database file is posted to Discord.'})}catch(e){console.error('Backup failed:',e.message)}},minutes*60000):null;
function shutdown(){clearInterval(timer);clearInterval(backupTimer);bot?.stop();server.close(()=>{store.db.close();process.exit(0)});setTimeout(()=>process.exit(1),10000).unref()}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
