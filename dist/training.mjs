import {icon} from './icons.mjs';

const projects = {
  home: {
    title: 'Plan your weekend',
    idea: 'Every Friday, have CoRA turn notes saved in Trellis into a schedule you can review before adding it to your calendar.',
    prompt: 'Turn my notes into a weekend plan. Pick up the tent before the shop closes Friday at 6, hike Saturday morning and return the tent Sunday by noon.',
    result: 'Weekend plan',
    steps: [['Fri', 'Pick up the tent before 6 PM'], ['Sat', 'Go hiking in the morning'], ['Sun', 'Return the tent by noon']],
  },
  work: {
    title: 'Follow up after a call',
    idea: 'Turn meeting notes into tasks, then use the list to draft a personal email for each client. Review each draft before sending.',
    prompt: 'Turn these meeting notes into a follow-up list by person. Maya needs the estimate by Tuesday, Luis wants a demo Friday and I owe Jo a timeline.',
    result: 'Client follow-ups',
    steps: [['Maya', 'Send the estimate by Tuesday'], ['Luis', 'Schedule Friday’s demo'], ['Jo', 'Share the project timeline']],
  },
  creative: {
    title: 'Storyboard a short video',
    idea: 'Build a reusable template that turns each project update into a shot list for your next video.',
    prompt: 'Outline three ten-second shots for a silent video about turning a spare room into a recording studio. Show the space, the setup and the result.',
    result: '30-second shot list',
    steps: [['0–10s', 'Pan across the empty room'], ['10–20s', 'Cut between the mic, lights and desk'], ['20–30s', 'Show the first recording session']],
  },
};

export function initTraining(toast, options = {}) {
  const picker = document.querySelector('.project-picker');
  const example = document.querySelector('#project-example');
  const root = document.querySelector('#trainingApp');

  function refreshAvailability(training) {
    const packages = training?.packages || [];
    for (const button of document.querySelectorAll('[data-add-training]')) {
      const id = button.dataset.addTraining;
      const pkg = packages.find((p) => p.id === id);
      const sold = Boolean(pkg && (pkg.soldOut || pkg.seatsRemaining <= 0));
      const seats = document.querySelector(`[data-training-seats="${id}"]`);
      if (seats) {
        seats.textContent = !pkg || typeof pkg.seatsRemaining !== 'number'
          ? 'Limited seats · first come, first served'
          : sold
            ? 'Sold out · cohort full'
            : `${pkg.seatsRemaining} of ${pkg.seatsTotal} seat${pkg.seatsTotal === 1 ? '' : 's'} left · first come, first served`;
        seats.classList.toggle('is-sold', sold);
      }
      button.disabled = sold;
      button.textContent = sold ? 'Sold out' : 'Add training to your build';
    }
  }

  root?.addEventListener('click', (event) => {
    const add = event.target.closest('[data-add-training]');
    if (!add || add.disabled) return;
    options.addTraining?.(add.dataset.addTraining);
  });
  function showProject(key) {
    const project = projects[key];
    picker.querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed', button.dataset.project === key);
    });
    document.querySelector('.project-stage').dataset.topic = key;
    example.innerHTML = `
      <h2>${project.title}</h2>
      <p class="project-idea">${project.idea}</p>
      <div class="project-prompt">
        <div class="project-label">${icon('mic', 18)} Your prompt
          <button type="button" class="copy-prompt">${icon('copy', 15)} Copy prompt</button>
        </div>
        <p>${project.prompt}</p>
      </div>
      <div class="project-result">
        <div class="project-label">${icon('sparkle', 18)} ${project.result}</div>
        <dl>${project.steps.map(([when, task]) => `<div><dt>${when}</dt><dd>${task}</dd></div>`).join('')}</dl>
      </div>`;
  }
  document.querySelector('.try-project')?.addEventListener('click', () => {
    picker.querySelector('[aria-pressed="true"]').focus({preventScroll: true});
    picker.closest('section').scrollIntoView({block: 'start'});
  });
  picker.addEventListener('click', event => {
    const button = event.target.closest('[data-project]');
    if (button) showProject(button.dataset.project);
  });
  example.addEventListener('click', async event => {
    if (!event.target.closest('.copy-prompt')) return;
    const prompt = example.querySelector('.project-prompt p');
    try {
      await navigator.clipboard.writeText(prompt.textContent);
      toast('Prompt copied. Paste it into your AI tool of choice.');
    } catch {
      window.getSelection()?.selectAllChildren(prompt);
      toast('Select Copy to save the highlighted prompt.');
    }
  });
  showProject('home');
  refreshAvailability(null);
  return { refreshAvailability };
}
