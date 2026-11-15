import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const source=fs.readFileSync(root+'js/product-page.js','utf8');
function extract(name){return source.match(new RegExp('function '+name+'\\([^]*?^}','m'))[0];}
test('arrow keys stay in typing fields and outside gallery',()=>{
 let shifts=0,prevented=0;const c=vm.createContext({document:{getElementById:()=>({classList:{contains:()=>false}})},shiftImg:()=>shifts++});vm.runInContext(extract('handleGalleryKeydown'),c);
 const event=(input,gallery)=>({key:'ArrowRight',target:{closest:s=>s.startsWith('input')?input:gallery},preventDefault:()=>prevented++});
 c.handleGalleryKeydown(event(true,true));c.handleGalleryKeydown(event(false,false));assert.equal(shifts,0);
 c.handleGalleryKeydown(event(false,true));assert.equal(shifts,1);assert.equal(prevented,1);
});
test('price next to order control uses current total with printing',()=>{
 const els={pPrice:{appendChild(){}},pOrderPrice:{}};
 const c=vm.createContext({syncSamePrintHint(){},P:{},document:{getElementById:id=>els[id],createElement:()=>({})},getPendingPrintFields:()=>({print_name:'TEST'}),pdpUnitPrice:()=>({unit:37.5,extra:5}),eur:n=>'€'+n.toFixed(2).replace('.',','),kitPrintMode:()=> 'optional'});
 vm.runInContext(extract('updatePdpPrice'),c);c.updatePdpPrice();assert.equal(els.pOrderPrice.textContent,'€37,50 per shirt');
});
test('adult presets do not create kids stock; kids presets do not create adult stock',()=>{
 const s=fs.readFileSync(root+'js/admin.js','utf8');const values={};let kids=false;
 const c=vm.createContext({document:{getElementById:id=>id==='p-cat'?{value:kids?'kids':'shirts'}:id==='p-name'?{value:'Fixture'}:(values[id]??={value:'0'})},ADMIN_STOCK_SIZES_KIDS:['16','18'],adminStockSizesForProductForm:()=>['S','M','16','18'],isAdminPlayerVersion:()=>false,recalcTotalStock(){}});
 vm.runInContext(s.match(/function fillStockPreset\([^]*?^}/m)[0],c);c.fillStockPreset(2);assert.equal(values['ss-S'].value,'2');assert.equal(values['ss-16'],undefined);
 kids=true;c.fillStockPreset(3);assert.equal(values['ss-16'].value,'3');assert.equal(values['ss-S'].value,'2');
});
