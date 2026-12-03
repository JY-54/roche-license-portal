// 폼·제품·SMP 여부에 따른 표준 프로세스 단계 반환
export function getProcessStages(
  sourceType?: string,
  productName?: string,
  smpRequired?: string
): string[] {
  // 5. 기타문의 폼
  if (sourceType === 'etc_reapply') {
    return ['이슈접수', '해결'];
  }

  // 4. Cache 라이센스 파일 요청 폼
  if (sourceType === 'cache_file_request') {
    return ['접수완료', '글로벌팀 메일문의중', '라이센스 수령완료'];
  }

  // 2. 변경 폼
  if (sourceType === 'change_request') {
    if (smpRequired === 'No') {
      return ['신청접수', '글로벌팀 메일문의중', '변경완료'];
    }
    if (productName === 'nDP') {
      return ['신청접수', 'SMP 변경중', '글로벌팀 티켓문의중', '라이센스 수령완료'];
    }
    return ['신청접수', 'SMP 변경중', '라이센스 생성중(글로벌팀)', '라이센스 수령완료'];
  }

  // 3. Cache -> IRIS 업그레이드 폼
  if (sourceType === 'iris_upgrade') {
    return ['신청접수', '글로벌팀 티켓문의중', '라이센스 수령완료'];
  }

  // 1. 신규 신청 폼
  if (productName === 'nDP') {
    return ['신청접수', 'SMP 생성중', '글로벌팀 티켓문의중', '라이센스 수령완료'];
  }
  if (productName && ['nQP', 'nM', 'nA'].includes(productName)) {
    return ['신청접수', 'SMP 생성중', '라이센스 생성중(글로벌팀)', 'REXIS 반영완료'];
  }
  return ['신청접수', 'SMP 생성중', '라이센스 생성중(글로벌팀)', '라이센스 수령완료'];
}

// 단계별 기본 영업일(숫자) 반환
export function getDefaultStageBusinessDays(stageName: string, sourceType?: string): number {
  if (sourceType === 'etc_reapply' || stageName === '이슈접수' || stageName === '해결') return 0;
  if (stageName.includes('완료') && stageName !== '접수완료') return 0;
  if (stageName === '신청접수' || stageName === '접수완료') return 1;
  if (stageName.includes('SMP')) return 3;
  if (sourceType === 'cache_file_request' && stageName === '글로벌팀 메일문의중') return 4;
  if (stageName.includes('글로벌')) return 7;
  return 0;
}

// 문자열("3일", "3영업일", "7")에서 영업일 숫자 추출
export function extractBusinessDaysNumber(
  durationText?: string,
  fallbackStage?: string,
  sourceType?: string
): number {
  if (sourceType === 'etc_reapply') return 0;
  if (durationText !== undefined && durationText !== null) {
    const trimmed = String(durationText).trim();
    if (trimmed === '') return 0;
    const match = trimmed.match(/(\d+)/);
    if (match) return parseInt(match[1], 10);
  }
  return fallbackStage ? getDefaultStageBusinessDays(fallbackStage, sourceType) : 0;
}

// 현황판 표시용 문구 포맷 ("1영업일 예상", "4영업일 예상")
export function formatExpectedBusinessDaysLabel(
  durationText?: string,
  stageName?: string,
  sourceType?: string
): string {
  if (sourceType === 'etc_reapply' || stageName === '이슈접수' || stageName === '해결') return '';
  if (stageName && stageName.includes('완료') && stageName !== '접수완료') return '';
  if (durationText !== undefined && durationText !== null) {
    const trimmed = String(durationText).trim();
    if (!trimmed) return '';
    if (trimmed.includes('영업일') && trimmed.includes('예상')) return trimmed;
    const match = trimmed.match(/^(\d+)\s*일?$/);
    if (match) return `${match[1]}영업일 예상`;
    return `${trimmed} 예상`;
  }
  const defaultDays = stageName ? getDefaultStageBusinessDays(stageName, sourceType) : 0;
  return defaultDays > 0 ? `${defaultDays}영업일 예상` : '';
}

export function parseStageDurations(raw?: string): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

// 기준일(YYYY-MM-DD 또는 오늘)로부터 N 영업일(토/일 제외) 뒤의 날짜를 YYYY-MM-DD로 반환
export function addBusinessDays(baseDateStr: string | undefined, businessDays: number): string {
  let base = new Date();
  if (baseDateStr) {
    const clean = String(baseDateStr).trim().slice(0, 10);
    const parts = clean.split('-').map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      base = new Date(parts[0], parts[1] - 1, parts[2]);
    }
  }

  let remaining = Math.max(0, Math.round(businessDays));
  const current = new Date(base.getFullYear(), base.getMonth(), base.getDate());

  while (remaining > 0) {
    current.setDate(current.getDate() + 1);
    const dayOfWeek = current.getDay(); // 0: 일요일, 6: 토요일
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      remaining -= 1;
    }
  }

  const yyyy = current.getFullYear();
  const mm = String(current.getMonth() + 1).padStart(2, '0');
  const dd = String(current.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// 폼·제품·커스텀 소요기간을 모두 합산해 최종 예상 수령일(YYYY-MM-DD)과 총 영업일을 계산
export function calculateExpectedReceiptInfo(params: {
  sourceType?: string;
  productName?: string;
  smpRequired?: string;
  baseDate?: string;
  stageDurationsJson?: string;
}): { totalBusinessDays: number; expectedDate: string } {
  // 기타문의는 예상 영업일을 계산하지 않음
  if (params.sourceType === 'etc_reapply') {
    return { totalBusinessDays: 0, expectedDate: '' };
  }

  const stages = getProcessStages(params.sourceType, params.productName, params.smpRequired);
  const customMap = parseStageDurations(params.stageDurationsJson);

  let totalDays = 0;
  for (const st of stages) {
    if (st.includes('완료') && st !== '접수완료') continue;
    if (customMap[st] !== undefined) {
      totalDays += extractBusinessDaysNumber(customMap[st], st, params.sourceType);
    } else {
      totalDays += getDefaultStageBusinessDays(st, params.sourceType);
    }
  }

  return {
    totalBusinessDays: totalDays,
    expectedDate: addBusinessDays(params.baseDate, totalDays),
  };
}