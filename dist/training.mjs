import { icon } from './icons.mjs';
import { trainingPackages as TP, TRAINING_BADGE_NAME, usd } from './model.mjs';

export const TRAINING_ROUTES = Object.freeze([
  { id: 'human', hash: '#training', label: 'Train the Human', shortLabel: 'Train the Human' },
  { id: 'machine', hash: '#training/machine', label: 'Train the Machine', shortLabel: 'Train the Machine' },
  { id: 'loop', hash: '#training/loop', label: 'Co-Training Loop', shortLabel: 'Co-Training' },
]);

const SUBROUTE_MAP = {
  '#training': 'human',
  '#training/': 'human',
  '#training/human': 'human',
  '#training/machine': 'machine',
  '#training/robot': 'machine',
  '#training/loop': 'loop',
};

const ROUTE_TITLES = {
  human: 'Train the Human · Steadwell Academy',
  machine: 'Train the Robot & Local Model · Steadwell Training',
  loop: 'Human ↔ Machine Co-Training · Steadwell Solutions',
};

export const HUMAN_LABS = Object.freeze({
  home: {
    pill: 'Personal',
    icon: 'home',
    mood: 'home',
    title: 'Plan your weekend',
    idea: 'Every Friday, have CoRA turn voice notes saved in Trellis into a schedule you review before adding it to your calendar.',
    label: 'Your voice prompt',
    copyBtn: 'Copy prompt',
    copyToast: 'Prompt copied. Paste it into CoRA or your AI tool of choice.',
    prompt:
      'Turn my notes into a weekend plan. Pick up the tent before the shop closes Friday at 6, hike Saturday morning and return the tent Sunday by noon.',
    resultLabel: 'CoRA + Trellis plan',
    steps: [
      ['Fri', 'Pick up the tent before 6 PM'],
      ['Sat', 'Morning trail hike + pack check'],
      ['Sun', 'Return the tent before 12:00 PM'],
    ],
  },
  work: {
    pill: 'Work',
    icon: 'case',
    mood: 'work',
    title: 'Follow up after a call',
    idea: 'Turn meeting transcripts captured on Sound Pocket into action items, then draft personal follow-ups you review before sending.',
    label: 'Your voice prompt',
    copyBtn: 'Copy prompt',
    copyToast: 'Prompt copied. Paste it into CoRA or your AI tool of choice.',
    prompt:
      'Turn these meeting notes into a follow-up list by person. Maya needs the estimate by Tuesday, Luis wants a demo Friday and I owe Jo a timeline.',
    resultLabel: 'Client follow-ups',
    steps: [
      ['Maya', 'Send itemized estimate by Tuesday'],
      ['Luis', 'Confirm Friday live hardware demo'],
      ['Jo', 'Share Q1 deployment timeline'],
    ],
  },
  creative: {
    pill: 'Creative',
    icon: 'palette',
    mood: 'creative',
    title: 'Storyboard a short video',
    idea: 'Build a reusable studio template that turns project milestones in Trellis into shot lists and local media prompts.',
    label: 'Your voice prompt',
    copyBtn: 'Copy prompt',
    copyToast: 'Prompt copied. Paste it into CoRA or your AI tool of choice.',
    prompt:
      'Outline three ten-second shots for a silent video about turning a spare room into a recording studio. Show the space, the setup and the result.',
    resultLabel: '30-second shot list',
    steps: [
      ['0–10s', 'Wide pan across the empty spare room'],
      ['10–20s', 'Quick cuts: mic arm, acoustic panels, VITA desk'],
      ['20–30s', 'First live session with waveform on screen'],
    ],
  },
});

