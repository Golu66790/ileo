import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {publish,sourceFiles,copySource,validateRepo} from '../scripts/github-publish.mjs';
const base=resolve(fileURLToPath(new URL('..',import.meta.url)));
function git(args,{cwd,quiet,allowFailure}={}){
 const p=spawnSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});
 if(p.status!==0&&!allowFailure)throw Error(p.stderr+' ('+args.join(' ')+')');
 return {ok:p.status===0,stdout:(p.stdout||'').trim(),stderr:(p.stderr||'').trim()};
}
test('upload repairs a ZIP-only repository, preserves history, never stages secrets',async()=>{
 const tmp=mkdtempSync(join(tmpdir(),'shadow-upload-test-'));
 try{
  const bare=join(tmp,'remote.git'),seed=join(tmp,'seed'),source=join(tmp,'source');mkdirSync(source);
  git(['init','--bare','--initial-branch=main',bare]);git(['clone',bare,seed]);
  writeFileSync(join(seed,'old.zip'),'demo archive');git(['add','old.zip'],{cwd:seed});git(['-c','user.name=Test','-c','user.email=test@example.invalid','commit','-m','ZIP only'],{cwd:seed});git(['push','origin','main'],{cwd:seed});
  copySource(base,source,sourceFiles(base));
  writeFileSync(join(source,'.env'),'STOCK_KEY=PRIVATE_TEST_VALUE');
  mkdirSync(join(source,'node_modules'));writeFileSync(join(source,'node_modules','x'),'not for GitHub');
  const meta={nameWithOwner:'test/shadow-store-bot',isPrivate:true,isEmpty:false,defaultBranchRef:{name:'main'},url:'https://github.com/test/shadow-store-bot',viewerPermission:'ADMIN'};
  const fake=(cmd,args,opts={})=>{
   if(cmd==='git')return git(args,opts);
   if(cmd==='gh'){
    if(args[0]==='--version'||args[0]==='auth')return {ok:true,stdout:'ok'};
    if(args[0]==='api')return {ok:true,stdout:args.at(-1)==='.id'?'1234':'test'};
    if(args[0]==='repo'&&args[1]==='view')return {ok:true,stdout:JSON.stringify(meta)};
    if(args[0]==='repo'&&args[1]==='clone')return git(['clone',bare,args[3]],opts);
   }
   throw Error('Unexpected command '+cmd+' '+args.join(' '));
  };
  let answers=['test/shadow-store-bot','PUSH'];
  const result=await publish({base:source,ask:async()=>answers.shift(),exec:fake,log:()=>{}});
  assert.equal(result.branch,'main');
  const files=git(['ls-tree','-r','--name-only','main'],{cwd:bare}).stdout.split('\n');
  for(const f of ['package.json','src/index.js','old.zip','.env.example','UPLOAD-TO-GITHUB.cmd'])assert.ok(files.includes(f),f);
  assert.ok(!files.includes('.env'));assert.ok(!files.includes('node_modules/x'));
  assert.equal(git(['rev-list','--count','main'],{cwd:bare}).stdout,'2');
  assert.equal(result.head,git(['rev-parse','main'],{cwd:bare}).stdout);
  meta.isPrivate=false;answers=['test/shadow-store-bot'];
  await assert.rejects(()=>publish({base:source,ask:async()=>answers.shift(),exec:fake,log:()=>{}}),/not private/);
  assert.equal(git(['rev-list','--count','main'],{cwd:bare}).stdout,'2');
 }finally{rmSync(tmp,{recursive:true,force:true})}
});
test('uploader restricts repository destinations and excludes sensitive files',()=>{
 assert.equal(validateRepo('https://github.com/example/shadow-store-bot.git','test'),'example/shadow-store-bot');
 assert.throws(()=>validateRepo('https://not-github.example/a','test'));
 const files=sourceFiles(base);assert.ok(files.includes('package.json'));assert.ok(files.includes('data/.gitkeep'));assert.ok(!files.includes('.env'));assert.ok(files.every(f=>!f.endsWith('.zip')));
});
