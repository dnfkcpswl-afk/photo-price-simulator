// BIZ-003 화면 조립 — DOM 은 textContent / createElement 로만 만든다.
import { ITEMS, CATEGORIES, GROUPS, SIZES, EDITIONS, DIFFICULTIES, CPI, POLICY_ITEMS, DEFAULT_SIZE } from './data.js';
import { calculate, v2Preset, legacyPreset, PricingError } from './engine.js';

const GROUP_LABEL = new Map(GROUPS.map((group) => [group.id, group.label]));
const GROUP_SHORT = new Map(GROUPS.map((group) => [group.id, group.short]));
const won = (value) => `${Math.trunc(value).toLocaleString('ko-KR')}원`;
const plain = (value) => Math.trunc(value).toLocaleString('ko-KR');
const cm = (inch) => Math.round(inch * 2.54);

const state = { selected: new Set(), sizeId: DEFAULT_SIZE, options: v2Preset() };

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function notice(message) {
  const box = document.getElementById('notice');
  box.textContent = message;
}

function clearNotice() {
  document.getElementById('notice').textContent = '';
}

function presetOf(options) {
  const same = (a, b) => ['basePoints', 'exclusiveGroups', 'cpiRate', 'editionId', 'difficultyId']
    .every((key) => a[key] === b[key]);
  if (same(options, legacyPreset())) return 'legacy';
  if (same(options, v2Preset())) return 'v2';
  return 'custom';
}

function safeCalculate() {
  try {
    return calculate({ selected: [...state.selected], sizeId: state.sizeId, options: state.options });
  } catch (error) {
    if (error instanceof PricingError) {
      notice(`계산할 수 없습니다: ${error.detail || error.code}`);
      return null;
    }
    throw error;
  }
}

/* ---------- 규격 ---------- */
function buildSizes() {
  const grid = document.getElementById('size-grid');
  const buttons = SIZES.map((size) => {
    const button = el('button', 'size-btn');
    button.type = 'button';
    button.dataset.size = size.id;
    button.setAttribute('aria-pressed', 'false');
    button.append(
      el('span', 'size-in', `${size.width}×${size.height}`),
      el('span', 'size-cm', `${cm(size.width)}×${cm(size.height)}cm`),
      el('span', 'size-price'),
    );
    button.addEventListener('click', () => {
      state.sizeId = size.id;
      clearNotice();
      update();
    });
    return button;
  });
  grid.replaceChildren(...buttons);
  return buttons;
}

function paintSizes(buttons, priceById, result) {
  for (const button of buttons) {
    const active = button.dataset.size === state.sizeId;
    button.setAttribute('aria-pressed', String(active));
    const price = priceById.get(button.dataset.size);
    button.querySelector('.size-price').textContent = won(price);
    button.setAttribute('aria-label', `${button.querySelector('.size-in').textContent} 인치, 면적 ${result.size.areaIn2} in² 기준 참고가 ${won(price)}${active ? ', 선택됨' : ''}`);
  }
}

/* ---------- 경력 ---------- */
function careerRow(item) {
  const row = el('label', 'career-item');
  const box = el('input');
  box.type = 'checkbox';
  box.value = item.id;
  box.id = `item-${item.id}`;
  box.checked = state.selected.has(item.id);
  box.addEventListener('change', () => onToggle(item, box));
  const text = el('span', 'career-label', item.label);
  text.append(el('span', 'pts', `${item.points}점`));
  row.append(box, el('span', 'box'), text);
  if (item.group) {
    const chip = el('span', 'group-chip', GROUP_SHORT.get(item.group));
    chip.title = `${GROUP_LABEL.get(item.group)} — 이 그룹은 1개만 인정됩니다`;
    row.append(chip);
  }
  row.dataset.id = item.id;
  return row;
}

function onToggle(item, box) {
  if (box.checked) {
    if (state.options.exclusiveGroups && item.group) {
      const rival = ITEMS.find((other) => other.group === item.group
        && other.id !== item.id && state.selected.has(other.id));
      if (rival) {
        state.selected.delete(rival.id);
        const rivalBox = document.getElementById(`item-${rival.id}`);
        if (rivalBox) rivalBox.checked = false;
        notice(`같은 그룹(${GROUP_LABEL.get(item.group)})은 1개만 인정되어 '${rival.label}'을(를) 해제했습니다.`);
      } else {
        clearNotice();
      }
    } else {
      clearNotice();
    }
    state.selected.add(item.id);
  } else {
    state.selected.delete(item.id);
    clearNotice();
  }
  update();
}

