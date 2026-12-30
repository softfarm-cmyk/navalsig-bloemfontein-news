import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,parseRss,composePost,dateBoundZA,fingerprint,safeUrl} from '../src/rules.js';
const at=Date.parse('2026-12-30T08:00:00Z');
const xml=`<rss version="2.0"><channel><item><title>Naval Sig community library reopens - OFM</title><link>https://news.google.com/rss/articles/test</link><pubDate>Wed, 30 Dec 2026 07:00:00 GMT</pubDate><description>Community library reopens</description><source url="https://www.ofm.co.za">OFM</source></item><item><title>Old result</title><link>https://example.com/old</link><pubDate>Wed, 01 Jan 2020 00:00:00 GMT</pubDate></item></channel></rss>`;
test('Navalsig first, including spacing variants',()=>assert.equal(classify('Naval Sig community event','','priority','ofm.co.za').location,'Navalsig'));
test('possible body-only matches require review',()=>assert.equal(classify('Local community event','','priority','ofm.co.za').status,'review'));
test('sensitive subjects and untrusted sources are held',()=>{assert.equal(classify('Navalsig arrest','','priority','ofm.co.za').status,'review');assert.equal(classify('Navalsig event','','priority','example.org').status,'review')});
test('city stories from known publishers can be eligible',()=>assert.equal(classify('Bloemfontein municipal service update','','city','mangaung.co.za').status,'eligible'));
test('RSS parser handles dates, source, title and stale article rejection',()=>{
 const records=parseRss(xml,{name:'Google News',kind:'priority'},at);assert.equal(records.length,1);assert.equal(records[0].title,'Naval Sig community library reopens');assert.equal(records[0].source,'OFM');assert.equal(records[0].status,'eligible');
});
test('canonical title deduplicates punctuation and case',()=>assert.equal(fingerprint('NAVALSIG: New Event!'),fingerprint('Navalsig new event')));
test('unsafe URLs are rejected',()=>{assert.equal(safeUrl('javascript:alert(1)'),'');assert.equal(safeUrl('https://example.com/'),'https://example.com/')});
test('Facebook copy preserves source attribution',()=>assert.match(composePost({location:'Navalsig',title:'Test heading',source:'OFM'}),/NAVALSIG UPDATE[\s\S]*Source: OFM/));
test('South Africa daily cap boundary',()=>assert.equal(dateBoundZA(new Date('2026-12-30T01:00:00Z')),'2026-12-29T22:00:00.000Z'));
test('invalid RSS fails rather than marking healthy',()=>assert.throws(()=>parseRss('<html>Blocked</html>',{name:'test',kind:'city'},at)));
