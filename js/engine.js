// BIZ-003 계산 엔진 — 순수 함수. DOM 을 모른다.
// 원안(A0) 산식:  (200000 + 1000 × S) × 가로 × 세로 ÷ 480
// 권고안(v2) 산식: (200000 + (100 + S') × 1000) × 면적비 × (1+CPI) × 에디션 × (1+난이도)
//   S 는 선택 경력 배점 합, S' 는 배타 그룹 적용 후 배점 합. 제작 실비는 어디에도 더하지 않는다.

import { ITEMS, SIZES, EDITIONS, DIFFICULTIES, GROUPS, DEFAULT_SIZE } from './data.js';

export const BASE_VALUE = 200000;
export const POINT_WEIGHT = 1000;
export const DISPLAY_BASE_POINTS = 100;
export const REFERENCE_AREA = 480; // 20×24 inch
export const REFERENCE_SIZE = '20x24';

const ITEM_MAP = new Map(ITEMS.map((item) => [item.id, item]));
const SIZE_MAP = new Map(SIZES.map((size) => [size.id, size]));
const GROUP_MAP = new Map(GROUPS.map((group) => [group.id, group]));
const EDITION_MAP = new Map(EDITIONS.map((edition) => [edition.id, edition]));
const DIFFICULTY_MAP = new Map(DIFFICULTIES.map((level) => [level.id, level]));

const INPUT_KEYS = ['selected', 'sizeId', 'options'];
const OPTION_KEYS = ['basePoints', 'exclusiveGroups', 'cpiRate', 'editionId', 'difficultyId'];

export class PricingError extends Error {
  constructor(code, detail) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'PricingError';
    this.code = code;
    this.detail = detail || '';
  }
}

export function legacyPreset() {
  return { basePoints: 0, exclusiveGroups: false, cpiRate: 0, editionId: 'limited2', difficultyId: 'none' };
}

export function v2Preset() {
  return { basePoints: DISPLAY_BASE_POINTS, exclusiveGroups: true, cpiRate: 0.175, editionId: 'limited2', difficultyId: 'none' };
}

function fail(code, detail) {
  throw new PricingError(code, detail);
}

function assertPlainObject(value, code, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(code, `${name} 는 객체여야 합니다`);
}

/** 경계 검증: 알 수 없는 필드는 조용히 무시하지 않고 거부한다(제작 실비 입력 차단 포함).
 *  options 를 생략하면 중립값(원안 프리셋)을 쓴다 — 미승인 계수를 자동 적용하지 않기 위해서다. */
export function normalizeInput(input, fallbackOptions = legacyPreset()) {
  assertPlainObject(input, 'INVALID_INPUT', '입력');
  for (const key of Object.keys(input)) {
    if (!INPUT_KEYS.includes(key)) fail('UNSUPPORTED_FIELD', `허용되지 않은 필드: ${key}`);
  }
  const selected = input.selected === undefined ? [] : input.selected;
  if (!Array.isArray(selected)) fail('INVALID_SELECTION', 'selected 는 배열이어야 합니다');
  for (const id of selected) {
    if (typeof id !== 'string' || !ITEM_MAP.has(id)) fail('INVALID_SELECTION', `알 수 없는 경력 항목: ${String(id)}`);
  }
  if (new Set(selected).size !== selected.length) fail('INVALID_SELECTION', '같은 항목을 두 번 선택했습니다');

  const sizeId = input.sizeId === undefined ? DEFAULT_SIZE : input.sizeId;
  if (typeof sizeId !== 'string' || !SIZE_MAP.has(sizeId)) fail('INVALID_SIZE', `규격 17종에 없는 값: ${String(sizeId)}`);

  const rawOptions = input.options === undefined ? fallbackOptions : input.options;
  const options = normalizeOptions(rawOptions);
  return { selected: [...selected], size: SIZE_MAP.get(sizeId), options };
}