function buildCareers() {
  const root = document.getElementById('career-root');
  const sections = CATEGORIES.map((category) => {
    const section = el('section', 'career-block');
    const head = el('h3', 'career-block-head');
    head.append(el('span', 'cat-no', category.no), el('span', null, category.label), el('span', 'cat-range', category.range));
    const list = el('div', 'career-list');
    list.append(...ITEMS.filter((item) => item.category === category.id).map(careerRow));
    section.append(head, list);
    return section;
  });
  root.replaceChildren(...sections);
}

/* ---------- 에디션·난이도 ---------- */
function buildEditions() {
  const row = document.getElementById('edition-row');
  const buttons = EDITIONS.map((edition) => {
    const button = el('button', 'chip-btn', edition.label);
    button.type = 'button';
    button.dataset.edition = edition.id;
    button.title = edition.memo;
    button.addEventListener('click', () => {
      state.options = { ...state.options, editionId: edition.id };
      clearNotice();
      update();
    });
    return button;
  });
  row.replaceChildren(...buttons);
}

function buildDifficulty() {
  const select = document.getElementById('difficulty-select');
  const options = DIFFICULTIES.map((level) => {
    const option = el('option', null, level.label);
    option.value = level.id;
    return option;
  });
  select.replaceChildren(...options);
  select.value = state.options.difficultyId;
  select.addEventListener('change', () => {
    state.options = { ...state.options, difficultyId: select.value };
    clearNotice();
    update();
  });
}

/* ---------- 결과 ---------- */
function paintResult(result) {
  const { size } = result;
  document.getElementById('result-size').textContent = `${size.width}×${size.height} in`;
  document.getElementById('result-price').textContent = plain(result.price);
  document.getElementById('result-sub').textContent =
    `${size.width}×${size.height}in · ${size.areaIn2} in² (${Math.round(size.areaCm2).toLocaleString('ko-KR')} cm²) · 경력 ${result.appliedScore}점`
    + (result.excluded.length ? ` (선택 ${result.rawScore}점 중 ${result.rawScore - result.appliedScore}점 제외)` : '');

  document.getElementById('cmp-legacy').textContent = won(result.legacyPrice);
  document.getElementById('cmp-now-value').textContent = won(result.price);
  const delta = document.getElementById('cmp-delta');
  const diff = result.deltaPct;
  delta.textContent = Math.abs(diff) < 0.05 ? '변동 없음' : `${diff > 0 ? '+' : ''}${diff.toFixed(1)}%`;
  delta.className = `delta ${diff > 0.05 ? 'up' : diff < -0.05 ? 'down' : ''}`;
  document.getElementById('cmp-base').textContent = won(result.baseUnit);

  const list = document.getElementById('breakdown-list');
  const rows = result.steps.map((step) => {
    const li = el('li');
    li.append(el('span', 'step-label', step.label), el('span', 'step-value', won(step.value)));
    return li;
  });
  list.replaceChildren(...rows);

  const notes = [];
  if (result.excluded.length) {
    notes.push(`배타 그룹 중복 ${result.excluded.length}건 제외(${result.excluded.map((item) => item.label).join(', ')})`);
  }
  if (!result.edition.applied) notes.push('에디션 가감 미적용(수량 미확정)');
  notes.push('1원 미만 절사');
  document.getElementById('breakdown-note').textContent = notes.join(' · ');
}

function paintCareers(result) {
  for (const item of ITEMS) {
    const row = document.querySelector(`.career-item[data-id="${item.id}"]`);
    if (!row) continue;
    const excluded = result.excluded.some((entry) => entry.id === item.id);
    row.classList.toggle('is-excluded', excluded);
    row.classList.toggle('is-on', state.selected.has(item.id));
    row.title = excluded ? '같은 그룹에 더 높은 배점이 있어 제외되었습니다' : '';
  }
  document.getElementById('career-count').textContent = `${state.selected.size} / 40개`;
}

