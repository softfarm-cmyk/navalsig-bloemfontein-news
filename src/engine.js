import {createHash} from 'node:crypto';
import {parseRss,composePost,escapeXml,dateBoundZA} from './rules.js';
export const INITIAL={initialized:false,seen:{},articles:[],lastScan:null,sourceHealth:[]};
export function search(query){const u=new URL('https://news.google.com/rss/search');u.searchParams.set('q',query+' when:7d');u.searchParams.set('hl','en-ZA');u.searchParams.set('gl','ZA');u.searchParams.set('ceid','ZA:en');return u.toString();}
export const SOURCES=[
 {name:'Navalsig / Naval Sig',kind:'priority',url:search('Navalsig OR "Naval Sig"')},
 {name:'Bloemfontein / Mangaung',kind:'city',url:search('Bloemfontein OR Mangaung')}
];
export const hash=(value)=>createHash('sha256').update(value).digest('hex');
export async function collect(fetcher=fetch,now=Date.now()){
 const results=await Promise.allSettled(SOURCES.map(async source=>{
  const response=await fetcher(source.url,{headers:{Accept:'application/rss+xml, application/xml, text/xml'},signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error('Source unavailable');
  const xml=await response.text();
  if(xml.length>1e6)throw new Error('Feed too large');
  return parseRss(xml,source,now);
 }));
 return {health:results.map((result,i)=>({name:SOURCES[i].name,ok:result.status==='fulfilled',count:result.status==='fulfilled'?result.value.length:0})),items:results.flatMap(result=>result.status==='fulfilled'?result.value:[])};
}
export function ingest(state,items,health,now=Date.now()){
 const output=structuredClone(state), at=new Date(now).toISOString();let newCount=0;
 // The public repository keeps hashes only for held stories. Do not commit their text.
 for(const item of items){
  const id=hash(item.fingerprint), urlId=hash(item.url);
  if(output.seen[id]||output.seen[urlId])continue;
  output.seen[id]=at;output.seen[urlId]=at;newCount++;
  if(item.status!=='eligible'||item.review_reason)continue;
  const {fingerprint,review_reason,...safe}=item;
  output.articles.push({...safe,id,status:output.initialized?'eligible':'baseline',discovered_at:at});
 }
 output.initialized=output.initialized||health.every(x=>x.ok);
 output.sourceHealth=health;
 const prior=Date.parse(state.lastScan||'');
 const oldHealth=JSON.stringify(state.sourceHealth.map(({name,ok})=>({name,ok})));
 const newHealth=JSON.stringify(health.map(({name,ok})=>({name,ok})));
 if(newCount||!Number.isFinite(prior)||now-prior>=3600000||newHealth!==oldHealth)output.lastScan=at;
 // Keep discovery IDs for 30 days, and 80 recent approved stories for the feed.
 for(const [id,date] of Object.entries(output.seen))if(Date.parse(date)<now-30*86400000)delete output.seen[id];
 output.articles=output.articles.filter(x=>Date.parse(x.discovered_at)>now-30*86400000).sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at)).slice(0,250);
 return output;
}
export function reserve(state,runId,now=Date.now()){
 const output=structuredClone(state);
 const dayStart=dateBoundZA(new Date(now));
 const used={Navalsig:0,'Bloemfontein / Mangaung':0};
 for(const a of output.articles)if(a.attempted_at>=dayStart&&['posting','published','error'].includes(a.status)&&a.location in used)used[a.location]++;
 const limits={Navalsig:12,'Bloemfontein / Mangaung':6};
 for(const loc of Object.keys(limits)){
  if(used[loc]>=limits[loc])continue;
  const candidate=output.articles.find(a=>a.location===loc&&a.status==='eligible'&&Date.parse(a.published_at)>=now-36*3600000);
  if(candidate){candidate.status='posting';candidate.attempted_at=new Date(now).toISOString();candidate.attempt_id=runId;break;}
 }
 return output;
}
// This app may publish to only our Navalsig Page. A user token, other Page's
// token, or mismatched Page ID must never reserve or publish a news item.
export async function verifyFacebookPage(config,fetcher=fetch){
 if(!/^\d+$/.test(config.pageId||'')||!/^v\d+\.\d+$/.test(config.version||'')||!config.token)return false;
 try{
  const url=new URL('https://graph.facebook.com/'+config.version+'/me');
  url.searchParams.set('fields','id,name');
  const response=await fetcher(url.toString(),{headers:{Authorization:'Bearer '+config.token},signal:AbortSignal.timeout(15000)});
  if(!response.ok)return false;
  const body=await response.json();
  return String(body.id)===config.pageId&&body.name==='Navalsig & Bloemfontein News';
 }catch{return false}
}
export async function publish(state,runId,config,fetcher=fetch){
 const result=structuredClone(state);
 const candidate=result.articles.find(a=>a.status==='posting'&&a.attempt_id===runId);
 if(!candidate)return result;
 if(!/^\d+$/.test(config.pageId||'')||!/^v\d+\.\d+$/.test(config.version||'')||!config.token){candidate.status='error';return result;}
 try{
  const response=await fetcher('https://graph.facebook.com/'+config.version+'/'+config.pageId+'/feed',{method:'POST',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({message:composePost(candidate),link:candidate.url}),signal:AbortSignal.timeout(15000)});
  const body=await response.json();candidate.status=response.ok&&body.id?'published':'error';
  // Only the delivery status is retained in the public repo. Keep credentials and Meta responses out of logs and files.
 }catch{candidate.status='error'}
 return result;
}
export function publicFeed(state){return {lastScan:state.lastScan,initialized:state.initialized,sourceHealth:state.sourceHealth,articles:state.articles.slice(0,80).map(({id,title,source,url,location,published_at,status})=>({id,title,source,url,location,published_at,status}))};}
export function rss(state,baseUrl){
 const feed=publicFeed(state);
 return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Navalsig &amp; Bloemfontein News</title><link>'+escapeXml(baseUrl)+'</link><description>Local news links from original publishers</description>'+feed.articles.map(a=>'<item><title>'+escapeXml(a.title)+'</title><link>'+escapeXml(a.url)+'</link><guid>'+escapeXml(a.id)+'</guid><pubDate>'+new Date(a.published_at).toUTCString()+'</pubDate><description>'+escapeXml(a.source+' · '+a.location)+'</description></item>').join('')+'</channel></rss>';
}
