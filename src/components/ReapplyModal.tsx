'use client';

import { useState, useEffect, useMemo } from 'react';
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

const TARGET_FORM_OPTIONS = [
  {
    key: 'new',
    href: '/apply/new',
    title: '1. 신규 라이센스 신청',
    desc: '동일 병원/대리점 정보로 신규 또는 추가 라이센스 신청',
  },
  {
    key: 'change',
    href: '/apply/change',
    title: '2. 라이센스 변경 (고객명/버전 등)',
    desc: '발급된 라이센스의 고객명, 코어 수, 버전 등 정보 변경',
  },
  {
    key: 'upgrade',
    href: '/apply/upgrade',
    title: '3. Cache → IRIS 업그레이드 신청',
    desc: 'nLO / nPLH 기존 Cache 고객의 IRIS 전환 신청',
  },
  {
    key: 'current',
    href: '/apply/current-license',
    title: '4. 현재 버전 라이센스 파일 요청',
    desc: 'nLO / nPLH Cache 라이센스 파일 재발급 요청',
  },
  {
    key: 'current',
    href: '/apply/current-license',
    title: '4. 현재 버전 라이센스 파일 요청',
    desc: 'nLO / nPLH Cache 라이센스 파일 재발급 요청',
  },
  {
    key: 'etc',
    href: '/apply/etc',
    title: '5. 기타 (이슈·예외 건 자유 신청)',
    desc: '1~4번 양식에 해당하지 않는 이슈 내용 자유 기재 후 요청',
  },
];

function getSourceLabel(sourceType?: string): string {
  if (sourceType === 'change_request') return '2. 정보변경';
  if (sourceType === 'iris_upgrade') return '3. IRIS 업그레이드';
  if (sourceType === 'cache_file_request') return '4. Cache 파일 요청';
  return '1. 신규 신청';
}

interface ReapplyModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 현황판 카드에서 특정 건을 바로 지정해 열 때 전달 (없으면 검색 목록부터 표시) */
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
  const [selectedItem, setSelectedItem] = useState<ReapplySourceItem | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (preselectedItem) {
      setSelectedItem(preselectedItem);
      return;
    }
    setSelectedItem(null);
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
          (it.progress_stage || '').includes('완료')
        );
        setCompletedItems(list);
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [isOpen, preselectedItem]);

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

  if (!isOpen) return null;

  const handleSelectTargetForm = (href: string) => {
    if (!selectedItem) return;
    try {
      sessionStorage.setItem('reapply_prefill_data', JSON.stringify(selectedItem));
    } catch {
      // ignore storage errors
    }
    onClose();
    router.push(`${href}?reapply=1`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-purple-600" />
            <h2 className="text-lg font-bold text-slate-900">
              {selectedItem ? '재신청할 양식 선택' : '기존 처리완료 건 불러오기'}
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
          {!selectedItem ? (
            <>
              <p className="text-xs text-slate-600">
                현황판에서 <strong>처리완료</strong>된 내역을 선택하면, 해당 고객/제품 정보를 그대로 불러와 원하는 신청 폼에 자동으로 채워드립니다.
              </p>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="병원명, 제품명, 대리점명 또는 고객번호 검색"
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
                      onClick={() => setSelectedItem(item)}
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
            </>
          ) : (
            <>
              {/* 선택된 기존 건 요약 */}
              <div className="bg-purple-50/70 border border-purple-200 rounded-xl p-4 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-purple-900">불러온 기존 처리완료 내역</span>
                  {!preselectedItem && (
                    <button
                      type="button"
                      onClick={() => setSelectedItem(null)}
                      className="text-purple-700 underline font-semibold cursor-pointer"
                    >
                      다른 건 선택하기
                    </button>
                  )}
                </div>
                <div className="text-sm font-bold text-slate-900 pt-1">
                  [{selectedItem.product_name || '-'}] {selectedItem.customer_name || '(고객명 없음)'}
                </div>
                <div className="text-slate-600">
                  기존 유형: {getSourceLabel(selectedItem.source_type)}
                  {selectedItem.distributor_name ? ` · 대리점: ${selectedItem.distributor_name}` : ''}
                  {selectedItem.customer_code ? ` · 코드/SN: ${selectedItem.customer_code}` : ''}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-slate-800">
                  어떤 신청 양식으로 데이터를 불러와 진행할까요?
                </p>
                {TARGET_FORM_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSelectTargetForm(opt.href)}
                    className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-purple-500 hover:bg-purple-50/50 transition flex items-center justify-between gap-3 cursor-pointer group"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900 group-hover:text-purple-800">
                        {opt.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-purple-600 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}