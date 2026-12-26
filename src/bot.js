import {Client,GatewayIntentBits,Events,REST,Routes,SlashCommandBuilder,PermissionFlagsBits,ChannelType,MessageFlags,EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,AttachmentBuilder,StringSelectMenuBuilder,ModalBuilder,TextInputBuilder,TextInputStyle} from 'discord.js';
import {money,requireValue} from './store.js';
import {routes,routeKeys,catalogKeys,privateKeys,findBindings,manualPostKeys} from './channels.js';
import {setupPanel,setupBindModal,setupInfoModal,setupConfirmation,setupTargets,setupCatalogTargets,createPanelSetup,publishSummary} from './panel-setup.js';
const cmd=(name,description)=>new SlashCommandBuilder().setName(name).setDescription(description);
const str=(c,name,description,required=true)=>c.addStringOption(o=>o.setName(name).setDescription(description).setRequired(required));
const num=(c,name,description,required=true)=>c.addIntegerOption(o=>o.setName(name).setDescription(description).setRequired(required));
const staffCmd=(c)=>c.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
export const commands=[
 staffCmd(cmd('setup','Owner-only button control center for channel and panel setup')),
 str(cmd('shop','Browse or search store inventory'),'query','Product name or category',false),cmd('panel','Post the public store panel').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
 str(num(num(cmd('buy','Reserve stock and start checkout'),'product','Product ID'),'quantity','Units (1–10)'), 'method','manual or razorpay').addStringOption(o=>o.setName('coupon').setDescription('Optional discount code')),
 cmd('orders','Your recent orders'),str(str(cmd('payment','Submit manual UPI transaction reference'),'order','Order ID'),'reference','Transaction reference'),
 str(cmd('claim','Privately retrieve your paid items'),'order','Order ID'),str(cmd('invoice','Download payment receipt'),'order','Order ID'),
 str(cmd('ticket','Open private support ticket'),'topic','Reason'),cmd('close','Close this support ticket'),str(num(str(cmd('review','Publish a verified purchase review'),'order','Order ID'),'rating','1–5 stars'),'comment','Your review'),
 staffCmd(str(cmd('approve','Approve a manually verified payment'),'order','Order ID')),staffCmd(str(cmd('cancelorder','Cancel an unpaid order'),'order','Order ID')),staffCmd(cmd('sales','Store sales and inventory totals')),
 staffCmd(str(num(num(cmd('product','Create a product'),'price','Price in paise'),'cost','Cost in paise'),'name','Product name').addStringOption(o=>o.setName('description').setDescription('Description').setRequired(true))),
 staffCmd(str(num(cmd('restock','Add a digital unit privately'),'product','Product ID'),'item','Digital code or link')),
 staffCmd(num(num(cmd('removestock','Remove unsold units'),'product','Product ID'),'quantity','Units')),
 staffCmd(num(num(str(cmd('coupon','Create or update discount code'),'code','Code'),'percent','Discount percentage'),'uses','Remaining uses')),
 num(cmd('productinfo','View product details'),'product','Product ID'),
 str(cmd('order','Check an individual order'),'order','Order ID'),
 cmd('profile','Your purchase history totals'),
 num(cmd('watch','Get a private notification when an item is in stock'),'product','Product ID'),
 num(cmd('unwatch','Remove a stock alert'),'product','Product ID'),
 cmd('storestatus','Check store availability'),
 staffCmd(str(str(cmd('blockcustomer','Block future purchases'),'customer','Discord user ID'),'reason','Reason')),
 staffCmd(str(cmd('unblockcustomer','Allow customer purchases again'),'customer','Discord user ID')),
 staffCmd(str(str(num(str(cmd('refundrecord','Record an already completed external refund'),'order','Order ID'),'amount','Refund in paise'),'reference','External refund reference'),'reason','Refund reason')),
 staffCmd(str(str(cmd('ordernote','Add a private order note'),'order','Order ID'),'note','Staff note')),
 staffCmd(cmd('stockalerts','List low and out-of-stock listings')),
 staffCmd(num(cmd('maintenance','Pause or reopen checkout'),'enabled','1 pause / 0 reopen')),
 str(cmd('confirmpayment','OWNER ONLY: release a verified payment and notify staff'),'order','Order ID'),
 staffCmd(str(cmd('paymentinfo','Privately inspect an order payment reference'),'order','Order ID')),
 staffCmd(cmd('mapchannels','Detect and bind existing Shadow Store channels')),
 staffCmd(str(cmd('setchannel','Bind an existing channel to a route'),'route','Channel key, e.g. payment-management').addChannelOption(o=>o.setName('channel').setDescription('Discord channel').setRequired(true))),
 staffCmd(cmd('channelstatus','List mapped and missing Shadow Store channels')),
 staffCmd(str(cmd('publishcatalog','Publish a product category panel'),'route','Catalog channel key')),
 staffCmd(num(str(cmd('productchannel','Assign a listing to a product channel'),'route','Catalog channel key'),'product','Product ID')),
 staffCmd(str(str(cmd('channelpost','Post an announcement, event, deal or reminder'),'route','Target channel key'),'message','Message').addIntegerOption(o=>o.setName('delay').setDescription('Optional delay in minutes'))),
 staffCmd(cmd('verifypanel','Post rules acceptance button')),
 cmd('verify','Accept server rules and receive verified role'),
 str(cmd('customorder','Open a custom service request ticket'),'request','What you need (no passwords or private keys)'),
 str(cmd('purchaseticket','Open a purchase support ticket'),'topic','Purchase question'),
 str(cmd('suggest','Submit a public suggestion for voting'),'text','Suggestion'),
 str(cmd('feedback','Submit public feedback (do not include personal information)'),'text','Feedback'),
 staffCmd(num(str(str(str(cmd('poll','Create a two-option voting poll'),'title','Question'),'optiona','Choice A'),'optionb','Choice B'),'minutes','Duration in minutes')),
 staffCmd(num(str(cmd('giveaway','Create a giveaway with entry button'),'prize','Prize description'),'minutes','Duration in minutes')),
 staffCmd(str(cmd('endpoll','Close a poll or giveaway and announce result'),'id','Poll or giveaway ID')),
 staffCmd(str(str(cmd('modnote','Record a staff moderation note'),'customer','Discord user ID'),'reason','Reason')),
 staffCmd(cmd('ticketpanel','Post purchase and custom-service ticket buttons')),
 staffCmd(cmd('staffpanel','Post inventory and payment shortcuts in private product panel')),
 staffCmd(str(cmd('warn','Send a private warning and record it'),'reason','Reason').addUserOption(o=>o.setName('member').setDescription('Server member').setRequired(true))),
 staffCmd(num(str(cmd('timeout','Apply a moderation timeout'),'reason','Reason'),'minutes','1–1440 minutes').addUserOption(o=>o.setName('member').setDescription('Server member').setRequired(true))),
 staffCmd(str(cmd('untimeout','Remove a moderation timeout'),'reason','Reason').addUserOption(o=>o.setName('member').setDescription('Server member').setRequired(true)))
].map(x=>x.toJSON());
export function checkoutModal(productId,defaultMethod='manual'){
 const input=(id,label,required=true,max=50,value='')=>{const x=new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(TextInputStyle.Short).setRequired(required).setMaxLength(max);if(value)x.setValue(value);return new ActionRowBuilder().addComponents(x)};
 return new ModalBuilder().setCustomId('store:checkout:'+productId).setTitle('Complete your order').addComponents(input('quantity','Quantity (1–10)',true,2,'1'),input('method','Payment method: manual or razorpay',true,8,defaultMethod),input('coupon','Coupon code (optional)',false,32));
}
export function welcomeMessage({storeName,userId,bindings=[],canVerify=false}){
 const link=key=>{const id=bindings.find(x=>x.key===key)?.channel;return id?'<#'+id+'>':'#'+key};
 const embed=new EmbedBuilder().setColor(0x7065ee).setTitle('Welcome to '+storeName).setDescription('1. Read the rules in '+link('rules')+'\n2. Accept them in '+link('verify-here')+' to get your verified role\n3. Browse products in '+link('store-catalogue')+'\n4. Need help? Open a ticket in '+link('purchase-tickets'));
 const components=canVerify?[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('store:verify').setLabel('Accept rules & verify').setStyle(ButtonStyle.Success))]:[];
 return {content:'Welcome <@'+userId+'>!',embeds:[embed],components,allowedMentions:{parse:[],users:[userId]}};
}
export async function startBot(env,store,pay){
 const client=new Client({intents:[GatewayIntentBits.Guilds,...(env.WELCOME_ENABLED==='true'?[GatewayIntentBits.GuildMembers]:[])]});
 const ep={flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}};
 const hasRole=(i,id)=>Boolean(id&&(i.member?.roles?.cache?.has(id)||i.member?.roles?.includes?.(id)));
 const owner=i=>store.isOwner('discord:'+i.user.id);
 const guildManager=i=>i.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
 const staff=(i,scope='support')=>owner(i)||guildManager(i)||hasRole(i,scope==='finance'?(env.FINANCE_ROLE_ID||env.STAFF_ROLE_ID):scope==='inventory'?(env.INVENTORY_ROLE_ID||env.STAFF_ROLE_ID):env.STAFF_ROLE_ID);
 const access=(i,scope='support')=>requireValue(scope==='owner'?owner(i):staff(i,scope),'Permission needed for '+scope);
 const actor=i=>'discord:'+i.user.id;
 const emb=(title,description)=>new EmbedBuilder().setColor(0x7065ee).setTitle(title).setDescription(description).setFooter({text:env.STORE_NAME||'Shadow Store'});
 const open=new Set();
 async function ticket(i,topic,kind='support'){const uid=i.user.id;requireValue(!store.ticket(uid)&&!open.has(uid),'You already have an open ticket');open.add(uid);let ch;try{const perms=[{id:i.guild.id,deny:[PermissionFlagsBits.ViewChannel]},{id:uid,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]},{id:client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ManageChannels]}];if(env.STAFF_ROLE_ID)perms.push({id:env.STAFF_ROLE_ID,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]});ch=await i.guild.channels.create({name:kind+'-'+uid.slice(-8),type:ChannelType.GuildText,parent:env.TICKET_CATEGORY_ID||undefined,permissionOverwrites:perms});store.openTicket(ch.id,uid,topic,kind);await ch.send({content:'Support request from '+i.user.tag+'\n'+topic,allowedMentions:{parse:[]}});return 'Ticket opened: <#'+ch.id+'>'}catch(e){if(ch&&!store.ticketByChannel(ch.id))await ch.delete().catch(()=>{});throw e}finally{open.delete(uid)}}
 function safeRouteChannel(guild,ch,route){requireValue(ch&&ch.guildId===guild.id,'Channel must belong to this server');const r=routes.find(x=>x.key===route);requireValue(r,'Unknown route');if(r.mode==='voice')requireValue(ch.isVoiceBased(),'Expected a voice channel');else requireValue(ch.isTextBased()&&!ch.isThread(),'Expected a server text channel');if(privateKeys.has(route)){const perms=ch.permissionsFor(guild.roles.everyone);requireValue(perms&&!perms.has(PermissionFlagsBits.ViewChannel),'Private staff channel required: '+route);}return ch}
 async function routeChannel(guild,route){const id=store.community.channel(route);requireValue(id,'Bind #'+route+' first');return safeRouteChannel(guild,await guild.channels.fetch(id),route)}
 const setup=createPanelSetup(store,{storeName:env.STORE_NAME||'Shadow Store',botId:()=>client.user.id,routeChannel,safeRouteChannel});
 function setupView(extra=''){return setupPanel(env.STORE_NAME||'Shadow Store',store.community.bindings(),extra)}
 function confirmRow(id){return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('store:confirm:'+id).setLabel('Owner: Confirm payment').setStyle(ButtonStyle.Success))}
 async function verifyMember(i){requireValue(env.VERIFIED_ROLE_ID,'Verified role is not configured');const role=await i.guild.roles.fetch(env.VERIFIED_ROLE_ID);requireValue(role&&role.id!==i.guild.id&&!role.managed&&role.editable,'Verified role must be manageable');requireValue(!role.permissions.any([PermissionFlagsBits.Administrator,PermissionFlagsBits.ManageGuild,PermissionFlagsBits.ManageRoles,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.BanMembers,PermissionFlagsBits.KickMembers,PermissionFlagsBits.ManageMessages,PermissionFlagsBits.ModerateMembers]),'Verified role must not grant staff permissions');const member=await i.guild.members.fetch(i.user.id);await member.roles.add(role);store.audit(actor(i),'member.verify','accepted rules');return 'Verified role granted.'}
 function catalog(query='',page=0,route=''){const all=store.products().filter(p=>p.active&&(!route||p.channel_key===route)&&(!query||(p.name+' '+p.category+' '+p.description).toLowerCase().includes(query.toLowerCase())));const list=all.slice(page*10,page*10+10);const desc=list.length?list.map(p=>(p.featured?'★ ':'')+'**#'+p.id+' · '+p.name+'** — '+money(p.price)+' · '+(p.available?p.available+' available':'Out of stock')+'\n'+p.category+' · '+p.description.slice(0,100)).join('\n\n').slice(0,3600)+'\n\nUse /buy or /productinfo.':'No matching products.';const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('store:page:'+Math.max(0,page-1)+(route?':'+route:'')).setLabel('Previous').setStyle(ButtonStyle.Secondary).setDisabled(page===0),new ButtonBuilder().setCustomId('store:page:'+(page+1)+(route?':'+route:'')).setLabel('Next').setStyle(ButtonStyle.Secondary).setDisabled((page+1)*10>=all.length));const available=list.filter(p=>p.available>0);const components=query?[]:[row];if(available.length&&!store.settings().maintenance){components.unshift(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('store:select').setPlaceholder('Choose a product to checkout').addOptions(available.map(p=>({label:('#'+p.id+' · '+p.name).slice(0,100),value:String(p.id),description:(money(p.price)+' · '+p.available+' in stock').slice(0,100)})))))}return {embeds:[emb('Store catalog'+(store.settings().maintenance?' · Paused':''),desc)],components}}
 const reply=(i,content)=>i.editReply(typeof content==='string'?{content,allowedMentions:{parse:[]}}:content);
 async function checkout(i,productId,quantity,coupon,method){const m=String(method).trim().toLowerCase();requireValue(m==='manual'?env.MANUAL_UPI:m==='razorpay'&&pay.enabled,'Payment method unavailable. Use manual or razorpay.');const o=store.buy(i.user.id,productId,quantity,coupon,m,i.user.createdTimestamp);let instructions;if(m==='razorpay'){try{instructions='Pay securely: '+await pay.create(o)}catch{instructions='Gateway creation failed. Do not pay another link; contact staff with this order ID.'}}else instructions='Pay exactly '+money(o.total)+' to UPI ID: '+env.MANUAL_UPI+'\nUse the Submit UPI reference button (or /payment). The owner confirms actual receipt before delivery.';return reply(i,{embeds:[emb('Order '+o.id,o.name+' × '+o.quantity+'\nTotal: '+money(o.total)+'\n\n'+instructions)],components:m==='manual'?[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('store:payment:'+o.id).setLabel('Submit UPI reference').setStyle(ButtonStyle.Primary))]:[]})}
 client.on(Events.InteractionCreate,async i=>{
   if(!i.isChatInputCommand()&&!i.isButton()&&!i.isStringSelectMenu()&&!i.isModalSubmit())return;
   if(i.guildId!==env.DISCORD_GUILD_ID){await i.reply({...ep,content:'This bot is configured for another server.'}).catch(()=>{});return}
   try{
   if((i.isButton()||i.isStringSelectMenu()||i.isModalSubmit())&&i.customId.startsWith('setup:')){
     access(i,'owner');
     if(i.isButton()&&i.customId==='setup:bind')return await i.showModal(setupBindModal());
     if(i.isStringSelectMenu()&&i.customId==='setup:information')return await i.showModal(setupInfoModal(i.values[0]));
     if(i.isModalSubmit())await i.deferReply(ep);else await i.deferUpdate();
     if(i.isButton()&&i.customId==='setup:home')return await reply(i,setupView());
     if(i.isButton()&&i.customId==='setup:map'){const r=await setup.autoMap(actor(i),i.guild);return await reply(i,setupView('Mapped '+r.count+' new channels. Existing bindings preserved.'+(r.skipped.length?' Unsafe or incorrect channel types: '+r.skipped.join(', '):'')))}
     if(i.isButton()&&i.customId==='setup:status'){const lines=store.community.bindings().map(r=>(r.channel?'✅ ':'— ')+r.key+(r.channel?' <#'+r.channel+'>':''));return await reply(i,{...setupView('Download the attached full channel mapping.'),files:[new AttachmentBuilder(Buffer.from(lines.join('\n')),{name:'shadow-channel-map.txt'})]})}
     if(i.isButton()&&i.customId==='setup:all')return await reply(i,setupConfirmation());
     if(i.isButton()&&i.customId.startsWith('setup:publish:')){const r=await setup.publish(actor(i),i.guild,setupTargets(i.customId.split(':').at(-1)));return await reply(i,setupView(publishSummary(r)))}
     if(i.isStringSelectMenu()&&i.customId==='setup:catalogs'){const r=await setup.publish(actor(i),i.guild,setupCatalogTargets(i.values[0]));return await reply(i,setupView(publishSummary(r)))}
     if(i.isModalSubmit()&&i.customId==='setup:bind-submit'){const route=i.fields.getTextInputValue('route').trim().toLowerCase();await setup.bind(actor(i),i.guild,route,i.fields.getTextInputValue('channel').trim());return await reply(i,setupView('Mapped #'+route+'.'))}
     if(i.isModalSubmit()&&i.customId.startsWith('setup:post:')){const route=i.customId.split(':').at(-1),delay=i.fields.getTextInputValue('delay').trim();requireValue(!delay||/^\d+$/.test(delay),'Invalid delay');store.community.post(actor(i),route,i.fields.getTextInputValue('message'),Number(delay||0));return await reply(i,setupView('Information post queued for #'+route+'.'))}
     throw Error('Unknown setup control');
   }
   if(i.isButton()&&i.customId.startsWith('store:payment:')){const id=i.customId.split(':').at(-1),o=store.order(id);requireValue(o?.customer===i.user.id&&o.method==='manual'&&o.status==='pending','Order unavailable');const field=new TextInputBuilder().setCustomId('reference').setLabel('UPI transaction reference / UTR').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(6).setMaxLength(80);return await i.showModal(new ModalBuilder().setCustomId('store:payment-submit:'+id).setTitle('Submit payment reference').addComponents(new ActionRowBuilder().addComponents(field)))}
   if(i.isStringSelectMenu()){requireValue(i.customId==='store:select','Unknown menu');const id=Number(i.values[0]);requireValue(store.products().some(p=>p.id===id&&p.active&&p.available>0)&&!store.settings().maintenance,'Product is unavailable');requireValue(pay.enabled||env.MANUAL_UPI,'No payment method configured');return await i.showModal(checkoutModal(id,pay.enabled?'razorpay':'manual'))}
   await i.deferReply(ep);
   if(i.isModalSubmit()&&i.customId.startsWith('store:payment-submit:')){const id=i.customId.split(':').at(-1);store.submit(i.user.id,id,i.fields.getTextInputValue('reference'));return await reply(i,'Payment reference submitted. The owner must confirm actual receipt before release.')}
   if(i.isModalSubmit()){requireValue(/^store:checkout:\d+$/.test(i.customId),'Unknown form');const qty=i.fields.getTextInputValue('quantity');requireValue(/^([1-9]|10)$/.test(qty),'Quantity must be 1–10');return await checkout(i,Number(i.customId.split(':').at(-1)),Number(qty),i.fields.getTextInputValue('coupon'),i.fields.getTextInputValue('method'))}
   const u=i.user.id,s=(n)=>i.options.getString(n),n=(k)=>i.options.getInteger(k);
   if(i.isButton()){
     if(i.customId==='staff:stock'){access(i,'inventory');return await reply(i,store.products().filter(p=>p.active).map(p=>'#'+p.id+' '+p.name+' · '+p.available+' available').join('\n').slice(0,1900)||'No products')};
     if(i.customId==='staff:payments'){access(i,'finance');return await reply(i,store.orders().filter(o=>['review','owner_review'].includes(o.status)).map(o=>o.id+' · '+money(o.total)+' · '+o.status).join('\n').slice(0,1900)||'No payments awaiting review')};
     if(i.customId==='store:shop')return await reply(i,catalog());
     if(i.customId.startsWith('store:catalog:')){const route=i.customId.split(':').at(-1);requireValue(catalogKeys.has(route),'Unknown catalog');return await reply(i,catalog('',0,route))}
     if(/^store:page:\d+(?::[a-z0-9-]+)?$/.test(i.customId)){const [, ,page,route]=i.customId.split(':');return await reply(i,catalog('',Math.min(100000,Number(page)),route||''))}
     if(i.customId.startsWith('store:finance-check:')){access(i,'finance');const id=i.customId.split(':').at(-1),o=store.order(id);requireValue(o?.method==='manual'&&o.status==='review'&&o.ref,'No manual payment awaiting review');return await reply(i,{embeds:[emb('Finance review · '+id,'Amount: '+money(o.total)+'\nReference: '+o.ref+'\nCheck the actual payment in the bank or merchant statement. Staff approval does not release delivery.')],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('store:finance-approve:'+id).setLabel('Mark staff review complete').setStyle(ButtonStyle.Success))]})}
     if(i.customId.startsWith('store:finance-approve:')){access(i,'finance');const o=store.approveManual(actor(i),i.customId.split(':').at(-1));return await reply(i,o.status==='owner_review'?'Staff checks complete. Awaiting owner confirmation.':'First staff review saved. Another finance reviewer must approve.')}
     if(i.customId.startsWith('store:confirm:')){access(i,'owner');const o=store.order(i.customId.split(':').at(-1));requireValue(o&&o.ref,'Payment not found');if(o.status==='paid')return await reply(i,'Already confirmed: '+o.id);return await reply(i,{embeds:[emb('Owner payment check · '+o.id,'Amount: '+money(o.total)+'\nReference: '+o.ref+'\nMethod: '+o.method+'\nStatus: '+o.status+'\nConfirm only after checking actual funds. This will release digital stock and notify staff.')],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('store:final:'+o.id).setLabel('Confirm payment & release').setStyle(ButtonStyle.Success))]})}
     if(i.customId.startsWith('store:final:')){access(i,'owner');const o=store.confirmOwner(actor(i),i.customId.split(':').at(-1));return await reply(i,'OWNER CONFIRMED · '+o.id+' · '+money(o.total)+'. Staff notifications queued; delivery unlocked.')}
     if(i.customId.startsWith('store:vote:')){const [, ,id,choice]=i.customId.split(':');const p=store.community.vote(u,id,Number(choice));return await reply(i,p.kind==='giveaway'?'Giveaway entry recorded.':'Vote recorded.')}
     if(i.customId==='store:verify')return await reply(i,await verifyMember(i));
     if(i.customId==='store:ticket'||i.customId==='store:purchase-ticket')return await reply(i,await ticket(i,'Purchase or general support',i.customId==='store:purchase-ticket'?'purchase':'support'));
     if(i.customId==='store:custom-ticket')return await reply(i,await ticket(i,'Custom service request','custom'));
     if(i.customId==='store:orders')return await reply(i,store.mine(u).map(o=>o.id+' · '+o.status+' · '+money(o.total)).join('\n').slice(0,1900)||'No orders');
     return await reply(i,'Unknown button')
   }
   switch(i.commandName){
   case 'setup': access(i,'owner');return await reply(i,setupView());
   case 'shop': return await reply(i,catalog(s('query')||''));
   case 'panel': access(i,'owner');await i.channel.send({embeds:[emb('Welcome to '+(env.STORE_NAME||'Shadow Store'),'Browse available digital products, place an order or contact support.')],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('store:shop').setLabel('Shop').setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId('store:orders').setLabel('My orders').setStyle(ButtonStyle.Secondary),new ButtonBuilder().setCustomId('store:ticket').setLabel('Support').setStyle(ButtonStyle.Success))]});return await reply(i,'Panel posted.');
   case 'buy': return await checkout(i,n('product'),n('quantity'),s('coupon'),s('method'));
   case 'orders': return await reply(i,store.mine(u).map(o=>o.id+' · '+o.name+' · '+o.status+' · '+money(o.total)+(o.link_url&&o.status==='pending'?' · '+o.link_url:'')).join('\n').slice(0,1900)||'No orders.');
   case 'payment': store.submit(u,s('order'),s('reference'));return await reply(i,'Submitted. Only the owner can finally confirm payment and unlock delivery.');
   case 'claim': {const id=s('order');const items=store.delivery(u,id);return await reply(i,{content:'Your private digital delivery. Never share these items.',files:[new AttachmentBuilder(Buffer.from(items.join('\n\n')), {name:id+'-delivery.txt'})]})}
   case 'invoice': {const id=s('order');return await reply(i,{files:[new AttachmentBuilder(Buffer.from(store.invoice(u,id)),{name:id+'-receipt.txt'})]})}
   case 'ticket': return await reply(i,await ticket(i,s('topic')));
   case 'close': {const t=store.ticketByChannel(i.channelId);requireValue(t&&(t.customer===u||staff(i)),'Not authorized');await i.channel.permissionOverwrites.edit(t.customer,{ViewChannel:false,SendMessages:false});store.closeTicket(i.channelId,u);return await reply(i,'Ticket closed. Staff can retain the record.')}
   case 'review': store.review(u,s('order'),n('rating'),s('comment'));return await reply(i,'Review recorded. Thank you!');
   case 'approve': {access(i,'finance');const o=store.approveManual(actor(i),s('order'));return await reply(i,o.status==='owner_review'?'Staff check complete. Awaiting owner confirmation.':'First review saved; a second reviewer must check using Discord.')}
   case 'cancelorder': {access(i,'finance');const o=store.order(s('order'));requireValue(o,'Order not found');const result=o.method==='razorpay'?await pay.cancel(actor(i),o):store.cancel(actor(i),o.id);return await reply(i,'Order status: '+result.status)}
   case 'sales': {access(i,'finance');const x=store.stats();return await reply(i,'Sales: '+x.sales.orders+' · Revenue '+money(x.sales.revenue)+' · Margin estimate '+money(x.sales.revenue-x.sales.cost-x.refunds)+' (after recorded refunds, before fees) · Stock '+x.stock+' · Pending '+x.pending)}
   case 'product': {access(i,'inventory');const id=store.product(actor(i),{name:s('name'),description:s('description'),price:n('price'),cost:n('cost')});return await reply(i,'Created product #'+id)}
   case 'restock': access(i,'inventory');store.addStock(actor(i),n('product'),[s('item')]);return await reply(i,'Stock added.');
   case 'removestock': access(i,'inventory');store.removeStock(actor(i),n('product'),n('quantity'));return await reply(i,'Stock removed.');
   case 'coupon': access(i,'inventory');store.coupon(actor(i),s('code'),n('percent'),n('uses'));return await reply(i,'Coupon saved.');
   case 'productinfo': {const p=store.products().find(x=>x.id===n('product')&&x.active);requireValue(p,'Product not found');return await reply(i,{embeds:[emb(p.name,p.description+'\n\nCategory: '+p.category+'\nPrice: '+money(p.price)+'\nStock: '+p.available+'\nProduct ID: '+p.id+(p.max_per_customer?'\nPer-customer limit: '+p.max_per_customer:''))]})}
   case 'order':{const o=store.order(s('order'));requireValue(o?.customer===u,'Order not found');return await reply(i,{embeds:[emb(o.id,o.name+' × '+o.quantity+'\nStatus: '+o.status+'\nTotal: '+money(o.total)+'\nRecorded refunds: '+money(o.refunded)+(o.status==='pending'&&o.link_url?'\n'+o.link_url:''))]})}
   case 'profile':{const p=store.profile(u);return await reply(i,{embeds:[emb('Your customer profile','Paid orders: '+p.orders+'\nTotal purchased: '+money(p.spend)+'\nRecorded refunds: '+money(p.refunds))]})}
   case 'watch':store.watch(u,n('product'));return await reply(i,'Stock alert enabled. You will receive a one-time DM when stock is available.');
   case 'unwatch':store.unwatch(u,n('product'));return await reply(i,'Stock alert removed.');
   case 'storestatus':return await reply(i,store.settings().maintenance?'Checkout paused. Existing orders can still be claimed or verified.':'Store open · '+store.products().filter(p=>p.active&&p.available>0).length+' products available.');
   case 'blockcustomer':access(i,'owner');store.block(actor(i),s('customer'),s('reason'));return await reply(i,'Future purchases blocked; existing paid orders remain accessible.');
   case 'unblockcustomer':access(i,'owner');store.unblock(actor(i),s('customer'));return await reply(i,'Purchase block removed.');
   case 'refundrecord':access(i,'finance');store.refund(actor(i),s('order'),n('amount'),s('reference'),s('reason'));return await reply(i,'External refund recorded. No money transfer was initiated.');
   case 'ordernote':access(i,'finance');store.note(actor(i),s('order'),s('note'));return await reply(i,'Staff note saved.');
   case 'stockalerts':access(i,'inventory');return await reply(i,store.products().filter(p=>p.active&&p.available<=p.low).map(p=>'#'+p.id+' '+p.name+': '+p.available+' left').join('\n').slice(0,1900)||'All active listings above threshold.');
   case 'maintenance':access(i,'owner');store.configure(actor(i),{maintenance:n('enabled')});return await reply(i,'Store '+(store.settings().maintenance?'paused.':'open.'));
   case 'confirmpayment':{access(i,'owner');const o=store.confirmOwner(actor(i),s('order'));return await reply(i,'Owner confirmed '+o.id+'. Staff notifications queued and delivery unlocked.')}
   case 'paymentinfo':{access(i,'finance');const o=store.order(s('order'));requireValue(o,'Order not found');return await reply(i,{embeds:[emb('Payment '+o.id,'Customer: '+o.customer+'\nProduct: '+o.name+' × '+o.quantity+'\nTotal: '+money(o.total)+'\nStatus: '+o.status+'\nReference: '+(o.ref||'Not submitted')+'\nOwner confirmed: '+(o.owner_confirmed_by||'Not yet'))]})}
   case 'mapchannels':{access(i,'owner');const channels=[...(await i.guild.channels.fetch()).values()].filter(Boolean);let count=0,skipped=[];for(const b of findBindings(channels)){try{safeRouteChannel(i.guild,channels.find(c=>c.id===b.id),b.key);store.community.bind(actor(i),b.key,b.id);count++}catch{skipped.push(b.key)}}return await reply(i,'Mapped '+count+' existing channels. '+(skipped.length?'Skipped unsafe/wrong-type: '+skipped.join(', '):'Use /channelstatus for missing channels.'))}
   case 'setchannel':{access(i,'owner');const route=s('route').toLowerCase(),ch=i.options.getChannel('channel');safeRouteChannel(i.guild,ch,route);store.community.bind(actor(i),route,ch.id);return await reply(i,'Mapped #'+route+' to <#'+ch.id+'>')}
   case 'channelstatus':{access(i,'owner');const lines=store.community.bindings().map(r=>(r.channel?'✅ ':'— ')+r.key+(r.channel?' <#'+r.channel+'>':''));return await reply(i,{files:[new AttachmentBuilder(Buffer.from(lines.join('\n')),{name:'shadow-channel-map.txt'})],content:'Mapped '+store.community.bindings().filter(x=>x.channel).length+'/'+routes.length+' routes.'})}
   case 'publishcatalog':{access(i,'inventory');const route=s('route').toLowerCase();requireValue(catalogKeys.has(route),'Unknown catalog channel');const ch=await routeChannel(i.guild,route);await ch.send({embeds:[emb('Shadow Store · '+route,'Browse current products, available stock and purchase securely. Listings are refreshed when opened.')],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('store:catalog:'+route).setLabel('Browse products').setStyle(ButtonStyle.Primary))],allowedMentions:{parse:[]}});return await reply(i,'Catalog panel posted.')}
   case 'productchannel':{access(i,'inventory');const p=store.products().find(x=>x.id===n('product'));requireValue(p,'Product not found');store.product(actor(i),{...p,channel_key:s('route').toLowerCase()});return await reply(i,'Product channel saved.')}
   case 'channelpost':{access(i,'owner');store.community.post(actor(i),s('route').toLowerCase(),s('message'),n('delay')||0);return await reply(i,'Post queued.')}
   case 'verifypanel':{access(i,'owner');const ch=await routeChannel(i.guild,'verify-here');await ch.send({embeds:[emb('Accept server rules','Read #rules and #tos before accepting. Press Verify to receive your member role.')],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('store:verify').setLabel('Verify').setStyle(ButtonStyle.Success))]});return await reply(i,'Verification panel posted.')}
   case 'verify':return await reply(i,await verifyMember(i));
   case 'customorder':return await reply(i,await ticket(i,s('request'),'custom'));
   case 'purchaseticket':return await reply(i,await ticket(i,s('topic'),'purchase'));
   case 'ticketpanel':{access(i,'owner');for(const [route,custom] of [['purchase-tickets',false],['custom-orders',true]]){if(!store.community.channel(route))continue;const ch=await routeChannel(i.guild,route);await ch.send({embeds:[emb(custom?'Custom service orders':'Purchase support',custom?'Open a private request for editing, AI services, custom bots or authorized digital work.':'Open a private ticket for help with orders and payment.')],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(custom?'store:custom-ticket':'store:purchase-ticket').setLabel('Open ticket').setStyle(ButtonStyle.Primary))]})}return await reply(i,'Mapped ticket panels posted.')}
   case 'suggest':{const id=store.community.makePoll(u,'suggestion',s('text'),['Upvote','Downvote'],1440);return await reply(i,'Suggestion queued: '+id)}
   case 'feedback':store.community.feedback(u,s('text'));return await reply(i,'Public feedback submitted.');
   case 'poll':{access(i,'owner');const id=store.community.makePoll(actor(i),'poll',s('title'),[s('optiona'),s('optionb')],n('minutes'));return await reply(i,'Poll queued: '+id)}
   case 'giveaway':{access(i,'owner');const id=store.community.makePoll(actor(i),'giveaway',s('prize'),['Enter giveaway'],n('minutes'));return await reply(i,'Giveaway queued: '+id)}
   case 'endpoll':{access(i,'owner');store.community.endPoll(s('id'),actor(i));return await reply(i,'Results queued.')}
   case 'staffpanel':{access(i,'owner');const ch=await routeChannel(i.guild,'product-panel');await ch.send({embeds:[emb('Shadow Store · staff operations','Inventory: /product, /restock, /productchannel, /stockalerts\nPayments: /paymentinfo, /approve, /confirmpayment (owner only)\nReports: /sales')],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('staff:stock').setLabel('Inventory snapshot').setStyle(ButtonStyle.Secondary),new ButtonBuilder().setCustomId('staff:payments').setLabel('Payment queue').setStyle(ButtonStyle.Primary))]});return await reply(i,'Staff product panel posted.')}
   case 'warn':case 'timeout':case 'untimeout':{requireValue(owner(i)||i.memberPermissions?.has(PermissionFlagsBits.ModerateMembers),'Moderate Members permission required');const target=i.options.getUser('member'),reason=s('reason').slice(0,400);requireValue(target.id!==u&&!store.isOwner('discord:'+target.id)&&!target.bot,'Invalid target');const member=await i.guild.members.fetch(target.id);if(i.commandName!=='warn'){requireValue(member.moderatable,'Cannot moderate this member');const minutes=i.commandName==='timeout'?n('minutes'):0;requireValue(Number.isInteger(minutes)&&minutes>=0&&minutes<=1440&&(i.commandName!=='timeout'||minutes>=1),'Invalid timeout duration');await member.timeout(minutes?minutes*60000:null,reason)}else{await target.send({content:'Shadow Store moderation warning: '+reason,allowedMentions:{parse:[]}}).catch(()=>{})}store.audit(actor(i),'moderation.'+i.commandName,target.id+': '+reason);store.community.enqueue('moderation-logs','post',{message:i.commandName+' · User '+target.id+' · '+reason});return await reply(i,'Moderation action recorded.')}
   case 'modnote':{access(i,'owner');requireValue(/^\d{17,20}$/.test(s('customer')),'Invalid Discord ID');const reason=s('reason');requireValue(reason.length<=500,'Reason too long');store.audit(actor(i),'moderation.note',s('customer')+': '+reason);store.community.enqueue('moderation-logs','post',{message:'Staff moderation note · '+s('customer')+' · '+reason});return await reply(i,'Moderation note recorded; no punishment applied.')}

   }
   }catch(e){console.error('Discord operation failed:',e.message);if(i.deferred)await reply(i,'Could not complete: '+(e.message.length<180?e.message:'operation failed')).catch(()=>{});else await i.reply({...ep,content:'Could not complete request.'}).catch(()=>{})}
 });
 if(env.WELCOME_ENABLED==='true')client.on(Events.GuildMemberAdd,async member=>{if(member.guild.id!==env.DISCORD_GUILD_ID)return;try{const ch=await routeChannel(member.guild,'welcome');await ch.send(welcomeMessage({storeName:env.STORE_NAME||'Shadow Store',userId:member.id,bindings:store.community.bindings(),canVerify:Boolean(env.VERIFIED_ROLE_ID)}))}catch(e){console.error('Welcome:',e.message)}});
 async function flushOutbox(){const guild=await client.guilds.fetch(env.DISCORD_GUILD_ID);store.community.expire();for(const row of store.community.queue()){
   try{const ch=safeRouteChannel(guild,await guild.channels.fetch(row.channel),row.route);const p=row.payload;let title='Shadow Store',body='',components=[];
    if(row.kind==='payment'||row.kind==='order'||row.kind==='confirmed'){const o=store.order(p.id);requireValue(o,'Order missing');const publicRoute=['completed-orders','proofs'].includes(row.route);
     if(row.kind==='confirmed'){title='✅ Owner-confirmed payment';body=publicRoute?'A verified order was completed.\n'+o.name+' × '+o.quantity:'Order: '+o.id+'\nCustomer ID: '+o.customer+'\nProduct: '+o.name+' × '+o.quantity+'\nAmount: '+money(o.total)+'\nConfirmed by: '+o.owner_confirmed_by+'\nStatus: Paid — delivery unlocked'}
     else{title=row.kind==='payment'?'Payment update · '+p.stage:'Order update · '+p.stage;body='Order: '+o.id+'\nCustomer ID: '+o.customer+'\nProduct: '+o.name+' × '+o.quantity+'\nAmount: '+money(o.total)+'\nStatus: '+o.status+'\nReference visible via /paymentinfo (finance only).';if(row.route==='payment-management'){if(o.status==='review'&&o.method==='manual')components.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('store:finance-check:'+o.id).setLabel('Finance: Review payment').setStyle(ButtonStyle.Primary)));if(o.status==='owner_review'||(o.status==='review'&&!store.settings().dualApproval))components.push(confirmRow(o.id))}}
    }else if(row.kind==='restock'){title='Restock update';body=p.name+' · '+p.quantity+' units added. Check /shop for current availability.'}
    else if(row.kind==='ticket'){title='Ticket '+p.stage;body='Channel ID: '+p.channel+(p.kind?' · '+p.kind:'')}
    else if(row.kind==='review'){title='Verified purchase review';body='★'.repeat(p.rating)+' · '+p.name+'\n'+p.comment}
    else if(row.kind==='feedback'){title='Community feedback';body=p.text}
    else if(row.kind==='poll'||row.kind==='poll-result'){const poll=store.community.poll(p.id);requireValue(poll,'Poll missing');title=(poll.kind==='giveaway'?'Giveaway':poll.kind==='suggestion'?'Suggestion':'Poll')+(poll.closed?' · Closed':'');body=poll.title+'\n'+poll.options.map((x,i)=>x+': '+(poll.counts.find(v=>v.choice===i)?.n||0)).join('\n')+(poll.winner?'\nWinner Discord ID: '+poll.winner:'')+'\nID: '+poll.id;if(!poll.closed&&row.kind==='poll')components=[new ActionRowBuilder().addComponents(poll.options.map((label,i)=>new ButtonBuilder().setCustomId('store:vote:'+poll.id+':'+i).setLabel(label.slice(0,80)).setStyle(ButtonStyle.Secondary)))]}
    else if(row.kind==='post'){body=p.message}else throw Error('Unknown event');
    const ping=row.kind==='confirmed'&&row.route==='payment-management'&&/^\d{17,20}$/.test(env.PAYMENT_NOTIFY_ROLE_ID||'')?env.PAYMENT_NOTIFY_ROLE_ID:null;const m=await ch.send({...(ping?{content:'<@&'+ping+'>'}:{}),embeds:[emb(title,body.slice(0,4000))],components,allowedMentions:{parse:[],roles:ping?[ping]:[]}});store.community.delivered(row.id,m.id)
   }catch(e){store.community.failed(row.id,e.message)}
 }}
 client.once(Events.ClientReady,()=>console.log('Discord ready: '+client.user.tag));
 await new REST({version:'10'}).setToken(env.DISCORD_TOKEN).put(Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID,env.DISCORD_GUILD_ID),{body:commands});
 await client.login(env.DISCORD_TOKEN);
 let busy=false,lastAlert='';async function notify(){if(busy||!client.isReady())return;busy=true;try{
 await flushOutbox().catch(e=>console.error('Channel notifications:',e.message));
 for(const o of store.unnotified()){
  if(!o.dm_attempted){try{const user=await client.users.fetch(o.customer);await user.send({content:'Owner confirmed payment for '+o.id+'. Your order is attached. Use /claim or /invoice in the store server anytime.',files:[new AttachmentBuilder(Buffer.from(store.delivery(o.customer,o.id).join('\n\n')),{name:o.id+'-delivery.txt'}),new AttachmentBuilder(Buffer.from(store.invoice(o.customer,o.id)),{name:o.id+'-receipt.txt'})],allowedMentions:{parse:[]}})}catch{}store.deliveryAttempt(o.id)}
  try{const guild=await client.guilds.fetch(env.DISCORD_GUILD_ID);
   if(!o.role_done){if(env.CUSTOMER_ROLE_ID){const member=await guild.members.fetch(o.customer);await member.roles.add(env.CUSTOMER_ROLE_ID)}store.roleDone(o.id)}
   if(!o.log_done){if(env.LOG_CHANNEL_ID){const channel=await guild.channels.fetch(env.LOG_CHANNEL_ID);if(channel?.isTextBased())await channel.send({content:'Paid order '+o.id+' · '+money(o.total)+' · customer '+o.customer,allowedMentions:{parse:[]}})}store.logDone(o.id)}
   store.notified(o.id)
  }catch(e){store.notifyLater(o.id);console.error('Notification retry:',e.message)}
 }
 for(const w of store.watcherQueue()){try{const user=await client.users.fetch(w.customer);await user.send({content:w.name+' (#'+w.product+') is available in '+(env.STORE_NAME||'the store')+'. Use /buy to purchase while stock lasts.',allowedMentions:{parse:[]}})}catch{}store.unwatch(w.customer,w.product)}
 if(env.STOCK_ALERT_CHANNEL_ID){const low=store.products().filter(p=>p.active&&p.available<=p.low);const msg=low.map(p=>'#'+p.id+' '+p.name+': '+p.available+' available').join('\n').slice(0,1700);if(msg&&msg!==lastAlert){try{const ch=await client.channels.fetch(env.STOCK_ALERT_CHANNEL_ID);if(ch?.isTextBased()){await ch.send({content:'Low stock alert\n'+msg,allowedMentions:{parse:[]}});lastAlert=msg}}catch{}}else if(!msg)lastAlert=''}
 }finally{busy=false}}
 const timer=setInterval(()=>notify().catch(console.error),15000);return {client,stop:()=>{clearInterval(timer);client.destroy()}}
}
