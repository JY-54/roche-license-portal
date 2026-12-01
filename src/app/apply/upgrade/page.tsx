'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  PRODUCT_RULES,
  ALLOWED_EMAIL_DOMAINS,
  ADMIN_CHAT_URL,
} from '@/lib/constants';
import { fetchJsonp } from '@/lib/jsonp';
import ExpectedReceiptBox from '@/components/ExpectedReceiptBox';
import { calculateExpectedReceiptInfo } from '@/lib/schedule';
import type { ReapplySourceItem } from '@/components/ReapplyModal';
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Search,
  Send,
  ExternalLink,
  RefreshCw,
  Plus,
  Trash2,
  RotateCcw,
} from 'lucide-react';

interface IrisSheetRow {
  productCategory: 'nLO' | 'nPLH';
  productNameRaw: string;
  endCustomer: string;
  coreSn: string;
  cacheLicenseId: string;
  coresCount: string;
  irisUrl: string;
  irisText: string;
}

interface UpgradeFormItem {
  uid: string;
  product: 'nLO' | 'nPLH' | '';
  searchQuery: string;
  showSuggestions: boolean;
  selectedRow: IrisSheetRow | null;
  customerName: string;
  coreSn: string;
  cacheLicenseId: string;
  serverCores: string;
  isCustomCores: boolean;
  comment: string;
}

const MAX_ITEMS = 10;
const NLO_CORE_OPTIONS = ['16', '32'];

function createEmptyItem(): UpgradeFormItem {
  return {
    uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    product: '',
    searchQuery: '',
    showSuggestions: false,
    selectedRow: null,
    customerName: '',
    coreSn: '',
    cacheLicenseId: '',
    serverCores: '',
    isCustomCores: false,
    comment: '',
  };
}

