import test from 'node:test';
import assert from 'node:assert/strict';
import {createStore} from '../src/store.js';
import {routes,catalogKeys,manualPostKeys} from '../src/channels.js';
import {setupPanel,setupBindModal,setupInfoModal,setupConfirmation,setupTargets,setupCatalogTargets,catalogGroups,panelRoutes,publicPanel,createPanelSetup,assertSetupOwner,publishSummary} from '../src/panel-setup.js';
const owner='123456789012345678',actor='discord:'+owner,staff='222222222222222222',bot='333333333333333333',chId='444444444444444444';
function fixture(){
 const store=createStore(':memory:','41'.repeat(32),{ownerIds:[owner]});let writes=0,edits=0,deleted=false;
 const sent=new Map();
 const ch={id:chId,name:'store-catalogue',send:async payload=>{const id=String(++writes);const m={id,author:{id:bot},edit:async p=>{edits++;m.payload=p},payload};sent.set(id,m);return m},messages:{fetch:async id=>{if(deleted||!sent.has(id))throw Object.assign(Error('Missing'),{code:10008});return sent.get(id)}}};
 const guild={channels:{fetch:async id=>id?ch:new Map([[chId,ch]])}};
 const panel=createPanelSetup(store,{botId:()=>bot,routeChannel:async(_,route)=>{assert.equal(store.community.channel(route),chId);return ch},safeRouteChannel:(_,channel)=>{assert.equal(channel,ch);return ch}});
 return {store,panel,ch,guild,sent,counts:()=>({writes,edits}),remove:()=>{sent.clear()}};
}
test('setup component rows, menus, modals, all 33 public panels serialize within Discord limits',()=>{
 const view=setupPanel('Shadow Store',routes.map(r=>({...r,channel:null})));
 assert.equal(view.components.length,5);
 const json=view.components.map(r=>r.toJSON());assert.equal(json[3].components[0].options.length,7);assert.equal(json[4].components[0].options.length,manualPostKeys.size);
 assert.ok(setupBindModal().toJSON().components.length===2);
 for(const r of manualPostKeys)assert.equal(setupInfoModal(r).toJSON().components.length,2);
 assert.equal(setupTargets('all').length,33);assert.equal(setupCatalogTargets('all').length,28);
 assert.deepEqual(new Set(catalogGroups.flatMap((_,i)=>setupCatalogTargets(String(i)))),catalogKeys);
 for(const r of panelRoutes){const p=publicPanel(r,'Shadow Store');p.embeds[0].toJSON();p.components[0].toJSON()}
 assert.ok(setupConfirmation().components[0].toJSON().components.length===2);
 assert.throws(()=>setupTargets('constructor'));assert.throws(()=>setupCatalogTargets('10'));
});
test('setup owner guard, automatic map preserves explicit binding, manual channel binding',async()=>{
 const {store,panel,guild}=fixture();try{
 assert.throws(()=>assertSetupOwner(store,staff),/owner/);await assert.rejects(panel.autoMap('discord:'+staff,guild),/owner/);
 const r=await panel.autoMap(actor,guild);assert.equal(r.count,1);assert.equal(store.community.channel('store-catalogue'),chId);
 store.community.bind(actor,'store-catalogue','555555555555555555');assert.equal((await panel.autoMap(actor,guild)).count,0);assert.equal(store.community.channel('store-catalogue'),'555555555555555555');
 await panel.bind(actor,guild,'store-catalogue',chId);assert.equal(store.community.channel('store-catalogue'),chId);
 await assert.rejects(panel.bind('discord:'+staff,guild,'store-catalogue',chId),/owner/);
 }finally{store.db.close()}
});
test('publish skips missing routes, edits previously saved panels, recreates deleted message; rejects non-owner',async()=>{
 const {store,panel,guild,counts,remove}=fixture();try{
 await assert.rejects(panel.publish('discord:'+staff,guild,['store-catalogue']),/owner/);
 await panel.autoMap(actor,guild);
 let r=await panel.publish(actor,guild,['store-catalogue','verify-here']);assert.deepEqual(r.created,['store-catalogue']);assert.deepEqual(r.skipped,['verify-here']);assert.match(publishSummary(r),/1 created/);
 r=await panel.publish(actor,guild,['store-catalogue']);assert.deepEqual(r.updated,['store-catalogue']);assert.deepEqual(counts(),{writes:1,edits:1});
 remove();r=await panel.publish(actor,guild,['store-catalogue']);assert.deepEqual(r.created,['store-catalogue']);assert.equal(counts().writes,2);
 }finally{store.db.close()}
});
test('publish never overwrites another author and does not duplicate on permission failure',async()=>{
 const {store,panel,guild,ch,sent,counts}=fixture();try{
 await panel.autoMap(actor,guild);await panel.publish(actor,guild,['store-catalogue']);sent.get('1').author.id=staff;
 let r=await panel.publish(actor,guild,['store-catalogue']);assert.equal(r.failed.length,1);assert.equal(counts().writes,1);
 ch.messages.fetch=async()=>{throw Object.assign(Error('Missing permissions'),{code:50013})};r=await panel.publish(actor,guild,['store-catalogue']);assert.equal(r.failed.length,1);assert.equal(counts().writes,1);
 }finally{store.db.close()}
});
