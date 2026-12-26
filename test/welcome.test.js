import test from 'node:test';
import assert from 'node:assert/strict';
import {welcomeMessage} from '../src/bot.js';

test('welcome links bound channels, pings only the new member, offers verify only when configured',()=>{
 const m=welcomeMessage({storeName:'Shadow Store',userId:'123456789012345678',bindings:[{key:'rules',channel:'222222222222222222'}],canVerify:true});
 const text=m.embeds[0].toJSON().description;
 assert.ok(text.includes('<#222222222222222222>')&&text.includes('#verify-here'));
 assert.deepEqual(m.allowedMentions,{parse:[],users:['123456789012345678']});
 assert.equal(m.components[0].toJSON().components[0].custom_id,'store:verify');
 assert.equal(welcomeMessage({storeName:'S',userId:'1'}).components.length,0);
});