export const MACHINE_LABS = Object.freeze({
  vla: {
    pill: 'VLA Teleop',
    icon: 'hand',
    mood: 'vla',
    title: 'Teach RP1 Pro a bimanual skill',
    idea: 'Record 50 whole-body + 5-finger RP Hand demonstrations with dual stereo RGB-D, then train a local Vision-Language-Action policy on VITA Studio.',
    label: 'Local VLA training recipe',
    copyBtn: 'Copy recipe',
    copyToast: 'VLA teleop recipe copied for Party OS / RoboHome.',
    prompt:
      'ros2 launch roboparty_teleop xr_bimanual_capture.launch.py episodes:=50 hz:=50 && steadwell-train vla --dataset ./demos/tote_pack --arch act_vla --mem 128gb --device local',
    resultLabel: 'Trained policy checkpoint',
    steps: [
      ['Sensor stream', 'Dual RGB-D + fisheye + 12-axis CAN-FD RP Hands @ 50 Hz'],
      ['Training host', 'VITA Studio · 128 GB unified memory (100% offline)'],
      ['Deploy target', 'Jetson Orin NX 16GB + 500 Hz ROMOMO actuator loop'],
    ],
  },
  sim2real: {
    pill: 'Sim2Real RL',
    icon: 'bot',
    mood: 'sim2real',
    title: 'Train bipedal locomotion in parallel',
    idea: 'Simulate 4,096 domain-randomized RP1 humanoids in Isaac Lab / MuJoCo on Foundry GX1, then export zero-shot weights to Party OS.',
    label: 'Isaac Lab / PartyMimic launch',
    copyBtn: 'Copy recipe',
    copyToast: 'Sim2Real RL command copied for Foundry GX1.',
    prompt:
      'party_rl train --task rp1_rough_terrain --num-envs 4096 --randomize-mass --push-recovery --backend isaaclab --export onnx_int8',
    resultLabel: 'Sim2Real locomotion policy',
    steps: [
      ['Compute node', 'Foundry GX1 · NVIDIA GB10 Grace Blackwell (1 PFLOP)'],
      ['Control loop', '500 Hz RT-MCU + 160 N·m ROMOMO planetary actuators'],
      ['Safety envelope', 'Keystone torque bounds + Mobile Lab Safety Gantry'],
    ],
  },
  lora: {
    pill: 'Local LoRA',
    icon: 'chip',
    mood: 'lora',
    title: 'Fine-tune on your private Trellis',
    idea: 'Distill curated Sound Pocket transcripts, Sight captures, and domain playbooks into a private QLoRA adapter — zero bytes ever leave your room.',
    label: 'On-prem adapter recipe',
    copyBtn: 'Copy recipe',
    copyToast: 'Local QLoRA training recipe copied.',
    prompt:
      'trellis export --collection shop_ops --verified-only | cora-tune qlora --base qwen-14b --rank 16 --epochs 3 --telemetry off --out ./adapters/ops.gguf',
    resultLabel: 'Private local adapter',
    steps: [
      ['Training corpus', 'Curated Trellis graph + first-person Sight & Sound logs'],
      ['Adapter footprint', '~64 MB LoRA weights · hot-swappable per task'],
      ['Privacy posture', '0 bytes uploaded · No cloud training fallback'],
    ],
  },
});

export const MACHINE_RIGS = Object.freeze([
  {
    id: 'vla',
    badge: 'Manipulation & HRI',
    title: 'Dexterous VLA & Whole-Body Teleop Rig',
    hardware: 'RP1 Pro + 2-DoF VLA Capture Head + XR Teleop Suite + VITA Studio (128 GB)',
    priceHint: '$2,500 build-slot deposit ($61,949 turnkey)',
    points: [
      'Collect synchronized dual RGB-D, fisheye, and 5-finger CAN-FD RP Hand trajectories at 50 Hz.',
      'Train ACT, Diffusion Policy, and RoboHome VLA checkpoints locally on 128 GB unified memory.',
    ],
    cta: 'Load RP1 Pro VLA Teleop Rig',
  },
  {
    id: 'sim2real',
    badge: 'Locomotion & RL',
    title: 'Sim2Real RL & Locomotion Lab',
    hardware: 'RP1 (24 DoF) + Pure Party OS / ROS 2 + Foundry GX1 (GB10) + Safety Gantry',
    priceHint: '$2,500 build-slot deposit ($51,399 turnkey)',
    points: [
      'Run thousands of parallel MuJoCo & NVIDIA Isaac Lab environments on Grace Blackwell silicon.',
      'Deploy policies directly to the open 500 Hz ROMOMO actuator loop with mobile gantry protection.',
    ],
    cta: 'Load RP1 + Foundry Sim2Real Rig',
  },
  {
    id: 'lora',
    badge: 'Personal AI & Memory',
    title: 'Local LoRA, VLM & Trellis Workstation',
    hardware: 'CoRA TH-01 + Foundry GX1 + Steadwell Sight + Sound Pocket + Creator Pack',
    priceHint: '$5,845 complete on-prem hardware stack',
    points: [
      'Capture first-person audio and vision, curate in Trellis, and fine-tune QLoRA adapters overnight.',
      'Keep 100% of weights, embeddings, and personal corpora inside your building.',
    ],
    cta: 'Load Local Model Workstation',
  },
]);

