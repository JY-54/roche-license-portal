'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { fetchJsonp } from '@/lib/jsonp';
import { ADMIN_CHAT_URL, ALLOWED_EMAIL_DOMAINS } from '@/lib/constants';
import ReapplyModal, { ReapplySourceItem } from '@/components/ReapplyModal';
import {
  getProcessStages,
  formatExpectedBusinessDaysLabel,
  parseStageDurations,
  calculateExpectedReceiptInfo,
} from '@/lib/schedule';
import {
  ArrowLeft,
  Search,
  RefreshCw,
  Calendar,
  Building2,
  CheckCircle2,
  Info,
  MessageCircle,
  Activity,
  ChevronRight,
  ChevronDown,
  ChevronsUpDown,
  AlertTriangle,
  X,
  Send,
  RotateCcw,
} from 'lucide-react';

interface PublicStatusItem {
  id: string;
  progress_stage: string;
  visible_fields: string[];
  division?: string;
  request_date?: string;
  billing_type?: string;
  product_name?: string;
  product_code?: string;
  distributor_code?: string;
  distributor_name?: string;
  customer_code?: string;
  customer_name?: string;
  monthly_fee?: string;
  size?: string;
  english_customer_name?: string;
  lab_id?: string;
  sub_product_name?: string;
  source_type?: string;
  requester_email?: string;
  expected_date?: string;
  admin_public_note?: string;
  smp_required?: string;
  stage_durations?: string;
}

const STEP_COLORS = [
  { bg: '#BDE3FF', text: '#0F172A', border: '#93C5FD' },
  { bg: '#1482FA', text: '#FFFFFF', border: '#1482FA' },
  { bg: '#0B41CD', text: '#FFFFFF', border: '#0B41CD' },
  { bg: '#BC36F0', text: '#FFFFFF', border: '#BC36F0' },
];

function formatDisplayDate(raw?: string): string {
  if (!raw) return '';
  const str = String(raw).trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) return str.slice(0, 10);

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const yyyy = parsed.getFullYear();
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const dd = String(parsed.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  return str;
}

