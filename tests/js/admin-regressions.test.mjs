import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../../js/admin.js',import.meta.url),'utf8');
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