export function normalizeOptions(raw) {
  assertPlainObject(raw, 'INVALID_OPTION', 'options');
  for (const key of Object.keys(raw)) {
    if (!OPTION_KEYS.includes(key)) fail('UNSUPPORTED_FIELD', `허용되지 않은 옵션: ${key}`);
  }
  const basePoints = raw.basePoints === undefined ? 0 : raw.basePoints;
  if (basePoints !== 0 && basePoints !== DISPLAY_BASE_POINTS) fail('INVALID_OPTION', 'basePoints 는 0 또는 100');
  const exclusiveGroups = raw.exclusiveGroups === undefined ? false : raw.exclusiveGroups;
  if (typeof exclusiveGroups !== 'boolean') fail('INVALID_OPTION', 'exclusiveGroups 는 boolean');
  const cpiRate = raw.cpiRate === undefined ? 0 : raw.cpiRate;
  if (typeof cpiRate !== 'number' || !Number.isFinite(cpiRate) || cpiRate < 0 || cpiRate > 0.5) {
    fail('INVALID_OPTION', 'cpiRate 는 0~0.5 사이 수');
  }
  const editionId = raw.editionId === undefined ? 'limited2' : raw.editionId;
  if (!EDITION_MAP.has(editionId)) fail('INVALID_EDITION', `알 수 없는 에디션: ${String(editionId)}`);
  const difficultyId = raw.difficultyId === undefined ? 'none' : raw.difficultyId;
  if (!DIFFICULTY_MAP.has(difficultyId)) fail('INVALID_DIFFICULTY', `알 수 없는 난이도: ${String(difficultyId)}`);
  return { basePoints, exclusiveGroups, cpiRate, editionId, difficultyId };
}

/** 배타 그룹은 그룹마다 배점이 가장 높은 1개만 인정하고, 나머지는 제외 목록으로 돌려준다. */
export function computeScore(selected, exclusiveGroups) {
  const chosen = selected.map((id) => ITEM_MAP.get(id));
  if (!exclusiveGroups) {
    return {
      rawScore: chosen.reduce((sum, item) => sum + item.points, 0),
      applied: chosen,
      excluded: [],
    };
  }
  const best = new Map();
  const excluded = [];
  for (const item of chosen) {
    if (!item.group) continue;
    const current = best.get(item.group);
    if (!current) {
      best.set(item.group, item);
    } else if (item.points > current.points) {
      excluded.push(current);
      best.set(item.group, item);
    } else {
      excluded.push(item);
    }
  }
  const groupWinners = new Set(best.values());
  const applied = chosen.filter((item) => !excluded.includes(item) && (item.group ? groupWinners.has(item) : true));
  return {
    rawScore: chosen.reduce((sum, item) => sum + item.points, 0),
    applied,
    excluded: excluded.map((item) => ({
      id: item.id,
      label: item.label,
      points: item.points,
      group: item.group,
      groupLabel: GROUP_MAP.get(item.group).label,
    })),
  };
}

/** 20×24 기준값. 원안과 같은 연산 순서를 써서 오차 0 을 보장한다. */
export function referenceValue(basePoints, score) {
  return BASE_VALUE + (basePoints + score) * POINT_WEIGHT;
}

/** 면적 환산. 원안 수식 (값 × 가로 × 세로) ÷ 480 과 같은 곱셈 순서를 유지한다. */
export function scaleByArea(value, width, height) {
  return (value * width * height) / REFERENCE_AREA;
}

export function legacyPrice(selected, width, height) {
  const raw = selected.reduce((sum, id) => sum + (ITEM_MAP.get(id) || { points: 0 }).points, 0);
  return scaleByArea(referenceValue(0, raw), width, height);
}

