'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { fetchJsonp } from '@/lib/jsonp';
import { ADMIN_CHAT_URL } from '@/lib/constants';
import {
  ArrowLeft,
  Search,
  RefreshCw,
  Calendar,
  Building2,
  Package,
  CheckCircle2,
  Info,
  MessageCircle,
  Activity,
  ChevronRight,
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

// 사용자 수정 문구 100% 유지
function getProcessStages(
  sourceType?: string,
  productName?: string,
  smpRequired?: string
): string[] {
  if (sourceType === 'change_request') {
    if (smpRequired === 'No') {
      return ['신청접수', '글로벌팀 메일문의중', '변경완료'];
    }
    if (productName === 'nDP') {
      return ['신청접수', 'SMP 변경중', '글로벌팀 티켓문의중', '라이센스 수령완료'];
    }
    return ['신청접수', 'SMP 변경중', '라이센스 생성중(글로벌팀)', '라이센스 수령완료'];
  }

  if (sourceType === 'iris_upgrade') {
    return ['신청접수', '글로벌팀 티켓문의중', '라이센스 수령완료'];
  }

  if (productName === 'nDP') {
    return ['신청접수', 'SMP 생성중', '글로벌팀 티켓문의중', '라이센스 수령완료'];
  }
  if (productName && ['nQP', 'nM', 'nA'].includes(productName)) {
    return ['신청접수', 'SMP 생성중', '라이센스 생성중(글로벌팀)', 'REXIS 반영완료'];
  }
  return ['신청접수', 'SMP 생성중', '라이센스 생성중(글로벌팀)', '라이센스 수령완료'];
}

function getDefaultStageDuration(stageName: string): string {
  if (stageName.includes('완료')) return '';
  if (stageName === '신청접수') return '1일';
  if (stageName.includes('SMP')) return '3일';
  if (stageName.includes('글로벌')) return '7일';
  return '';
}

function parseStageDurations(raw?: string): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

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
  return { label: '신규 라이센스', color: 'bg-blue-50 text-blue-700 border-blue-200' };
}

function isCompletedStage(stage: string) {
  return stage.includes('완료');
}

