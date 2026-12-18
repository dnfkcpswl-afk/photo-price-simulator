// 화면 조립 — 상태·계산 호출·결과 표시. 렌더링 보조는 render.js 에 있다.
import { ITEMS, GROUPS, EDITIONS, DIFFICULTIES, DEFAULT_SIZE } from './data.js';
import { calculate, calculateTable, computeScore, v2Preset, PricingError } from './engine.js';
import {
  el, nf, won, areaCm2Text, buildSizes, paintSizes, paintSizesInvalid, buildCareers, paintCareers,
  paintHints, buildOptionCards, factorText, buildDifficulty, paintPolicy, EDITION_NOTE,
} from './render.js';

const GROUP_LABEL = new Map(GROUPS.map((group) => [group.id, group.label]));

/* 화면은 하나의 현재 기준으로만 가동한다. 원안(2021) 호환 계산은 엔진(engine.js)에 남아
   회귀 시험을 지탱하고, 화면에는 노출하지 않는다. */
const state = { selected: new Set(), sizeId: DEFAULT_SIZE, options: v2Preset() };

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

function selectSize(sizeId) {
  state.sizeId = sizeId;
  clearNotice();
  update();
}

/* ---------- 1 경력 토글 ---------- */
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
    : `${result.edition.label} (×1.00 · 가감 없음)`;
  document.getElementById('sum-difficulty').textContent = result.difficulty.applied
    ? `${result.difficulty.label.split(' (')[0]} (×${(1 + result.difficulty.rate).toFixed(2)})`
    : result.difficulty.label;
  document.getElementById('sum-cpi').textContent = result.options.cpiRate
    ? `+${(result.options.cpiRate * 100).toFixed(1)}%`
    : '없음';

  document.getElementById('breakdown-list').replaceChildren(...result.steps.map((step) => {
    const li = el('li');
    li.append(el('span', 'step-label', step.id === 'base' ? '기준가' : step.label),
      el('span', 'step-value', won(step.display === undefined ? step.value : step.display)));
    return li;
  }));
  const notes = [];
  if (result.excluded.length) {
    notes.push(`배타 그룹 중복 ${result.excluded.length}건 제외(${result.excluded.map((item) => item.label).join(', ')})`);
  }
  if (!result.edition.applied) notes.push('에디션 가감 미적용(수량 미확정 · ×1.00)');
  notes.push('CPI +17.5% = (120.40 ÷ 102.50 − 1 = +17.46%) 소수 첫째 자리 반올림');
  notes.push('1원 미만 절사');
  document.getElementById('breakdown-note').textContent = notes.join(' · ');

  document.querySelectorAll('[data-edition]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.edition === result.edition.id));
  });
  document.getElementById('edition-note').textContent = result.edition.applied
    ? `×${result.edition.factor.toFixed(2)}`
    : '×1.00 (가감 없음)';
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
  paintSizesInvalid(sizeCards, state.sizeId);
  paintHints();
  paintCareers(state.selected, null);
  notice(`계산할 수 없습니다: ${detail}`);
}

/* ---------- 이벤트 ---------- */
const selectOption = (optionKey, id) => {
  state.options = { ...state.options, [optionKey]: id };
  clearNotice();
  update();
};
const sizeCards = buildSizes({ getSizeId: () => state.sizeId, onSelect: selectSize });
paintPolicy();
buildCareers({ isSelected: (id) => state.selected.has(id), onToggle });
buildOptionCards('edition-row', EDITIONS, 'edition',
  (edition) => edition.label,
  (edition) => factorText(edition.factor),
  (edition) => EDITION_NOTE[edition.id] || '',
  'editionId', selectOption);
buildDifficulty({ getDifficultyId: () => state.options.difficultyId, onSelect: selectOption });

document.getElementById('reset-btn').addEventListener('click', () => {
  state.selected.clear();
  state.sizeId = DEFAULT_SIZE;
  state.options = v2Preset();
  buildCareers({ isSelected: (id) => state.selected.has(id), onToggle });
  clearNotice();
  update();
});
document.getElementById('print-btn').addEventListener('click', () => window.print());

function update() {
  const { result, priceById, error } = computeAll();
  if (error) {
    paintInvalid(error);
    syncStickyOffset();
    return;
  }
  paintResult(result);
  paintSizes(sizeCards, state.sizeId, priceById);
  paintCareers(state.selected, result);
  paintHints();
  syncStickyOffset();
}

/* 화면 위에 고정된 결과 카드 높이만큼 앵커 이동 여백을 맞춘다
   — 고정 패널이 이동한 영역의 제목을 가리지 않게 한다. */
function syncStickyOffset() {
  const sticky = document.querySelector('.col-right');
  const offset = getComputedStyle(sticky).position === 'sticky'
    ? sticky.getBoundingClientRect().height + (parseFloat(getComputedStyle(sticky).top) || 0) + 12
    : 82;
  document.documentElement.style.setProperty('--panel-scroll-offset', `${Math.round(offset)}px`);
}

update();

// 좁은 화면에서는 계산 근거를 접어 두고, 넓은 화면에서는 펼쳐 둔다.
document.getElementById('breakdown').open = window.matchMedia('(min-width: 900px)').matches;
syncStickyOffset();
window.addEventListener('resize', syncStickyOffset);
window.addEventListener('load', syncStickyOffset);

/* ---------- 앵커 탐색: 접힌 <details> 안을 가리키면 자동으로 펼친다 ---------- */
const HASH_ID = /^#[A-Za-z][\w:.-]*$/;

function revealDetails(hash) {
  if (!hash || !HASH_ID.test(hash)) return null;
  const target = document.getElementById(hash.slice(1));
  if (!target) return null;
  const details = target.closest('details');
  if (details && !details.open) details.open = true;
  return target;
}

function scrollToTarget(target) {
  if (target) window.requestAnimationFrame(() => target.scrollIntoView({ block: 'start', behavior: 'smooth' }));
}

document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener('click', () => scrollToTarget(revealDetails(link.getAttribute('href'))));
});
window.addEventListener('hashchange', () => scrollToTarget(revealDetails(window.location.hash)));
scrollToTarget(revealDetails(window.location.hash));
