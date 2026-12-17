// BIZ-003 화면 조립 — DOM 은 textContent / createElement(Namespace) 로만 만든다.
import { ITEMS, CATEGORIES, GROUPS, SIZES, EDITIONS, DIFFICULTIES, POLICY_ITEMS, DEFAULT_SIZE } from './data.js';
import { calculate, calculateTable, computeScore, v2Preset, PricingError } from './engine.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ROMAN = ['I', 'II', 'III'];
const CATEGORY_ICON = { act: 'i-camera', exp: 'i-trophy', edu: 'i-cap' };
const GROUP_LABEL = new Map(GROUPS.map((group) => [group.id, group.label]));
const GROUP_SHORT = new Map(GROUPS.map((group) => [group.id, group.short]));
const SIZE_BY_ID = new Map(SIZES.map((size) => [size.id, size]));

// 에디션 안내문은 화면용 문구다(데이터의 memo 는 내부 표기라 그대로 노출하지 않는다).
const EDITION_NOTE = {
  unique: '1점만 판매 · +30%', limited2: '기준 (가감 없음)', limited5: '5~9점 · −10%',
  limited10: '10점 이상 · −20%', open: '수량 미정 · 가감 없음', unknown: '미확정 · 가감 없음',
};

const nf = (value) => Math.trunc(value).toLocaleString('ko-KR');
const won = (value) => `${nf(value)}원`;
const cm = (inch) => (Math.round(inch * 2.54 * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const areaCm2 = (size) => Math.round(size.width * 2.54 * size.height * 2.54 * 10) / 10;
const areaCm2Text = (size) => areaCm2(size).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/* 화면은 하나의 현재 기준으로만 가동한다. 원안(2021) 호환 계산은 엔진(engine.js)에 남아
   회귀 시험을 지탱하고, 화면에는 노출하지 않는다. */
const state = { selected: new Set(), sizeId: DEFAULT_SIZE, options: v2Preset() };

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function icon(id, className = 'ico') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}

/* ---------- 부문별 집계(라벨·범위는 data.js 에서 계산) ---------- */
const CATEGORY_STATS = CATEGORIES.map((category) => {
  const items = ITEMS.filter((item) => item.category === category.id);
  return { ...category, count: items.length, raw: items.reduce((sum, item) => sum + item.points, 0) };
});
const TOTAL_RAW = ITEMS.reduce((sum, item) => sum + item.points, 0);
// 배타 그룹을 모두 적용했을 때의 최고점(그룹별 최고 배점 1개 + 독립 항목).
const MAX_APPLIED = GROUPS.reduce((sum, group) => sum
  + Math.max(...ITEMS.filter((item) => item.group === group.id).map((item) => item.points)), 0)
  + ITEMS.filter((item) => !item.group).reduce((acc, item) => acc + item.points, 0);

const notice = (message) => { document.getElementById('notice').textContent = message; };
const clearNotice = () => notice('');

/* 본 계산과 17규격 일괄 계산을 같은 시도에 묶어, 하나라도 실패하면 이전 결과를 모두 무효화한다(FIX-05).
   현재 규격을 먼저 검증하므로 잘못된 규격이 다른 값으로 채워지지 않는다. */
function computeAll() {
  try {
    const selected = [...state.selected];
    const result = calculate({ selected, sizeId: state.sizeId, options: state.options });
    const table = calculateTable({ selected, sizeId: state.sizeId, options: state.options });
    const priceById = new Map(table.map((row) => [row.size.id, row.priceDisplay]));
    return { result, priceById, error: null };
  } catch (error) {
    if (error instanceof PricingError) return { result: null, priceById: null, error };
    throw error;
  }
}

/* ---------- 2 규격: 드롭다운 + 17종 카드(양방향 동기화) ---------- */
function buildSizes() {
  const select = document.getElementById('size-select');
  select.replaceChildren(...SIZES.map((size) => {
    const option = el('option', null, `${size.width} × ${size.height} inch · ${cm(size.width)} × ${cm(size.height)} cm`);
    option.value = size.id;
    return option;
  }));
  select.value = state.sizeId;
  select.addEventListener('change', () => {
    state.sizeId = select.value;
    clearNotice();
    update();
  });

  const cards = SIZES.map((size) => {
    const button = el('button', 'size-card');
    button.type = 'button';
    button.dataset.size = size.id;
    button.setAttribute('aria-pressed', 'false');
    button.append(
      el('span', 'size-in', `${size.width}×${size.height}`),
      el('span', 'size-cm', `${cm(size.width)}×${cm(size.height)}cm`),
      el('span', 'size-area-lbl', `${size.areaIn2.toLocaleString('ko-KR')} in²`),
      el('span', 'size-price'),
    );
    button.addEventListener('click', () => {
      state.sizeId = size.id;
      clearNotice();
      update();
    });
    return button;
  });
  document.getElementById('size-table-body').replaceChildren(...cards);
  return cards;
}

/* 각 카드·버튼은 자기 규격의 면적을 안내한다(FIX-02). */
function sizeLabel(size, price, active) {
  const amount = price === undefined ? '계산 불가' : won(price);
  return `${size.width}×${size.height} 인치, ${cm(size.width)}×${cm(size.height)} cm, `
    + `면적 ${size.areaIn2.toLocaleString('ko-KR')} in² 기준 참고가 ${amount}${active ? ', 선택됨' : ''}`;
}

function paintSizes(cards, priceById) {
  for (const card of cards) {
    const size = SIZE_BY_ID.get(card.dataset.size);
    const active = card.dataset.size === state.sizeId;
    const price = priceById.get(card.dataset.size);
    card.setAttribute('aria-pressed', String(active));
    card.querySelector('.size-price').textContent = price === undefined ? '계산 불가' : won(price);
    card.setAttribute('aria-label', sizeLabel(size, price, active));
  }
  const size = SIZE_BY_ID.get(state.sizeId) || SIZE_BY_ID.get(DEFAULT_SIZE);
  const select = document.getElementById('size-select');
  if (select.value !== size.id) select.value = size.id;
  document.getElementById('size-area-in').textContent = `${size.areaIn2.toLocaleString('ko-KR')} in²`;
  document.getElementById('size-area-cm').textContent = `${areaCm2Text(size)} cm²`;
}

/* ---------- 1 경력: 3개 부문 아코디언 ---------- */
function careerRow(item) {
  const row = el('label', 'career-item');
  const box = el('input');
  box.type = 'checkbox';
  box.value = item.id;
  box.id = `item-${item.id}`;
  box.checked = state.selected.has(item.id);
  box.addEventListener('change', () => onToggle(item, box));
  row.append(box, el('span', 'box'), el('span', 'career-label', item.label),
    el('span', 'excluded-badge', '점수 제외'), el('span', 'pts', `${item.points}점`));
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
  if (!box.checked) {
    state.selected.delete(item.id);
    clearNotice();
    update();
    return;
  }
  state.selected.add(item.id);
  if (!item.group) {
    clearNotice();
    update();
    return;
  }
  const group = GROUP_LABEL.get(item.group);
  const siblings = [...state.selected]
    .filter((id) => id !== item.id && ITEMS.find((other) => other.id === id).group === item.group);
  const winner = computeScore([...state.selected], true).applied.find((entry) => entry.group === item.group);
  if (!siblings.length) clearNotice();
  else if (winner && winner.id === item.id) {
    notice(`같은 그룹(${group})은 배점이 가장 높은 1개만 인정됩니다. '${item.label}'(${item.points}점)이 반영되고 `
      + `나머지 ${siblings.length}건은 체크를 유지한 채 점수에서 제외됩니다.`);
  } else if (winner) {
    notice(`같은 그룹(${group})은 배점이 가장 높은 1개만 인정됩니다. '${winner.label}'(${winner.points}점)이 반영되고 `
      + `'${item.label}'(${item.points}점)은 체크를 유지한 채 점수에서 제외됩니다.`);
  } else clearNotice();
  update();
}

function buildCareers() {
  const blocks = CATEGORY_STATS.map((category, index) => {
    const block = el('section', 'career-block');
    const button = el('button', 'acc-btn');
    button.type = 'button';
    button.id = `cat-btn-${category.id}`;
    button.setAttribute('aria-expanded', String(index === 0));
    button.setAttribute('aria-controls', `cat-panel-${category.id}`);
    button.append(
      icon(CATEGORY_ICON[category.id] || 'i-camera'),
      el('span', 'cat-title', `${ROMAN[index]}. ${category.label}`),
      el('span', 'cat-pick'),
      el('span', 'cat-range', `${category.count}개 · 0~${category.raw.toLocaleString('ko-KR')}점`),
      el('span', 'acc-chev'),
    );
    button.querySelector('.cat-pick').id = `cat-pick-${category.id}`;

    const list = el('div', 'career-list');
    list.id = `cat-panel-${category.id}`;
    list.setAttribute('role', 'group');
    list.setAttribute('aria-labelledby', button.id);
    list.hidden = index !== 0;
    list.append(...ITEMS.filter((item) => item.category === category.id).map(careerRow));
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!open));
      list.hidden = open;
    });

    const head = el('h3', 'career-block-h');
    head.append(button);
    block.append(head, list);
    return block;
  });
  document.getElementById('career-root').replaceChildren(...blocks);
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
  document.getElementById('career-count').textContent = `${state.selected.size} / ${ITEMS.length}개`;
  for (const category of CATEGORY_STATS) {
    const picked = ITEMS.filter((item) => item.category === category.id && state.selected.has(item.id)).length;
    const chip = document.getElementById(`cat-pick-${category.id}`);
    if (!chip) continue;
    chip.textContent = picked ? `${picked}개 선택` : '';
    chip.classList.toggle('is-on', picked > 0);
  }
}

