'use client';

import Link from 'next/link';
import { ADMIN_CHAT_URL } from '@/lib/constants';
import {
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  MessageCircle,
  ArrowLeft,
} from 'lucide-react';

/** 1. 구글 시트 / 먼데이 데이터 로딩 상태 배지 */
export function DataReadyBadge({ isReady }: { isReady: boolean }) {
  if (isReady) {
    return (
      <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5" />
        검색 준비 완료
      </span>
    );
  }
  return (
    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
      검색 준비중...
    </span>
  );
}

/** 2. 기존 처리완료 건 불러오기(재신청) 상단 안내 배너 */
export function ReapplyNoticeBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="mb-6 p-3.5 bg-purple-50 border border-purple-300 rounded-xl flex items-start gap-2.5 text-xs text-purple-950">
      <RotateCcw className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
      <span className="font-medium">{message}</span>
    </div>
  );
}

/** 3. 상단 '메인으로 돌아가기' 링크 */
export function BackToHomeLink({ label = '메인으로 돌아가기' }: { label?: string }) {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-blue-600 mb-4 font-medium"
    >
      <ArrowLeft className="w-4 h-4" />
      {label}
    </Link>
  );
}

/** 4. 하단 관리자 Google Chat 문의 링크 */
export function FormFooterContact({
  text = '관리자에게 문의하기 (Google Chat)',
  withBorder = true,
}: {
  text?: string;
  withBorder?: boolean;
}) {
  return (
    <div
      className={
        withBorder
          ? 'mt-8 pt-5 border-t border-slate-200 text-center'
          : 'mt-6 text-center'
      }
    >
      <a
        href={ADMIN_CHAT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-slate-600 hover:text-blue-600 font-medium"
      >
        <MessageCircle className="w-4 h-4" />
        {text}
      </a>
    </div>
  );
}

/** 5. 신청 제출 완료 공통 화면 */
export function SubmitSuccessView({
  title,
  description,
  secondaryActionLabel,
  onSecondaryAction,
}: {
  title: string;
  description: React.ReactNode;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}) {
  return (
    <main className="min-h-screen bg-slate-50 py-12 px-4 flex items-center justify-center">
      <div className="max-w-xl w-full bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
        <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto mb-4" />
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{title}</h1>
        <div className="text-slate-600 text-sm mt-2">{description}</div>
        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/"
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-xl transition"
          >
            메인 화면으로 돌아가기
          </Link>
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-xl transition cursor-pointer"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}