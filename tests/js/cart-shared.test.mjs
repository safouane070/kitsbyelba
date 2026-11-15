import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({URLSearchParams});
for(const file of ['product-classify','cart-shared'])vm.runInContext(fs.readFileSync(new URL('../../js/'+file+'.js',import.meta.url),'utf8'),context);
const config={freeShippingFrom:40,shippingCost:4.99};
const totals=(price,qty=1,coupon=null)=>JSON.parse(JSON.stringify(context.kbeCartTotals([{price,qty}],config,coupon)));
test('cart below free shipping includes shipping in the final amount',()=>{
 assert.deepEqual(totals(32.5),{subtotal:32.5,discount:0,shipping:4.99,total:37.49,remaining:7.5});
 assert.equal(totals(39.99).total,44.98);
});
test('free shipping remains free after discount; percentage amounts match cent rounding',()=>{
 assert.deepEqual(totals(40,1,{type:'percent',value:10}),{subtotal:40,discount:4,shipping:0,total:36,remaining:0});
 assert.equal(totals(37.5,2,{type:'percent',value:10}).total,67.5);
 assert.equal(totals(37.49,1,{type:'percent',value:10}).total,38.73);
});
test('discount is capped and empty cart never has shipping charges',()=>{
 assert.equal(totals(30,1,{type:'fixed',value:99}).total,4.99);
 assert.equal(context.kbeCartTotals([],config).total,0);
 assert.equal(context.kbeCartTotals([{price:10,qty:1}],{shippingCost:0,freeShippingFrom:0}).total,10);
});
test('product details use supplied facts and the selected stock, without invented fit/material',()=>{
 const product={description:'Echt shirt',stock_sizes:{M:1},in_voorraad:1};
 const details=context.kbeProductDetails(product);
 assert.equal(details.sFit,'');assert.equal(details.sMaterial,'');assert.equal(details.sCare,'');
 assert.equal(context.kbeProductDetails({...product,shipping_info:'Levering: 3–5 werkdagen.'}).sShipping,'Levering: 3–5 werkdagen.');
 assert.equal(details.sDesc,'Echt shirt');assert.equal(details.sShipping,'Dit shirt is op voorraad. Levering: 1–2 werkdagen.');
 assert.equal(context.kbeProductDetails({...product,player_stock_sizes:{M:0}},'player').sShipping,'Deze uitvoering is momenteel uitverkocht.');
 assert.equal(context.kbeProductDetails({...product,in_voorraad:0}).sShipping,'Dit shirt is een nabestelling. Levering: 7–12 werkdagen.');
 assert.equal(context.kbeProductDetails({...product,fit_info:'Valt klein',material_info:'100% polyester'}).sFit,'Valt klein');
});
test('shared cart preserves and escapes each name, includes real numeric sizes and both actions',()=>{
 const product={id:3,name:'Kids shirt',cat:'kids',stock_sizes:{16:1,18:1},print_mode:'optional'};
 const line={...product,size:'16',qty:1,price:25,printing_option:'custom',print_name:'<b>NOAH</b>',print_number:'10'};
 const html=context.kbeCartLinesHtml([line],[product],{image:x=>x,quantity:'quantity',size:'size',remove:'remove'});
 assert.ok(html.includes('&lt;b&gt;NOAH&lt;/b&gt;'));assert.ok(!html.includes('<b>NOAH</b>'));
 assert.ok(html.includes('value="18"'));assert.ok(!html.includes('value="XL"'));
 assert.ok(html.includes('Nog één met andere naam'));assert.ok(html.includes('€25,00'));
});
