// 사진작품 참고가격 시뮬레이터 — 기준 데이터
// 출처: 표준작품가격표(수정).xlsx (2021)
// 라벨은 원안 표기의 띄어쓰기·오탈자만 정리했다(의미 변경 없음).

export const CATEGORIES = [
  { id: 'act', no: '1', label: '사협에서의 활약', range: '1~15번' },
  { id: 'exp', no: '2', label: '협회 경륜', range: '16~19번' },
  { id: 'edu', no: '3', label: '사진경력과 후진양성', range: '20~40번' },
];

// 13개 배타 그룹(max_one). 여기에 없는 7개 항목(5·11·17·27·34·39·40)은 독립 항목.
export const GROUPS = [
  { id: 'executive', short: '집행부', label: '집행부(이사장·부이사장·감사·이사)' },
  { id: 'advisory', short: '자문·선관', label: '자문위원·선거관리위원' },
  { id: 'branch', short: '지회·지부', label: '지회장·지부장' },
  { id: 'fac', short: '예총', label: '예총(도연합회장·지회장)' },
  { id: 'education', short: '교육·지도', label: '교육·지도 경력' },
  { id: 'national_artist', short: '한사전', label: '한사전 초대·추천작가' },
  { id: 'regional_artist', short: '시도작가', label: '시도 초대·추천작가' },
  { id: 'jury', short: '심사', label: '심사자격(전국·지역)' },
  { id: 'tenure', short: '입회', label: '입회 연수' },
  { id: 'solo', short: '개인전', label: '개인전·회원전·포토페스티벌' },
  { id: 'group_exhibition', short: '단체전', label: '단체전' },
  { id: 'books', short: '사진집', label: '사진집 발간' },
  { id: 'academic', short: '전공', label: '사진학 전공' },
];

// [id, 라벨, 배점, 그룹, 부문]
const RAW_ITEMS = [
  ['1', '이사장 역임', 200, 'executive', 'act'],
  ['2', '부이사장·감사 역임', 120, 'executive', 'act'],
  ['3', '이사 역임', 60, 'executive', 'act'],
  ['4', '운영자문위원장 역임', 80, 'advisory', 'act'],
  ['5', '초대작가 위원장 역임', 100, null, 'act'],
  ['6', '지회장 역임', 80, 'branch', 'act'],
  ['7', '100명 이상 지부장 역임', 50, 'branch', 'act'],
  ['8', '99명 이하 지부장 역임', 30, 'branch', 'act'],
  ['9', '예총 도연합회장 역임', 40, 'fac', 'act'],
  ['10', '예총 지회장', 20, 'fac', 'act'],
  ['11', '분과위원장', 40, null, 'act'],
  ['12', '운영자문위원·선거관리위원', 30, 'advisory', 'act'],
  ['13', '촬영지도자', 40, 'education', 'act'],
  ['14', '교육전문위원 및 기타', 30, 'education', 'act'],
  ['15', '교육지도자 자격', 100, 'education', 'act'],
  ['16', '운영자문위원', 40, 'advisory', 'exp'],
  ['17', '본부자문위원', 30, null, 'exp'],
  ['18', '한사전 초대작가', 100, 'national_artist', 'exp'],
  ['19', '한사전 추천작가', 50, 'national_artist', 'exp'],
  ['20', '시도 초대작가', 50, 'regional_artist', 'edu'],
  ['21', '시도 추천작가', 30, 'regional_artist', 'edu'],
  ['22', '전국 심사자격', 100, 'jury', 'edu'],
  ['23', '지역 심사자격', 50, 'jury', 'edu'],
  ['24', '입회 30년 이상', 150, 'tenure', 'edu'],
  ['25', '입회 20년 이상', 100, 'tenure', 'edu'],
  ['26', '입회 10년 이상', 50, 'tenure', 'edu'],
  ['27', '사협 정회원', 30, null, 'edu'],
  ['28', '개인전·본부회원전·포토페스티벌 5회 이상', 100, 'solo', 'edu'],
  ['29', '개인전·본부회원전·포토페스티벌 4회 미만', 50, 'solo', 'edu'],
  ['30', '지회·지부 회원전·단체전 5회 이상', 50, 'group_exhibition', 'edu'],
  ['31', '지회·지부 회원전·단체전 4회 미만', 25, 'group_exhibition', 'edu'],
  ['32', '사진집 발간 5회 이상', 100, 'books', 'edu'],
  ['33', '사진집 발간 4회 미만', 50, 'books', 'edu'],
  ['34', '사진명인', 100, null, 'edu'],
  ['35', '사진학 전공 전임강사 이상', 100, 'academic', 'edu'],
  ['36', '사진학 전공 박사', 100, 'academic', 'edu'],
  ['37', '사진학 전공 석사 이상', 70, 'academic', 'edu'],
  ['38', '사진학 전공 학사', 40, 'academic', 'edu'],
  ['39', '사진예술아카데미 수료자', 30, null, 'edu'],
  ['40', '협회인정 국제사진전 3회 이상 수상', 30, null, 'edu'],
];

