import test from 'node:test';
import assert from 'node:assert/strict';
import {INITIAL,ingest,reserve,publish,publicFeed,verifyFacebookPage} from '../src/engine.js';
const now=Date.parse('2026-12-30T08:00:00Z');
const article=(title,status='eligible',location='Navalsig')=>({fingerprint:title.toLowerCase(),title,source:'OFM',url:'https://example.com/'+encodeURIComponent(title),published_at:new Date(now-100000).toISOString(),location,status,review_reason:status==='review'?'Review required':''});
const health=[{name:'test',ok:true,count:2}];
test('baseline does not publish; new items only, held items not stored',()=>{
 const a=ingest(INITIAL,[article('Navalsig earlier story')],health,now);
 assert.equal(a.articles[0].status,'baseline');assert.equal(a.initialized,true);
 const b=ingest(a,[article('Navalsig earlier story'),article('Navalsig new event'),article('Sensitive story','review')],health,now+1000);
 assert.equal(b.articles.length,2);assert.ok(!JSON.stringify(b).includes('Sensitive story'));
 const c=reserve(b,'run-1',now+1000);
 assert.equal(c.articles.find(x=>x.title==='Navalsig new event').status,'posting');
 assert.equal(c.articles.find(x=>x.title==='Navalsig earlier story').status,'baseline');
});
test('only current run reservation can post and credentials never saved',async()=>{
 const a=ingest({...INITIAL,initialized:true},[article('Navalsig new event')],health,now);
 const b=reserve(a,'run-1',now);let calls=0;
 const mock=async()=>{calls++;return Response.json({id:'123_456'})};
 const config={pageId:'123',version:'v26.0',token:'never-store-me'};
 const c=await publish(b,'run-2',config,mock);assert.equal(calls,0);
 const d=await publish(c,'run-1',config,mock);assert.equal(calls,1);assert.equal(d.articles[0].status,'published');assert.ok(!JSON.stringify(d).includes(config.token));assert.equal(publicFeed(d).articles.length,1);
});
test('Navalsig takes priority over broader city stories',()=>{
 const s=ingest({...INITIAL,initialized:true},[article('City new event','eligible','Bloemfontein / Mangaung'),article('Navalsig community event')],health,now);
 const reserved=reserve(s,'run-1',now);assert.equal(reserved.articles.find(x=>x.status==='posting').location,'Navalsig');
});
test('Facebook preflight accepts only a matching Page identity and never puts credentials in URLs',async()=>{
 const config={pageId:'123',version:'v26.0',token:'secret-test-token'};
 const match=async (url,options)=>{
  assert.equal(url,'https://graph.facebook.com/v26.0/me?fields=id%2Cname');
  assert.ok(!url.includes(config.token));
  assert.equal(options.headers.Authorization,'Bearer '+config.token);
  return Response.json({id:'123',name:'Navalsig & Bloemfontein News'});
 };
 assert.equal(await verifyFacebookPage(config,match),true);
 assert.equal(await verifyFacebookPage(config,async()=>Response.json({id:'124',name:'Navalsig & Bloemfontein News'})),false);
 assert.equal(await verifyFacebookPage(config,async()=>Response.json({id:'123',name:'Personal profile'})),false);
 assert.equal(await verifyFacebookPage(config,async()=>Response.json({}, {status:401})),false);
 assert.equal(await verifyFacebookPage({...config,token:''},match),false);
});
