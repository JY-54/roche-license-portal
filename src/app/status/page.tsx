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
  Clock,
  CheckCircle2,
  Info,
  MessageCircle,
  Activity,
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
            접수 및 검수가 완료된 라이센스 발급·변경 건의 현재 처리 단계와 예상 작업 완료일을 실시간으로 확인할 수 있습니다.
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
          <div className="space-y-3.5">
            {filteredItems.map((item) => {
              const completed = isCompletedStage(item.progress_stage || '');
              const typeBadge = getSourceTypeBadge(item.source_type);

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-blue-300 p-5 sm:p-6 shadow-2xs transition"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    {/* 왼쪽: 배지 및 병원/대리점/제품 정보 */}
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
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

                        {item.request_date && (
                          <span className="text-xs text-slate-400">
                            신청일: {item.request_date}
                          </span>
                        )}
                      </div>

                      {/* 병원명 및 대리점명 */}
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        {item.customer_name && (
                          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-1.5">
                            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                            {item.customer_name}
                          </h2>
                        )}
                        {item.distributor_name && (
                          <span className="text-sm text-slate-600">
                            대리점: <strong className="font-semibold text-slate-800">{item.distributor_name}</strong>
                          </span>
                        )}
                      </div>

                      {/* 관리자가 추가로 공개 체크한 선택 항목들 */}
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

                      {/* 관리자 공개 안내메모 */}
                      {item.admin_public_note && (
                        <div className="flex items-start gap-2 text-xs text-blue-900 bg-blue-50/80 border border-blue-200 px-3.5 py-2.5 rounded-xl">
                          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                          <span>{item.admin_public_note}</span>
                        </div>
                      )}
                    </div>

                    {/* 오른쪽: 현재 진행 단계 및 예상 작업 완료일 박스 */}
                    <div className="md:w-56 shrink-0 flex flex-col justify-between bg-slate-50 border border-slate-200 rounded-xl p-4">
                      <div>
                        <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                          현재 진행 단계
                        </span>
                        <div
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                            completed
                              ? 'bg-emerald-600 text-white'
                              : 'bg-blue-600 text-white'
                          }`}
                        >
                          {completed ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {item.progress_stage || '신청접수'}
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-200">
                        <span className="text-[11px] font-semibold text-slate-500 block">
                          예상 작업 완료일
                        </span>
                        <div className="text-sm font-bold text-slate-900 mt-0.5 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-500" />
                          {item.expected_date ? item.expected_date : '확인 중'}
                        </div>
                      </div>
                    </div>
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