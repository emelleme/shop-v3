import { icon } from './icons.mjs';
import {
  LENS_USAGES, READY_READER_POWERS, LENS_PACKAGES, LENS_ADDONS, GENDERS,
  SPH_VALUES, CYL_VALUES, AXIS_VALUES, ADD_VALUES, PD_SINGLE_VALUES, PD_DUAL_VALUES,
  PRISM_DIOPTER_VALUES, PRISM_BASE_V, PRISM_BASE_H, BIRTH_YEARS,
  PRISM_PRICE_CENTS, BRONZE_AR_COATING_CENTS,
  createDefaultSightLens, sanitizeSightLens, validateManualRx, sightLensQuote,
} from './sight-lenses.mjs';

const usd = (cents) => (cents / 100).toLocaleString('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: cents % 100 ? 2 : 0,
});

function usageSvg(id) {
  if (id === 'distance') {
    return `<svg class="lw-ico" viewBox="0 0 36 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 23 13 9l6 8 4-5 10 11H3Z"/><circle cx="24" cy="7" r="2.2"/></svg>`;
  }
  if (id === 'progressive') {
    return `<svg class="lw-ico" viewBox="0 0 36 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20 11 9l4.5 6 2.5-3 4 5"/><path d="M16 18c2.5-1.3 5.5-1.3 8 0v8c-2.5-1.3-5.5-1.3-8 0v-8Zm8 0c2.5-1.3 5.5-1.3 8 0v8c-2.5-1.3-5.5-1.3-8 0v-8Z"/><circle cx="19" cy="6.5" r="1.8"/></svg>`;
  }
  if (id === 'reading') {
    return `<svg class="lw-ico" viewBox="0 0 36 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7c4-1.5 9-1.5 13 1v15c-4-2-9-2-13-.5V7Zm13 1c4-2.5 9-2.5 13-1v15.5c-4-1.5-9-1.5-13 .5V8Z"/></svg>`;
  }
  if (id === 'occupational') {
    return `<svg class="lw-ico" viewBox="0 0 36 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="26" height="16" rx="2.5"/><path d="M13 24h10M18 20v4"/></svg>`;
  }
  return `<svg class="lw-ico" viewBox="0 0 36 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="11" height="8" rx="3.5"/><rect x="21" y="10" width="11" height="8" rx="3.5"/><path d="M15 13.5c1.5-1 4.5-1 6 0M2 13h2m28 0h2"/></svg>`;
}

function thicknessSvg(level) {
  const widths = [4.5, 3.5, 2.7, 2.0, 1.4];
  const xs = [7, 13, 19, 25, 31];
  return `<svg class="lw-thick" viewBox="0 0 40 34" aria-hidden="true">${widths.map((w, i) => {
    const active = i + 1 === level;
    const x = xs[i];
    return `<path d="M${x} 4 Q${x - 4} 17 ${x} 30 Q${x - 4 + w} 17 ${x} 4 Z" fill="${active ? '#205e3f' : '#d5dcd6'}"/>`;
  }).join('')}</svg>`;
}

function addonSvg(id) {
  if (id === 'clear') {
    return `<svg class="lw-addon-ico" viewBox="0 0 36 28" aria-hidden="true"><ellipse cx="18" cy="14" rx="13" ry="9" fill="#f7f9f7" stroke="#c8d1ca" stroke-width="1.5"/><path d="M11 10c2-1.5 5-2.2 8-2" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  if (id === 'bluelight') {
    return `<svg class="lw-addon-ico" viewBox="0 0 36 28" aria-hidden="true"><ellipse cx="16" cy="15" rx="11.5" ry="8.5" fill="#eef5fc" stroke="#8eb4df" stroke-width="1.5"/><path d="M24 9l6-4m-6 4 6 4m-6-4h8" stroke="#2c6cc2" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  }
  if (id === 'transitions') {
    return `<svg class="lw-addon-ico" viewBox="0 0 36 28" aria-hidden="true"><ellipse cx="13" cy="14" rx="9" ry="7" fill="#e9ece9" stroke="#b5beb7" stroke-width="1.3"/><ellipse cx="18" cy="14" rx="9" ry="7" fill="#8e9490" opacity=".75"/><ellipse cx="23" cy="14" rx="9" ry="7" fill="#464b48" opacity=".88"/></svg>`;
  }
  return `<svg class="lw-addon-ico" viewBox="0 0 36 28" aria-hidden="true"><ellipse cx="18" cy="14" rx="13" ry="9" fill="#3b403c" stroke="#232825" stroke-width="1.5"/><path d="M11 10c2.2-1.4 5-2 8-1.8" stroke="#ffffff55" stroke-width="1.8" stroke-linecap="round"/></svg>`;
}

