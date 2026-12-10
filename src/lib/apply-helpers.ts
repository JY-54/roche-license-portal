'use client';

import { useState, useEffect } from 'react';
import { ALLOWED_EMAIL_DOMAINS } from '@/lib/constants';
import { fetchJsonp } from '@/lib/jsonp';
import type { ReapplySourceItem } from '@/components/ReapplyModal';

/** 1. 로슈 허용 이메일 도메인 검증 */
export function validateRocheEmail(email: string): {
  isValid: boolean;
  trimmedEmail: string;
  errorMessage: string;
} {
  const trimmedEmail = email.trim().toLowerCase();
  const isValid =
    trimmedEmail.length > 0 &&
    ALLOWED_EMAIL_DOMAINS.some((domain) => trimmedEmail.endsWith(domain));

  return {
    isValid,
    trimmedEmail,
    errorMessage: isValid
      ? ''
      : '로슈 메일 주소(@roche.com / @contractors.roche.com / @external.roche.com)만 신청 가능합니다.',
  };
}

/** 2. URL에 ?reapply=1 이 있을 때 sessionStorage에서 이전 완료 건 데이터 꺼내기 */
export function consumeReapplyPrefillData(): ReapplySourceItem | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get('reapply') !== '1') return null;

  try {
    const raw = sessionStorage.getItem('reapply_prefill_data');
    if (!raw) return null;
    sessionStorage.removeItem('reapply_prefill_data');
    return JSON.parse(raw) as ReapplySourceItem;
  } catch {
    return null;
  }
}

/** 3. Apps Script로 신청 데이터(JSONP) 일괄 전송 */
export async function submitToAppsScript(
  payload: Record<string, unknown>
): Promise<{ success: boolean; error?: string; id?: string }> {
  const appsScriptUrl = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
  const appsScriptToken = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;

  if (!appsScriptUrl) {
    return { success: false, error: 'Apps Script URL이 설정되지 않았습니다.' };
  }

  const encodedData = encodeURIComponent(JSON.stringify(payload));
  const res = await fetchJsonp<{ success?: boolean; error?: string; id?: string }>(
    `${appsScriptUrl}?type=submit&token=${appsScriptToken}&data=${encodedData}`
  );

  if (!res.success) {
    return {
      success: false,
      error: res.error || '시트 저장 및 메일 발송 중 오류가 발생했습니다.',
    };
  }

  return { success: true, id: res.id };
}

/** 4. Apps Script 시트 데이터 조회 공통 훅 (change / upgrade / current-license 공용) */
export function useAppsScriptSheet<T>(sheetType: string): {
  rows: T[];
  isReady: boolean;
} {
  const [rows, setRows] = useState<T[]>([]);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) return;

    setIsReady(false);
    fetchJsonp<{ rows?: T[] }>(`${url}?type=${sheetType}&token=${token}`)
      .then((res) => {
        if (res.rows) setRows(res.rows);
      })
      .catch(() => {})
      .finally(() => setIsReady(true));
  }, [sheetType]);

  return { rows, isReady };
}