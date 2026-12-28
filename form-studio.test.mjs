import {test} from 'node:test';
import assert from 'node:assert/strict';
import {design} from './dist/robot-model.mjs';
import {studioRoute,studioStarter,isStudio,studioReturnPath,restoreStudioRoute} from './dist/form-studio.mjs';

test('Form Studio keeps existing custom links separate from commercial robots',()=>{
  for(const hash of ['#form','#form/studio','#robotics/custom'])assert.ok(isStudio(hash));
  for(const hash of ['#robotics','#orders','#training','#form/studio/unknown',''])assert.equal(isStudio(hash),false);
  assert.equal(studioReturnPath('#robotics'),'/#orders');
});

test('landing page starters open matching concept models before and after HeartBadge sign-in',()=>{
  for(const [slug,id] of Object.entries({desktop:'mini',rolling:'rover',walking:'duck'})){
    const hash=studioRoute+'/'+slug;
    const designPreview=design(studioStarter(hash).prompt);
    assert.equal(designPreview.id,id);
    assert.equal(designPreview.custom,true);
    const url=new URL(studioReturnPath(hash)+'&hb_connected=1','https://shop.steadwell.solutions');
    assert.equal(restoreStudioRoute(url),'/?hb_connected=1'+hash);
  }
});

test('unknown starter values never become redirects or prompts',()=>{
  assert.equal(restoreStudioRoute(new URL('https://shop.steadwell.solutions/?formStudio=other')),undefined);
  assert.equal(studioStarter('#form/studio/other'),undefined);
});