export const COTRAINING_STEPS = Object.freeze([
  {
    step: '01',
    name: 'Capture in the real world',
    human: 'You speak naturally, wear Sight or Sound Pocket, or guide RP1’s hands through a real task.',
    machine: 'Raw multimodal episodes land directly on encrypted local storage — never an external cloud bucket.',
  },
  {
    step: '02',
    name: 'Curate in Trellis',
    human: 'You review, label, and prune what matters so bad habits never harden into weights.',
    machine: 'Trellis indexes clean, provenance-stamped memory graphs gated by Keystone permissions.',
  },
  {
    step: '03',
    name: 'Train on your own silicon',
    human: 'You pick the objective — workflow speed, domain tone, or dexterous grasp reliability.',
    machine: 'VITA Studio or Foundry GX1 distills LoRA adapters, VLA checkpoints, or RL policies overnight.',
  },
  {
    step: '04',
    name: 'Deploy, audit & repeat',
    human: 'You test the upgraded assistant or robot skill on your floor and earn back hours every week.',
    machine: 'Quantized local runtimes execute with deterministic safety bounds and zero mandatory internet.',
  },
]);

export function trainingSubrouteFromHash(hash = location.hash) {
  const clean = String(hash || '').toLowerCase();
  if (Object.hasOwn(SUBROUTE_MAP, clean)) return SUBROUTE_MAP[clean];
  if (clean.startsWith('#training/')) return 'human';
  return null;
}

