import test from 'node:test';
import assert from 'node:assert/strict';
import {products,seed,estimate,support,changeInterface,purposes,preset,restore,interfaces,brains,extras,required,calculateShipping} from './dist/model.mjs';

test('Start with a single $499 TH-01. Local Smol adds no separate charge.',()=>{
  const q=estimate(seed());
  assert.equal(q.total,49900);
  assert.equal(q.priced.length,1);
  assert.equal(q.later.length,0);
});
test('Flat-rate US shipping is $49 on physical orders strictly over $299 and free at $299 or less',()=>{
  assert.equal(calculateShipping(3500,true).amountCents,0);
  assert.equal(calculateShipping(29900,true).amountCents,0);
  assert.equal(calculateShipping(29901,true).amountCents,4900);
  assert.equal(calculateShipping(49900,true).amountCents,4900);
  assert.equal(calculateShipping(249900,true).amountCents,4900);
  assert.equal(calculateShipping(50000,false).amountCents,0);
});
test('Switching an extra to the main interface preserves the existing terminal and excludes unpriced gear',()=>{
  const kit={...seed(),brain:'edge',extras:['sight','sound','duck']};
  const q=estimate(changeInterface(kit,'sight'));
  assert.equal(q.total,379600);
  assert.equal(q.later.length,1);
  assert.equal(q.ids.filter(k=>k==='terminal').length,1);
  assert.equal(support(kit,'duck').amount,0);
  assert.equal(support(kit,'terminal').remaining,329700);
});
test('Upgrades and sponsorship honor previously owned equipment',()=>{
  const b=restore({...seed(),owned:true,brain:'edge',extras:['pocket','sight','duck','sound']});
  assert.equal(estimate(b).total,379600);
  assert.equal(support(b,'pocket').remaining,329700);
  assert.equal(support(b,'terminal').amount,0);
  assert.equal(support(b,'all').remaining,0);
  assert.equal(support(b,'all').items.length,4);
});
test('Local-only and Foundry builds reject incompatible additions',()=>{
  const b={...seed(),extras:['pocket','creator']};
  assert.deepEqual(restore(b).extras,[]);
  assert.deepEqual(restore({...b,brain:'foundry'}).extras,['creator']);
  assert.equal(estimate(restore({...b,brain:'studio'})).total,549600);
});
test('Preset totals never add placeholder prices or mutate the current selection',()=>{
  const b=seed();
  assert.deepEqual(Object.keys(purposes).map(k=>estimate(preset(b,k)).total),[49900,299800,499700,49900,79800]);
  assert.deepEqual(b,seed());
});
test('Round trips, eligibility, uniqueness and sponsorship limits across the configuration space',()=>{
  for (const main of interfaces) for (const brain of brains) for (const owned of [false,true]) for(let i=0;i<(1<<extras.length);i++){
    const b=restore({main,brain,owned,extras:extras.filter((_,j)=>i&(1<<j))});
    const q=estimate(b);
    assert.equal(q.ids.length,new Set(q.ids).size);
    assert.ok(b.extras.every(k=>!required(k,b.brain)));
    assert.deepEqual(restore(JSON.parse(JSON.stringify(b))),b);
    assert.equal(q.total,q.ids.reduce((n,k)=>n+((b.owned&&k==='terminal')?0:products[k].price||0),0));
    for(const k of [...q.ids,'all']){
      const f=support(b,k);
      assert.equal(f.remaining+f.amount,q.total);
      assert.ok(f.remaining>=0&&f.amount>=0);
    }
  }
});
