const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const clean=(v,max)=>typeof v==='string'&&v.length<=max;
const safeId=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(v);
async function records(bucket,prefix){
 const items=[];let cursor;
 do{const page=await bucket.list({prefix,cursor});const batch=await Promise.all(page.objects.map(async o=>{const obj=await bucket.get(o.key);return obj?obj.json():null}));items.push(...batch.filter(Boolean));cursor=page.truncated?page.cursor:undefined}while(cursor);
 return items;
}
export async function handle(request,env,html,seeds){
 const url=new URL(request.url);
 if(!url.pathname.startsWith('/api/'))return new Response(html,{headers:{'Content-Type':'text/html;charset=utf-8'}});
 const email=request.headers.get('oai-authenticated-user-email');
 const admin=Boolean(email&&env.OWNER_EMAIL&&email.toLowerCase()===env.OWNER_EMAIL.toLowerCase());
 const bucket=env.BUCKET;
 if(!bucket)return json({error:'Storage unavailable'},503);
 if(url.pathname==='/api/store'&&request.method==='GET'){
 const [bikes,reviews,contactObject]=await Promise.all([records(bucket,'bike/'),records(bucket,'review/'),bucket.get('settings/contact')]);
 const byId=new Map(seeds.map(b=>[b.id,b]));for(const b of bikes)byId.set(b.id,b);
 return json({admin,bikes:[...byId.values()],reviews:reviews.filter(r=>admin||r.approved),contact:contactObject?await contactObject.json():{phone:'',facebook:'',zalo:''}});
 }
 if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return json({},403);
 const op=url.pathname.slice(5);
 if(!['bike','review','approve','reject','settings'].includes(op))return json({},404);
 if(op!=='review'&&!admin)return json({},403);
 let b;try{b=await request.json()}catch{return json({},400)}
 if(!b||!safeId(b.id))return json({},400);
 if(op==='settings'){const c=b.contact;if(!c||!clean(c.phone,30)||!clean(c.facebook,300)||!clean(c.zalo,300))return json({},400);for(const link of [c.facebook,c.zalo])if(link){try{if(new URL(link).protocol!=='https:')return json({},400)}catch{return json({},400)}}await bucket.put('settings/contact',JSON.stringify(c));return json({ok:true})}
 if(op==='bike'){
 if(!clean(b.name,100)||!b.name.trim()||![0,1,2].includes(b.type)||!Number.isSafeInteger(b.price)||b.price<0||b.price>999999999999||!clean(b.desc,2000)||!clean(b.gift,1000)||!clean(b.video,2000))return json({},400);
 if(b.video){try{if(new URL(b.video).protocol!=='https:')return json({},400)}catch{return json({},400)}}
 await bucket.put('bike/'+b.id,JSON.stringify(b));
 }else if(op==='review'){
 if(!safeId(b.bike)||!clean(b.author,60)||!clean(b.body,1000)||!b.author.trim()||!b.body.trim())return json({},400);
 if(!seeds.some(x=>x.id===b.bike)&&!await bucket.head('bike/'+b.bike))return json({},404);
 const id=crypto.randomUUID();await bucket.put('review/'+id,JSON.stringify({id,bike:b.bike,author:b.author,body:b.body,approved:false}));
 }else{const key='review/'+b.id;if(op==='reject')await bucket.delete(key);else{const obj=await bucket.get(key);if(!obj)return json({},404);const review=await obj.json();review.approved=true;const result=await bucket.put(key,JSON.stringify(review),{onlyIf:{etagMatches:obj.etag}});if(!result)return json({},409)}}
 return json({ok:true});
}