export function initTraining(toast, options = {}) {
  const root = document.getElementById('trainingApp');
  if (!root) return { refreshAvailability() {}, sync() {}, focusPackage() {} };

  const stageEl = document.getElementById('training-stage');
  const stageViewsEl = document.getElementById('t-stage-views');
  const displayEl = document.getElementById('t-display');
  const captionEl = document.getElementById('t-caption');
  const colorsEl = document.getElementById('t-colors');
  const flowEl = document.getElementById('t-flow');
  const scrollEl = document.getElementById('t-scroll');
  const pageEl = document.getElementById('t-page');
  const totalEl = document.getElementById('t-total');

  const esc = options.esc || ((s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const colors = options.colors || [];

  let availability = null;
  let humanTopic = 'home';
  let machineTopic = 'vla';
  let activeLoopStep = '01';
  let stageColor = null; // null = use lab-mood gradient; integer 0..4 = user-picked studio swatch

  function pkgAvailability(id) {
    const list = availability?.packages || [];
    return list.find((p) => p.id === id) || null;
  }

  function seatLine(id) {
    const pkg = pkgAvailability(id);
    if (!pkg || typeof pkg.seatsRemaining !== 'number') {
      return { text: 'Limited seats · first come, first served', sold: false };
    }
    const sold = Boolean(pkg.soldOut || pkg.seatsRemaining <= 0);
    return {
      sold,
      text: sold
        ? 'Sold out · cohort full'
        : `${pkg.seatsRemaining} of ${pkg.seatsTotal} seat${pkg.seatsTotal === 1 ? '' : 's'} left · first come, first served`,
    };
  }

  function renderLabCard(lab) {
    return `<div class="tr-lab-wrap enter">
      <div class="tr-lab-head">
        <h2>${esc(lab.title)}</h2>
        <p class="project-idea">${esc(lab.idea)}</p>
      </div>
      <div class="project-prompt">
        <div class="project-label">
          ${icon(lab.mood === 'vla' || lab.mood === 'sim2real' || lab.mood === 'lora' ? 'chip' : 'mic', 17)}
          <span>${esc(lab.label)}</span>
          <button type="button" class="copy-prompt" data-tr-copy>${icon('copy', 14)} ${esc(lab.copyBtn)}</button>
        </div>
        <p class="${lab.mood === 'vla' || lab.mood === 'sim2real' || lab.mood === 'lora' ? 'is-mono' : ''}">${esc(lab.prompt)}</p>
      </div>
      <div class="project-result">
        <div class="project-label">${icon('sparkle', 17)} <span>${esc(lab.resultLabel)}</span></div>
        <dl>${lab.steps.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      </div>
    </div>`;
  }

  function renderLoopStage() {
    const current = COTRAINING_STEPS.find((s) => s.step === activeLoopStep) || COTRAINING_STEPS[0];
    return `<div class="tr-loop-board enter">
      <div class="tr-loop-top">
        <b>Human ↔ Machine Flywheel</b>
        <span class="tr-pill">Closed private loop</span>
      </div>
      <div class="tr-loop-nodes" role="group" aria-label="Co-training loop steps">
        ${COTRAINING_STEPS.map(
          (s) => `<button type="button" class="tr-loop-node" data-tr-step="${s.step}" aria-pressed="${s.step === current.step}">
            <code>${esc(s.step)}</code>
            <b>${esc(s.name)}</b>
          </button>`
        ).join('')}
      </div>
      <div class="tr-loop-detail">
        <div>
          <small>${icon('users', 14)} Human side</small>
          <p>${esc(current.human)}</p>
        </div>
        <div>
          <small>${icon('bot', 14)} Machine side</small>
          <p>${esc(current.machine)}</p>
        </div>
      </div>
    </div>`;
  }

  function renderStage(track) {
    if (!stageEl || !stageViewsEl || !displayEl || !captionEl) return;
    stageEl.dataset.track = track;

    if (track === 'machine') {
      const lab = MACHINE_LABS[machineTopic] || MACHINE_LABS.vla;
      stageEl.dataset.topic = stageColor === null ? lab.mood : 'swatch';
      stageViewsEl.innerHTML = Object.entries(MACHINE_LABS)
        .map(
          ([key, item]) =>
            `<button type="button" data-tr-machine="${key}" aria-pressed="${key === machineTopic}">${icon(item.icon, 16)}${esc(item.pill)}</button>`
        )
        .join('');
      displayEl.innerHTML = renderLabCard(lab);
      captionEl.innerHTML = `<span>LOCAL SILICON · MACHINE TRAINING</span>
        <strong>Train your own weights &amp; policies</strong>
        <div class="stage-telemetry"><em>500 Hz Party OS</em><em>128 GB Unified</em><em>100% On-Prem</em></div>`;
    } else if (track === 'loop') {
      stageEl.dataset.topic = stageColor === null ? 'loop' : 'swatch';
      stageViewsEl.innerHTML = COTRAINING_STEPS.map(
        (s) =>
          `<button type="button" data-tr-step="${s.step}" aria-pressed="${s.step === activeLoopStep}">Step ${esc(s.step)}</button>`
      ).join('');
      displayEl.innerHTML = renderLoopStage();
      captionEl.innerHTML = `<span>HUMAN ↔ MACHINE FLYWHEEL</span>
        <strong>Two meanings. One private loop.</strong>
        <div class="stage-telemetry"><em>Capture</em><em>Curate in Trellis</em><em>Fine-Tune</em><em>Deploy</em></div>`;
    } else {
      const lab = HUMAN_LABS[humanTopic] || HUMAN_LABS.home;
      stageEl.dataset.topic = stageColor === null ? lab.mood : 'swatch';
      stageViewsEl.innerHTML = Object.entries(HUMAN_LABS)
        .map(
          ([key, item]) =>
            `<button type="button" data-project="${key}" aria-pressed="${key === humanTopic}">${icon(item.icon, 16)}${esc(item.pill)}</button>`
        )
        .join('');
      displayEl.innerHTML = renderLabCard(lab);
      captionEl.innerHTML = `<span>STEADWELL ACADEMY · HUMAN TRAINING</span>
        <strong>Sharpen the operator</strong>
        <div class="stage-telemetry"><em>CoRA Voice</em><em>Trellis Memory</em><em>${esc(TRAINING_BADGE_NAME)}</em></div>`;
    }

    if (stageColor !== null) stageEl.dataset.color = String(stageColor);
    else delete stageEl.dataset.color;

    if (colorsEl && colors.length) {
      colorsEl.innerHTML = colors
        .map(
          ([name, hex], idx) =>
            `<button type="button" class="swatch" data-tr-color="${idx}" style="--color:${hex}" aria-pressed="${idx === stageColor}" aria-label="${esc(name)} studio background" title="${esc(name)} background"></button>`
        )
        .join('');
    }
  }

  function renderNav(track) {
    if (!flowEl) return;
    flowEl.innerHTML = TRAINING_ROUTES.map(
      (r) =>
        `<a href="${r.hash}" data-tr-nav="${r.hash}" ${track === r.id ? 'aria-current="page"' : ''}>${esc(r.shortLabel)}</a>`
    ).join('');
  }

  function humanPageHtml() {
    const ws = seatLine('workshop');
    const st = seatLine('studio');
    return `<div class="tr-eyebrow">${icon('academy', 15)} Steadwell Academy <span class="tr-pill">Human Intelligence</span></div>
      <h1 id="training-title" tabindex="-1">Train the human.</h1>
      <p class="description">“Training” means two things at Steadwell: sharpening the human operator, or fine-tuning the robot and local model. Start here to automate real work with CoRA, Trellis, and open AI tools — no hardware purchase required.</p>

      <button type="button" class="tr-switch-banner" data-tr-go="#training/machine">
        ${icon('bot', 18)}
        <span><b>Looking to train a robot or fine-tune a local model?</b><small>Switch to Train the Machine for VLA teleop, Isaac Lab / MuJoCo RL, and private LoRA rigs →</small></span>
      </button>

      <div class="training-programs" aria-label="Training packages">
        <article>
          <div class="program-title">${icon('users', 20)}<h2>${esc(TP.workshop.name)}</h2><strong>${usd(TP.workshop.price)}</strong></div>
          <p>${esc(TP.workshop.blurb)}</p>
          <ul>
            ${TP.workshop.includes.map((line) => `<li>${esc(line)}</li>`).join('')}
          </ul>
          <p class="training-seats ${ws.sold ? 'is-sold' : ''}" data-training-seats="workshop">${esc(ws.text)}</p>
          <button type="button" class="training-add" data-add-training="workshop" ${ws.sold ? 'disabled' : ''}>${ws.sold ? 'Sold out' : 'Add Workshop to your build'}</button>
        </article>

        <article>
          <div class="program-title">${icon('target', 20)}<h2>${esc(TP.studio.name)}</h2><strong>${usd(TP.studio.price)}</strong></div>
          <p>${esc(TP.studio.blurb)}</p>
          <ul>
            ${TP.studio.includes.map((line) => `<li>${esc(line)}</li>`).join('')}
            <li>Bring either a human workflow project <b>or</b> a local model / RP1 robotics training pipeline.</li>
          </ul>
          <p class="training-seats ${st.sold ? 'is-sold' : ''}" data-training-seats="studio">${esc(st.text)}</p>
          <button type="button" class="training-add" data-add-training="studio" ${st.sold ? 'disabled' : ''}>${st.sold ? 'Sold out' : 'Add Studio to your build'}</button>
        </article>

        <p class="training-terms">Optional add-on with any Steadwellian or Robotics purchase — one package per order. Pay once in USD, plus applicable tax. Seats are limited and confirmed first come, first served at checkout. Complete your training to earn the <b>${esc(TRAINING_BADGE_NAME)}</b>.</p>
        <a class="campus-link" href="https://academy.steadwell.solutions/" target="_blank" rel="noopener">Explore free, self-paced courses at Steadwell Academy ${icon('ext', 15)}</a>
      </div>`;
  }

  function machinePageHtml() {
    return `<div class="tr-eyebrow">${icon('bot', 15)} On-Prem Silicon &amp; Open Robotics <span class="tr-pill">Zero Cloud Upload</span></div>
      <h1 id="training-title" tabindex="-1">Train the robot &amp; local model.</h1>
      <p class="description">Cloud vendors rent you frozen weights you aren’t allowed to train; closed robots ship locked behaviors you can’t extend. Steadwell gives you local unified-memory silicon and open-source actuators so you train your own policies in your own room.</p>

      <div class="tr-rig-list">
        ${MACHINE_RIGS.map(
          (rig) => `<article class="tr-rig-card">
            <div class="tr-rig-top">
              <span class="tr-pill">${esc(rig.badge)}</span>
              <small>${esc(rig.priceHint)}</small>
            </div>
            <h2>${esc(rig.title)}</h2>
            <div class="tr-rig-hw">${icon('chip', 15)}<span>${esc(rig.hardware)}</span></div>
            <ul>${rig.points.map((pt) => `<li>${esc(pt)}</li>`).join('')}</ul>
            <button type="button" class="training-add" data-machine-rig="${rig.id}">${esc(rig.cta)} ${icon('arrow', 15)}</button>
          </article>`
        ).join('')}
      </div>

      <div class="tr-stack-section">
        <h2>Supported open training stack</h2>
        <dl class="spec-list">
          <div><dt>Robot OS &amp; loop</dt><dd>Party OS · ROS 2 Jazzy · 500 Hz CAN-FD ROMOMO loop</dd></div>
          <div><dt>RL &amp; Sim2Real</dt><dd>NVIDIA Isaac Lab · MuJoCo · PartyMimic · AMP / BeyondMimic</dd></div>
          <div><dt>VLA &amp; Teleop</dt><dd>RoboHome VLA · ACT / Diffusion · XR &amp; RGB-D bimanual capture</dd></div>
          <div><dt>Local LLM / VLM</dt><dd>Trellis RAG · QLoRA / safetensors · GGUF quantized export</dd></div>
          <div><dt>Privacy commitment</dt><dd>100% local checkpoints · Never used to train Steadwell cloud models</dd></div>
        </dl>
      </div>`;
  }

  function loopPageHtml() {
    const st = seatLine('studio');
    return `<div class="tr-eyebrow">${icon('rotate', 15)} Human ↔ Machine Flywheel <span class="tr-pill">Co-Training</span></div>
      <h1 id="training-title" tabindex="-1">Sharp humans train capable machines.</h1>
      <p class="description">The two meanings of “Training” aren’t separate departments — they’re halves of one private flywheel. As you learn to structure prompts, demonstrations, and memory, your local Steadwell hardware compounds your craft.</p>

      <div class="tr-loop-cards">
        ${COTRAINING_STEPS.map(
          (s) => `<article class="tr-loop-card" data-tr-step="${s.step}">
            <div class="tr-loop-card-head"><code>${esc(s.step)}</code><h2>${esc(s.name)}</h2></div>
            <p><b>Human:</b> ${esc(s.human)}</p>
            <p><b>Machine:</b> ${esc(s.machine)}</p>
          </article>`
        ).join('')}
      </div>

      <div class="tr-bridge-box">
        <div>
          <span class="tr-pill">1:1 Engineering &amp; Workflow Coaching</span>
          <h3>Pair both tracks in Steadwell Studio ($1,000)</h3>
          <p>Use your two private 1-hour coaching sessions to automate a team workflow with CoRA &amp; Trellis, set up local QLoRA fine-tuning on Foundry GX1, or calibrate a RoboParty RP1 teleop pipeline with our engineers.</p>
        </div>
        <button type="button" class="training-add" data-add-training="studio" ${st.sold ? 'disabled' : ''}>${st.sold ? 'Studio cohort sold out' : 'Add Studio ($1,000) to your build'}</button>
      </div>`;
  }

  function renderFooter(track) {
    if (!totalEl) return;
    if (track === 'machine') {
      totalEl.innerHTML = `<div class="sum" aria-live="polite">
        <small>On-Prem Training Silicon &amp; Robotics</small>
        <strong>From $4,199</strong>
        <span>VITA Studio · Foundry GX1 ($4,299) · RP1 ($2,500 slot)</span>
      </div>
      <button type="button" class="primary" data-machine-rig="${esc(machineTopic)}">Configure Rig ${icon('arrow', 16)}</button>`;
      return;
    }
    if (track === 'loop') {
      const st = seatLine('studio');
      totalEl.innerHTML = `<div class="sum" aria-live="polite">
        <small>Studio · Human + Machine Coaching</small>
        <strong>${usd(TP.studio.price)}</strong>
        <span>${esc(st.text)}</span>
      </div>
      <button type="button" class="primary" data-add-training="studio" ${st.sold ? 'disabled' : ''}>${st.sold ? 'Sold out' : 'Add Studio'}</button>`;
      return;
    }
    const ws = seatLine('workshop');
    totalEl.innerHTML = `<div class="sum" aria-live="polite">
      <small>Steadwell Academy · Live Cohorts</small>
      <strong>$500 – $1,000</strong>
      <span>${esc(ws.text)}</span>
    </div>
    <button type="button" class="primary" data-add-training="workshop" ${ws.sold ? 'disabled' : ''}>${ws.sold ? 'Sold out' : 'Add Workshop · $500'}</button>`;
  }

  function renderAll(resetScroll = false) {
    const track = trainingSubrouteFromHash() || 'human';
    document.title = ROUTE_TITLES[track] || ROUTE_TITLES.human;
    renderNav(track);
    renderStage(track);
    if (pageEl) {
      pageEl.innerHTML =
        track === 'machine' ? machinePageHtml() : track === 'loop' ? loopPageHtml() : humanPageHtml();
    }
    renderFooter(track);
    if (resetScroll && scrollEl) scrollEl.scrollTop = 0;
  }

  function refreshAvailability(training) {
    availability = training || null;
    if (!root.hidden) {
      renderAll(false);
    }
  }

  root.addEventListener('click', async (event) => {
    const navLink = event.target.closest('[data-tr-nav]');
    if (navLink) {
      event.preventDefault();
      const targetHash = navLink.dataset.trNav;
      if (location.hash !== targetHash) {
        history.pushState(null, '', location.pathname + location.search + targetHash);
      }
      stageColor = null;
      renderAll(true);
      return;
    }

    const goBtn = event.target.closest('[data-tr-go]');
    if (goBtn) {
      const targetHash = goBtn.dataset.trGo;
      if (location.hash !== targetHash) {
        history.pushState(null, '', location.pathname + location.search + targetHash);
      }
      stageColor = null;
      renderAll(true);
      return;
    }

    const humanBtn = event.target.closest('[data-project]');
    if (humanBtn) {
      humanTopic = humanBtn.dataset.project;
      stageColor = null;
      renderStage('human');
      return;
    }

    const machineBtn = event.target.closest('[data-tr-machine]');
    if (machineBtn) {
      machineTopic = machineBtn.dataset.trMachine;
      stageColor = null;
      renderStage('machine');
      renderFooter('machine');
      return;
    }

    const stepBtn = event.target.closest('[data-tr-step]');
    if (stepBtn) {
      activeLoopStep = stepBtn.dataset.trStep;
      renderStage('loop');
      return;
    }

    const colorBtn = event.target.closest('[data-tr-color]');
    if (colorBtn) {
      const idx = Number(colorBtn.dataset.trColor);
      stageColor = stageColor === idx ? null : idx;
      renderStage(trainingSubrouteFromHash() || 'human');
      return;
    }

    if (event.target.closest('[data-tr-copy]')) {
      const track = trainingSubrouteFromHash() || 'human';
      const lab = track === 'machine' ? MACHINE_LABS[machineTopic] : HUMAN_LABS[humanTopic];
      const promptEl = displayEl?.querySelector('.project-prompt p');
      if (!promptEl || !lab) return;
      try {
        await navigator.clipboard.writeText(promptEl.textContent);
        toast?.(lab.copyToast);
      } catch {
        window.getSelection()?.selectAllChildren(promptEl);
        toast?.('Select Copy to save the highlighted snippet.');
      }
      return;
    }

    const rigBtn = event.target.closest('[data-machine-rig]');
    if (rigBtn) {
      options.openMachineRig?.(rigBtn.dataset.machineRig);
      return;
    }

    const add = event.target.closest('[data-add-training]');
    if (add && !add.disabled) {
      options.addTraining?.(add.dataset.addTraining);
    }
  });

  renderAll(false);
  return {
    refreshAvailability,
    sync() {
      if (!trainingSubrouteFromHash()) return;
      renderAll(true);
    },
    focusPackage(pkgId) {
      if (location.hash !== '#training') {
        history.replaceState(null, '', location.pathname + location.search + '#training');
      }
      renderAll(true);
      requestAnimationFrame(() => {
        const add = pageEl?.querySelector(`[data-add-training="${pkgId}"]`);
        const card = add?.closest('article');
        if (card) {
          card.classList.add('is-spotlight');
          card.scrollIntoView({ block: 'center' });
        }
        add?.focus?.({ preventScroll: true });
      });
    },
  };
}
