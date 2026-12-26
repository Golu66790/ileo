import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, lstatSync, copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const trackedRoots=[
 '.env.example','.gitignore','.node-version','.dockerignore','package.json','package-lock.json',
 'README.md','RAILWAY-GITHUB-SETUP.md','START-HERE.txt','SECURITY.md','CHANNEL-MAP.md','SHADOW-STORE-V3.md',
 'UPGRADE.md','TEST-RESULTS.txt','UPLOAD-TO-GITHUB.cmd','GENERATE-RAILWAY-SECRETS.cmd',
 'src','public','scripts','test','deploy','data/.gitkeep'
];
export function sourceFiles(base=root){
 const result=[];
 function collect(relative){
  const p=join(base,relative),st=lstatSync(p);
  if(st.isSymbolicLink())throw Error('Unexpected symlink: '+relative);
  if(st.isDirectory()){for(const name of readdirSync(p).sort())collect(relative+'/'+name);return;}
  if(!st.isFile())throw Error('Unexpected file type: '+relative);
  if(relative!=='.env.example'&&/(^|\/)(\.env(\..*)?|node_modules|backups|\.git)(\/|$)|\.(zip|sqlite|sqlite-wal|sqlite-shm|db|db-wal|db-shm|pem|key|pfx)$/i.test(relative))
   throw Error('Private or non-source file found in upload list: '+relative);
  result.push(relative);
 }
 for(const name of trackedRoots)collect(name);
 return result.sort();
}
export function copySource(base,dest,files){
 for(const relative of files){
  // Never follow existing symlinks in the repository when updating files.
  const segments=relative.split('/');let dir=dest;
  for(const segment of segments.slice(0,-1)){
   dir=join(dir,segment);if(existsSync(dir)&&(!lstatSync(dir).isDirectory()||lstatSync(dir).isSymbolicLink()))throw Error('Unsafe destination directory '+relative);
   mkdirSync(dir,{recursive:true});
  }
  const target=join(dest,relative);if(existsSync(target)&&(!lstatSync(target).isFile()||lstatSync(target).isSymbolicLink()))throw Error('Unsafe destination file '+relative);
  copyFileSync(join(base,relative),target);
 }
}
function run(command,args,{cwd,quiet=false,allowFailure=false}={}){
 const result=spawnSync(command,args,{cwd,encoding:'utf8',stdio:quiet?['ignore','pipe','pipe']:'inherit',windowsHide:quiet});
 if(result.error)throw Error(command+' is unavailable: '+result.error.message);
 if(result.status!==0&&!allowFailure)throw Error(command+' '+args[0]+' failed (exit '+result.status+'). '+(quiet?String(result.stderr||'').trim():'Check the message above.'));
 return {ok:result.status===0,stdout:String(result.stdout||'').trim(),stderr:String(result.stderr||'').trim()};
}
export function validateRepo(input,login){
 let value=input.trim()||login+'/shadow-store-bot';
 value=value.replace(/^https:\/\/github\.com\//i,'').replace(/\.git$/i,'').replace(/\/$/,'');
 if(!value.includes('/'))value=login+'/'+value;
 if(!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(value)||value.endsWith('/.')||value.endsWith('/..'))throw Error('Enter GitHub owner/repository or a GitHub repo URL.');
 return value;
}
export async function publish({base=root,ask,exec=run,log=console.log}){
 const files=sourceFiles(base);
 exec('git',['--version'],{quiet:true});
 exec('gh',['--version'],{quiet:true});
 if(!exec('gh',['auth','status','--hostname','github.com'],{quiet:true,allowFailure:true}).ok)
  exec('gh',['auth','login','--hostname','github.com','--git-protocol','https','--web']);
 const login=exec('gh',['api','user','--hostname','github.com','--jq','.login'],{quiet:true}).stdout;
 const userId=exec('gh',['api','user','--hostname','github.com','--jq','.id'],{quiet:true}).stdout;
 if(!/^[a-zA-Z0-9-]+$/.test(login)||!/^\d+$/.test(userId))throw Error('Cannot verify the signed-in GitHub account.');
 log('Signed in as: '+login);
 const repo=validateRepo(await ask('Repository name or URL [shadow-store-bot]: '),login);
 const viewArgs=['repo','view',repo,'--json','nameWithOwner,isPrivate,isEmpty,defaultBranchRef,url,viewerPermission'];
 let view=exec('gh',viewArgs,{quiet:true,allowFailure:true});
 if(!view.ok){
  if(!/^could not resolve|not found|could not resolve to a repository|repository.*not found|404/i.test(view.stderr.trim().replace(/^graphql:\s*/i,''))&&!/could not resolve to a repository|not found|404/i.test(view.stderr))throw Error('Repository lookup failed: '+view.stderr+' (not creating a repository automatically).');
  if((await ask('Create NEW PRIVATE repository '+repo+'? Type CREATE: ')).trim()!=='CREATE')throw Error('Upload cancelled; no repository created.');
  exec('gh',['repo','create',repo,'--private','--add-readme']);
  view=exec('gh',viewArgs,{quiet:true});
 }
 const meta=JSON.parse(view.stdout);
 if(!meta.isPrivate)throw Error('Target repository is not private. Use a private repository.');
 if(!['ADMIN','MAINTAIN','WRITE'].includes(meta.viewerPermission))throw Error('No verified write access to repository.');
 const target=meta.nameWithOwner;
 if(target.toLowerCase()!==repo.toLowerCase())throw Error('Unexpected repository identity.');
 const branch=meta.defaultBranchRef?.name||'main';
 log('Target: '+meta.url+' (PRIVATE), branch '+branch);
 log('Will copy '+files.length+' source files into repository ROOT. Existing ZIP or unrelated files stay unchanged; matching app files will be updated.');
 if((await ask('Type PUSH to approve upload: ')).trim()!=='PUSH')throw Error('Upload cancelled; no source pushed.');
 // Use GitHub CLI's credential helper; no token is printed or written into the project.
 exec('gh',['auth','setup-git','--hostname','github.com']);
 const work=mkdtempSync(join(tmpdir(),'shadow-store-github-')),clone=join(work,'repo');
 let uploaded=false;
 try{
  exec('gh',['repo','clone',target,clone,'--','--no-recurse-submodules']);
  if(meta.isEmpty)exec('git',['symbolic-ref','HEAD','refs/heads/'+branch],{cwd:clone});
  else exec('git',['switch',branch],{cwd:clone});
  copySource(base,clone,files);
  if(!existsSync(join(clone,'package.json'))||!existsSync(join(clone,'src','index.js')))throw Error('Root application files are missing.');
  exec('git',['add','--',...files],{cwd:clone});
  const changes=exec('git',['diff','--cached','--name-only'],{cwd:clone,quiet:true}).stdout;
  if(changes){
   exec('git',['-c','user.name='+login,'-c','user.email='+userId+'+'+login+'@users.noreply.github.com','-c','core.hooksPath='+join(work,'no-hooks'),'commit','-m','Deploy Shadow Store V3.2 (Railway root application)'],{cwd:clone});
  }
  exec('git',['push','origin','HEAD:refs/heads/'+branch],{cwd:clone});
  const head=exec('git',['rev-parse','HEAD'],{cwd:clone,quiet:true}).stdout;
  const remote=exec('git',['ls-remote','--heads','origin','refs/heads/'+branch],{cwd:clone,quiet:true}).stdout;
  if(remote.split(/\s+/)[0]!==head)throw Error('Push verification failed. Check repository branch.');
  const tree=exec('git',['ls-tree','--name-only','HEAD'],{cwd:clone,quiet:true}).stdout.split(/\r?\n/);
  if(!tree.includes('package.json')||!tree.includes('src'))throw Error('Root files missing from committed Git tree.');
  uploaded=true;
  log('\nSUCCESS: '+meta.url+'\nBranch: '+branch+'\nCommit: '+head+'\nYour Railway service can now build the actual app. Configure its variables and root directory /.'); 
  return {url:meta.url,branch,head};
 }finally{
  if(uploaded)rmSync(work,{recursive:true,force:true});
  else log('Local upload checkout retained for troubleshooting: '+work);
 }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 let rl;
 process.env.GH_HOST='github.com';
 try{
  if(process.argv.includes('--dry-run'))console.log('DRY RUN: '+sourceFiles().length+' root-relative source files:\n'+sourceFiles().join('\n'));
  else await publish({ask:question=>{rl ||= createInterface({input:process.stdin,output:process.stdout});return rl.question(question)}});
 }catch(error){console.error('\nUpload stopped: '+error.message);process.exitCode=1}
 finally{rl?.close()}
}
