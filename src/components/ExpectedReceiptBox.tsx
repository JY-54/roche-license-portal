'use client';

import { useMemo } from 'react';
import { calculateExpectedReceiptInfo } from '@/lib/schedule';
import { CalendarClock, AlertTriangle } from 'lucide-react';

interface ExpectedReceiptBoxProps {
  sourceType: string;
  productName: string;
  baseDate?: string;
  isUrgent: boolean;
  onUrgentChange: (checked: boolean) => void;
  desiredDate: string;
  onDesiredDateChange: (date: string) => void;
}

export default function ExpectedReceiptBox({
  sourceType,
  productName,
  baseDate,
  isUrgent,
  onUrgentChange,
  desiredDate,
  onDesiredDateChange,
}: ExpectedReceiptBoxProps) {
  const { totalBusinessDays, expectedDate } = useMemo(
    () =>
      calculateExpectedReceiptInfo({
        sourceType,
        productName,
        baseDate,
      }),
    [sourceType, productName, baseDate]
  );

  // 오늘 날짜 (YYYY-MM-DD) 최소 선택일 제한용
  const todayStr = useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  return (
    <div className="bg-slate-50 border-2 border-slate-300 rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-blue-600 shrink-0" />
          <div>
            <div className="text-xs font-semibold text-slate-500">
              표준 프로세스 기준 예상 소요: 총 {totalBusinessDays}영업일
            </div>
            <div className="text-base font-bold text-slate-900">
              예상 수령일: <span className="text-blue-600">{expectedDate}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 긴급 건 체크박스 */}
      <div className="pt-3 border-t border-slate-200">
        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isUrgent}
            onChange={(e) => onUrgentChange(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
          />
          <span className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-red-500" />
            긴급 건입니다
          </span>
        </label>

        {isUrgent && (
          <div className="mt-3 p-3.5 bg-red-50/70 border border-red-200 rounded-xl space-y-2">
            <label className="block text-xs font-bold text-red-900">
              희망 수령일 (달력에서 선택 · YYYY-MM-DD) <span className="text-red-600">*</span>
            </label>
            <input
              type="date"
              lang="en-CA"
              min={todayStr}
              value={desiredDate}
              onChange={(e) => onDesiredDateChange(e.target.value)}
              className="w-full sm:w-60 px-3.5 py-2 bg-white border border-red-300 rounded-lg text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            <p className="text-[11px] text-red-700">
              긴급 건으로 접수되면 관리자 알림 메일 및 시트에 희망 수령일이 우선 표시됩니다.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}