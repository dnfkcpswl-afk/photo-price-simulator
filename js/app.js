// BIZ-003 화면 조립 — DOM 은 textContent / createElement 로만 만든다.
import { ITEMS, CATEGORIES, GROUPS, SIZES, EDITIONS, DIFFICULTIES, POLICY_ITEMS, DEFAULT_SIZE } from './data.js';
import { calculateTable, computeScore, v2Preset, PricingError } from './engine.js';

const GROUP_LABEL = new Map(GROUPS.map((group) => [group.id, group.label]));
const GROUP_SHORT = new Map(GROUPS.map((group) => [group.id, group.short]));
const SIZE_BY_ID = new Map(SIZES.map((size) => [size.id, size]));
const won = (value) => `${Math.trunc(value).toLocaleString('ko-KR')}원`;
const plain = (value) => Math.trunc(value).toLocaleString('ko-KR');
const cm = (inch) => Math.round(inch * 2.54);

/* 화면은 권고안 v2 단일 모드로만 가동한다. 원안(2021) 호환 계산은 엔진
   (engine.js)에 그대로 남아 회귀 시험을 지탱하고, 화면에는 노출하지 않는다. */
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

/* 현재 선택 전체를 한 번에 계산한다. 본 계산과 17규격 일괄 계산을 같은 시도에 묶어,
   한 규격이라도 실패하면 이전 결과를 모두 무효화한다(FIX-05). */
