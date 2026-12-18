// 화면 렌더링 — DOM 조립만 담당한다. 상태·계산은 app.js·engine.js 가 맡는다.
import {
  ITEMS, CATEGORIES, GROUPS, SIZES, EDITIONS, DIFFICULTIES, POLICY_ITEMS, DEFAULT_SIZE,
  DIFFICULTY_SCALE_ORDER, DIFFICULTY_DEFAULT,
} from './data.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ROMAN = ['I', 'II', 'III'];
const CATEGORY_ICON = { act: 'i-camera', exp: 'i-trophy', edu: 'i-cap' };
const GROUP_LABEL = new Map(GROUPS.map((group) => [group.id, group.label]));
const GROUP_SHORT = new Map(GROUPS.map((group) => [group.id, group.short]));
const SIZE_BY_ID = new Map(SIZES.map((size) => [size.id, size]));

// 에디션 안내문은 화면용 문구다.
const EDITION_NOTE = {
  unique: '1점만 판매 · +30%', limited2: '기준 (가감 없음)', limited5: '5~9점 · −10%',
  limited10: '10점 이상 · −20%', open: '수량 미정', unknown: '미확정',
};

export const nf = (value) => Math.trunc(value).toLocaleString('ko-KR');
export const won = (value) => `${nf(value)}원`;
const cm = (inch) => (Math.round(inch * 2.54 * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const areaCm2 = (size) => Math.round(size.width * 2.54 * size.height * 2.54 * 10) / 10;
export const areaCm2Text = (size) => areaCm2(size).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function icon(id, className = 'ico') {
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

/* ---------- 2 규격: 드롭다운 + 17종 카드 + 비규격 안내 카드 ---------- */
/* 규격표 맨 앞의 '비규격' 카드는 가격 계산 대상이 아니라 안내용이다.
   버튼이 아니라 정적 카드(role=note)라 클릭·포커스로 계산이 흔들리지 않는다. */
function nonStandardCard() {
  const card = el('div', 'size-card size-card-etc');
  card.setAttribute('role', 'note');
  card.append(
    el('span', 'size-in', '비규격'),
    el('span', 'size-cm', '액자 실제금액 +@'),
    el('span', 'size-area-lbl', 'NFC 토큰 발행 +@'),
    el('span', 'size-price', '별도 실비'),
  );
  return card;
}

export function buildSizes({ getSizeId, onSelect }) {
  const select = document.getElementById('size-select');
  select.replaceChildren(...SIZES.map((size) => {
    const option = el('option', null, `${size.width} × ${size.height} inch · ${cm(size.width)} × ${cm(size.height)} cm`);
    option.value = size.id;
    return option;
  }));
  select.value = getSizeId();
  select.addEventListener('change', () => onSelect(select.value));

  const cards = SIZES.map((size) => {
    const button = el('button', 'size-card');
    button.type = 'button';
    button.dataset.size = size.id;
    button.setAttribute('aria-pressed', 'false');
    // 가격 줄은 모든 규격 카드에 표시한다. 선택 카드가 아니면 '비교 가격' 라벨을 함께 붙인다.
    const priceLine = el('span', 'size-price-line');
    priceLine.append(el('span', 'size-price-tag', '비교 가격'), el('span', 'size-price'));
    button.append(
      el('span', 'size-in', `${size.width}×${size.height}`),
      el('span', 'size-cm', `${cm(size.width)}×${cm(size.height)}cm`),
      el('span', 'size-area-lbl', `${size.areaIn2.toLocaleString('ko-KR')} in²`),
      priceLine,
    );
    button.addEventListener('click', () => onSelect(size.id));
    return button;
  });
  document.getElementById('size-table-body').replaceChildren(nonStandardCard(), ...cards);
  return cards;
}

/* 각 카드·버튼은 자기 규격의 면적을 안내한다(FIX-02). */
function sizeLabel(size, price, active) {
  const amount = price === undefined ? '계산 불가' : won(price);
  return `${size.width}×${size.height} 인치, ${cm(size.width)}×${cm(size.height)} cm, `
    + `면적 ${size.areaIn2.toLocaleString('ko-KR')} in² 기준 참고가 ${amount}${active ? ', 선택됨' : ''}`;
}

function paintSizeArea(sizeId) {
  const size = SIZE_BY_ID.get(sizeId) || SIZE_BY_ID.get(DEFAULT_SIZE);
  const select = document.getElementById('size-select');
  if (select.value !== size.id) select.value = size.id;
  document.getElementById('size-area-in').textContent = `${size.areaIn2.toLocaleString('ko-KR')} in²`;
  document.getElementById('size-area-cm').textContent = `${areaCm2Text(size)} cm²`;
  return size;
}

export function paintSizes(cards, sizeId, priceById) {
  for (const card of cards) {
    const size = SIZE_BY_ID.get(card.dataset.size);
    const active = card.dataset.size === sizeId;
    const price = priceById.get(card.dataset.size);
    card.setAttribute('aria-pressed', String(active));
    card.querySelector('.size-price').textContent = price === undefined ? '계산 불가' : won(price);
    card.setAttribute('aria-label', sizeLabel(size, price, active));
  }
  paintSizeArea(sizeId);
}

/* 계산 실패 시 17종 카드와 면적 표시를 무효화한다(FIX-05). */
export function paintSizesInvalid(cards, sizeId) {
  for (const card of cards) {
    const size = SIZE_BY_ID.get(card.dataset.size);
    const active = card.dataset.size === sizeId;
    card.setAttribute('aria-pressed', String(active));
    card.querySelector('.size-price').textContent = '계산 불가';
    card.setAttribute('aria-label', `${size.width}×${size.height} 인치, 면적 ${size.areaIn2.toLocaleString('ko-KR')} in² — 계산 불가${active ? ', 선택됨' : ''}`);
  }
  document.getElementById('size-area-in').textContent = '—';
  document.getElementById('size-area-cm').textContent = '';
}

/* ---------- 1 경력: 3개 부문 항상 펼침 ---------- */
function careerRow(item, checked, onToggle) {
  const row = el('label', 'career-item');
  const box = el('input');
  box.type = 'checkbox';
  box.value = item.id;
  box.id = `item-${item.id}`;
  box.checked = checked;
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

/* 세 부문은 접히지 않는다 — 40개 항목이 처음부터 모두 보이도록 아코디언 토글을 두지 않는다. */
export function buildCareers({ isSelected, onToggle }) {
  const blocks = CATEGORY_STATS.map((category, index) => {
    const block = el('section', 'career-block');
    const title = el('div', 'cat-head');
    title.id = `cat-head-${category.id}`;
    title.append(
      icon(CATEGORY_ICON[category.id] || 'i-camera'),
      el('span', 'cat-title', `${ROMAN[index]}. ${category.label}`),
      el('span', 'cat-pick'),
      el('span', 'cat-range', `${category.count}개 · 0~${category.raw.toLocaleString('ko-KR')}점`),
    );
    title.querySelector('.cat-pick').id = `cat-pick-${category.id}`;

    const list = el('div', 'career-list');
    list.id = `cat-panel-${category.id}`;
    list.setAttribute('role', 'group');
    list.setAttribute('aria-labelledby', title.id);
    list.append(...ITEMS.filter((item) => item.category === category.id)
      .map((item) => careerRow(item, isSelected(item.id), onToggle)));

    const head = el('h3', 'career-block-h');
    head.append(title);
    block.append(head, list);
    return block;
  });
  document.getElementById('career-root').replaceChildren(...blocks);
}

export function paintCareers(selected, result) {
  const excludedIds = new Set(result ? result.excluded.map((entry) => entry.id) : []);
  for (const item of ITEMS) {
    const row = document.querySelector(`.career-item[data-id="${item.id}"]`);
    if (!row) continue;
    const excluded = excludedIds.has(item.id);
    row.classList.toggle('is-excluded', excluded);
    row.classList.toggle('is-on', selected.has(item.id));
    row.title = excluded ? '같은 그룹에 더 높은 배점이 있어 점수에서 제외되었습니다(체크는 유지)' : '';
  }
  document.getElementById('career-count').textContent = `${selected.size} / ${ITEMS.length}개`;
  for (const category of CATEGORY_STATS) {
    const picked = ITEMS.filter((item) => item.category === category.id && selected.has(item.id)).length;
    const chip = document.getElementById(`cat-pick-${category.id}`);
    if (!chip) continue;
    chip.textContent = picked ? `${picked}개 선택` : '';
    chip.classList.toggle('is-on', picked > 0);
  }
}

/* 설정 상태만으로 정해지는 표시(경력 안내·그룹 칩). 계산이 실패해도 갱신한다. */
export function paintHints() {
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
export function buildOptionCards(containerId, items, key, nameOf, metaOf, subOf, optionKey, onSelect) {
  const row = document.getElementById(containerId);
  row.replaceChildren(...items.map((item) => {
    const button = el('button', 'opt-card');
    button.type = 'button';
    button.dataset[key] = item.id;
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', `${nameOf(item)} — ${subOf(item)}`);
    button.append(el('span', 'opt-name', nameOf(item)), el('span', 'opt-meta', metaOf(item)), el('span', 'opt-sub', subOf(item)));
    button.addEventListener('click', () => onSelect(optionKey, item.id));
    return button;
  }));
}

export const factorText = (factor) => (factor === null ? '×1.00 (가감 없음)' : `×${factor.toFixed(2)}`);

/* 난이도는 '미평가'(기본 상태)를 배율 흐름 밖의 칩으로 두고,
   좌측 마이너스 ×0.90 → 가운데 ×1.00 → 우측 플러스 ×1.10·×1.20 순서로 배치한다. */
export function buildDifficulty({ getDifficultyId, onSelect }) {
  const fallback = DIFFICULTIES.find((level) => level.id === DIFFICULTY_DEFAULT);
  const chip = el('button', 'diff-chip');
  chip.type = 'button';
  chip.dataset.difficulty = fallback.id;
  chip.setAttribute('aria-pressed', String(getDifficultyId() === fallback.id));
  chip.setAttribute('aria-label', `${fallback.label} — ${fallback.memo}`);
  chip.append(el('span', 'diff-chip-label', '미평가'), el('span', 'diff-chip-note', '기본값 · 가감 없음'));
  chip.addEventListener('click', () => onSelect('difficultyId', fallback.id));
  document.getElementById('difficulty-default').replaceChildren(chip);

  const row = document.getElementById('difficulty-row');
  row.replaceChildren(...DIFFICULTY_SCALE_ORDER.map((id) => {
    const level = DIFFICULTIES.find((item) => item.id === id);
    const sign = level.rate < 0 ? '−' : (level.rate > 0 ? '+' : '±');
    const button = el('button', 'opt-card');
    button.type = 'button';
    button.dataset.difficulty = level.id;
    button.dataset.dir = level.rate < 0 ? 'down' : (level.rate > 0 ? 'up' : 'base');
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', `${level.label} — ${level.memo}`);
    button.append(
      el('span', 'opt-name', `${sign} ${level.label.split(' (')[0]}`),
      el('span', 'opt-meta', `×${(1 + level.rate).toFixed(2)}`),
    );
    button.addEventListener('click', () => onSelect('difficultyId', level.id));
    return button;
  }));
}

/* 적용 중인 기준 한 가지 값만 보여준다(버전 전환·비교는 화면에서 걷어냈다). */
export function paintPolicy() {
  document.getElementById('policy-list').replaceChildren(...POLICY_ITEMS.map((policy) => {
    const li = el('li');
    li.append(el('span', 'policy-name', `${policy.id}. ${policy.name}`), el('span', 'policy-value', policy.value));
    return li;
  }));
}

export { SIZE_BY_ID, EDITION_NOTE };