export default function PublicStatusBoardPage() {
  const [items, setItems] = useState<PublicStatusItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'completed'>('all');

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

  return (
    <main className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-5xl mx-auto">
        {/* 상단 네비게이션 */}
        <div className="flex items-center justify-between mb-6">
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

        {/* 타이틀 및 요약 카드 */}
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6 sm:p-8 mb-6">
          <div className="flex items-center gap-2.5 mb-1">
            <Activity className="w-6 h-6 text-blue-600" />
            <h1 className="text-2xl font-bold text-slate-900">
              라이센스 신청 진행상황 현황판
            </h1>
          </div>
          <p className="text-sm text-slate-600">
            접수 및 검수가 완료된 라이센스 발급·변경 건의 전체 진행 단계, 단계별 예상 소요기간 및 예상 완료일을 확인할 수 있습니다.
          </p>

          {/* 요약 카운트 바 */}
          <div className="grid grid-cols-3 gap-3 mt-6">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <div className="text-xs opacity-80">전체 게시 건수</div>
              <div className="text-2xl font-bold mt-1">{counts.total}건</div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('in_progress')}
              className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                statusFilter === 'in_progress'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-blue-50/60 text-blue-950 border-blue-200 hover:bg-blue-100/70'
              }`}
            >
              <div className="text-xs opacity-80">진행 중</div>
              <div className="text-2xl font-bold mt-1">{counts.inProgress}건</div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('completed')}
              className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                statusFilter === 'completed'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-50/60 text-emerald-950 border-emerald-200 hover:bg-emerald-100/70'
              }`}
            >
              <div className="text-xs opacity-80">처리 완료</div>
              <div className="text-2xl font-bold mt-1">{counts.completed}건</div>
            </button>
          </div>

          {/* 검색창 */}
          <div className="mt-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="병원명(고객명), 대리점명, 제품명 또는 진행 단계로 검색하세요"
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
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
          <div className="space-y-4">
            {filteredItems.map((item) => {
              const typeBadge = getSourceTypeBadge(item.source_type);
              const formattedExpectedDate = formatDisplayDate(item.expected_date);
              const formattedRequestDate = formatDisplayDate(item.request_date);

              const stages = getProcessStages(
                item.source_type,
                item.product_name,
                item.smp_required
              );
              const customDurations = parseStageDurations(item.stage_durations);
              const currentStageName = (item.progress_stage || stages[0]).trim();
              const matchedIdx = stages.indexOf(currentStageName);
              const activeIndex = matchedIdx !== -1 ? matchedIdx : 0;
              const isCustomStage = matchedIdx === -1 && currentStageName !== '';

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-blue-300 p-5 sm:p-6 shadow-2xs transition space-y-4"
                >
                  {/* 1. 맨 위: 전체 진행 단계 프로그레스 바 + 단계별 예상 소요기간 + 예상 작업 완료일 */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 sm:p-4">
                    <div className="flex-1">
                      <div className="text-[11px] font-semibold text-slate-500 mb-2">
                        진행 현황 단계 및 단계별 예상 소요기간
                      </div>

                      <div className="flex flex-wrap items-start gap-1.5 sm:gap-2">
                        {stages.map((stageLabel, idx) => {
                          const isPassedOrCurrent = idx <= activeIndex;
                          const isCurrent = idx === activeIndex;
                          const colorIdx =
                            stages.length === 3 && idx === 2 ? 3 : Math.min(idx, STEP_COLORS.length - 1);
                          const palette = STEP_COLORS[colorIdx];

                          const durationText =
                            customDurations[stageLabel] !== undefined
                              ? customDurations[stageLabel].trim()
                              : getDefaultStageDuration(stageLabel);

                          return (
                            <div key={stageLabel} className="flex items-center gap-1.5 sm:gap-2">
                              <div className="flex flex-col items-center">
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
                                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                                    isPassedOrCurrent
                                      ? isCurrent
                                        ? 'ring-2 ring-offset-1 ring-slate-400 shadow-xs'
                                        : 'opacity-95'
                                      : 'bg-white text-slate-400 border-slate-200'
                                  }`}
                                >
                                  {isPassedOrCurrent && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                  <span>{stageLabel}</span>
                                </span>

                                {/* 단계별 예상 소요기간 표시 */}
                                {durationText && (
                                  <span
                                    className={`mt-1 text-[11px] font-medium ${
                                      isPassedOrCurrent ? 'text-slate-700' : 'text-slate-400'
                                    }`}
                                  >
                                    소요: {durationText}
                                  </span>
                                )}
                              </div>

                              {idx < stages.length - 1 && (
                                <ChevronRight
                                  className={`w-4 h-4 shrink-0 ${
                                    durationText ? 'mb-4' : ''
                                  } ${idx < activeIndex ? 'text-slate-600' : 'text-slate-300'}`}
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
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs"
                          >
                            현재 상태: {currentStageName}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 예상 작업 완료일 */}
                    <div className="lg:border-l lg:border-slate-200 lg:pl-4 shrink-0 flex items-center lg:flex-col lg:items-end justify-between pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200">
                      <span className="text-[11px] font-semibold text-slate-500">
                        예상 작업 완료일
                      </span>
                      <div className="text-sm font-bold text-slate-900 mt-0.5 flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-blue-600" />
                        <span>{formattedExpectedDate || '확인 중'}</span>
                      </div>
                    </div>
                  </div>

                  {/* 2. 중간: 병원명, 대리점명, 코멘트(안내메모) 및 선택 공개항목 */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      {item.customer_name && (
                        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-1.5">
                          <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                          {item.customer_name}
                        </h2>
                      )}
                      {item.distributor_name && (
                        <span className="text-sm text-slate-600">
                          대리점:{' '}
                          <strong className="font-semibold text-slate-800">
                            {item.distributor_name}
                          </strong>
                        </span>
                      )}
                    </div>

                    {(item.size ||
                      item.sub_product_name ||
                      item.english_customer_name ||
                      item.product_code ||
                      item.customer_code ||
                      item.distributor_code ||
                      item.monthly_fee ||
                      item.requester_email) && (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-100">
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

                    {item.admin_public_note && (
                      <div className="flex items-start gap-2 text-xs text-blue-900 bg-blue-50/80 border border-blue-200 px-3.5 py-2.5 rounded-xl">
                        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <span>{item.admin_public_note}</span>
                      </div>
                    )}
                  </div>

                  {/* 3. 맨 아래: 신청유형 / 사업부 / 제품명 / 과금 / 신청일 배지 */}
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    {item.source_type !== undefined && (
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-xs font-semibold border ${typeBadge.color}`}
                      >
                        {typeBadge.label}
                      </span>
                    )}

                    {item.division && (
                      <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700">
                        {item.division}
                      </span>
                    )}

                    {item.product_name && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-slate-900 text-white">
                        <Package className="w-3 h-3" />
                        {item.product_name}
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
    </main>
  );
}