function computeAll() {
  try {
    const table = calculateTable({ selected: [...state.selected], sizeId: state.sizeId, options: state.options });
    const result = table.find((row) => row.size.id === state.sizeId) || table[0];
    const priceById = new Map(table.map((row) => [row.size.id, row.priceDisplay]));
    return { result, priceById, error: null };
  } catch (error) {
    if (error instanceof PricingError) return { result: null, priceById: null, error };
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

function sizeLabel(size, price, active) {
  return `${size.width}×${size.height} 인치, 면적 ${size.areaIn2.toLocaleString('ko-KR')} in² 기준 참고가 ${won(price)}${active ? ', 선택됨' : ''}`;
}

/* 각 버튼은 자기 규격의 면적을 안내한다(FIX-02). */
function paintSizes(buttons, priceById) {
  for (const button of buttons) {
    const size = SIZE_BY_ID.get(button.dataset.size);
    const active = button.dataset.size === state.sizeId;
    button.setAttribute('aria-pressed', String(active));
    const price = priceById.get(button.dataset.size);
    button.querySelector('.size-price').textContent = won(price);
    button.setAttribute('aria-label', sizeLabel(size, price, active));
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
  row.append(box, el('span', 'box'), text, el('span', 'excluded-badge', '점수 제외'));
  if (item.group) {
    const chip = el('span', 'group-chip', GROUP_SHORT.get(item.group));
    chip.dataset.group = item.group;
    chip.title = `${GROUP_LABEL.get(item.group)} — 배점이 가장 높은 1개만 점수에 반영됩니다`;
    row.append(chip);
  }
  row.dataset.id = item.id;
  return row;
}

/* 배타 그룹은 항상 켜져 있다. 입력은 모두 보존하고, 어떤 항목이 점수에 반영되는지는
   엔진(computeScore)이 최고점으로 정하며, 화면은 제외된 항목을 표시만 한다(FIX-01). */
function onToggle(item, box) {
  if (box.checked) {
    state.selected.add(item.id);
    if (item.group) {
      const selected = [...state.selected];
      const siblings = selected.filter((id) => id !== item.id && ITEMS.find((other) => other.id === id).group === item.group);
      const score = computeScore(selected, true);
      const winner = score.applied.find((entry) => entry.group === item.group);
      if (siblings.length === 0) {
        clearNotice();
      } else if (winner && winner.id === item.id) {
        notice(`같은 그룹(${GROUP_LABEL.get(item.group)})은 배점이 가장 높은 1개만 인정됩니다. '${item.label}'(${item.points}점)이 반영되고 나머지 ${siblings.length}건은 체크를 유지한 채 점수에서 제외됩니다.`);
      } else if (winner) {
        notice(`같은 그룹(${GROUP_LABEL.get(item.group)})은 배점이 가장 높은 1개만 인정됩니다. '${winner.label}'(${winner.points}점)이 반영되고 '${item.label}'(${item.points}점)은 체크를 유지한 채 점수에서 제외됩니다.`);
      } else {
        clearNotice();
      }
    } else {
      clearNotice();
    }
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
  document.getElementById('result-panel').classList.remove('is-invalid');
  document.getElementById('result-size').textContent = `${size.width}×${size.height} in`;
  document.getElementById('result-price').textContent = plain(result.priceDisplay);
  document.querySelector('.result-price .won').textContent = '원';
  document.getElementById('result-sub').textContent =
    `${size.width}×${size.height}in · ${size.areaIn2.toLocaleString('ko-KR')} in² (${Math.round(size.areaCm2).toLocaleString('ko-KR')} cm²) · 경력 ${result.appliedScore}점`
    + (result.excluded.length ? ` (선택 ${result.rawScore}점 중 ${result.rawScore - result.appliedScore}점 제외)` : '');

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
  const excludedIds = new Set(result ? result.excluded.map((entry) => entry.id) : []);
  for (const item of ITEMS) {
    const row = document.querySelector(`.career-item[data-id="${item.id}"]`);
    if (!row) continue;
    const excluded = excludedIds.has(item.id);
    row.classList.toggle('is-excluded', excluded);
    row.classList.toggle('is-on', state.selected.has(item.id));
    row.title = excluded ? '같은 그룹에 더 높은 배점이 있어 점수에서 제외되었습니다(체크는 유지)' : '';
  }
  document.getElementById('career-count').textContent = `${state.selected.size} / 40개`;
}

/* 설정 상태만으로 정해지는 표시(경력 그룹 안내·그룹 칩). 계산이 실패해도 갱신한다. */
function paintHints() {
  document.getElementById('career-hint').textContent =
    '3개 부문 40개 항목입니다. 같은 그룹(회색 칩)은 배점이 가장 높은 1개만 점수에 반영되고, 나머지는 체크를 유지한 채 점수에서 제외됩니다.';
  document.querySelectorAll('.group-chip').forEach((chip) => {
    chip.title = `${GROUP_LABEL.get(chip.dataset.group)} — 배점이 가장 높은 1개만 점수에 반영됩니다`;
  });
}

function paintControls(result) {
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
      el('td', null, `${size.areaIn2.toLocaleString('ko-KR')} in²`),
      el('td', 'num', price === undefined ? '계산 불가' : won(price)),
    );
    return tr;
  });
  body.replaceChildren(...rows);
}

/* 계산이 실패하면 이전 금액을 지우고 계산 불가 상태를 보여준다(FIX-05). */
function paintInvalid(error) {
  const detail = error.detail || error.code;
  document.getElementById('result-panel').classList.add('is-invalid');
  document.getElementById('result-size').textContent = '—';
  document.getElementById('result-price').textContent = '계산 불가';
  document.querySelector('.result-price .won').textContent = '';
  document.getElementById('result-sub').textContent = `계산 불가 — ${detail}`;
  document.getElementById('breakdown-list').replaceChildren();
  document.getElementById('breakdown-note').textContent = '오류로 이전 계산 결과를 지웠습니다. 입력을 바로잡으면 다시 계산됩니다.';
  document.getElementById('edition-note').textContent = '—';
  document.getElementById('diff-hint').textContent = '난이도 값을 확인해 주세요';

  for (const button of sizeButtons) {
    const size = SIZE_BY_ID.get(button.dataset.size);
    const active = button.dataset.size === state.sizeId;
    button.setAttribute('aria-pressed', String(active));
    button.querySelector('.size-price').textContent = '—';
    button.setAttribute('aria-label', `${size.width}×${size.height} 인치, 면적 ${size.areaIn2.toLocaleString('ko-KR')} in² — 계산 불가${active ? ', 선택됨' : ''}`);
  }
  paintTable(new Map());
  paintHints();
  paintCareers(null);
  paintPolicy();
  notice(`계산할 수 없습니다: ${detail}`);
}

/* 적용 중인 권고 기준 한 가지 값만 보여준다(원안 대비 비교는 화면에서 걷어냈다). */
function paintPolicy() {
  const list = document.getElementById('policy-list');
  const rows = POLICY_ITEMS.map((policy) => {
    const li = el('li');
    li.append(
      el('span', 'policy-name', `${policy.id}. ${policy.name}`),
      el('span', 'policy-value', policy.v2),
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

document.getElementById('reset-btn').addEventListener('click', () => {
  state.selected.clear();
  state.sizeId = DEFAULT_SIZE;
  state.options = v2Preset();
  buildCareers();
  clearNotice();
  update();
});

function update() {
  const { result, priceById, error } = computeAll();
  if (error) {
    paintInvalid(error);
    return;
  }
  paintResult(result);
  paintSizes(sizeButtons, priceById);
  paintCareers(result);
  paintControls(result);
  paintTable(priceById);
  paintHints();
  paintPolicy();
}

update();

// 좁은 화면에서는 계산 근거를 접어 두고, 넓은 화면에서는 펼쳐 둔다.
document.getElementById('breakdown').open = window.matchMedia('(min-width: 900px)').matches;