/* 설정 상태만으로 정해지는 표시(경력 안내·그룹 칩). 계산이 실패해도 갱신한다. */
function paintHints() {
  const meta = document.getElementById('career-meta');
  meta.textContent = `${CATEGORY_STATS.length}개 부문 ${ITEMS.length}개 항목 · 합계 ${TOTAL_RAW.toLocaleString('ko-KR')}점`;
  meta.title = `같은 성격의 경력은 배타 그룹으로 묶여 최고 배점 1개만 반영됩니다. 그렇게 계산한 최고점은 ${MAX_APPLIED.toLocaleString('ko-KR')}점입니다.`;
  document.getElementById('career-hint').textContent =
    `해당하는 항목을 눌러 주세요. 같은 그룹(회색 칩)은 배점이 가장 높은 1개만 점수에 반영되고, 나머지는 체크를 유지한 채 점수에서 제외됩니다. 배타 그룹을 모두 적용한 최고점은 ${MAX_APPLIED.toLocaleString('ko-KR')}점입니다.`;
  document.querySelectorAll('.group-chip').forEach((chip) => {
    chip.title = `${GROUP_LABEL.get(chip.dataset.group)} — 배점이 가장 높은 1개만 점수에 반영됩니다`;
  });
}

/* ---------- 3 에디션 · 4 난이도 카드 ---------- */
function buildOptionCards(containerId, items, key, nameOf, metaOf, subOf, optionKey) {
  const row = document.getElementById(containerId);
  row.replaceChildren(...items.map((item) => {
    const button = el('button', 'opt-card');
    button.type = 'button';
    button.dataset[key] = item.id;
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', `${nameOf(item)} — ${subOf(item)}`);
    button.append(el('span', 'opt-name', nameOf(item)), el('span', 'opt-meta', metaOf(item)), el('span', 'opt-sub', subOf(item)));
    button.addEventListener('click', () => {
      state.options = { ...state.options, [optionKey]: item.id };
      clearNotice();
      update();
    });
    return button;
  }));
}

