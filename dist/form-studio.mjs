// Keep public links restricted to published examples. User descriptions stay out of URLs.
export const formStarters = [
  {id:'desktop', label:'Desktop', prompt:'A mint desktop companion with a screen on its chest to greet visitors.'},
  {id:'rolling', label:'Rolling', prompt:'A blue gallery rover with wheels and a camera to guide visitors.'},
  {id:'walking', label:'Walking', prompt:'A yellow duck that walks on two legs and waves hello.'},
];

export const studioRoute = '#form/studio';

export function studioStarter(hash) {
  return formStarters.find(item => hash === studioRoute + '/' + item.id);
}

export function isStudio(hash) {
  return ['#form', studioRoute, '#robotics/custom'].includes(hash) || Boolean(studioStarter(hash));
}

// The OIDC callback adds status query parameters, so carry the selection before the hash.
export function studioReturnPath(hash) {
  if (!isStudio(hash)) return '/#orders';
  return '/?formStudio=' + (studioStarter(hash)?.id || 'start');
}

export function restoreStudioRoute(url) {
  const choice = url.searchParams.get('formStudio');
  if (choice !== 'start' && !formStarters.some(item => item.id === choice)) return;
  url.searchParams.delete('formStudio');
  url.hash = choice === 'start' ? studioRoute : studioRoute + '/' + choice;
  return url.pathname + url.search + url.hash;
}
