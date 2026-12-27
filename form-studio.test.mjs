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

test('Form project examples match the Studio starters and current presets', async () => {
  const {readFile} = await import('node:fs/promises');
  for (const slug of ['desktop', 'rolling', 'walking']) {
    const file = new URL('./examples/forms/' + slug + '.json', import.meta.url);
    const project = JSON.parse(await readFile(file, 'utf8'));
    const starter = studioStarter(studioRoute + '/' + slug);
    const preview = design(starter.prompt);
    assert.equal(project.foundation, slug);
    assert.equal(project.prompt, starter.prompt);
    assert.equal(project.previewId, preview.id);
    assert.deepEqual(project.colorway, {paint: preview.paint, trim: preview.trim});
    assert.equal(project.availability, 'digital');
  }
});
