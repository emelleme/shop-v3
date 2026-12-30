import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COTRAINING_STEPS,
  HUMAN_LABS,
  MACHINE_LABS,
  MACHINE_RIGS,
  TRAINING_ROUTES,
  trainingSubrouteFromHash,
} from './dist/training.mjs';
import { estimate, restore, seed } from './dist/model.mjs';
import { clean, quote, start } from './dist/robot-model.mjs';
import { handleVanityReferral } from './functions/[handle].js';

test('Training hash router resolves human, machine, and co-training subroutes cleanly', () => {
  assert.equal(TRAINING_ROUTES.length, 3);
  assert.equal(trainingSubrouteFromHash('#training'), 'human');
  assert.equal(trainingSubrouteFromHash('#training/human'), 'human');
  assert.equal(trainingSubrouteFromHash('#training/machine'), 'machine');
  assert.equal(trainingSubrouteFromHash('#training/robot'), 'machine');
  assert.equal(trainingSubrouteFromHash('#training/loop'), 'loop');
  assert.equal(trainingSubrouteFromHash('#training/unknown'), 'human');
  assert.equal(trainingSubrouteFromHash('#private'), null);
  assert.equal(trainingSubrouteFromHash(''), null);
});

test('Human labs, Machine labs, Co-Training steps, and 1-click hardware rig presets match valid catalog builds', () => {
  assert.deepEqual(Object.keys(HUMAN_LABS), ['home', 'work', 'creative']);
  assert.deepEqual(Object.keys(MACHINE_LABS), ['vla', 'sim2real', 'lora']);
  assert.equal(COTRAINING_STEPS.length, 4);
  assert.equal(MACHINE_RIGS.length, 3);

  // VLA Teleop Rig preset -> RP1 Pro + Perception Head + XR Teleop + RealSense Depth + VITA Studio
  const vla = clean({
    ...start('rp1-pro'),
    head: 'perception',
    hands: 'rphand',
    stack: 'teleop',
    vision: 'depth',
    brain: 'studio',
    task: 'manipulate',
  });
  assert.equal(vla.id, 'rp1-pro');
  assert.equal(vla.head, 'perception');
  assert.equal(vla.stack, 'teleop');
  assert.equal(vla.brain, 'studio');
  assert.equal(quote(vla).total, 55000 + 900 + 1200 + 650 + 4199);

  // Sim2Real RL Rig preset -> RP1 + Simple Head + Party OS + Depth + Foundry GX1 + Safety Gantry
  const sim2real = clean({
    ...start('rp1'),
    head: 'simple',
    hands: 'standard',
    stack: 'partyos',
    vision: 'depth',
    brain: 'foundry',
    tool: 'grip',
    task: 'learn',
  });
  assert.equal(sim2real.id, 'rp1');
  assert.equal(sim2real.stack, 'partyos');
  assert.equal(sim2real.brain, 'foundry');
  assert.equal(sim2real.tool, 'grip');
  assert.equal(quote(sim2real).total, 45000 + 650 + 4299 + 1450);

  // Local LoRA & Trellis Workstation preset -> TH-01 + Foundry GX1 + Sight + Sound + Creator Pack
  const lora = restore({
    ...seed(),
    main: 'terminal',
    brain: 'foundry',
    brains: ['smol', 'foundry'],
    extras: ['sight', 'sound', 'creator'],
    purpose: 'create',
  });
  const loraQuote = estimate(lora);
  assert.equal(loraQuote.total, (499 + 4299 + 499 + 249 + 299) * 100);
});

test('Vanity routes /training and /academy redirect cleanly to /#training', async () => {
  for (const slug of ['training', 'academy']) {
    const res = await handleVanityReferral({
      request: new Request(`https://shop.steadwell.solutions/${slug}`),
      params: { handle: slug },
      env: {},
    });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), 'https://shop.steadwell.solutions/#training');
  }
});
