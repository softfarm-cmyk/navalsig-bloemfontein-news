export const PRIMARY = /\bnaval[\s-]*sig\b/i;
export const CITY = /\b(bloemfontein|mangaung)\b/i;
const SENSITIVE = /\b(murder|killed|rape|abuse|assault|arrest|suspect|wanted|kidnap|missing|fatal|shooting|shoot|death|dead|crime|robbery|theft|fraud|accus|alleg|drug|fire|explosion|emergency|injur|accident|police|child|minor|victim|unverified|rumou?r|verkrag|moord|dood|vermis|brand|polisie|aangehou|misdaad|slagoffer|kind|ongeluk|verdagte)\w*/i;
const SOURCE_DOMAINS = [
  'ofm.co.za','bloemfonteincourant.co.za','novanews.co.za','sabcnews.com',
  'news24.com','ewn.co.za','timeslive.co.za','iol.co.za','citizen.co.za',
  'sowetanlive.co.za','saps.gov.za','mangaung.co.za','fs.gov.za','gov.za','ufs.ac.za'
];
export function decodeXml(value='') {
  const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,key)=>{
    if(key[0]==='#'){const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));return Number.isFinite(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}
    return named[key.toLowerCase()]||'';
  });
}
export function cleanText(value='') {return decodeXml(value).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();}
export function tag(xml,name){const re=new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+name+'>','i');return xml.match(re)?.[1]||'';}
export function safeUrl(raw){
  try{const u=new URL(decodeXml(raw.trim()));if(!['https:','http:'].includes(u.protocol)||u.username||u.password)return '';return u.toString();}catch{return '';}
}
export function domain(url){try{return new URL(url).hostname.toLowerCase().replace(/^www\./,'');}catch{return '';}}
export function trusted(domainName){return SOURCE_DOMAINS.some(d=>domainName===d||domainName.endsWith('.'+d));}
export function canonicalTitle(title){return title.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
export function fingerprint(title){return canonicalTitle(title).slice(0,350);}
export function classify(title,description,query,sourceDomain) {
  const text=title+' '+description;
  let location=PRIMARY.test(text)?'Navalsig':query==='priority'?'Possible Navalsig':CITY.test(text)?'Bloemfontein / Mangaung':'Possible local mention';
  const reasons=[];
  if(location.startsWith('Possible')) reasons.push('Location appears only in search results; inspect original report');
  if(!trusted(sourceDomain)) reasons.push('Publisher is not on the trusted-source list');
  if(SENSITIVE.test(text)) reasons.push('Sensitive subject; human review required');
  return {location,status:reasons.length?'review':'eligible',review_reason:reasons.join('; ')};
}
export function parseRss(xml,feed,now=Date.now()) {
  if(!/<rss\b/i.test(xml)||!/<channel\b/i.test(xml))throw new Error('Not an RSS response');
  let out=[];
  for(const match of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)){
    if(out.length>=20)break;
    const item=match[1];
    const source=cleanText(tag(item,'source')).slice(0,100)||feed.name;
    const sourceTag=item.match(/<source\b[^>]*\burl\s*=\s*["']([^"']+)["']/i);
    const url=safeUrl(tag(item,'link'));
    const sourceDomain=domain(safeUrl(sourceTag?.[1]||''))||domain(url);
    let title=cleanText(tag(item,'title'));
    for(const suffix of [' - '+source,' | '+source]) if(title.endsWith(suffix))title=title.slice(0,-suffix.length).trim();
    let date=Date.parse(cleanText(tag(item,'pubDate')));
    if(!title||!url||!Number.isFinite(date)||date>now+3600000||date<now-7*86400000)continue;
    title=title.slice(0,350);
    const c=classify(title,cleanText(tag(item,'description')).slice(0,500),feed.kind,sourceDomain);
    const fp=fingerprint(title);
    if(!fp)continue;
    out.push({fingerprint:fp,title,source,source_domain:sourceDomain,url,published_at:new Date(date).toISOString(),...c});
  }
  return out;
}
export function composePost(article){
  return `${article.location === 'Navalsig' ? 'NAVALSIG UPDATE' : 'BLOEMFONTEIN / MANGAUNG UPDATE'}\n\n${article.title}\n\nSource: ${article.source}\nRead the original report below.\n\n#Navalsig #Bloemfontein #Mangaung`;
}
export function escapeXml(s=''){return String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));}
export function dateBoundZA(now=new Date()){
  const shifted=new Date(now.getTime()+2*3600000);
  shifted.setUTCHours(0,0,0,0);
  return new Date(shifted.getTime()-2*3600000).toISOString();
}
export function intSetting(value,fallback,min,max){const n=Number(value);return Number.isInteger(n)?Math.max(min,Math.min(max,n)):fallback;}
