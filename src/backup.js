import {mkdirSync,chmodSync,readdirSync,unlinkSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createStore,requireValue} from './store.js';
export function backup(store,dir='backups',keep=14){
 requireValue(Number.isSafeInteger(keep)&&keep>=1&&keep<=365,'Backup retention must be 1–365');
 dir=resolve(dir);mkdirSync(dir,{recursive:true,mode:0o700});
 const name='vikku-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomBytes(4).toString('hex')+'.sqlite';
 const path=join(dir,name);store.db.prepare('VACUUM INTO ?').run(path);chmodSync(path,0o600);
 const files=readdirSync(dir,{withFileTypes:true}).filter(x=>x.isFile()&&/^vikku-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9]{8}\.sqlite$/.test(x.name)).map(x=>x.name).sort().reverse();
 for(const file of files.slice(keep))unlinkSync(join(dir,file));
 store.audit('system','backup.created',name);return path
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const env=process.env,s=createStore(env.DB_PATH||'data/store.sqlite',env.STOCK_KEY);
 try{console.log('Backup saved:',backup(s,env.BACKUP_DIR||'backups',Number(env.BACKUP_KEEP||14)))}finally{s.db.close()}
}