function getSourceTypeBadge(sourceType?: string) {
  if (sourceType === 'change_request') {
    return { label: '라이센스 정보변경', color: 'bg-purple-50 text-purple-700 border-purple-200' };
  }
  if (sourceType === 'iris_upgrade') {
    return { label: 'IRIS 업그레이드', color: 'bg-cyan-50 text-cyan-700 border-cyan-200' };
  }
  if (sourceType === 'cache_file_request') {
    return { label: 'Cache 파일 요청', color: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  if (sourceType === 'etc_reapply') {
    return { label: '기타 문의', color: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  if (sourceType === 'reapply') {
    return { label: '재신청', color: 'bg-purple-50 text-purple-700 border-purple-200' };
  }
  return { label: '신규 라이센스', color: 'bg-blue-50 text-blue-700 border-blue-200' };
}

function isCompletedStage(stage: string) {
  return stage === '해결' || (stage.includes('완료') && stage !== '접수완료');
}

export default function PublicStatusBoardPage() {
  const [items, setItems] = useState<PublicStatusItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  // 기본값: 진행 중
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'completed'>('in_progress');
  // 개별 카드 펼침 상태
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // 재신청 모달 상태
  const [reapplyTarget, setReapplyTarget] = useState<ReapplySourceItem | null>(null);

  // 긴급 건 신청 모달 상태
  const [urgentTarget, setUrgentTarget] = useState<{
    item: PublicStatusItem;
    resolvedExpectedDate: string;
  } | null>(null);
  const [urgentDesiredDate, setUrgentDesiredDate] = useState('');
  const [urgentEmail, setUrgentEmail] = useState('');
  const [urgentComment, setUrgentComment] = useState('');
  const [urgentError, setUrgentError] = useState('');
  const [isSendingUrgent, setIsSendingUrgent] = useState(false);
  const [urgentSubmitted, setUrgentSubmitted] = useState(false);

  const todayStr = useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const fetchPublicStatus = async () => {
    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) {
      setErrorMsg('서버 연동 설정(APPS_SCRIPT_URL)이 누락되었습니다.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchJsonp<{ items?: PublicStatusItem[]; error?: string }>(
        `${url}?type=public_status&token=${token}`
      );
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        setItems(res.items || []);
      }
    } catch {
      setErrorMsg('진행상황 데이터를 불러오는 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPublicStatus();
  }, []);

  const handleOpenUrgentModal = (item: PublicStatusItem, resolvedExpectedDate: string) => {
    setUrgentTarget({ item, resolvedExpectedDate });
    setUrgentDesiredDate('');
    setUrgentEmail('');
    setUrgentComment('');
    setUrgentError('');
    setUrgentSubmitted(false);
  };

  const handleUrgentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urgentTarget) return;
    setUrgentError('');

    if (!urgentDesiredDate) {
      setUrgentError('희망 수령일을 달력에서 선택해주세요.');
      return;
    }
    const trimmedEmail = urgentEmail.trim().toLowerCase();
    if (!trimmedEmail) {
      setUrgentError('요청자 메일주소를 입력해주세요.');
      return;
    }
    const isValidDomain = ALLOWED_EMAIL_DOMAINS.some((d) => trimmedEmail.endsWith(d));
    if (!isValidDomain) {
      setUrgentError('로슈 메일 주소(@roche.com 등)를 입력해주세요.');
      return;
    }

    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) {
      setUrgentError('서버 연동 설정이 누락되었습니다.');
      return;
    }

    setIsSendingUrgent(true);
    try {
      const payload = {
        id: urgentTarget.item.id,
        customer_name: urgentTarget.item.customer_name || '',
        product_name: urgentTarget.item.product_name || '',
        progress_stage: urgentTarget.item.progress_stage || '',
        current_expected_date: urgentTarget.resolvedExpectedDate,
        desired_date: urgentDesiredDate,
        requester_email: trimmedEmail,
        comment: urgentComment.trim(),
      };
      const encoded = encodeURIComponent(JSON.stringify(payload));
      const res = await fetchJsonp<{ success?: boolean; error?: string }>(
        `${url}?type=urgent_request&token=${token}&data=${encoded}`
      );
      if (!res.success) {
        setUrgentError(res.error || '긴급 요청 접수 중 오류가 발생했습니다.');
      } else {
        setUrgentSubmitted(true);
        await fetchPublicStatus();
      }
    } catch {
      setUrgentError('네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
    } finally {
      setIsSendingUrgent(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const completed = isCompletedStage(item.progress_stage || '');
      if (statusFilter === 'in_progress' && completed) return false;
      if (statusFilter === 'completed' && !completed) return false;

      if (!q) return true;
      return (
        (item.customer_name || '').toLowerCase().includes(q) ||
        (item.distributor_name || '').toLowerCase().includes(q) ||
        (item.product_name || '').toLowerCase().includes(q) ||
        (item.progress_stage || '').toLowerCase().includes(q) ||
        (item.id || '').toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, statusFilter]);

  const counts = useMemo(() => {
    const completed = items.filter((i) => isCompletedStage(i.progress_stage || '')).length;
    return {
      total: items.length,
      inProgress: items.length - completed,
      completed,
    };
  }, [items]);

  const allExpanded = useMemo(() => {
    return filteredItems.length > 0 && filteredItems.every((it) => !!expandedIds[it.id]);
  }, [filteredItems, expandedIds]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleAll = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      filteredItems.forEach((it) => {
        next[it.id] = true;
      });
      setExpandedIds(next);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-5xl mx-auto">
        {/* 상단 네비게이션 */}
        <div className="flex items-center justify-between mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-blue-600 font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            메인 포털로 돌아가기
          </Link>

          <button
            type="button"
            onClick={fetchPublicStatus}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-2xs transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        </div>

        {/* 타이틀 및 슬림 요약 카드 */}
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-5 sm:p-6 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-blue-600" />
                <h1 className="text-xl font-bold text-slate-900">
                  라이센스 신청 진행상황 현황판
                </h1>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                항목을 클릭하면 단계별 예상 소요기간, 상세 정보 및 관리자 안내메모를 확인할 수 있습니다.
              </p>
            </div>

            {/* 슬림 요약 탭 */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setStatusFilter('in_progress')}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'in_progress'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-blue-50/60 text-blue-950 border-blue-200 hover:bg-blue-100/70'
                }`}
              >
                진행 중 {counts.inProgress}
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('completed')}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'completed'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-emerald-50/60 text-emerald-950 border-emerald-200 hover:bg-emerald-100/70'
                }`}
              >
                처리 완료 {counts.completed}
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                전체 {counts.total}
              </button>
            </div>
          </div>

          {/* 검색창 + 전체 펼치기/접기 버튼 */}
          <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="병원명(고객명), 대리점명, 제품명 또는 진행 단계로 검색하세요"
                className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="button"
              onClick={handleToggleAll}
              disabled={filteredItems.length === 0}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition cursor-pointer"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
              {allExpanded ? '전체 접기' : '전체 펼치기'}
            </button>
          </div>
        </div>

        {/* 현황 목록 영역 */}
        {isLoading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
            <span>진행상황 현황을 불러오는 중입니다...</span>
          </div>
        ) : errorMsg ? (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center text-sm text-red-700">
            {errorMsg}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
            현재 표시할 진행상황 내역이 없습니다.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredItems.map((item) => {
              const isEtcReapply =
                item.source_type === 'etc_reapply' || item.source_type === 'reapply';
              const normalizedScheduleType = isEtcReapply ? 'etc_reapply' : item.source_type;
              const typeBadge = getSourceTypeBadge(item.source_type);
              const formattedRequestDate = formatDisplayDate(item.request_date);
              const explicitExpectedDate = formatDisplayDate(item.expected_date);

              const autoCalc = calculateExpectedReceiptInfo({
                sourceType: normalizedScheduleType,
                productName: item.product_name,
                smpRequired: item.smp_required,
                baseDate: formattedRequestDate || undefined,
                stageDurationsJson: item.stage_durations,
              });
              const resolvedExpectedDate = isEtcReapply
                ? ''
                : explicitExpectedDate || autoCalc.expectedDate;

              const stages = getProcessStages(
                normalizedScheduleType,
                item.product_name,
                item.smp_required
              );
              const customDurations = parseStageDurations(item.stage_durations);
              const currentStageName = (item.progress_stage || stages[0]).trim();
              const matchedIdx = stages.indexOf(currentStageName);
              const activeIndex = matchedIdx !== -1 ? matchedIdx : 0;
              const isCustomStage = matchedIdx === -1 && currentStageName !== '';
              const completed = isCompletedStage(currentStageName);
              const isExpanded = !!expandedIds[item.id];

              const hasExtraDetails = !!(
                item.size ||
                item.sub_product_name ||
                item.english_customer_name ||
                item.product_code ||
                item.customer_code ||
                item.distributor_code ||
                item.monthly_fee ||
                item.requester_email
              );

              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-xl border transition shadow-2xs ${
                    isExpanded ? 'border-blue-300 ring-1 ring-blue-100' : 'border-slate-200 hover:border-blue-300'
                  }`}
                >
                  {/* 클릭 가능한 2줄 요약 헤더 */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleExpand(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleExpand(item.id);
                      }
                    }}
                    className="p-3.5 sm:px-4 sm:py-3.5 cursor-pointer select-none space-y-2.5"
                  >
                    {/* 1줄: [제품명] 병원명, 대리점명, 신청유형, 예상 수령일 + 펼침 아이콘 */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-1.5">
                          <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                          {item.product_name && (
                            <span className="text-blue-700">[{item.product_name}]</span>
                          )}
                          <span>{item.customer_name || '(병원명 미기재)'}</span>
                        </h2>

                        {item.distributor_name && (
                          <span className="text-xs text-slate-600">
                            대리점: <strong className="font-semibold text-slate-800">{item.distributor_name}</strong>
                          </span>
                        )}

                        {item.source_type !== undefined && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${typeBadge.color}`}
                          >
                            {typeBadge.label}
                          </span>
                        )}

                        {!isExpanded && item.admin_public_note && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            <Info className="w-3 h-3" />
                            메모
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0 ml-auto">
                        {!isEtcReapply && (
                          <div className="flex items-center gap-1 text-xs font-bold text-slate-800 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
                            <Calendar className="w-3.5 h-3.5 text-blue-600" />
                            <span className="text-[11px] font-medium text-slate-500">예상 수령일</span>
                            <span>{resolvedExpectedDate || '확인 중'}</span>
                          </div>
                        )}

                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 transition-transform ${
                            isExpanded ? 'rotate-180 text-blue-600' : ''
                          }`}
                        />
                      </div>
                    </div>

                    {/* 2줄: 전체 진행 단계 + 긴급 신청(또는 재신청) 버튼 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {stages.map((stageLabel, idx) => {
                          const isPassedOrCurrent = idx <= activeIndex;
                          const isCurrent = idx === activeIndex;
                          const colorIdx =
                            (stages.length === 2 && idx === 1) || (stages.length === 3 && idx === 2)
                              ? 3
                              : Math.min(idx, STEP_COLORS.length - 1);
                          const palette = STEP_COLORS[colorIdx];

                          return (
                            <div key={stageLabel} className="flex items-center gap-1">
                              <span
                                style={
                                  isPassedOrCurrent
                                    ? {
                                        backgroundColor: palette.bg,
                                        color: palette.text,
                                        borderColor: palette.border,
                                      }
                                    : undefined
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold border transition ${
                                  isPassedOrCurrent
                                    ? isCurrent
                                      ? 'ring-2 ring-offset-1 ring-slate-400 shadow-2xs'
                                      : 'opacity-95'
                                    : 'bg-white text-slate-400 border-slate-200'
                                }`}
                              >
                                {isPassedOrCurrent && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                                <span>{stageLabel}</span>
                              </span>

                              {idx < stages.length - 1 && (
                                <ChevronRight
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    idx < activeIndex ? 'text-slate-600' : 'text-slate-300'
                                  }`}
                                />
                              )}
                            </div>
                          );
                        })}

                        {isCustomStage && (
                          <span
                            style={{
                              backgroundColor: STEP_COLORS[1].bg,
                              color: STEP_COLORS[1].text,
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold shadow-2xs"
                          >
                            현재 상태: {currentStageName}
                          </span>
                        )}
                      </div>

                      <div className="shrink-0 ml-auto">
                        {!completed ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenUrgentModal(item, resolvedExpectedDate);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-[11px] font-bold transition cursor-pointer"
                          >
                            <AlertTriangle className="w-3 h-3 text-red-600" />
                            긴급 건 신청하기
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReapplyTarget(item);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-300 rounded-lg text-[11px] font-bold transition cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3 text-purple-600" />
                            재신청
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 펼쳤을 때 표시되는 상세 영역 */}
                  {isExpanded && (
                    <div className="px-4 pb-4 pt-3 border-t border-slate-100 bg-slate-50/60 rounded-b-xl space-y-3">
                      {/* 단계별 예상 소요기간 (기타문의 제외) */}
                      {!isEtcReapply && (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <span className="font-semibold text-slate-500">단계별 예상 소요기간:</span>
                          {stages.map((stageLabel) => {
                            const label = formatExpectedBusinessDaysLabel(
                              customDurations[stageLabel],
                              stageLabel,
                              item.source_type
                            );
                            if (!label) return null;
                            return (
                              <span
                                key={stageLabel}
                                className="px-2 py-0.5 bg-white border border-slate-200 rounded-md text-[11px]"
                              >
                                <strong className="text-slate-700">{stageLabel}</strong> · {label}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {/* 상세 필드 정보 */}
                      {hasExtraDetails && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 bg-white px-3.5 py-2.5 rounded-xl border border-slate-200">
                          {item.size && (
                            <span>
                              <b>Size/Cores:</b> {item.size}
                            </span>
                          )}
                          {item.sub_product_name && (
                            <span>
                              <b>세부제품:</b> {item.sub_product_name}
                            </span>
                          )}
                          {item.english_customer_name && (
                            <span>
                              <b>영문고객명:</b> {item.english_customer_name}
                            </span>
                          )}
                          {item.product_code && (
                            <span>
                              <b>제품번호:</b> {item.product_code}
                            </span>
                          )}
                          {item.customer_code && (
                            <span>
                              <b>고객번호/SN:</b> {item.customer_code}
                            </span>
                          )}
                          {item.distributor_code && (
                            <span>
                              <b>대리점번호:</b> {item.distributor_code}
                            </span>
                          )}
                          {item.monthly_fee && (
                            <span>
                              <b>상세내용:</b> {item.monthly_fee}
                            </span>
                          )}
                          {item.requester_email && (
                            <span>
                              <b>신청자:</b> {item.requester_email}
                            </span>
                          )}
                        </div>
                      )}

                      {/* 관리자 안내메모 */}
                      {item.admin_public_note && (
                        <div className="flex items-start gap-2 text-xs text-blue-900 bg-blue-50/90 border border-blue-200 px-3.5 py-2.5 rounded-xl">
                          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                          <span>{item.admin_public_note}</span>
                        </div>
                      )}

                      {/* 하단 부가 배지 (사업부 / 과금 / 신청일) */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {item.division && (
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-white border border-slate-200 text-slate-700">
                            {item.division}
                          </span>
                        )}

                        {item.billing_type && (
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            {item.billing_type}
                          </span>
                        )}

                        {formattedRequestDate && (
                          <span className="text-xs text-slate-400 ml-auto">
                            신청일: {formattedRequestDate}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 하단 관리자 문의 */}
        <div className="mt-10 pt-6 border-t border-slate-200 text-center">
          <a
            href={ADMIN_CHAT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-blue-600 font-medium"
          >
            <MessageCircle className="w-4 h-4" />
            진행상황 관련 문의하기 (Google Chat)
          </a>
        </div>
      </div>

      {/* 처리 완료 건 재신청 연결 모달 (공통 진입점) */}
      <ReapplyModal
        isOpen={!!reapplyTarget}
        onClose={() => setReapplyTarget(null)}
        preselectedItem={reapplyTarget}
      />

      {/* ===================================================================== */}
      {/* 현황판 내 긴급 건 신청하기 모달                                       */}
      {/* ===================================================================== */}
      {urgentTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 relative">
            <button
              type="button"
              onClick={() => setUrgentTarget(null)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              <h2 className="text-lg font-bold text-slate-900">긴급 건 신청하기</h2>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              <strong>
                {urgentTarget.item.customer_name} [{urgentTarget.item.product_name}]
              </strong>{' '}
              {urgentTarget.resolvedExpectedDate ? (
                <>
                  건의 기존 예상 수령일은 <strong>{urgentTarget.resolvedExpectedDate}</strong>입니다.
                </>
              ) : (
                <>건에 대한 긴급 처리를 요청합니다.</>
              )}
            </p>

            {urgentSubmitted ? (
              <div className="text-center py-6 space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <p className="font-bold text-slate-900">긴급 건 요청이 접수되었습니다!</p>
                <p className="text-xs text-slate-600">
                  담당자와 입력하신 메일 주소로 접수 확인 메일이 발송되었습니다.
                </p>
                <button
                  type="button"
                  onClick={() => setUrgentTarget(null)}
                  className="mt-2 px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-xl cursor-pointer"
                >
                  닫기
                </button>
              </div>
            ) : (
              <form onSubmit={handleUrgentSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    희망 수령일 (YYYY-MM-DD) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    lang="en-CA"
                    min={todayStr}
                    value={urgentDesiredDate}
                    onChange={(e) => setUrgentDesiredDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    요청자 메일주소 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={urgentEmail}
                    onChange={(e) => setUrgentEmail(e.target.value)}
                    placeholder="예: name@roche.com"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    코멘트 <span className="text-slate-400 font-normal">(선택사항)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={urgentComment}
                    onChange={(e) => setUrgentComment(e.target.value)}
                    placeholder="긴급 처리가 필요한 사유를 간단히 적어주세요 (선택)"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>

                {urgentError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 font-medium">
                    {urgentError}
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setUrgentTarget(null)}
                    className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded-xl"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={isSendingUrgent}
                    className="flex-2 py-2.5 px-5 bg-red-600 hover:bg-red-700 disabled:bg-red-300 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {isSendingUrgent ? '전송 중...' : '긴급 요청 접수하기'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}