function paintControls(result) {
  document.querySelectorAll('[data-preset]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.preset === presetOf(state.options)));
  });
  document.getElementById('opt-base100').checked = state.options.basePoints === 100;
  document.getElementById('opt-groups').checked = state.options.exclusiveGroups;
  document.getElementById('opt-cpi').checked = state.options.cpiRate > 0;

  document.querySelectorAll('[data-edition]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.edition === result.edition.id));
  });
  document.getElementById('edition-note').textContent = result.edition.applied
    ? `×${result.edition.factor}`
    : '가감 없음';

  const select = document.getElementById('difficulty-select');
  select.value = result.difficulty.id;
  document.getElementById('diff-hint').textContent = DIFFICULTIES
    .find((level) => level.id === result.difficulty.id).memo;

  const preset = presetOf(state.options);
  const hints = {
    legacy: '원안 호환 모드입니다. 원본 엑셀 산식과 오차 없이 일치하며, 기본 100점·배타 그룹·물가 보정이 꺼져 있습니다.',
    v2: '권고안 기본 설정입니다. 기본 100점·배타 그룹·물가 보정(+17.5%)을 반영했습니다. 어느 항목이든 다시 켜고 끌 수 있습니다.',
    custom: '직접 조합한 설정입니다. 위 버튼을 눌러 원안 또는 권고안 기본값으로 되돌릴 수 있습니다.',
  };
  document.getElementById('mode-hint').textContent = hints[preset];
}

function paintTable(priceById) {
  const body = document.getElementById('size-table-body');
  const rows = SIZES.map((size) => {
    const price = priceById.get(size.id);
    const tr = el('tr');
    if (size.id === state.sizeId) tr.className = 'is-active';
    const th = el('th', null, `${size.width}×${size.height}`);
    th.scope = 'row';
    tr.append(
      th,
      el('td', null, `${size.areaIn2} in²`),
      el('td', 'num', won(price)),
    );
    return tr;
  });
  body.replaceChildren(...rows);
}

function paintPolicy(preset) {
  const list = document.getElementById('policy-list');
  const rows = POLICY_ITEMS.map((policy) => {
    const li = el('li');
    li.append(
      el('span', 'policy-name', `${policy.id}. ${policy.name}`),
      el('span', `policy-value ${preset === 'legacy' ? 'is-on' : ''}`, `원안 ${policy.legacy}`),
      el('span', `policy-value ${preset !== 'legacy' ? 'is-on' : ''}`, `권고 ${policy.v2}`),
    );
    return li;
  });
  list.replaceChildren(...rows);
}

/* ---------- 이벤트 ---------- */
const sizeButtons = buildSizes();
buildCareers();
buildEditions();
buildDifficulty();

document.querySelectorAll('[data-preset]').forEach((button) => {
  button.addEventListener('click', () => {
    state.options = button.dataset.preset === 'legacy' ? legacyPreset() : v2Preset();
    clearNotice();
    update();
  });
});

const bindToggle = (id, apply) => {
  document.getElementById(id).addEventListener('change', (event) => {
    state.options = apply(state.options, event.target.checked);
    clearNotice();
    update();
  });
};
bindToggle('opt-base100', (options, on) => ({ ...options, basePoints: on ? 100 : 0 }));
bindToggle('opt-groups', (options, on) => ({ ...options, exclusiveGroups: on }));
bindToggle('opt-cpi', (options, on) => ({ ...options, cpiRate: on ? CPI.rate : 0 }));

document.getElementById('reset-btn').addEventListener('click', () => {
  state.selected.clear();
  state.sizeId = DEFAULT_SIZE;
  state.options = v2Preset();
  buildCareers();
  clearNotice();
  update();
});

function update() {
  const result = safeCalculate();
  if (!result) return;
  const priceById = new Map(SIZES.map((size) => [size.id,
    calculate({ selected: [...state.selected], sizeId: size.id, options: state.options }).price]));
  paintResult(result);
  paintSizes(sizeButtons, priceById, result);
  paintCareers(result);
  paintControls(result);
  paintTable(priceById);
  paintPolicy(presetOf(state.options));
}

update();

// 좁은 화면에서는 계산 근거를 접어 두고, 넓은 화면에서는 펼쳐 둔다.
document.getElementById('breakdown').open = window.matchMedia('(min-width: 900px)').matches;
