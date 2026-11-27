import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../../js/product-classify.js', import.meta.url),'utf8'), context);
const run = code => vm.runInContext(code,context);
test('same kit combines players and blank, while season, type and colour stay separate', () => {
 const products = [
  {id:1,name:'Spanje Thuistenue WK 2026 Pedri #20'},
  {id:2,name:'Spanje Thuistenue WK 2026 Lamine Yamal #19'},
  {id:3,name:'Spanje Thuistenue WK 2026'},
  {id:4,name:'Spanje Uittenue WK 2026 Pedri #20'},
  {id:5,name:'Spanje Thuistenue 25/26 Pedri #20'},
  {id:6,name:'Santos 11/12 Roze Neymar Jr #11'},
  {id:7,name:'Santos 11/12 Wit Neymar Jr #11'},
  {id:8,name:'Spanje Thuistenue WK 2026 Pedri #20',cat:'kids'},
 ];
 context.products = products;
 assert.equal(run('groupKitProducts(products).length'),6);
 assert.equal(run('kitFamilyMembers(products[0],products).length'),3);
 assert.equal(run('groupKitProducts(products.filter(p=>p.id===2))[0][0].id'),2,'player search must retain the matching ID');
});
test('ambiguous names never merge; shirt numbers are not prices or years', () => {
 assert.equal(run("splitPlayerName('Nederland Uittenue WK 2026 F. De Jong #21').player"),'F. De Jong');
 assert.equal(run("splitPlayerName('FC Barcelona Special Zomershirt Lamine Yamal #10').kit"),'FC Barcelona Special Zomershirt');
 assert.equal(run("groupKitProducts([{id:1,name:'Unknown Someone #10'},{id:2,name:'Unknown Someone #10'}]).length"),2);
});
test('sizes derive from each selected player and normalize 2XL without inventing stock', () => {
 context.products = [
  {stock_sizes:{M:1,S:0,'2XL':2}, player_stock_sizes:{L:2}},
  {stock_sizes:{S:1,M:0}, player_stock_sizes:null}
 ];
 assert.equal(run("kitAvailableSizes([products[0]], 'fan').join(',')"),'M,XXL');
 assert.equal(run("kitAvailableSizes([products[1]], 'fan').join(',')"),'S');
 assert.equal(run("kitAvailableSizes(products).join(',')"),'S,M,L,XXL');
 assert.equal(run("kitAvailableSizes([{stock:9}]).length"),0,'unknown per-size inventory is never presented as known');
});

test('explicit catalog groups and bedrukking modes do not depend on a filename heuristic', () => {
 context.products=[{id:1,name:'Spanje rood Pedri',kit_group:'Spanje thuis 2026',variant_label:'Pedri #20',print_mode:'fixed',price:39},{id:2,name:'Spanje persoonlijk',kit_group:'Spanje thuis 2026',print_mode:'custom',custom_print_price:7.5,price:32.5}];
 assert.equal(run('groupKitProducts(products).length'),1);
 assert.equal(run('kitVariantLabel(products[0])'),'Pedri #20');
 assert.equal(run('kitPrintMode(products[0])'),'fixed');
 assert.equal(run('kitStartingPrice(products[1],5)'),40);
 assert.equal(run('kitPrintFee({custom_print_price:0},5)'),0);
});
test('detectTeam haalt land of club uit de productnaam (filter op land/club)', () => {
 const cases = {
  'Portugal Thuistenue WK 2026 Ronaldo #7':'Portugal', 'Zuid-Korea Uittenue WK 2026 Son #7':'Zuid-Korea',
  'AC Milan Special Zomertenue Rafa Leão #10':'AC Milan', 'FC Barcelona Special Zomershirt Lamine Yamal #10':'FC Barcelona',
  'Real Madrid Thuistenue 17/18 Ronaldo #7':'Real Madrid', 'Brazilië Set Donkerblauw 26/27':'Brazilië',
  'Corinthians Hemdset Beige':'Corinthians', 'Frankrijk WK 2002':'Frankrijk', 'Santos 11/12 Roze Neymar Jr #11':'Santos',
  'Spanje Uittenue WK 2026':'Spanje', 'Curaçao Uittenue WK 26/27':'Curaçao',
 };
 for (const [name, team] of Object.entries(cases)) { context.p = {name}; assert.equal(run('detectTeam(p)'), team, name); }
});

test('recommendations rotate between products, avoid recently shown kits and exclude unavailable duplicates', () => {
 context.products=Array.from({length:24},(_,i)=>({id:i+1,name:'Team '+i+' Thuistenue 2026',league:'WK',cat:'national',stock_sizes:{M:1},in_voorraad:1}));
 context.products.push({...context.products[0],id:100,print_mode:'custom'});
 context.products.push({id:101,name:'Uitverkocht',stock_sizes:{M:0},stock:99});
 context.products.push({id:102,name:'Verborgen',stock_sizes:{M:1},active:0});
 const first=run('kitRecommendations(products[0],products,{seed:"session-a",limit:4})');
 assert.equal(first.length,4);
 assert.ok(first.every(p=>![1,100,101,102].includes(p.id)));
 assert.equal(new Set(first.map(p=>run('kitFamilyKey('+JSON.stringify(p)+')'))).size,4);
 assert.deepEqual(Array.from(first,p=>p.id),Array.from(run('kitRecommendations(products[0],products,{seed:"session-a",limit:4})'),p=>p.id));
 context.recent=first.map(p=>run('kitFamilyKey('+JSON.stringify(p)+')'));
 const next=run('kitRecommendations(products[1],products,{seed:"session-a",limit:4,recent})');
 assert.equal(next.length,4);
 assert.ok(next.every(p=>!first.some(x=>x.id===p.id)),'a second product should introduce different kits when enough are available');
 assert.equal(run('kitRecommendations(products[0],[products[0],products[24],products[25]],{limit:4}).length'),0);
});