export default function IrisUpgradePage() {
  const [step, setStep] = useState<'form' | 'confirm' | 'submitted'>('form');

  const [irisRows, setIrisRows] = useState<IrisSheetRow[]>([]);
  const [isSheetReady, setIsSheetReady] = useState(false);

  // 다중 신청 항목 리스트 (기본 1개, 최대 10개)
  const [items, setItems] = useState<UpgradeFormItem[]>(() => [createEmptyItem()]);

  // 재신청 불러오기 배너
  const [reapplyBanner, setReapplyBanner] = useState('');

  // 공통 긴급 건 및 희망 수령일
  const [isUrgent, setIsUrgent] = useState(false);
  const [desiredDate, setDesiredDate] = useState('');

  // 제출 및 이메일 검증
  const [requesterEmail, setRequesterEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitProgress, setSubmitProgress] = useState('');
  const [submittedCount, setSubmittedCount] = useState(0);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) return;
    setIsSheetReady(false);
    fetchJsonp<{ rows?: IrisSheetRow[] }>(`${url}?type=iris_sheet&token=${token}`)
      .then((res) => {
        if (res.rows) setIrisRows(res.rows);
      })
      .catch(() => {})
      .finally(() => {
        setIsSheetReady(true);
      });
  }, []);

  // 재신청 불러오기(reapply=1) 및 4번 폼 직접 전달 파라미터 초기 반영
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);

    if (params.get('reapply') === '1') {
      try {
        const raw = sessionStorage.getItem('reapply_prefill_data');
        if (!raw) return;
        const saved: ReapplySourceItem = JSON.parse(raw);
        sessionStorage.removeItem('reapply_prefill_data');

        const prod: 'nLO' | 'nPLH' | '' =
          saved.product_name === 'nLO' || saved.product_name === 'nPLH'
            ? saved.product_name
            : '';
        const trimmedCores = (saved.size || '').trim();

        setItems([
          {
            ...createEmptyItem(),
            product: prod,
            searchQuery: saved.customer_name || '',
            customerName: saved.customer_name || '',
            coreSn: saved.customer_code || '',
            serverCores: prod === 'nLO' ? trimmedCores : '',
            isCustomCores:
              prod === 'nLO' &&
              trimmedCores !== '' &&
              !NLO_CORE_OPTIONS.includes(trimmedCores),
          },
        ]);

        setReapplyBanner(
          `기존 처리완료 건 [${saved.product_name || '-'}] ${saved.customer_name || ''} 정보를 불러왔습니다. 나머지 필수 항목을 확인·입력한 뒤 제출해주세요.`
        );
      } catch {
        // ignore parse errors
      }
      return;
    }

    // 4번 폼에서 'Yes, IRIS 업그레이드 신청' 클릭으로 넘어온 경우
    const qProd = params.get('product');
    if (qProd === 'nLO' || qProd === 'nPLH') {
      const qCustomer = params.get('customer') || '';
      const qCoreSn = params.get('coreSn') || '';
      const qCacheId = params.get('cacheId') || '';
      const qCores = (params.get('cores') || '').trim();

      setItems([
        {
          ...createEmptyItem(),
          product: qProd,
          searchQuery: qCustomer,
          customerName: qCustomer,
          coreSn: qCoreSn,
          cacheLicenseId: qCacheId,
          serverCores: qProd === 'nLO' ? qCores : '',
          isCustomCores:
            qProd === 'nLO' && qCores !== '' && !NLO_CORE_OPTIONS.includes(qCores),
        },
      ]);
    }
  }, []);

  // 시트 데이터 로드 완료 후 첫 번째 항목 자동 매칭 보조
  useEffect(() => {
    if (!isSheetReady || irisRows.length === 0) return;
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== 0 || it.selectedRow || !it.product || !it.customerName) return it;
        const found = irisRows.find(
          (r) =>
            r.productCategory === it.product &&
            (r.endCustomer.trim() === it.customerName.trim() ||
              (it.coreSn && r.coreSn.trim() === it.coreSn.trim()))
        );
        if (!found) return it;
        const trimmedCores = (found.coresCount || it.serverCores || '').trim();
        return {
          ...it,
          selectedRow: found,
          customerName: found.endCustomer || it.customerName,
          coreSn: found.coreSn || it.coreSn,
          cacheLicenseId: found.cacheLicenseId || it.cacheLicenseId,
          serverCores: it.product === 'nLO' ? trimmedCores : '',
          isCustomCores:
            it.product === 'nLO' &&
            trimmedCores !== '' &&
            !NLO_CORE_OPTIONS.includes(trimmedCores),
        };
      })
    );
  }, [isSheetReady, irisRows]);

  const updateItem = (uid: string, patch: Partial<UpgradeFormItem>) => {
    setItems((prev) =>
      prev.map((item) => (item.uid === uid ? { ...item, ...patch } : item))
    );
  };

  const handleAddItem = () => {
    if (items.length >= MAX_ITEMS) return;
    setItems((prev) => [...prev, createEmptyItem()]);
    setFormError('');
  };

  const handleRemoveItem = (uid: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((item) => item.uid !== uid));
    setFormError('');
  };

  const handleProductSelect = (uid: string, nextProd: 'nLO' | 'nPLH') => {
    updateItem(uid, {
      product: nextProd,
      selectedRow: null,
      searchQuery: '',
      customerName: '',
      coreSn: '',
      cacheLicenseId: '',
      serverCores: '',
      isCustomCores: false,
    });
    setFormError('');
  };

  const handleSelectRow = (uid: string, product: 'nLO' | 'nPLH' | '', row: IrisSheetRow) => {
    let nextCores = '';
    let nextIsCustom = false;
    if (product === 'nLO' && row.coresCount && row.coresCount.trim()) {
      const trimmedCores = row.coresCount.trim();
      nextCores = trimmedCores;
      nextIsCustom = !NLO_CORE_OPTIONS.includes(trimmedCores);
    }

    updateItem(uid, {
      selectedRow: row,
      customerName: row.endCustomer,
      coreSn: row.coreSn,
      cacheLicenseId: row.cacheLicenseId,
      serverCores: nextCores,
      isCustomCores: nextIsCustom,
      searchQuery: row.endCustomer,
      showSuggestions: false,
    });
    setFormError('');
  };

  const getFilteredRows = (item: UpgradeFormItem) => {
    if (!item.product) return [];
    const q = item.searchQuery.trim().toLowerCase();
    const byProduct = irisRows.filter((r) => r.productCategory === item.product);
    if (!q) return byProduct.slice(0, 12);
    return byProduct
      .filter(
        (r) =>
          r.endCustomer.toLowerCase().includes(q) ||
          r.coreSn.toLowerCase().includes(q) ||
          r.cacheLicenseId.toLowerCase().includes(q)
      )
      .slice(0, 12);
  };

  const handleProceedToConfirm = () => {
    setFormError('');
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const num = i + 1;
      const alreadyHasIris = !!(it.selectedRow && (it.selectedRow.irisUrl || it.selectedRow.irisText));

      if (!it.product) {
        setFormError(`[신청 #${num}] 대상 제품(nLO 또는 nPLH)을 선택해주세요.`);
        return;
      }
      if (alreadyHasIris) {
        setFormError(
          `[신청 #${num}] ${it.selectedRow?.endCustomer} 병원은 이미 IRIS 라이센스가 발급되어 있습니다. 해당 항목을 삭제하거나 다른 병원을 선택해주세요.`
        );
        return;
      }
      if (!it.customerName.trim() || !it.coreSn.trim() || !it.cacheLicenseId.trim()) {
        setFormError(
          `[신청 #${num}] 병원(고객명), Core SN, Cache License ID를 모두 입력해주세요.`
        );
        return;
      }
      if (it.product === 'nLO' && !it.serverCores.trim()) {
        setFormError(
          `[신청 #${num}] Number of Cores in the Server를 선택하거나 입력해주세요.`
        );
        return;
      }
    }

    setStep('confirm');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalSubmit = async () => {
    const trimmedEmail = requesterEmail.trim().toLowerCase();
    const isValidEmail = ALLOWED_EMAIL_DOMAINS.some((d) => trimmedEmail.endsWith(d));
    if (!trimmedEmail || !isValidEmail) {
      setEmailError('로슈 메일 주소(@roche.com / @contractors.roche.com / @external.roche.com)만 신청 가능합니다.');
      return;
    }

    if (isUrgent && !desiredDate) {
      setEmailError('긴급 건으로 체크하신 경우 희망 수령일을 선택해주세요.');
      return;
    }

    const appsScriptUrl = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const appsScriptToken = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!appsScriptUrl) {
      alert('Apps Script URL이 설정되지 않았습니다.');
      return;
    }

    setEmailError('');
    setIsSubmitting(true);

    const todayDate = new Date().toISOString().slice(0, 10);

    try {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const prod = it.product as 'nLO' | 'nPLH';
        setSubmitProgress(`총 ${items.length}건 중 ${i + 1}번째 신청 저장 중...`);

        const { expectedDate } = calculateExpectedReceiptInfo({
          sourceType: 'iris_upgrade',
          productName: prod,
          baseDate: todayDate,
        });

        const payload = {
          request_category: 'Cache -> IRIS 업그레이드',
          division: PRODUCT_RULES[prod].division,
          request_date: todayDate,
          billing_type: 'IRIS업그레이드',
          product_name: prod,
          product_code: PRODUCT_RULES[prod].defaultCode,
          customer_name: it.customerName.trim(),
          core_sn: it.coreSn.trim(),
          cache_license_id: it.cacheLicenseId.trim(),
          server_cores: prod === 'nLO' ? it.serverCores.trim() : null,
          comment: it.comment.trim() || null,
          source_type: 'iris_upgrade',
          requester_email: trimmedEmail,
          expected_date: expectedDate,
          is_urgent: isUrgent,
          desired_date: isUrgent ? desiredDate : '',
        };

        const encodedData = encodeURIComponent(JSON.stringify(payload));
        const submitRes = await fetchJsonp<{ success?: boolean; error?: string }>(
          `${appsScriptUrl}?type=submit&token=${appsScriptToken}&data=${encodedData}`
        );

        if (!submitRes.success) {
          alert(
            `${i + 1}번째 신청(${it.customerName}) 접수 중 오류가 발생했습니다: ${
              submitRes.error || '알 수 없는 오류'
            }`
          );
          setIsSubmitting(false);
          setSubmitProgress('');
          return;
        }
      }

      setSubmittedCount(items.length);
      setStep('submitted');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      alert('네트워크 오류가 발생했습니다. 다시 시도해주세요.');
    } finally {
      setIsSubmitting(false);
      setSubmitProgress('');
    }
  };

  if (step === 'submitted') {
    return (
      <main className="min-h-screen bg-slate-50 py-12 px-4">
        <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
          <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-900">
            Cache → IRIS 업그레이드 신청이 완료되었습니다 (총 {submittedCount}건)
          </h1>
          <p className="text-slate-600 text-sm mt-2">
            입력하신 {submittedCount}건의 정보가 각각 별도의 행으로 관리자 시트에 기록되었으며 담당자에게 알림 메일이 발송되었습니다.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/"
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-xl transition"
            >
              메인 화면으로 돌아가기
            </Link>
            <button
              type="button"
              onClick={() => {
                setItems([createEmptyItem()]);
                setIsUrgent(false);
                setDesiredDate('');
                setReapplyBanner('');
                setStep('form');
              }}
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-xl transition cursor-pointer"
            >
              추가 업그레이드 신청하기
            </button>
          </div>
        </div>
      </main>
    );
  }

  const firstProductForBox = (items.find((it) => it.product)?.product || 'nLO') as string;

  return (
    <main className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-blue-600 mb-4 font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          메인으로 돌아가기
        </Link>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2.5">
              <RefreshCw className="w-6 h-6 text-blue-600" />
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                3. Cache → IRIS 업그레이드 신청
              </h1>
            </div>
            <span className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              신청 건수: {items.length} / {MAX_ITEMS}건
            </span>
          </div>
          <p className="text-xs font-medium text-blue-700 mb-2">
            지원 제품: nLO, nPLH · 한 번에 최대 {MAX_ITEMS}개 병원까지 동시 신청 가능 (시트 및 현황판에는 개별 건으로 등록)
          </p>
          <p className="text-sm text-slate-600 mb-6">
            병원을 선택하면 기존 IRIS 발급 여부를 먼저 확인해 드리며, 미발급 시 업그레이드를 바로 신청할 수 있습니다.
          </p>

          {reapplyBanner && step === 'form' && (
            <div className="mb-6 p-3.5 bg-purple-50 border border-purple-300 rounded-xl flex items-start gap-2.5 text-xs text-purple-950">
              <RotateCcw className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
              <span className="font-medium">{reapplyBanner}</span>
            </div>
          )}

          {step === 'form' ? (
            <div className="space-y-6">
              {items.map((item, index) => {
                const filteredRows = getFilteredRows(item);
                const alreadyHasIris = !!(
                  item.selectedRow && (item.selectedRow.irisUrl || item.selectedRow.irisText)
                );

                return (
                  <div
                    key={item.uid}
                    className="border-2 border-slate-200 rounded-2xl p-5 bg-slate-50/40 space-y-5"
                  >
                    {/* 카드 상단 번호 및 삭제 버튼 */}
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                        <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center">
                          {index + 1}
                        </span>
                        업그레이드 신청 대상 #{index + 1}
                        {item.customerName && (
                          <span className="text-xs font-semibold text-blue-700">
                            ({item.customerName})
                          </span>
                        )}
                      </span>

                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.uid)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          삭제
                        </button>
                      )}
                    </div>

                    {/* 1. 제품 선택 */}
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 mb-2">
                        1. 대상 제품 선택 <span className="text-red-500">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        {(['nLO', 'nPLH'] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => handleProductSelect(item.uid, p)}
                            className={`py-3 rounded-xl text-sm font-bold border transition cursor-pointer ${
                              item.product === p
                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {p} ({p === 'nLO' ? 'navify Lab Operations' : 'navify Pathology Lab Hub'})
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 2. 병원 검색 및 IRIS 기존 발급 여부 조회 */}
                    {item.product && (
                      <div className="border-t border-slate-200 pt-4">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <label className="block text-sm font-semibold text-slate-800">
                            2. 병원(End Customer) 검색 <span className="text-red-500">*</span>
                          </label>
                          {isSheetReady ? (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              검색 준비 완료
                            </span>
                          ) : (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              검색 준비중...
                            </span>
                          )}
                        </div>

                        <div className="relative">
                          <div className="relative">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                            <input
                              type="text"
                              value={item.searchQuery}
                              onFocus={() => updateItem(item.uid, { showSuggestions: true })}
                              onChange={(e) =>
                                updateItem(item.uid, {
                                  searchQuery: e.target.value,
                                  selectedRow: null,
                                  showSuggestions: true,
                                })
                              }
                              placeholder={
                                isSheetReady
                                  ? '병원명, Core SN 또는 Cache License ID 검색'
                                  : '시트 데이터를 불러오는 중입니다. 잠시만 기다려주세요...'
                              }
                              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>

                          {item.showSuggestions && filteredRows.length > 0 && (
                            <ul className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                              {filteredRows.map((row, idx) => {
                                const hasIris = !!(row.irisUrl || row.irisText);
                                return (
                                  <li key={idx}>
                                    <button
                                      type="button"
                                      onClick={() => handleSelectRow(item.uid, item.product, row)}
                                      className="w-full text-left px-4 py-2.5 hover:bg-blue-50 text-sm border-b last:border-b-0 border-slate-100 flex items-center justify-between gap-2"
                                    >
                                      <div>
                                        <div className="font-semibold text-slate-900">
                                          {row.endCustomer}
                                        </div>
                                        <div className="text-xs text-slate-500">
                                          Core SN: {row.coreSn || '-'} · Cache ID:{' '}
                                          {row.cacheLicenseId || '-'}
                                        </div>
                                      </div>
                                      <span
                                        className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                          hasIris
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-amber-100 text-amber-800'
                                        }`}
                                      >
                                        {hasIris ? 'IRIS 발급완료' : '미발급 (신청가능)'}
                                      </span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}

                    {/* 이미 IRIS 라이센스가 발급된 경우 */}
                    {item.selectedRow && alreadyHasIris && (
                      <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 space-y-3">
                        <div className="flex items-start gap-2.5">
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <h2 className="font-bold text-emerald-950 text-sm">
                              해당 병원은 이미 IRIS 라이센스가 발급되어 있습니다!
                            </h2>
                            <p className="text-xs text-emerald-800 mt-1">
                              별도의 업그레이드 신청 없이 아래 링크를 통해 발급된 IRIS 라이센스 파일을 바로 다운로드하실 수 있습니다.
                            </p>
                          </div>
                        </div>

                        <div className="bg-white border border-emerald-200 rounded-xl p-3 text-xs space-y-1 text-slate-700">
                          <div>
                            <b>병원명:</b> {item.selectedRow.endCustomer}
                          </div>
                          <div>
                            <b>Core SN:</b> {item.selectedRow.coreSn || '-'} / <b>Cache ID:</b>{' '}
                            {item.selectedRow.cacheLicenseId || '-'}
                          </div>
                        </div>

                        {item.selectedRow.irisUrl ? (
                          <a
                            href={item.selectedRow.irisUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-xs transition"
                          >
                            <ExternalLink className="w-4 h-4" />
                            발급된 IRIS 라이센스 파일 열기 / 다운로드
                          </a>
                        ) : (
                          <p className="text-xs font-medium text-emerald-900 bg-white px-3 py-2 rounded-lg border border-emerald-200">
                            시트 기록값: {item.selectedRow.irisText}
                          </p>
                        )}
                      </div>
                    )}

                    {/* IRIS 미발급이거나 신규 직접 입력 시 */}
                    {item.product && !alreadyHasIris && (
                      <div className="border-t border-slate-200 pt-4 space-y-4">
                        <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-xs text-blue-900">
                          IRIS 라이센스 미발급 대상입니다. 아래 필수 항목을 확인·입력해주세요.
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            병원명 (End Customer) <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={item.customerName}
                            onChange={(e) =>
                              updateItem(item.uid, { customerName: e.target.value })
                            }
                            placeholder="병원명 입력"
                            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Core SN <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={item.coreSn}
                              onChange={(e) => updateItem(item.uid, { coreSn: e.target.value })}
                              placeholder="Core SN 입력"
                              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Cache License ID <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={item.cacheLicenseId}
                              onChange={(e) =>
                                updateItem(item.uid, { cacheLicenseId: e.target.value })
                              }
                              placeholder="Cache License ID 입력"
                              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                            />
                          </div>
                        </div>

                        {item.product === 'nLO' && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                              Number of Cores in the Server <span className="text-red-500">*</span>
                            </label>
                            <div className="flex flex-wrap gap-2">
                              {NLO_CORE_OPTIONS.map((opt) => {
                                const selected = !item.isCustomCores && item.serverCores === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      updateItem(item.uid, {
                                        isCustomCores: false,
                                        serverCores: opt,
                                      })
                                    }
                                    className={`px-4 py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${
                                      selected
                                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() =>
                                  updateItem(item.uid, {
                                    serverCores: !item.isCustomCores ? '' : item.serverCores,
                                    isCustomCores: true,
                                  })
                                }
                                className={`px-4 py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${
                                  item.isCustomCores
                                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                직접입력
                              </button>
                            </div>
                            {item.isCustomCores && (
                              <input
                                type="text"
                                value={item.serverCores}
                                onChange={(e) =>
                                  updateItem(item.uid, { serverCores: e.target.value })
                                }
                                placeholder="서버 Core 수를 직접 입력하세요"
                                className="mt-2 w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                              />
                            )}
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Comment (추가 요청사항 - 선택)
                          </label>
                          <textarea
                            rows={2}
                            value={item.comment}
                            onChange={(e) => updateItem(item.uid, { comment: e.target.value })}
                            placeholder="업그레이드 예정일이나 전달사항이 있다면 자유롭게 입력해주세요."
                            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* 추가 버튼: '추가 (2/10)' 형태로 다음 추가 번호 표시 */}
              {items.length < MAX_ITEMS && (
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="w-full py-3 border-2 border-dashed border-blue-300 hover:border-blue-500 hover:bg-blue-50/50 text-blue-700 font-semibold text-sm rounded-xl inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  추가 ({items.length + 1}/{MAX_ITEMS})
                </button>
              )}

              {formError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-sm text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleProceedToConfirm}
                className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl shadow-sm transition cursor-pointer"
              >
                입력 내용 최종 확인하기 (총 {items.length}건)
              </button>
            </div>
          ) : (
            /* 최종 확인 및 이메일 입력 단계 */
            <div className="space-y-6">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4 text-sm">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <h2 className="font-bold text-slate-900 text-base">
                    IRIS 업그레이드 신청 내역 확인 (총 {items.length}건)
                  </h2>
                  <span className="text-xs font-semibold text-blue-700">
                    각 건별로 시트 및 현황판에 개별 등록됩니다
                  </span>
                </div>

                <div className="space-y-3">
                  {items.map((it, idx) => {
                    const prod = it.product as 'nLO' | 'nPLH';
                    return (
                      <div
                        key={it.uid}
                        className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                          <span className="font-bold text-slate-900 text-sm">
                            #{idx + 1}. {it.customerName}
                          </span>
                          <span className="font-semibold text-blue-700">
                            {prod} ({PRODUCT_RULES[prod]?.division})
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <span className="text-slate-500">Core SN</span>
                          <span className="col-span-2 font-mono text-slate-900">{it.coreSn}</span>

                          <span className="text-slate-500">Cache License ID</span>
                          <span className="col-span-2 font-mono text-slate-900">
                            {it.cacheLicenseId}
                          </span>

                          {prod === 'nLO' && (
                            <>
                              <span className="text-slate-500">Server Cores</span>
                              <span className="col-span-2 text-slate-900">{it.serverCores}</span>
                            </>
                          )}

                          {it.comment.trim() && (
                            <>
                              <span className="text-slate-500">Comment</span>
                              <span className="col-span-2 text-slate-800 whitespace-pre-wrap">
                                {it.comment}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  신청자 로슈 이메일 주소 (전체 건 공통 적용) <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={requesterEmail}
                  onChange={(e) => {
                    setRequesterEmail(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  placeholder="name@roche.com"
                  className="w-full px-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {emailError && <p className="text-xs text-red-600 mt-1.5">{emailError}</p>}
              </div>

              {/* 예상 수령일 및 긴급 건 체크 독립 박스 */}
              <ExpectedReceiptBox
                sourceType="iris_upgrade"
                productName={firstProductForBox}
                isUrgent={isUrgent}
                onUrgentChange={setIsUrgent}
                desiredDate={desiredDate}
                onDesiredDateChange={setDesiredDate}
              />

              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setStep('form')}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition cursor-pointer"
                >
                  수정하기
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleFinalSubmit}
                  className="flex-2 py-3 px-6 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold rounded-xl shadow-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {isSubmitting
                    ? submitProgress || '제출 중...'
                    : `최종 제출하기 (총 ${items.length}건)`}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 text-center">
          <a
            href={ADMIN_CHAT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-slate-500 hover:text-blue-600"
          >
            문의사항이 있으신가요? 관리자에게 Google Chat으로 문의하기
          </a>
        </div>
      </div>
    </main>
  );
}