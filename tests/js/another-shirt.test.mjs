import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const root=new URL('../../',import.meta.url);
const read=f=>fs.readFileSync(new URL(f,root),'utf8');
const source=read('js/product-page.js');
function setup(stock=2){
 const elements=new Map();
 const el=id=>{if(!elements.has(id))elements.set(id,{value:'',textContent:'',hidden:true,dataset:{size:'M',qty:stock},classList:{add(){},remove(){}},querySelector(){return null;},focus(){},scrollIntoView(){}});return elements.get(id);};
 const messages=[];const c=vm.createContext({URLSearchParams,document:{getElementById:el,querySelectorAll:s=>s==='#sizes .sz'?[el('sizeM')]:[],querySelector:()=>el('sizeM')},P:{id:900,name:'Fixture shirt',print_mode:'optional',price:30,stock_sizes:{M:stock},stock},PRODUCTS:[],pdpCart:[],qty:1,pickedSize:'M',pickedVersion:'fan',CART_STORAGE_KEY:'cart',CONFIG:{customPrintingPrice:5},localStorage:{setItem(){}},renderPdpCart(){},renderProduct(){},syncPdpAddButtons(){},syncSamePrintHint(){},pdpToast:m=>messages.push(m),requestAnimationFrame:fn=>fn(),openPdpCart(){},closePdpCart(){}});
 c.PRODUCTS=[c.P];
 vm.runInContext(read('js/product-classify.js'),c);
 for(const n of ['versionStockSizes','maxQtyForProductSize','productHasSellableStock','productHasPlayer','pdpPrintingMatch','pdpQtyUsedForVariant','pdpUnitPrice','unitBadgeExtraPdp','addToCart','pickSize','configureAnotherShirt','prepareAnotherShirt']){
  vm.runInContext(source.match(new RegExp('function '+n+'\\([^]*?^}','m'))[0],c);
 }
 c.versionPrice=p=>p.price;
 return {c,el,messages};
}
test('same shirt, different names: second configuration preserves first and adds a separate line',()=>{
 const {c,el}=setup();el('printName').value='AMIR';el('printNumber').value='7';c.addToCart();
 c.prepareAnotherShirt(0);
 assert.equal(el('printName').value,'');assert.equal(el('printNumber').value,'');assert.equal(c.pickedSize,'M');assert.equal(c.qty,1);
 assert.equal(c.pdpCart[0].print_name,'AMIR');
 el('printName').value='NOAH';el('printNumber').value='10';c.addToCart();
 assert.equal(c.pdpCart.length,2);assert.equal(c.pdpCart[0].print_name,'AMIR');assert.equal(c.pdpCart[1].print_name,'NOAH');
 assert.equal(c.pdpCart.reduce((n,i)=>n+i.price*i.qty,0),70);
});
test('another name cannot reuse the last physical shirt in the same size',()=>{
 const {c,el,messages}=setup(1);el('printName').value='AMIR';c.addToCart();c.prepareAnotherShirt(0);
 assert.equal(c.pickedSize,'');el('printName').value='NOAH';c.pickedSize='M';c.addToCart();
 assert.equal(c.pdpCart.length,1);assert.ok(messages.some(m=>m.startsWith('Onvoldoende voorraad')));
});
test('repeat links retain size/version, exclude private printing text and reject fixed player prints',()=>{
 const {c}=setup();const line={size:'M',version:'player',print_name:'PRIVATE NAME',print_number:'99'};
 const href=c.kitAnotherNameHref(c.P,line);assert.ok(href.includes('size=M'));assert.ok(href.includes('version=player'));assert.ok(!href.includes('PRIVATE'));assert.ok(!href.includes('99'));
 assert.equal(c.kitAnotherNameHref({...c.P,print_mode:'fixed'},line),'');
});
