import test from 'node:test';
import assert from 'node:assert/strict';
import {products,seed,estimate,support,changeInterface,purposes,preset,restore,getBrains,interfaces,brains,extras,required,calculateShipping,sightLensQuote,validateManualRx,buildOpticalAgentPayload} from './dist/model.mjs';

test('Start with a single $499 TH-01. Local Trellis adds no separate charge.',()=>{
  assert.equal(products.smol.name,'Local Trellis');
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
  assert.equal(q.total,374600);
  assert.equal(q.later.length,1);
  assert.equal(q.ids.filter(k=>k==='terminal').length,1);
  assert.equal(support(kit,'duck').amount,0);
  assert.equal(support(kit,'terminal').remaining,324700);
});
test('Upgrades and sponsorship honor previously owned equipment',()=>{
  const b=restore({...seed(),owned:true,brain:'edge',extras:['pocket','sight','duck','sound']});
  assert.equal(estimate(b).total,374600);
  assert.equal(support(b,'pocket').remaining,324700);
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
  assert.deepEqual(Object.keys(purposes).map(k=>estimate(preset(b,k)).total),[49900,299800,499700,49900,74800]);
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

test('Steadwell Sight custom lens walkthrough pricing, validation, and build lifecycle work cleanly',()=>{
  // Matches exact SmartBuyGlasses Halo pricing combinations
  const bronzePrism=sightLensQuote({
    usage:'distance',rxMode:'manual',birthYear:'1990',gender:'Male',
    od:{sph:'-0.25',cyl:'+0.75',axis:'2',add:'None'},
    os:{sph:'None',cyl:'None',axis:'None',add:'None'},
    pd:'63',prism:true,
    prismOd:{v:'0.75',baseV:'Up',h:'0.75',baseH:'In'},
    packageId:'bronze',addonId:'clear',
  });
  assert.equal(bronzePrism.configured,true);
  assert.equal(bronzePrism.totalCents,4800); // $29 Bronze + $19 Prism

  const goldPrism=sightLensQuote({usage:'distance',rxMode:'manual',prism:true,packageId:'gold',addonId:'clear'});
  assert.equal(goldPrism.totalCents,8800); // $69 Gold + $19 Prism

  const bronzeArBlue=sightLensQuote({usage:'occupational',rxMode:'send_later',packageId:'bronze',arCoating:true,addonId:'bluelight'});
  assert.equal(bronzeArBlue.totalCents,6800); // $29 Bronze + $10 AR + $29 Blue Light

  const diamondTrans=sightLensQuote({usage:'progressive',rxMode:'send_later',packageId:'diamond',addonId:'transitions',tintColor:'Graphite Green'});
  assert.equal(diamondTrans.totalCents,16800); // $99 Diamond + $69 Transitions
  assert.equal(diamondTrans.lens.tintColor,'Graphite Green');

  const platPolar=sightLensQuote({usage:'non_rx',packageId:'platinum',addonId:'sunglasses',sunVariant:'polarized',tintColor:'G-15 Green'});
  assert.equal(platPolar.totalCents,19800); // $139 Platinum + $59 Polarized
  assert.equal(platPolar.lens.rxMode,'none');

  const readers=sightLensQuote({usage:'reading',readingMode:'readers',readerPower:'+2.25',packageId:'polycarbonate',addonId:'clear'});
  assert.equal(readers.totalCents,4900);
  assert.equal(readers.rxBadge,'Readers +2.25');

  // Manual Rx validation catches missing required fields
  assert.equal(validateManualRx(bronzePrism.lens).ok,true);
  assert.equal(validateManualRx({...bronzePrism.lens,birthYear:''}).ok,false);
  assert.equal(validateManualRx({...bronzePrism.lens,od:{sph:'-1.00',cyl:'-0.50',axis:'None',add:'None'}}).ok,false);
  assert.equal(validateManualRx({...bronzePrism.lens,prismOd:{v:'0.75',baseV:'None',h:'None',baseH:'None'}}).ok,false);

  // Integrating into build: Sight ($499) + Gold + Blue Light ($98) = $597
  const withSight=restore({...seed(),main:'sight',sightLens:{usage:'distance',rxMode:'send_later',packageId:'gold',addonId:'bluelight'}});
  const q=estimate(withSight);
  assert.equal(q.total,59700);
  assert.equal(q.lensRow.amount,9800);
  assert.ok(q.notes.some(n=>n.includes('one package')));

  // Swapping Sight from extras -> main preserves custom lenses; removing Sight clears them
  const asExtra=restore({...seed(),extras:['sight'],sightLens:withSight.sightLens});
  assert.equal(estimate(asExtra).total,109600); // $499 TH-01 + $499 Sight + $98 lenses
  const swapped=changeInterface(asExtra,'sight');
  assert.ok(swapped.sightLens);
  const removedSight=restore({...swapped,main:'terminal',extras:[]});
  assert.equal(removedSight.sightLens,null);
  assert.equal(estimate(removedSight).total,49900);

  // Agent payload captures full structured prescription & single-package flag
  const agentPayload=buildOpticalAgentPayload(bronzePrism.lens);
  assert.equal(agentPayload.partner,'smartbuyglasses.com');
  assert.equal(agentPayload.singlePackageBundle,true);
  assert.equal(agentPayload.prescription.od.axis,'2');
  assert.equal(agentPayload.prescription.prism.od.baseV,'Up');
});

test('Steadwell Access Private Cloud supports $6.99/mo and $69.99/yr as brain or add-on without affecting physical shipping threshold',()=>{
  const monthlyBrain=restore({...seed(),main:'sight',brain:'access',accessPlan:'monthly'});
  const qm=estimate(monthlyBrain);
  assert.equal(qm.total,50599); // $499 Sight + $6.99/mo
  assert.equal(qm.recurringCents,699);
  assert.equal(qm.recurringInterval,'month');
  assert.equal(qm.shippableTotal,49900);

  const yearlyBrain=restore({...seed(),main:'sound',brain:'access',accessPlan:'yearly'});
  const qy=estimate(yearlyBrain);
  assert.equal(qy.total,31899); // $249 Sound + $69.99/yr
  assert.equal(qy.recurringCents,6999);
  assert.equal(qy.recurringInterval,'year');
  assert.equal(qy.shippableTotal,24900); // Still <= $299 -> free US shipping!
  assert.equal(calculateShipping(qy.shippableTotal,true).amountCents,0);

  // Add-on alongside Local Trellis or VITA
  const addOnBuild=restore({...seed(),main:'terminal',brain:'smol',accessAddOn:true,accessPlan:'yearly'});
  const qa=estimate(addOnBuild);
  assert.equal(qa.total,56899); // $499 TH-01 + $69.99/yr
  assert.equal(qa.recurringCents,6999);
  // Switching brain to 'access' clears redundant accessAddOn flag
  const switched=restore({...addOnBuild,brain:'access'});
  assert.equal(switched.accessAddOn,false);
  assert.equal(estimate(switched).total,56899);
});

test('Steadwell Academy training is an optional one-package add-on that never changes shippable totals',()=>{
  const base=seed();
  assert.equal(base.training,null);
  const q0=estimate(base);
  const workshop=restore({...base,training:'workshop'});
  const q1=estimate(workshop);
  assert.equal(q1.total,q0.total+50000);
  assert.equal(q1.shippableTotal,q0.shippableTotal);
  assert.equal(q1.priced.at(-1).isTraining,true);
  assert.equal(q1.priced.at(-1).packageId,'workshop');
  assert.ok(q1.notes.some(n=>n.includes('Steadwell Heart Badge')));
  const studio=restore({...base,training:'studio'});
  assert.equal(estimate(studio).total,q0.total+100000);
  // One package per order: unknown or multi-package values are dropped.
  assert.equal(restore({...base,training:'bogus'}).training,null);
  assert.equal(restore({...base,training:['workshop','studio']}).training,null);
  assert.deepEqual(restore(JSON.parse(JSON.stringify(studio))),studio);
});


test('Selecting multiple brains preserves requirements, totals, Access deduplication, and round trips',()=>{
  const multi=restore({
    main:'terminal',
    brains:['foundry','edge','access','smol'], // intentionally unordered
    extras:['pocket','creator'],
    accessPlan:'yearly',
    accessAddOn:true, // already in brains -> deduplicated
  });
  assert.deepEqual(getBrains(multi),['smol','access','edge','foundry']);
  assert.equal(multi.accessAddOn,false);
  assert.deepEqual(multi.extras,['pocket','creator']); // both satisfied by edge + foundry

  const q=estimate(multi);
  // $499 TH-01 + $69.99/yr Access + $2,499 VITA Edge + $4,299 Foundry GX1 + $499 Pocket + $299 Creator = $8,164.99
  assert.equal(q.total,49900+6999+249900+429900+49900+29900);
  assert.equal(q.recurringCents,6999);
  assert.equal(q.shippableTotal,49900+249900+429900+49900); // Access & Creator are non-shippable
  assert.equal(q.visible.includes('edge'),true);
  assert.equal(q.visible.includes('foundry'),true);
  assert.deepEqual(restore(JSON.parse(JSON.stringify(multi))),multi);

  // Removing Edge while keeping Foundry preserves Creator (needs VITA or Foundry) but drops Pocket (needs Edge or Studio)
  const droppedEdge=restore({...multi,brains:['smol','access','foundry'],brain:'smol'});
  assert.deepEqual(droppedEdge.extras,['creator']);
});