const factorText = (factor) => (factor === null ? '가감 없음' : `×${factor.toFixed(2)}`);

/* ---------- 결과 ---------- */
function paintResult(result) {
  const { size } = result;
  document.getElementById('result-panel').classList.remove('is-invalid');
  document.getElementById('result-price').textContent = nf(result.priceDisplay);
  document.querySelector('.result-price .won').textContent = '원';
  document.getElementById('result-sub').textContent =
    `${size.width}×${size.height} inch · ${size.areaIn2.toLocaleString('ko-KR')} in² (${areaCm2Text(size)} cm²) · 경력 ${result.appliedScore}점 반영`
    + (result.excluded.length ? ` · 선택 ${result.rawScore}점 중 ${result.rawScore - result.appliedScore}점 제외` : '');

  document.getElementById('sum-score').textContent = `${result.appliedScore.toLocaleString('ko-KR')}점`;
  document.getElementById('sum-size').textContent = `${size.width} × ${size.height} inch (${size.areaIn2.toLocaleString('ko-KR')} in²)`;
  document.getElementById('sum-edition').textContent = result.edition.applied
    ? `${result.edition.label} (×${result.edition.factor.toFixed(2)})`
    : `${result.edition.label} (가감 없음)`;
  document.getElementById('sum-difficulty').textContent = result.difficulty.applied
    ? `${result.difficulty.label.split(' (')[0]} (×${(1 + result.difficulty.rate).toFixed(2)})`
    : result.difficulty.label;
  document.getElementById('sum-cpi').textContent = result.options.cpiRate
    ? `+${(result.options.cpiRate * 100).toFixed(1)}%`
    : '없음';

  document.getElementById('breakdown-list').replaceChildren(...result.steps.map((step) => {
    const li = el('li');
    li.append(el('span', 'step-label', step.id === 'base' ? '기준가' : step.label), el('span', 'step-value', won(step.value)));
    return li;
  }));
  const notes = [];
  if (result.excluded.length) {
    notes.push(`배타 그룹 중복 ${result.excluded.length}건 제외(${result.excluded.map((item) => item.label).join(', ')})`);
  }
  if (!result.edition.applied) notes.push('에디션 가감 미적용(수량 미확정)');
  notes.push('1원 미만 절사');
  document.getElementById('breakdown-note').textContent = notes.join(' · ');

  document.querySelectorAll('[data-edition]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.edition === result.edition.id));
  });
  document.getElementById('edition-note').textContent = result.edition.applied
    ? `×${result.edition.factor.toFixed(2)}`
    : '가감 없음';
  document.querySelectorAll('[data-difficulty]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.difficulty === result.difficulty.id));
  });
  document.getElementById('diff-hint').textContent = DIFFICULTIES
    .find((level) => level.id === result.difficulty.id).memo;
}

