'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { fetchJsonp } from '@/lib/jsonp';
import {
  X,
  Search,
  RotateCcw,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  Building2,
} from 'lucide-react';

export interface ReapplySourceItem {
  id: string;
  source_type?: string;
  division?: string;
  product_name?: string;
  product_code?: string;
  billing_type?: string;
  customer_name?: string;
  customer_code?: string;
  distributor_name?: string;
  distributor_code?: string;
  english_customer_name?: string;
  size?: string;
  sub_product_name?: string;
  progress_stage?: string;
  request_date?: string;
}

// 재신청 이동 대상 경로 (한 곳에서 관리)
const UNIFIED_REAPPLY_HREF = '/apply/etc';

function getSourceLabel(sourceType?: string): string {
  if (sourceType === 'change_request') return '2. 정보변경';
  if (sourceType === 'iris_upgrade') return '3. IRIS 업그레이드';
  if (sourceType === 'cache_file_request') return '4. Cache 파일 요청';
  if (sourceType === 'etc_reapply') return '5. 기타 재신청';
  return '1. 신규 신청';
}

function isCompletedStage(stage?: string): boolean {
  const s = String(stage || '').trim();
  return s === '해결' || (s.includes('완료') && s !== '접수완료');
}

interface ReapplyModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 현황판 카드에서 특정 건을 바로 지정해 열 때 전달 (전달 시 목록 모달 없이 즉시 이동) */
  preselectedItem?: ReapplySourceItem | null;
}

export default function ReapplyModal({
  isOpen,
  onClose,
  preselectedItem = null,
}: ReapplyModalProps) {
  const router = useRouter();
  const [completedItems, setCompletedItems] = useState<ReapplySourceItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const proceedToReapplyForm = useCallback(
    (item: ReapplySourceItem) => {
      try {
        sessionStorage.setItem('reapply_prefill_data', JSON.stringify(item));
      } catch {
        // storage 접근 불가 환경 무시
      }
      onClose();
      router.push(`${UNIFIED_REAPPLY_HREF}?reapply=1`);
    },
    [onClose, router]
  );

  useEffect(() => {
    if (!isOpen) return;

    // 현황판 등 특정 건이 지정된 상태로 열리면 즉시 5번 폼으로 이동
    if (preselectedItem) {
      proceedToReapplyForm(preselectedItem);
      return;
    }

    setSearchQuery('');

    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) return;

    setIsLoading(true);
    fetchJsonp<{ items?: ReapplySourceItem[] }>(
      `${url}?type=public_status&token=${token}`
    )
      .then((res) => {
        const list = (res.items || []).filter((it) =>
          isCompletedStage(it.progress_stage)
        );
        setCompletedItems(list);
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [isOpen, preselectedItem, proceedToReapplyForm]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return completedItems;
    return completedItems.filter(
      (it) =>
        (it.customer_name || '').toLowerCase().includes(q) ||
        (it.product_name || '').toLowerCase().includes(q) ||
        (it.distributor_name || '').toLowerCase().includes(q) ||
        (it.customer_code || '').toLowerCase().includes(q) ||
        (it.id || '').toLowerCase().includes(q)
    );
  }, [completedItems, searchQuery]);

  // 닫혀 있거나, preselectedItem으로 즉시 이동 중일 때는 모달 UI를 렌더링하지 않음
  if (!isOpen || preselectedItem) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-purple-600" />
            <h2 className="text-lg font-bold text-slate-900">
              기존 처리완료 건 불러오기 (재신청)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 본문 */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          <p className="text-xs text-slate-600">
            현황판에서 <strong>처리완료</strong>된 내역을 선택하면, 기존 신청 정보를 불러와{' '}
            <strong>이슈 및 요청 내용 기재(5번 양식)</strong> 화면으로 바로 이동합니다.
          </p>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="병원명, 제품명, 대리점명 또는 신청번호 검색"
              autoFocus
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-purple-600" />
              처리완료 내역을 불러오는 중입니다...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
              검색 조건에 맞는 처리완료 내역이 없습니다.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => proceedToReapplyForm(item)}
                  className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-purple-400 hover:bg-purple-50/40 transition flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        {item.progress_stage}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                        {getSourceLabel(item.source_type)}
                      </span>
                      {item.product_name && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700">
                          {item.product_name}
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-sm text-slate-900 truncate flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {item.customer_name || '(병원명 미기재)'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {item.distributor_name ? `대리점: ${item.distributor_name} · ` : ''}
                      {item.request_date ? `신청일: ${String(item.request_date).slice(0, 10)}` : ''}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-purple-600 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}