function selectEl(field, values, current, { disabled = false, label = '', placeholder = '' } = {}) {
  const opts = [];
  if (placeholder) {
    opts.push(`<option value="" ${!current ? 'selected' : ''}>${placeholder}</option>`);
  }
  for (const v of values) {
    const text = v === '0.00' ? '0.00 (Plano)' : field.endsWith('.axis') && v !== 'None' ? `${v}°` : v;
    opts.push(`<option value="${v}" ${current === v ? 'selected' : ''}>${text}</option>`);
  }
  return `<select class="lw-sel" data-lw-field="${field}" aria-label="${label || field}" ${disabled ? 'disabled' : ''}>${opts.join('')}</select>`;
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      if (dataUrl.length > 340_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.58);
      }
      resolve({
        name: file.name,
        type: 'image/jpeg',
        size: file.size,
        dataUrl: dataUrl.length <= 355_000 ? dataUrl : null,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image. Try JPG, PNG, or PDF.'));
    };
    img.src = url;
  });
}

function readPdfFile(file) {
  return new Promise((resolve, reject) => {
    if (file.size > 260_000) {
      // Keep metadata and guide user cleanly if PDF is too large for inline storage.
      resolve({ name: file.name, type: 'application/pdf', size: file.size, dataUrl: null, oversized: true });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve({
      name: file.name,
      type: 'application/pdf',
      size: file.size,
      dataUrl: typeof reader.result === 'string' && reader.result.length <= 355_000 ? reader.result : null,
    });
    reader.onerror = () => reject(new Error('Unable to read PDF file.'));
    reader.readAsDataURL(file);
  });
}

export function createSightLensWizard({ esc, getBuild, onSave, onReset, onOpenModal, onCloseModal, toast }) {
  let open = false;
  let step = 0; // 0: Usage, 1: Prescription/Readers, 2: Lens Index, 3: Add-Ons & Review
  let rxSub = 'choose'; // 'choose' | 'manual' | 'upload'
  let readingExpanded = false;
  let helpOpen = false;
  let errorMsg = '';
  let uploadNotice = '';
  let draft = createDefaultSightLens();

  function setField(path, val) {
    const parts = path.split('.');
    if (parts.length === 1) {
      draft[parts[0]] = val;
    } else if (parts.length === 2 && draft[parts[0]]) {
      draft[parts[0]][parts[1]] = val;
    }
    // Keep dependent fields coherent
    if (path === 'od.cyl' && (val === 'None' || val === '0.00')) draft.od.axis = 'None';
    if (path === 'os.cyl' && (val === 'None' || val === '0.00')) draft.os.axis = 'None';
    if (path === 'prismOd.v' && val === 'None') draft.prismOd.baseV = 'None';
    if (path === 'prismOd.h' && val === 'None') draft.prismOd.baseH = 'None';
    if (path === 'prismOs.v' && val === 'None') draft.prismOs.baseV = 'None';
    if (path === 'prismOs.h' && val === 'None') draft.prismOs.baseH = 'None';
    errorMsg = '';
  }

  function renderStepper() {
    const steps = ['Usage', 'Prescription', 'Lens', 'Add-Ons'];
    const skipRx = draft.usage === 'non_rx';
    return `<ol class="lw-stepper" aria-label="Lens walkthrough steps">${steps.map((lbl, i) => {
      const done = i < step || (i === 1 && skipRx && step >= 2);
      const cur = i === step;
      const canJump = done && !(i === 1 && skipRx);
      const cls = `lw-step${cur ? ' is-cur' : ''}${done ? ' is-done' : ''}${i === 1 && skipRx ? ' is-skip' : ''}`;
      const inner = `<span class="lw-dot">${done ? icon('check', 12) : i + 1}</span><span>${lbl}</span>`;
      return `<li class="${cls}">${canJump ? `<button type="button" data-lw="jump" data-val="${i}">${inner}</button>` : `<div>${inner}</div>`}</li>`;
    }).join('')}</ol>`;
  }

  function renderRxGuide() {
    if (!helpOpen) return '';
    return `<div class="lw-help-box">
      <b>Quick prescription guide</b>
      <ul>
        <li><b>OD / OS:</b> OD is your Right eye; OS is your Left eye.</li>
        <li><b>SPH (Sphere):</b> Main distance (−) or reading (+) lens strength.</li>
        <li><b>CYL &amp; Axis:</b> Astigmatism correction. Leave as None if blank on your Rx.</li>
        <li><b>ADD:</b> Magnifying power for progressive, reading, or office lenses.</li>
        <li><b>PD:</b> Pupillary distance in mm (usually 58–68 mm single, or two ~30–34 mm values).</li>
        <li><b>Prism (+$19):</b> Only check if your prescription specifically lists prism diopters &amp; base direction.</li>
      </ul>
    </div>`;
  }

  function renderUsageStep() {
    const hasSaved = Boolean(getBuild()?.sightLens);
    return `<div class="lw-concierge">
        ${icon('sparkle', 17)}
        <span><b>One-box optical concierge:</b> Choose your cut-to-frame Halo lenses right here. After checkout, Steadwell’s autonomous optical agent orders, inspects &amp; installs them in your Sight frame so everything arrives in one package.</span>
      </div>
      <h3 class="lw-title">What type of lenses do you need?</h3>
      <div class="lw-cards">${LENS_USAGES.map((u) => {
        if (u.supportsReaders) {
          const expanded = readingExpanded || draft.usage === 'reading';
          return `<div class="lw-card lw-card-expand${draft.usage === 'reading' ? ' is-selected' : ''}">
            <button type="button" class="lw-card-btn" data-lw="toggle-reading" aria-expanded="${expanded}">
              ${usageSvg(u.id)}
              <span class="lw-card-txt"><b>${esc(u.name)}</b><small>${esc(u.desc)}</small></span>
              <span class="lw-chev${expanded ? ' is-open' : ''}">${icon('down', 18)}</span>
            </button>
            ${expanded ? `<div class="lw-sub-options">
              <button type="button" class="lw-sub-btn" data-lw="usage-reading" data-val="rx">
                <span><b>Enter Your Prescription</b><small>Custom OD / OS reading prescription or upload Rx</small></span>
                ${icon('down', 15)}
              </button>
              <button type="button" class="lw-sub-btn" data-lw="usage-reading" data-val="readers">
                <span><b>Need Ready Readers? Simply choose the lens power</b><small>Equal magnification (+0.25 to +4.00) in both lenses</small></span>
                ${icon('down', 15)}
              </button>
            </div>` : ''}
          </div>`;
        }
        return `<button type="button" class="lw-card lw-card-btn${draft.usage === u.id ? ' is-selected' : ''}" data-lw="usage" data-val="${u.id}">
          ${usageSvg(u.id)}
          <span class="lw-card-txt"><b>${esc(u.name)}</b><small>${esc(u.desc)}</small></span>
          ${draft.usage === u.id ? `<span class="lw-sel-tag">Selected</span>` : ''}
        </button>`;
      }).join('')}</div>
      <div class="lw-reset-row">
        <button type="button" class="textlink" data-lw="use-standard">${hasSaved ? 'Remove custom lenses &amp; revert to standard clear ($0)' : 'Keep standard clear plano lenses (Included · $0)'}</button>
      </div>`;
  }

  function renderReadersStep() {
    return `<button type="button" class="lw-back" data-lw="back">‹ Back to Usage</button>
      <h3 class="lw-title">Select your Lens Power</h3>
      <p class="lw-sub">Our ready readers are pre-magnified Halo cut lenses with equal magnification power in both eyes.</p>
      <div class="lw-power-grid" role="group" aria-label="Ready reader power">${READY_READER_POWERS.map((pwr) =>
        `<button type="button" class="lw-power-btn" data-lw="reader-power" data-val="${pwr}" aria-pressed="${draft.readerPower === pwr}">${pwr}</button>`
      ).join('')}</div>`;
  }

  function renderRxChooseStep() {
    return `<button type="button" class="lw-back" data-lw="back">‹ Back to Usage</button>
      <h3 class="lw-title">Add your prescription details</h3>
      <div class="lw-help-row"><button type="button" class="lw-help-btn" data-lw="toggle-help">${icon('info', 15)}How to read your prescription</button></div>
      ${renderRxGuide()}
      <div class="lw-cards">
        <button type="button" class="lw-card lw-card-btn${draft.rxMode === 'manual' ? ' is-selected' : ''}" data-lw="rx-mode" data-val="manual">
          <span class="lw-rx-badge">${icon('copy', 20)}</span>
          <span class="lw-card-txt"><b>Enter manually</b><small>Enter your OD / OS Sphere, Cylinder, Axis, ADD, PD &amp; optional Prism now</small></span>
        </button>
        <button type="button" class="lw-card lw-card-btn${draft.rxMode === 'upload' ? ' is-selected' : ''}" data-lw="rx-mode" data-val="upload">
          <span class="lw-rx-badge">Rx</span>
          <span class="lw-card-txt"><b>Upload file</b><small>Upload a photo or PDF of your prescription for Steadwell’s optical agent</small></span>
        </button>
        <button type="button" class="lw-card lw-card-btn${draft.rxMode === 'send_later' ? ' is-selected' : ''}" data-lw="rx-mode" data-val="send_later">
          <span class="lw-rx-badge">${icon('info', 20)}</span>
          <span class="lw-card-txt"><b>Send later</b><small>Reserve your Sight &amp; lens tier now; send your Rx details right after placing your order</small></span>
        </button>
      </div>`;
  }

  function renderRxManualStep() {
    const odHasCyl = draft.od.cyl !== 'None' && draft.od.cyl !== '0.00';
    const osHasCyl = draft.os.cyl !== 'None' && draft.os.cyl !== '0.00';
    return `<button type="button" class="lw-back" data-lw="rx-back">‹ Back to Prescription options</button>
      <h3 class="lw-title">Enter your Prescription details</h3>
      <div class="lw-help-row"><button type="button" class="lw-help-btn" data-lw="toggle-help">${icon('info', 15)}How to read your prescription</button></div>
      ${renderRxGuide()}
      <div class="lw-demo-grid">
        <label class="lw-field"><span>Birth Year <em>*</em></span>${selectEl('birthYear', BIRTH_YEARS, draft.birthYear, { placeholder: 'Birth Year', label: 'Birth Year' })}</label>
        <label class="lw-field"><span>Gender <em>*</em></span>${selectEl('gender', GENDERS, draft.gender, { placeholder: 'Gender', label: 'Gender' })}</label>
      </div>
      <div class="lw-rx-table-wrap">
        <table class="lw-rx-table">
          <thead><tr><th></th><th>Sphere (SPH)</th><th>Cylinder (CYL)</th><th>Axis (AXI)</th><th>ADD</th></tr></thead>
          <tbody>
            <tr>
              <th>OD (Right)</th>
              <td>${selectEl('od.sph', SPH_VALUES, draft.od.sph, { label: 'OD Sphere' })}</td>
              <td>${selectEl('od.cyl', CYL_VALUES, draft.od.cyl, { label: 'OD Cylinder' })}</td>
              <td>${selectEl('od.axis', AXIS_VALUES, draft.od.axis, { disabled: !odHasCyl, label: 'OD Axis' })}</td>
              <td>${selectEl('od.add', ADD_VALUES, draft.od.add, { label: 'OD ADD' })}</td>
            </tr>
            <tr>
              <th>OS (Left)</th>
              <td>${selectEl('os.sph', SPH_VALUES, draft.os.sph, { label: 'OS Sphere' })}</td>
              <td>${selectEl('os.cyl', CYL_VALUES, draft.os.cyl, { label: 'OS Cylinder' })}</td>
              <td>${selectEl('os.axis', AXIS_VALUES, draft.os.axis, { disabled: !osHasCyl, label: 'OS Axis' })}</td>
              <td>${selectEl('os.add', ADD_VALUES, draft.os.add, { label: 'OS ADD' })}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="lw-pd-row">
        ${draft.dualPd
          ? `<label class="lw-field"><span>Right PD (OD)</span>${selectEl('pdRight', PD_DUAL_VALUES, draft.pdRight, { label: 'Right PD' })}</label>
             <label class="lw-field"><span>Left PD (OS)</span>${selectEl('pdLeft', PD_DUAL_VALUES, draft.pdLeft, { label: 'Left PD' })}</label>`
          : `<label class="lw-field"><span>PD (Pupillary Distance)</span>${selectEl('pd', PD_SINGLE_VALUES, draft.pd, { label: 'Single PD' })}</label>`}
        <label class="lw-check">
          <input type="checkbox" data-lw-check="dualPd" ${draft.dualPd ? 'checked' : ''}>
          <span>I have two PD values</span>
        </label>
      </div>
      <div class="lw-prism-box">
        <label class="lw-check lw-prism-toggle">
          <input type="checkbox" data-lw-check="prism" ${draft.prism ? 'checked' : ''}>
          <span><b>Add prism (+${usd(PRISM_PRICE_CENTS)})</b></span>
        </label>
        ${draft.prism ? `<div class="lw-rx-table-wrap lw-prism-table">
          <table class="lw-rx-table">
            <thead><tr><th>Prism</th><th>Vertical</th><th>Base V</th><th>Horizontal</th><th>Base H</th></tr></thead>
            <tbody>
              <tr>
                <th>OD (Right)</th>
                <td>${selectEl('prismOd.v', PRISM_DIOPTER_VALUES, draft.prismOd.v, { label: 'OD Prism Vertical' })}</td>
                <td>${selectEl('prismOd.baseV', PRISM_BASE_V, draft.prismOd.baseV, { disabled: draft.prismOd.v === 'None', label: 'OD Prism Base V' })}</td>
                <td>${selectEl('prismOd.h', PRISM_DIOPTER_VALUES, draft.prismOd.h, { label: 'OD Prism Horizontal' })}</td>
                <td>${selectEl('prismOd.baseH', PRISM_BASE_H, draft.prismOd.baseH, { disabled: draft.prismOd.h === 'None', label: 'OD Prism Base H' })}</td>
              </tr>
              <tr>
                <th>OS (Left)</th>
                <td>${selectEl('prismOs.v', PRISM_DIOPTER_VALUES, draft.prismOs.v, { label: 'OS Prism Vertical' })}</td>
                <td>${selectEl('prismOs.baseV', PRISM_BASE_V, draft.prismOs.baseV, { disabled: draft.prismOs.v === 'None', label: 'OS Prism Base V' })}</td>
                <td>${selectEl('prismOs.h', PRISM_DIOPTER_VALUES, draft.prismOs.h, { label: 'OS Prism Horizontal' })}</td>
                <td>${selectEl('prismOs.baseH', PRISM_BASE_H, draft.prismOs.baseH, { disabled: draft.prismOs.h === 'None', label: 'OS Prism Base H' })}</td>
              </tr>
            </tbody>
          </table>
        </div>` : ''}
      </div>
      <label class="lw-field lw-notes-field">
        <span>Additional information <small>(Optional)</small></span>
        <textarea class="lw-textarea" rows="2" maxlength="300" data-lw-field="notes" placeholder="Any further instructions regarding your eye conditions or corrective lenses">${esc(draft.notes || '')}</textarea>
      </label>
      ${errorMsg ? `<div class="promo-err lw-err" role="alert">${esc(errorMsg)}</div>` : ''}`;
  }

  function renderRxUploadStep() {
    const f = draft.rxFile;
    return `<button type="button" class="lw-back" data-lw="rx-back">‹ Back to Prescription options</button>
      <h3 class="lw-title">Upload your prescription</h3>
      <p class="lw-sub">Attach a clear photo (JPG, PNG, WebP) or PDF of your optometrist’s prescription. Photos are compressed on-device so Steadwell’s optical agent can transcribe every value accurately.</p>
      <div class="lw-upload-box">
        ${f ? `<div class="lw-uploaded">
          ${f.dataUrl && f.type.startsWith('image/') ? `<img class="lw-upload-thumb" src="${f.dataUrl}" alt="Uploaded prescription preview">` : `<span class="lw-rx-badge">PDF</span>`}
          <div class="lw-upload-meta"><b>${esc(f.name)}</b><small>${f.dataUrl ? 'Ready to attach with your order' : 'Filename saved · concierge will verify by email if needed'}</small></div>
          <button type="button" class="textlink" data-lw="clear-file">Remove</button>
        </div>` : `<label class="lw-upload-trigger">
          <input type="file" id="lw-rx-file" accept="image/jpeg,image/png,image/webp,application/pdf">
          <strong>Choose prescription photo or PDF</strong>
          <span>JPG, PNG, WebP, or PDF</span>
        </label>`}
      </div>
      ${uploadNotice ? `<p class="smallrow">${icon('info', 15)}${esc(uploadNotice)}</p>` : ''}
      <div class="lw-demo-grid">
        <label class="lw-field"><span>Birth Year <small>(Optional)</small></span>${selectEl('birthYear', BIRTH_YEARS, draft.birthYear, { placeholder: 'If not on Rx slip', label: 'Birth Year' })}</label>
        <label class="lw-field"><span>PD <small>(Optional)</small></span>${selectEl('pd', PD_SINGLE_VALUES, draft.pd, { label: 'PD' })}</label>
      </div>
      <label class="lw-field lw-notes-field">
        <span>Additional information <small>(Optional)</small></span>
        <textarea class="lw-textarea" rows="2" maxlength="300" data-lw-field="notes" placeholder="e.g. Dual PD, prism details, or doctor notes">${esc(draft.notes || '')}</textarea>
      </label>
      ${errorMsg ? `<div class="promo-err lw-err" role="alert">${esc(errorMsg)}</div>` : ''}`;
  }

  function renderLensPackageStep() {
    return `<button type="button" class="lw-back" data-lw="back">‹ Back</button>
      <h3 class="lw-title">Choose your lens index &amp; coatings</h3>
      <p class="lw-sub">Precision-edged for <b>Brilliant Labs Halo</b> frames (Black, Large). Higher index lenses keep your smart glasses lighter and thinner.</p>
      <div class="lw-pkg-list" role="radiogroup" aria-label="Lens package">${LENS_PACKAGES.map((pkg) => {
        const on = draft.packageId === pkg.id;
        return `<button type="button" class="lw-pkg-card${on ? ' is-selected' : ''}${pkg.recommended ? ' is-rec' : ''}" data-lw="package" data-val="${pkg.id}" aria-pressed="${on}">
          ${pkg.recommended ? `<span class="lw-rec-ribbon">Recommended by Opticians</span>` : ''}
          <div class="lw-pkg-grid">
            <div class="lw-pkg-visual">${thicknessSvg(pkg.thicknessLevel)}<b>${esc(pkg.name)}</b></div>
            <div class="lw-pkg-info">
              ${pkg.thinBadge ? `<span class="lw-thin-pill">${esc(pkg.thinBadge)}</span>` : ''}
              <p>${esc(pkg.desc)}</p>
            </div>
            <strong class="lw-pkg-price">${usd(pkg.priceCents)}</strong>
          </div>
        </button>`;
      }).join('')}</div>`;
  }

  function renderAddonsAndReviewStep() {
    const q = sightLensQuote(draft);
    const l = q.lens;
    const activeAddon = LENS_ADDONS.find((a) => a.id === l.addonId) || LENS_ADDONS[0];

    const rxSummaryHtml = (() => {
      if (l.rxMode === 'none') return `<p class="lw-sum-note">Non-Prescription (0.00 plano cut-to-frame Halo lenses)</p>`;
      if (l.rxMode === 'readers') return `<p class="lw-sum-note"><b>Ready Readers:</b> ${esc(l.readerPower)} magnification (equal power in both lenses)</p>`;
      if (l.rxMode === 'send_later') return `<p class="lw-sum-note"><b>Prescription:</b> Send later — Steadwell’s optical concierge emails you right after checkout so we can attach your Rx before ordering your lenses.</p>`;
      if (l.rxMode === 'upload') return `<p class="lw-sum-note"><b>Prescription file:</b> ${esc(l.rxFile?.name || 'Attached')}${l.pd !== 'None' ? ` · PD ${esc(l.pd)} mm` : ''}</p>`;
      const fmtEye = (e) => [
        `<td>${esc(e.sph)}</td>`,
        `<td>${esc(e.cyl)}</td>`,
        `<td>${e.axis !== 'None' ? esc(e.axis) + '°' : 'None'}</td>`,
        `<td>${esc(e.add)}</td>`,
      ].join('');
      const pdTxt = l.dualPd
        ? `Dual PD: OD ${esc(l.pdRight)} / OS ${esc(l.pdLeft)}`
        : l.pd !== 'None' ? `PD: ${esc(l.pd)} mm` : 'PD: Not specified';
      const prismTable = l.prism ? `<table class="lw-sum-table lw-sum-prism">
        <thead><tr><th>Prism (+${usd(PRISM_PRICE_CENTS)})</th><th>Vertical</th><th>Base V</th><th>Horizontal</th><th>Base H</th></tr></thead>
        <tbody>
          <tr><th>Right (OD)</th><td>${esc(l.prismOd.v)}</td><td>${esc(l.prismOd.baseV)}</td><td>${esc(l.prismOd.h)}</td><td>${esc(l.prismOd.baseH)}</td></tr>
          <tr><th>Left (OS)</th><td>${esc(l.prismOs.v)}</td><td>${esc(l.prismOs.baseV)}</td><td>${esc(l.prismOs.h)}</td><td>${esc(l.prismOs.baseH)}</td></tr>
        </tbody>
      </table>` : '';
      return `<table class="lw-sum-table">
          <thead><tr><th>Eye</th><th>SPH</th><th>CYL</th><th>Axis</th><th>ADD</th></tr></thead>
          <tbody>
            <tr><th>Right (OD)</th>${fmtEye(l.od)}</tr>
            <tr><th>Left (OS)</th>${fmtEye(l.os)}</tr>
          </tbody>
        </table>
        <p class="lw-sum-meta">${esc(pdTxt)} · Birth Year ${esc(l.birthYear || '—')} · ${esc(l.gender || '—')}</p>
        ${prismTable}`;
    })();

    const bronzeUpgradeHtml = l.packageId === 'bronze' ? `<div class="lw-upgrade-box">
      <b>Upgrade Your Lens Performance</b>
      <div class="lw-upgrade-row">
        <div>
          <strong>Anti-Reflective &amp; Scratch-Resistant Coating</strong>
          <small>Reduce glare for clearer vision while helping protect your lenses from everyday scratches.</small>
        </div>
        <div class="lw-upgrade-act">
          <b>+${usd(BRONZE_AR_COATING_CENTS)}</b>
          <button type="button" class="lw-mini-btn${l.arCoating ? ' is-on' : ''}" data-lw="toggle-ar" aria-pressed="${l.arCoating}">${l.arCoating ? 'Added ✓' : 'Add'}</button>
        </div>
      </div>
    </div>` : '';

    return `<button type="button" class="lw-back" data-lw="back">‹ Back to Lens Index</button>
      <h3 class="lw-title">Select your lens add-ons</h3>
      <div class="lw-cards">${LENS_ADDONS.map((a) => {
        const on = l.addonId === a.id;
        return `<div class="lw-card lw-addon-card${on ? ' is-selected' : ''}">
          <button type="button" class="lw-card-btn" data-lw="addon" data-val="${a.id}" aria-pressed="${on}">
            ${addonSvg(a.id)}
            <span class="lw-card-txt"><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></span>
            <strong class="lw-pkg-price">${esc(a.priceLabel)}</strong>
          </button>
          ${on && a.variants?.length ? `<div class="lw-sub-pills" role="group" aria-label="Sunglasses finish">${a.variants.map((v) =>
            `<button type="button" class="lw-pill" data-lw="sun-variant" data-val="${v.id}" aria-pressed="${l.sunVariant === v.id}">${esc(v.name)} · +${usd(v.priceCents)}</button>`
          ).join('')}</div>` : ''}
          ${on && a.colors?.length ? `<div class="lw-sub-pills" role="group" aria-label="Lens tint color">${a.colors.map((c) =>
            `<button type="button" class="lw-pill" data-lw="tint-color" data-val="${esc(c)}" aria-pressed="${l.tintColor === c}">${esc(c)}</button>`
          ).join('')}</div>` : ''}
        </div>`;
      }).join('')}</div>

      ${bronzeUpgradeHtml}

      <div class="lw-review-box">
        <div class="lw-review-head"><b>Optical summary · Brilliant Labs Cut Lens Halo</b><span>${esc(q.usageLabel)}</span></div>
        <div class="lw-review-lines">${q.lines.map((line) =>
          `<div><span>${esc(line.label)}</span><b>${line.amountCents ? usd(line.amountCents) : 'FREE'}</b></div>`
        ).join('')}</div>
        ${rxSummaryHtml}
        ${l.notes ? `<p class="lw-sum-meta"><b>Notes:</b> ${esc(l.notes)}</p>` : ''}
      </div>

      <div class="lw-concierge lw-concierge-foot">
        ${icon('truck', 18)}
        <span><b>Single-package fulfillment:</b> Steadwell’s autonomous agent orders your ${esc(activeAddon.shortName.toLowerCase())} cut Halo lenses right after purchase, installs &amp; inspects them in your Sight frame, and ships everything together in one box (~5–7 extra business days).</span>
      </div>`;
  }

  function renderFooter() {
    const q = sightLensQuote(draft);
    const total = step === 0 ? 0 : q.totalCents;
    let cta = '';
    if (step === 0) {
      cta = `<button type="button" class="primary" data-lw="step0-next">Continue</button>`;
    } else if (step === 1 && draft.usage === 'reading' && draft.readingMode === 'readers') {
      cta = `<button type="button" class="primary" data-lw="readers-next">Continue · ${esc(draft.readerPower)}</button>`;
    } else if (step === 1 && rxSub === 'choose') {
      cta = `<button type="button" class="secondary" data-lw="rx-mode" data-val="send_later">Send later</button>`;
    } else if (step === 1 && rxSub === 'manual') {
      cta = `<div class="lw-foot-btns"><button type="button" class="secondary" data-lw="rx-mode" data-val="send_later">Send later</button><button type="button" class="primary" data-lw="rx-manual-next">Continue</button></div>`;
    } else if (step === 1 && rxSub === 'upload') {
      cta = `<div class="lw-foot-btns"><button type="button" class="secondary" data-lw="rx-mode" data-val="send_later">Send later</button><button type="button" class="primary" data-lw="rx-upload-next">Continue</button></div>`;
    } else if (step === 2) {
      cta = `<button type="button" class="primary" data-lw="lens-next">Continue</button>`;
    } else {
      cta = `<button type="button" class="primary" data-lw="save">Save lenses (+${usd(q.totalCents)})</button>`;
    }
    return `<div class="lw-footer">
      <div class="lw-foot-sum">
        <small>Custom Halo lenses</small>
        <strong>${step === 0 ? 'From $29' : `+${usd(total)}`}</strong>
        <span>${step === 0 ? 'Ships installed in 1 box' : `Sight + lenses: ${usd(49900 + total)}`}</span>
      </div>
      ${cta}
    </div>`;
  }

  function paint(preserveScroll = false) {
    const prevScroll = preserveScroll ? (document.querySelector('.lw-body')?.scrollTop || 0) : 0;
    let body = '';
    if (step === 0) body = renderUsageStep();
    else if (step === 1) {
      if (draft.usage === 'reading' && draft.readingMode === 'readers') body = renderReadersStep();
      else if (rxSub === 'manual') body = renderRxManualStep();
      else if (rxSub === 'upload') body = renderRxUploadStep();
      else body = renderRxChooseStep();
    } else if (step === 2) body = renderLensPackageStep();
    else body = renderAddonsAndReviewStep();

    onOpenModal(
      `${icon('glasses', 22)} Steadwell Sight · Custom Lenses`,
      `<div class="lw-shell">
        ${renderStepper()}
        <div class="lw-body">${body}</div>
        ${renderFooter()}
      </div>`,
      'lens-dialog'
    );
    const bodyEl = document.querySelector('.lw-body');
    if (bodyEl) bodyEl.scrollTop = preserveScroll ? prevScroll : 0;
  }

  function openWizard(startStep = null) {
    const existing = sanitizeSightLens(getBuild()?.sightLens);
    draft = existing ? JSON.parse(JSON.stringify(existing)) : createDefaultSightLens();
    readingExpanded = draft.usage === 'reading';
    helpOpen = false;
    errorMsg = '';
    uploadNotice = '';
    if (typeof startStep === 'number') {
      step = startStep;
    } else {
      step = existing ? 3 : 0;
    }
    rxSub = existing?.rxMode === 'manual' ? 'manual' : existing?.rxMode === 'upload' ? 'upload' : 'choose';
    open = true;
    paint();
  }

  function handleAction(act, val) {
    if (!open) return false;
    errorMsg = '';
    switch (act) {
      case 'jump': {
        const target = Number(val);
        if (target >= 0 && target < step) {
          step = target;
          if (step === 1 && draft.rxMode === 'send_later') rxSub = 'choose';
          paint();
        }
        return true;
      }
      case 'toggle-reading':
        readingExpanded = !readingExpanded;
        paint(true);
        return true;
      case 'usage':
        draft.usage = val;
        readingExpanded = false;
        if (val === 'non_rx') {
          draft.rxMode = 'none';
          draft.prism = false;
          step = 2;
        } else {
          if (draft.rxMode === 'none' || draft.rxMode === 'readers') draft.rxMode = 'manual';
          rxSub = 'choose';
          step = 1;
        }
        paint();
        return true;
      case 'usage-reading':
        draft.usage = 'reading';
        draft.readingMode = val === 'readers' ? 'readers' : 'rx';
        if (draft.readingMode === 'readers') {
          draft.rxMode = 'readers';
          draft.prism = false;
        } else {
          if (draft.rxMode === 'none' || draft.rxMode === 'readers') draft.rxMode = 'manual';
          rxSub = 'choose';
        }
        step = 1;
        paint();
        return true;
      case 'step0-next':
        if (draft.usage === 'non_rx') {
          draft.rxMode = 'none';
          step = 2;
        } else {
          if (draft.usage === 'reading' && draft.readingMode === 'readers') {
            draft.rxMode = 'readers';
          } else {
            rxSub = 'choose';
          }
          step = 1;
        }
        paint();
        return true;
      case 'back':
        if (step === 1) step = 0;
        else if (step === 2) step = draft.usage === 'non_rx' ? 0 : 1;
        else if (step === 3) step = 2;
        paint();
        return true;
      case 'rx-back':
        rxSub = 'choose';
        paint();
        return true;
      case 'reader-power':
        draft.readerPower = val;
        paint(true);
        return true;
      case 'readers-next':
        step = 2;
        paint();
        return true;
      case 'rx-mode':
        draft.rxMode = val;
        if (val === 'manual') {
          rxSub = 'manual';
          paint();
        } else if (val === 'upload') {
          rxSub = 'upload';
          paint();
        } else {
          draft.prism = false;
          step = 2;
          paint();
        }
        return true;
      case 'toggle-help':
        helpOpen = !helpOpen;
        paint(true);
        return true;
      case 'rx-manual-next': {
        const cleanDraft = sanitizeSightLens(draft);
        const check = validateManualRx(cleanDraft);
        if (!check.ok) {
          errorMsg = check.error;
          paint();
          return true;
        }
        draft = cleanDraft;
        step = 2;
        paint();
        return true;
      }
      case 'rx-upload-next':
        if (!draft.rxFile) {
          errorMsg = 'Upload a prescription photo or PDF, or click “Send later”.';
          paint();
          return true;
        }
        step = 2;
        paint();
        return true;
      case 'clear-file':
        draft.rxFile = null;
        uploadNotice = '';
        paint();
        return true;
      case 'package':
        draft.packageId = val;
        if (val !== 'bronze') draft.arCoating = false;
        paint(true);
        return true;
      case 'lens-next':
        step = 3;
        paint();
        return true;
      case 'addon': {
        draft.addonId = val;
        const meta = LENS_ADDONS.find((a) => a.id === val);
        if (meta?.colors?.length && !meta.colors.includes(draft.tintColor)) {
          draft.tintColor = meta.colors[0];
        } else if (!meta?.colors?.length) {
          draft.tintColor = '';
        }
        paint(true);
        return true;
      }
      case 'sun-variant':
        draft.sunVariant = val;
        paint(true);
        return true;
      case 'tint-color':
        draft.tintColor = val;
        paint(true);
        return true;
      case 'toggle-ar':
        draft.arCoating = !draft.arCoating;
        paint(true);
        return true;
      case 'use-standard':
        open = false;
        onReset();
        onCloseModal();
        toast('Steadwell Sight set to standard clear lenses (Included).');
        return true;
      case 'save': {
        const cleaned = sanitizeSightLens(draft);
        if (!cleaned) return true;
        open = false;
        onSave(cleaned);
        onCloseModal();
        const q = sightLensQuote(cleaned);
        toast(`Custom Halo lenses saved (+${usd(q.totalCents)}) — ships fitted in one package.`);
        return true;
      }
      default:
        return false;
    }
  }

  async function handleFileInput(input) {
    const file = input.files?.[0];
    if (!file) return;
    errorMsg = '';
    uploadNotice = '';
    try {
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        const result = await readPdfFile(file);
        draft.rxFile = { name: result.name, type: result.type, size: result.size, dataUrl: result.dataUrl };
        if (result.oversized) {
          uploadNotice = 'Large PDF saved by filename — our concierge will follow up by email if a higher-res copy is needed.';
        }
      } else if (file.type.startsWith('image/')) {
        draft.rxFile = await compressImageFile(file);
      } else {
        throw new Error('Please upload a JPG, PNG, WebP photo or PDF.');
      }
      paint();
    } catch (err) {
      errorMsg = err.message || 'Unable to process file.';
      paint();
    }
  }

  function handleChange(target) {
    if (!open) return false;
    if (target.id === 'lw-rx-file') {
      handleFileInput(target);
      return true;
    }
    if (target.dataset?.lwField) {
      setField(target.dataset.lwField, target.value);
      if (['od.cyl', 'os.cyl', 'prismOd.v', 'prismOd.h', 'prismOs.v', 'prismOs.h'].includes(target.dataset.lwField)) {
        paint(true);
      }
      return true;
    }
    if (target.dataset?.lwCheck) {
      const k = target.dataset.lwCheck;
      draft[k] = Boolean(target.checked);
      errorMsg = '';
      paint(true);
      return true;
    }
    return false;
  }

  function handleInput(target) {
    if (!open) return false;
    if (target.dataset?.lwField === 'notes') {
      draft.notes = target.value.slice(0, 300);
      return true;
    }
    return false;
  }

  return {
    open: openWizard,
    markClosed: () => { open = false; },
    handleAction,
    handleChange,
    handleInput,
  };
}