/* 계산이 실패하면 이전 금액을 지우고 계산 불가 상태를 보여준다(FIX-05). */
function paintInvalid(error) {
  const detail = error.detail || error.code;
  document.getElementById('result-panel').classList.add('is-invalid');
  document.getElementById('result-price').textContent = '계산 불가';
  document.querySelector('.result-price .won').textContent = '';
  document.getElementById('result-sub').textContent = `계산 불가 — ${detail}`;
  document.getElementById('breakdown-list').replaceChildren();
  document.getElementById('breakdown-note').textContent = '오류로 이전 계산 결과를 지웠습니다. 입력을 바로잡으면 다시 계산됩니다.';
  document.getElementById('edition-note').textContent = '—';
  document.getElementById('diff-hint').textContent = '난이도 값을 확인해 주세요';
  for (const id of ['sum-score', 'sum-size', 'sum-edition', 'sum-difficulty', 'sum-cpi']) {
    document.getElementById(id).textContent = '—';
  }
  for (const card of sizeCards) {
    const size = SIZE_BY_ID.get(card.dataset.size);
    const active = card.dataset.size === state.sizeId;
    card.setAttribute('aria-pressed', String(active));
    card.querySelector('.size-price').textContent = '계산 불가';
    card.setAttribute('aria-label', `${size.width}×${size.height} 인치, 면적 ${size.areaIn2.toLocaleString('ko-KR')} in² — 계산 불가${active ? ', 선택됨' : ''}`);
  }
  document.getElementById('size-area-in').textContent = '—';
  document.getElementById('size-area-cm').textContent = '';
  paintHints();
  paintCareers(null);
  notice(`계산할 수 없습니다: ${detail}`);
}

/* 적용 중인 기준 한 가지 값만 보여준다(버전 전환·비교는 화면에서 걷어냈다). */
function paintPolicy() {
  document.getElementById('policy-list').replaceChildren(...POLICY_ITEMS.map((policy) => {
    const li = el('li');
    li.append(el('span', 'policy-name', `${policy.id}. ${policy.name}`), el('span', 'policy-value', policy.v2));
    return li;
  }));
}

/* ---------- 이벤트 ---------- */
const sizeCards = buildSizes();
paintPolicy();
buildCareers();
buildOptionCards('edition-row', EDITIONS, 'edition',
  (edition) => edition.label,
  (edition) => factorText(edition.factor),
  (edition) => EDITION_NOTE[edition.id] || '',
  'editionId');
buildOptionCards('difficulty-row', DIFFICULTIES, 'difficulty',
  (level) => level.label.split(' (')[0],
  (level) => `×${(1 + level.rate).toFixed(2)}`,
  (level) => level.memo,
  'difficultyId');

document.getElementById('reset-btn').addEventListener('click', () => {
  state.selected.clear();
  state.sizeId = DEFAULT_SIZE;
  state.options = v2Preset();
  buildCareers();
  clearNotice();
  update();
});
document.getElementById('print-btn').addEventListener('click', () => window.print());
function update() {
  const { result, priceById, error } = computeAll();
  if (error) {
    paintInvalid(error);
    return;
  }
  paintResult(result);
  paintSizes(sizeCards, priceById);
  paintCareers(result);
  paintHints();
}

update();

// 좁은 화면에서는 계산 근거를 접어 두고, 넓은 화면에서는 펼쳐 둔다.
document.getElementById('breakdown').open = window.matchMedia('(min-width: 900px)').matches;
