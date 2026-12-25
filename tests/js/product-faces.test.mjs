import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../../js/product-classify.js', import.meta.url), 'utf8'), ctx);
const faces = p => Array.from(vm.runInContext('productFaces', ctx)(p));

const imgs = {image: 'voor', image2: 'rug', image3: 'detail'};

test('spelersshirt toont de rug eerst', () => {
  assert.deepEqual(faces({name: 'Portugal Thuistenue WK 2026 Ronaldo #7', ...imgs}), ['rug', 'voor', 'detail']);
});

test('volgorde uit het beheer bepaalt welke foto de rug is', () => {
  assert.deepEqual(faces({name: 'Frankrijk Thuistenue Kante #13', image_order: '1,3,2', ...imgs}), ['detail', 'voor', 'rug']);
});

test('shirt zonder speler of met één foto houdt de voorkant', () => {
  assert.deepEqual(faces({name: 'Curaçao Uittenue', ...imgs}), ['voor', 'rug', 'detail']);
  assert.deepEqual(faces({name: 'Spanje Yamal #19', image: 'voor'}), ['voor']);
});