export const ITEMS = RAW_ITEMS.map(([id, label, points, group, category]) => ({
  id, label, points, group, category,
}));

// 17개 규격(인치). 면적은 원안과 같은 in² 로 계산하고 cm² 는 표시용으로 환산한다.
export const SIZES = [
  [8, 10], [11, 14], [16, 20], [16, 32], [20, 24], [20, 40], [24, 30], [24, 48],
  [30, 42], [30, 60], [40, 55], [40, 80], [50, 65], [50, 100], [60, 80], [60, 120], [80, 110],
].map(([width, height]) => ({ width, height, id: `${width}x${height}`, areaIn2: width * height }));

export const DEFAULT_SIZE = '20x24';

// 원안 K27:K31 메모의 에디션 가감. 원본 수식에는 연결돼 있지 않았다.
export const EDITIONS = [
  { id: 'unique', label: '유일본 1점', short: '유일본', factor: 1.3, memo: '단 1점 +30%' },
  { id: 'limited2', label: '한정 2~4점', short: '2~4점', factor: 1.0, memo: '기준 (가감 없음)' },
  { id: 'limited5', label: '한정 5~9점', short: '5~9점', factor: 0.9, memo: '5~9점 −10%' },
  { id: 'limited10', label: '한정 10점 이상', short: '10점+', factor: 0.8, memo: '10점 이상 −20%' },
  { id: 'open', label: '오픈 에디션', short: '오픈', factor: null, memo: '수량 미정 — 가감 미적용' },
  { id: 'unknown', label: '미상', short: '미상', factor: null, memo: '미확정 — 가감 미적용' },
];

// 난이도는 '미평가'(기본) + 4단계 배율로 보여 준다. 화면 배치 순서는
// 낮음(×0.90) → 보통(×1.00) → 높음(×1.10) → 매우 높음(×1.20) 이며,
// 미평가는 배율 흐름 밖의 기본 상태 버튼으로 따로 둔다.
export const DIFFICULTIES = [
  { id: 'none', label: '미평가 (가감 없음)', rate: 0, memo: '기본값 — 가감 없음' },
  { id: 'low', label: '낮음 (−10%)', rate: -0.1, memo: '심의 기준 배율' },
  { id: 'normal', label: '보통 (0%)', rate: 0, memo: '기준 배율 — 가감 없음' },
  { id: 'high', label: '높음 (+10%)', rate: 0.1, memo: '심의 기준 배율' },
  { id: 'veryhigh', label: '매우 높음 (+20%)', rate: 0.2, memo: '심의 기준 배율' },
];

// 화면 표시 순서(좌 − / 가운데 ×1.00 / 우 +)와 기본 상태.
export const DIFFICULTY_SCALE_ORDER = ['low', 'normal', 'high', 'veryhigh'];
export const DIFFICULTY_DEFAULT = 'none';

// 국가데이터처 CPI 2021년 102.50 → 2026년 11월 120.40
// (120.40 ÷ 102.50 − 1 = +17.46% → 소수 첫째 자리 반올림 +17.5% 적용, 수치 변경 없음)
export const CPI = {
  rate: 0.175,
  from: '2021년 102.50',
  to: '2026년 11월 120.40',
  source: '국가데이터처 소비자물가지수',
};

// 화면 '가격 산정 기준' 목록 — 적용 중인 기준을 공개용 문구로만 적는다.
export const POLICY_ITEMS = [
  { id: 1, name: '가격산정 모형', value: '경력·규격·에디션·난이도 종합 산정' },
  { id: 2, name: '기본 100점', value: '반영 (30만 원 출발)' },
  { id: 3, name: '평가 대상', value: '사진작가 전체' },
  { id: 4, name: '경력 중복', value: '13개 배타 그룹 적용' },
  { id: 5, name: '기준원가·물가', value: 'CPI +17.5% 보정 (120.40 ÷ 102.50 − 1 = +17.46% 반올림)' },
  { id: 6, name: '에디션·난이도', value: '산식에 반영 (참고값)' },
  { id: 7, name: '제도 성격·명칭', value: '자율 참고가격' },
];
