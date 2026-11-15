import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const root=new URL('../../',import.meta.url);
const read=file=>fs.readFileSync(new URL(file,root),'utf8');
function cartSetup(){
 const elements=new Map();const el=id=>{if(!elements.has(id))elements.set(id,{value:'',className:'',textContent:'',innerHTML:'',style:{},dataset:{}});return elements.get(id);};
 const c=vm.createContext({URLSearchParams,document:{getElementById:el},kbeCouponRevision:0,CONFIG:{freeShippingFrom:40,shippingCost:4.99},cart:[{id:1,name:'Fixture shirt',size:'M',version:'fan',price:50,qty:1}],PRODUCTS:[{id:1,name:'Fixture shirt',stock_sizes:{M:5}}],appliedCoupon:null,productImgSrc:()=>'',persistCouponState(){},updateModalRecap(){},validateCouponCode:async code=>({ok:true,code,type:'percent',value:10})});
 vm.runInContext(read('js/product-classify.js'),c);vm.runInContext(read('js/cart-shared.js'),c);c.eur=c.kbeCartMoney;
 const source=process.env.KBE_COUPON_SOURCE ? fs.readFileSync(process.env.KBE_COUPON_SOURCE,'utf8') : read('js/shop-core.js');
 for(const name of ['couponAppliedLabel','renderCart','removeAppliedCoupon','applyCouponFromCart'])vm.runInContext(source.match(new RegExp('(?:async )?function '+name+'\\([^]*?^}','m'))[0],c);
 return {c,el};
}
test('coupon can be removed and the same code reapplied after the cart redraws',async()=>{
 const {c,el}=cartSetup();c.appliedCoupon={code:'KITSBYELBA',type:'percent',value:10};c.renderCart();
 c.removeAppliedCoupon();el('cartCouponInput').value='KITSBYELBA';
 c.renderCart();assert.equal(el('cartCouponInput').value,'KITSBYELBA');
 await c.applyCouponFromCart();assert.equal(c.appliedCoupon.code,'KITSBYELBA');assert.equal(el('discountCartAmt').textContent,'-€5,00');
});
test('removing a coupon cancels its in-flight validation result',async()=>{
 const {c,el}=cartSetup();let finish;c.validateCouponCode=()=>new Promise(resolve=>finish=resolve);
 el('cartCouponInput').value='KITSBYELBA';const pending=c.applyCouponFromCart();c.removeAppliedCoupon();
 finish({ok:true,code:'KITSBYELBA',type:'percent',value:10});await pending;
 assert.equal(c.appliedCoupon,null);assert.equal(el('cartCouponInput').value,'');
});
test('checkout marks missing fields together and accepts complete NL/BE addresses',()=>{
 const c=vm.createContext({});vm.runInContext(read('js/cart-shared.js'),c);c.eur=c.kbeCartMoney;
 assert.equal(Object.keys(c.kbeCheckoutErrors({})).length,6);
 const values={fName:'Test Klant',fEmail:'test@example.com',fPhone:'0612345678',fStreet:'Kerkstraat 12',fZip:'1234 AB',fCity:'Leiden'};
 assert.equal(Object.keys(c.kbeCheckoutErrors(values)).length,0);
 assert.equal(Object.keys(c.kbeCheckoutErrors({...values,fZip:'1000',fCity:'Brussel'})).length,0);
 assert.equal(c.kbeCheckoutErrors({...values,fStreet:'Kerkstraat'}).fStreet,'Vul je straat en huisnummer in.');
});
test('checkout groups keep every required field exactly once and autocomplete intact',()=>{
 for(const page of ['index.html','shop.html']){
  const html=read(page);
  for(const id of ['fName','fEmail','fPhone','fCountry','fStreet','fZip','fCity','fNotes','mrecap','msub'])assert.equal(html.split('id="'+id+'"').length-1,1,page+' '+id);
  assert.ok(html.includes('autocomplete="street-address"'));assert.ok(html.includes('<legend>Contact</legend>'));assert.ok(html.includes('<legend>Bezorgadres</legend>'));
  assert.ok(html.indexOf('id="fEmail"')<html.indexOf('id="fStreet"'));
 }
});