export function calculate(input, fallbackOptions) {
  const { selected, size, options } = normalizeInput(input, fallbackOptions);
  const score = computeScore(selected, options.exclusiveGroups);
  const appliedScore = score.applied.reduce((sum, item) => sum + item.points, 0);
  const baseUnit = referenceValue(options.basePoints, appliedScore);
  const areaValue = scaleByArea(baseUnit, size.width, size.height);

  const edition = EDITION_MAP.get(options.editionId);
  const editionFactor = edition.factor === null ? 1 : edition.factor;
  const difficulty = DIFFICULTY_MAP.get(options.difficultyId);
  const difficultyRate = difficulty.rate;
  const cpiRate = options.cpiRate;

  const price = areaValue * (1 + cpiRate) * editionFactor * (1 + difficultyRate);
  const legacy = scaleByArea(referenceValue(0, score.rawScore), size.width, size.height);
  // 화면은 원 단위 미만을 절사해 표시한다. 차이율도 같은 표시가 기준으로 계산해
  // 화면에 보이는 두 숫자와 차이율이 어긋나지 않게 한다(FIX-03).
  // 절사 전 원시값(price·legacyPrice·deltaPct)은 원안 회귀시험·내부 검증용으로 그대로 보존한다.
  const priceDisplay = Math.trunc(price);
  const legacyPriceDisplay = Math.trunc(legacy);
  const deltaPctDisplay = legacyPriceDisplay === 0 ? 0 : (priceDisplay / legacyPriceDisplay - 1) * 100;

  return {
    selected,
    rawScore: score.rawScore,
    appliedScore,
    appliedCount: score.applied.length,
    excluded: score.excluded,
    size: { ...size, areaCm2: (size.width * 2.54) * (size.height * 2.54) },
    options: { ...options },
    edition: { id: edition.id, label: edition.label, factor: editionFactor, applied: edition.factor !== null },
    difficulty: { id: difficulty.id, label: difficulty.label, rate: difficultyRate, applied: difficultyRate !== 0 },
    baseUnit,
    areaValue,
    price,
    priceDisplay,
    productionCostIncluded: false,
    legacyPrice: legacy,
    legacyPriceDisplay,
    deltaPct: legacy === 0 ? 0 : (price / legacy - 1) * 100,
    deltaPctDisplay,
    displayRounding: '원 단위 미만 절사 · 차이율은 표시가 기준',
    steps: [
      { id: 'base', label: `기준가 ${BASE_VALUE.toLocaleString('ko-KR')}원`, value: BASE_VALUE },
      { id: 'score', label: `경력 배점 ${options.basePoints + appliedScore}점 × 1,000원`, value: baseUnit },
      { id: 'area', label: `면적 환산 ${size.width}×${size.height}in (${size.areaIn2}/480)`, value: areaValue },
      { id: 'cpi', label: cpiRate ? `물가 보정 +${(cpiRate * 100).toFixed(1)}%` : '물가 보정 없음', value: areaValue * (1 + cpiRate) },
      { id: 'edition', label: `에디션 ${edition.short || edition.label} ×${editionFactor}`, value: areaValue * (1 + cpiRate) * editionFactor },
      { id: 'difficulty', label: difficultyRate ? `난이도 ${(difficultyRate * 100).toFixed(0)}%` : '난이도 가감 없음', value: price },
    ],
  };
}

export function priceForSize(state, sizeId) {
  return calculate({ selected: state.selected, sizeId, options: state.options }).price;
}

/** 17규격 일괄 계산. 하나라도 실패하면 PricingError 를 그대로 던져
 *  화면이 이전 결과를 남기지 않고 계산 불가 상태로 넘어가게 한다(FIX-05). */
export function calculateTable(input, fallbackOptions) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    fail('INVALID_INPUT', '입력 는 객체여야 합니다');
  }
  return SIZES.map((size) => calculate({ ...input, sizeId: size.id }, fallbackOptions));
}

export function sumMaxScore(ids) {
  return ids.reduce((sum, id) => sum + (ITEM_MAP.get(id) ? ITEM_MAP.get(id).points : 0), 0);
}

export { ITEM_MAP, SIZE_MAP, EDITION_MAP, DIFFICULTY_MAP };
