import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {INITIAL,collect,ingest,reserve,publish,publicFeed,rss} from './engine.js';
const statePath='data/state.json';
let state;
try{state=JSON.parse(await readFile(statePath,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e;state=structuredClone(INITIAL)}
const mode=process.argv[2],runId=(process.env.GITHUB_RUN_ID||'local')+'-'+(process.env.GITHUB_RUN_ATTEMPT||'single');
const enabled=process.env.AUTO_PUBLISH==='true'&&Boolean(process.env.FACEBOOK_PAGE_ID&&process.env.FACEBOOK_PAGE_ACCESS_TOKEN);
if(mode==='scan'){
 const result=await collect();state=ingest(state,result.items,result.health);
 console.log(JSON.stringify({sources:result.health,eligible:state.articles.filter(a=>a.status==='eligible').length}));
}else if(mode==='reserve'){
 if(enabled)state=reserve(state,runId);
}else if(mode==='publish'){
 if(enabled)state=await publish(state,runId,{pageId:process.env.FACEBOOK_PAGE_ID,token:process.env.FACEBOOK_PAGE_ACCESS_TOKEN,version:process.env.FACEBOOK_GRAPH_VERSION||'v26.0'});
}else throw Error('Unknown mode');
await mkdir('data',{recursive:true});await mkdir('docs',{recursive:true});
await writeFile(statePath,JSON.stringify(state,null,2)+'\n');
await writeFile('docs/feed.json',JSON.stringify(publicFeed(state),null,2)+'\n');
await writeFile('docs/feed.xml',rss(state,process.env.PUBLIC_FEED_URL||'https://github.com/softfarm-cmyk/navalsig-bloemfontein-news'));
