const group=(category,keys,mode)=>keys.split(' ').map(key=>({category,key,mode}));
export const routes=[
 ...group('General','rules permanent-links buy-akkupandit','info'),
 ...group('Information','welcome announcements tos verify-here','info'),
 ...group('Important','events giveaways giveaway-prizes partners restock restock-game-keys backup voting','community'),
 ...group('Community','general-chat chatting-zone showcase portfolio media-sharing suggestions daily-deals reminders bot-commands','community'),
 ...group('Shadow Lounge','general-voice private-voice','voice'),
 ...group('Tickets','purchase-tickets store-catalogue custom-orders','panel'),
 ...group('Store','editing-services ai-services custom-bots digital-products','catalog'),
 ...group('Discord Store','members badges nitro nitro-id decorations server-boost','catalog'),
 ...group('Gaming','steam-online-accounts steam-offline-accounts account-renting game-keys xbox-game-pass gaming-products','catalog'),
 ...group('FiveM Modding','fivem-packs fivem-mods','catalog'),
 ...group('Social Media','youtube instagram','catalog'),
 ...group('Premium & Subscriptions','yt-premium prime-video zee5 netflix claude-ai canva-pro crunchyroll spotify-premium','catalog'),
 ...group('Proofs & Reviews','proofs vouches feedback customer-reviews completed-orders','community'),
 ...group('Staff','staff-announcements staff-commands staff-chat product-panel moderation-logs staff-logs ticket-logs order-management payment-management','private')
];
export const routeKeys=new Set(routes.map(x=>x.key));
export const catalogKeys=new Set(routes.filter(x=>x.mode==='catalog').map(x=>x.key));
export const privateKeys=new Set(routes.filter(x=>x.mode==='private').map(x=>x.key));
export const manualPostKeys=new Set(['rules','permanent-links','buy-akkupandit','announcements','tos','events','partners','showcase','portfolio','media-sharing','daily-deals','reminders','staff-announcements','proofs','giveaway-prizes','backup']);
export function normalizeChannel(value){return String(value).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').replace(/^prduct-panel$/,'product-panel')}
export function findBindings(channels){
 const grouped=new Map();for(const ch of channels){const key=normalizeChannel(ch.name);if(!routeKeys.has(key))continue;const a=grouped.get(key)||[];a.push(ch);grouped.set(key,a)}
 return routes.flatMap(r=>{const matches=grouped.get(r.key)||[];return matches.length===1?[{...r,id:matches[0].id}]:[]})
}
export const routeLabels=Object.fromEntries(routes.map(r=>[r.key,r.category+' / #'+r.key]));
