import {ActionRowBuilder,ButtonBuilder,ButtonStyle,EmbedBuilder,StringSelectMenuBuilder,ModalBuilder,TextInputBuilder,TextInputStyle} from 'discord.js';
import {routes,catalogKeys,manualPostKeys,routeKeys,findBindings} from './channels.js';

const core=['store-catalogue','purchase-tickets','custom-orders','verify-here','product-panel'];
export const panelRoutes=[...core,...catalogKeys];
export const catalogGroups=[...new Set(routes.filter(r=>r.mode==='catalog').map(r=>r.category))];
const btn=(id,label,style=ButtonStyle.Secondary)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const row=(...components)=>new ActionRowBuilder().addComponents(...components);
const safeMentions={parse:[]};
const assert=(x,m)=>{if(!x)throw Error(m)};
export function assertSetupOwner(store,userId){assert(store.isOwner('discord:'+userId),'Only the configured owner can use setup.')}
export function setupPanel(storeName,bindings,extra=''){
 const mapped=bindings.filter(x=>x.channel).length;
 return {content:'',attachments:[],embeds:[new EmbedBuilder().setColor(0x7065ee).setTitle(storeName+' · Setup Center').setDescription(
 'Configure your existing Discord server with buttons. Only the configured owner can use these controls.\n\n**Channel mapping:** '+mapped+'/'+routes.length+'\n**Available panels:** '+panelRoutes.length+'\n\n'+(extra||'Start with **Auto map**. Bind any missing channels, then publish the panels you need.')).setFooter({text:'Private owner controls · No payment approvals here'})],
 components:[
 row(btn('setup:map','Auto map',ButtonStyle.Primary),btn('setup:status','Channel status'),btn('setup:bind','Bind channel')),
 row(btn('setup:publish:store','Storefront'),btn('setup:publish:tickets','Tickets'),btn('setup:publish:verify','Verification'),btn('setup:publish:staff','Staff panel')),
 row(btn('setup:all','Publish all panels',ButtonStyle.Success),btn('setup:home','Refresh')),
 row(new StringSelectMenuBuilder().setCustomId('setup:catalogs').setPlaceholder('Publish catalogs by category').addOptions([{label:'All catalogs',value:'all'},...catalogGroups.map((label,i)=>({label,value:String(i)}))])),
 row(new StringSelectMenuBuilder().setCustomId('setup:information').setPlaceholder('Write a channel information post').addOptions([...manualPostKeys].map(key=>({label:'#'+key,value:key}))))
 ],allowedMentions:safeMentions};
}
export function setupBindModal(){
 return new ModalBuilder().setCustomId('setup:bind-submit').setTitle('Bind an existing channel').addComponents(
 row(new TextInputBuilder().setCustomId('route').setLabel('Route key (e.g. payment-management)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(60)),
 row(new TextInputBuilder().setCustomId('channel').setLabel('Discord channel ID').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(17).setMaxLength(20)));
}
export function setupInfoModal(route){
 assert(manualPostKeys.has(route),'Invalid information route');
 return new ModalBuilder().setCustomId('setup:post:'+route).setTitle('Post to #'+route).addComponents(
 row(new TextInputBuilder().setCustomId('message').setLabel('Message').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1500)),
 row(new TextInputBuilder().setCustomId('delay').setLabel('Delay in minutes (optional)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(5)));
}
export function setupConfirmation(){
 return {attachments:[],content:'Publish or refresh all 33 supported panels in their mapped channels? Existing channels, products and payments will not be changed. Unmapped channels will be skipped.',embeds:[],components:[row(btn('setup:publish:all','Confirm publish',ButtonStyle.Success),btn('setup:home','Back'))]};
}
export function setupTargets(value){
 const choices={store:['store-catalogue'],tickets:['purchase-tickets','custom-orders'],verify:['verify-here'],staff:['product-panel'],all:panelRoutes};
 assert(Object.hasOwn(choices,value),'Unknown panel selection');return choices[value];
}
export function setupCatalogTargets(value){
 if(value==='all')return [...catalogKeys];
 assert(/^\d+$/.test(value)&&Number(value)<catalogGroups.length,'Unknown catalog category');
 return routes.filter(r=>r.mode==='catalog'&&r.category===catalogGroups[Number(value)]).map(r=>r.key);
}
export function publicPanel(route,name){
 const make=(title,desc,components)=>({embeds:[new EmbedBuilder().setColor(0x7065ee).setTitle(title).setDescription(desc).setFooter({text:name})],components:[row(...components)],allowedMentions:safeMentions});
 if(route==='store-catalogue')return make(name+' · Storefront','Browse products, check available stock and place an order privately. Payment must be confirmed by the owner before delivery.\n\nUse My orders to track purchases or open a private support ticket.',[btn('store:shop','Shop',ButtonStyle.Primary),btn('store:orders','My orders'),btn('store:ticket','Support',ButtonStyle.Success)]);
 if(route==='purchase-tickets')return make(name+' · Purchase support','Need help purchasing or checking an existing order? Open a private ticket with staff. Never share passwords or payment secrets.',[btn('store:purchase-ticket','Open purchase ticket',ButtonStyle.Primary)]);
 if(route==='custom-orders')return make(name+' · Custom orders','Request editing, AI services, custom bots or authorized digital work. Staff will discuss the requirements and quote privately.',[btn('store:custom-ticket','Request service',ButtonStyle.Primary)]);
 if(route==='verify-here')return make(name+' · Verification','Read the server rules and terms, then accept them to obtain your verified member role.',[btn('store:verify','Verify',ButtonStyle.Success)]);
 if(route==='product-panel')return make(name+' · Staff operations','Inventory and payment queue shortcuts. Finance can review payments; only the configured owner can release orders. Use /paymentinfo for private references and /sales for reporting.',[btn('staff:stock','Inventory snapshot'),btn('staff:payments','Payment queue',ButtonStyle.Primary)]);
 assert(catalogKeys.has(route),'Unknown panel route');
 const label=route.split('-').map(s=>s[0].toUpperCase()+s.slice(1)).join(' ');
 return make(name+' · '+label,'Explore current listings, live availability and secure checkout. Select a product to place a private order.',[btn('store:catalog:'+route,'Browse products',ButtonStyle.Primary)]);
}
export function createPanelSetup(store,{storeName='Shadow Store',botId,routeChannel,safeRouteChannel}){
 store.db.exec('CREATE TABLE IF NOT EXISTS setup_panels(route TEXT NOT NULL, channel TEXT NOT NULL, message TEXT NOT NULL, PRIMARY KEY(route,channel))');
 const saved=store.db.prepare('SELECT message FROM setup_panels WHERE route=? AND channel=?');
 const save=store.db.prepare('INSERT INTO setup_panels VALUES(?,?,?) ON CONFLICT(route,channel) DO UPDATE SET message=excluded.message');
 let publishing=false;
 function authorize(actor){assert(typeof actor==='string'&&actor.startsWith('discord:'),'Owner required');assertSetupOwner(store,actor.slice(8))}
 async function autoMap(actor,guild){authorize(actor);
  const channels=[...(await guild.channels.fetch()).values()].filter(Boolean);
  const known=new Set(store.community.bindings().filter(r=>r.channel).map(r=>r.key));
  let count=0,skipped=[];
  for(const b of findBindings(channels)){
   if(known.has(b.key))continue;
   try{safeRouteChannel(guild,channels.find(c=>c.id===b.id),b.key);store.community.bind(actor,b.key,b.id);count++}catch{skipped.push(b.key)}
  }
  return {count,skipped};
 }
 async function bind(actor,guild,route,channelId){authorize(actor);assert(routeKeys.has(route),'Unknown route');assert(/^\d{17,20}$/.test(channelId),'Invalid channel ID');const ch=await guild.channels.fetch(channelId);safeRouteChannel(guild,ch,route);store.community.bind(actor,route,ch.id);return ch.id}
 async function publish(actor,guild,targets){authorize(actor);assert(!publishing,'A panel deployment is already running. Please wait.');assert(targets.every(r=>panelRoutes.includes(r)),'Invalid panel route');
  publishing=true;
  const result={created:[],updated:[],skipped:[],failed:[]};
  try{
   for(const route of [...new Set(targets)]){
    if(!store.community.channel(route)){result.skipped.push(route);continue}
    try{
     const ch=await routeChannel(guild,route),payload=publicPanel(route,storeName),old=saved.get(route,ch.id);
     if(old){
      let msg;
      try{msg=await ch.messages.fetch(old.message)}catch(e){if(Number(e.code)!==10008)throw e}
      if(msg){
       assert(msg.author?.id===botId(),'Saved panel was not sent by this bot');
       await msg.edit(payload);result.updated.push(route);continue;
      }
     }
     const msg=await ch.send(payload);save.run(route,ch.id,msg.id);result.created.push(route);
    }catch(e){result.failed.push(route+' ('+String(e.message).slice(0,75)+')')}
   }
   store.audit(actor,'setup.publish','created '+result.created.length+', updated '+result.updated.length+', skipped '+result.skipped.length+', failed '+result.failed.length);
   return result;
  }finally{publishing=false}
 }
 return {autoMap,bind,publish};
}
export function publishSummary(r){
 return ('**Deployment complete:** '+r.created.length+' created · '+r.updated.length+' refreshed · '+r.skipped.length+' unmapped · '+r.failed.length+' failed.\n'+(r.skipped.length?'**Unmapped:** '+r.skipped.join(', ')+'\n':'')+(r.failed.length?'**Failed:** '+r.failed.join('\n'):'' )).slice(0,2800);
}
