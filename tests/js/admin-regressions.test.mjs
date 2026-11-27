import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../../js/admin.js',import.meta.url),'utf8');

test('dashboard request failures show recovery without unhandled rejections', async()=>{
 const els=Object.fromEntries(['s-orders','s-revenue','s-pending','s-paid','dash-attention','dash-recent','dash-low-stock','dashWorkCount'].map(id=>[id,{textContent:'',innerHTML:''}]));
 const ctx=vm.createContext({document:{getElementById:id=>els[id]},api:()=>Promise.reject(new Error('offline')),esc:s=>s});
 vm.runInContext(source.match(/function loadDash\([\s\S]*?\n}/)[0],ctx);
 ctx.loadDash();
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(els['dash-attention'].innerHTML,/opnieuw/i);
 assert.match(els['dash-low-stock'].innerHTML,/opnieuw/i);
 assert.equal(els['s-orders'].textContent,'—');
});
test('inline admin arguments encode both JSON and HTML contexts',()=>{
 const ctx=vm.createContext({});
 vm.runInContext(source.match(/function esc\([\s\S]*?\n}/)[0]+'\n'+source.match(/function jss\([\s\S]*?\n}/)[0],ctx);
 const name='O\'Connor <img src=x>';
 const encoded=ctx.jss(name);
 assert.equal(encoded.includes("'"),false);
 assert.equal(encoded.includes('<'),false);
 const decoded=encoded.replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
 assert.equal(JSON.parse(decoded),name);
});
test('failed bulk save stops, reports error, and refreshes actual products',async()=>{
 const messages=[],refreshes=[],calls=[];
 const ctx=vm.createContext({document:{getElementById:()=>({value:'hide'}),querySelectorAll:()=>[{value:'1'},{value:'2'}]},productsCache:[{id:1,name:'Fixture',stock_token:'fresh',price:30},{id:2,name:'Second',price:30}],toast:x=>messages.push(x),loadProducts:x=>refreshes.push(x),api:async(a,p)=>{calls.push([a,p]);return {ok:false,error:'Voorraad gewijzigd'};}});
 vm.runInContext(source.match(/async function applyBulkAction\([\s\S]*?\n}/)[0],ctx);
 await ctx.applyBulkAction();
 assert.equal(calls.length,1);
 assert.equal(calls[0][1].stock_token,'fresh');
 assert.deepEqual(messages,['Voorraad gewijzigd']);
 assert.deepEqual(refreshes,[true]);
});
