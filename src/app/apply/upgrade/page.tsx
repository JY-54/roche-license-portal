'use client';

import { useState, useEffect } from 'react';
import { PRODUCT_RULES } from '@/lib/constants';
import { fetchJsonp } from '@/lib/jsonp';
import { calculateExpectedReceiptInfo } from '@/lib/schedule';
import {
  DataReadyBadge,
  ReapplyNoticeBanner,
  BackToHomeLink,
  FormFooterContact,
  SubmitSuccessView,
  OptionChipSelector,
  FinalSubmitSection,
} from '@/components/FormCommon';
import {
  validateRocheEmail,
  consumeReapplyPrefillData,
  submitToAppsScript,
} from '@/lib/apply-helpers';
import {
  CheckCircle2,
  AlertCircle,
  Search,
  ExternalLink,
  RefreshCw,
  Plus,
  Trash2,
  X,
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
  isAutoFilled: boolean;
  allowSeparateApply: boolean;
  customerName: string;
  coreSn: string;
  cacheLicenseId: string;
  serverCores: string;
  isCustomCores: boolean;
  comment: string;
}

const MAX_ITEMS = 10;
const NLO_CORE_OPTIONS = ['16', '32'];
const SEPARATE_IRIS_ADMIN_LABEL = '기존 IRIS 라이센스와 별도 건 신청';

/** 구글 드라이브 파일/문서로 연결되는 실제 URL이 있을 때만 링크를 반환 ('발급대기' 등 단순 텍스트 제외) */
function getIrisDriveUrl(row?: IrisSheetRow | null): string {
  if (!row) return '';
  const candidates = [row.irisUrl, row.irisText].map((v) => (v || '').trim());
  for (const candidate of candidates) {
    if (/^https?:\/\/(drive|docs)\.google\.com\//i.test(candidate)) {
      return candidate;
    }
  }
  return '';
}

function createEmptyItem(): UpgradeFormItem {
  return {
    uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    product: '',
    searchQuery: '',
    showSuggestions: false,
    selectedRow: null,
    isAutoFilled: false,
    allowSeparateApply: false,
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

  const [items, setItems] = useState<UpgradeFormItem[]>(() => [createEmptyItem()]);
  const [reapplyBanner, setReapplyBanner] = useState('');

  const [isUrgent, setIsUrgent] = useState(false);
  const [desiredDate, setDesiredDate] = useState('');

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
      .finally(() => setIsSheetReady(true));
  }, []);

  useEffect(() => {
    const saved = consumeReapplyPrefillData();
    if (saved) {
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
          isAutoFilled: Boolean(saved.customer_name || saved.customer_code),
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
      return;
    }

    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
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
          isAutoFilled: Boolean(qCustomer || qCoreSn || qCacheId),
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
          isAutoFilled: true,
          allowSeparateApply: false,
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

  const clearItemAutoFill = (uid: string, clearSearchInput = false) => {
    updateItem(uid, {
      selectedRow: null,
      isAutoFilled: false,
      allowSeparateApply: false,
      customerName: '',
      coreSn: '',
      cacheLicenseId: '',
      serverCores: '',
      isCustomCores: false,
      ...(clearSearchInput ? { searchQuery: '', showSuggestions: false } : {}),
    });
    setFormError('');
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
      isAutoFilled: false,
      allowSeparateApply: false,
      searchQuery: '',
      showSuggestions: false,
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
    if (product === 'nLO' && row.coresCount?.trim()) {
      const trimmedCores = row.coresCount.trim();
      nextCores = trimmedCores;
      nextIsCustom = !NLO_CORE_OPTIONS.includes(trimmedCores);
    }

    updateItem(uid, {
      selectedRow: row,
      isAutoFilled: true,
      allowSeparateApply: false,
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
      const irisDriveUrl = getIrisDriveUrl(it.selectedRow);
      const alreadyHasIris = !!irisDriveUrl;

      if (!it.product) {
        return setFormError(`[신청 #${num}] 대상 제품(nLO 또는 nPLH)을 선택해주세요.`);
      }
      if (alreadyHasIris && !it.allowSeparateApply) {
        return setFormError(
          `[신청 #${num}] ${it.selectedRow?.endCustomer} 병원은 이미 IRIS 라이센스 파일이 존재합니다. 다른 별도 시스템 건이라면 안내 박스의 새로 신청 체크박스를 선택해주세요.`
        );
      }
      if (!it.customerName.trim() || !it.coreSn.trim() || !it.cacheLicenseId.trim()) {
        return setFormError(
          `[신청 #${num}] 병원(고객명), Core SN, Cache License ID를 모두 입력해주세요.`
        );
      }
      if (it.product === 'nLO' && !it.serverCores.trim()) {
        return setFormError(
          `[신청 #${num}] Number of Cores in the Server를 선택하거나 입력해주세요.`
        );
      }
    }

    setStep('confirm');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalSubmit = async () => {
    const emailCheck = validateRocheEmail(requesterEmail);
    if (!emailCheck.isValid) {
      setEmailError(emailCheck.errorMessage);
      return;
    }
    if (isUrgent && !desiredDate) {
      setEmailError('긴급 건으로 체크하신 경우 희망 수령일을 선택해주세요.');
      return;
    }

    setEmailError('');
    setIsSubmitting(true);

    const todayDate = new Date().toISOString().slice(0, 10);

    try {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const prod = it.product as 'nLO' | 'nPLH';
        const alreadyHasIris = !!getIrisDriveUrl(it.selectedRow);
        const isSeparateIrisApply = alreadyHasIris && it.allowSeparateApply;

        setSubmitProgress(`총 ${items.length}건 중 ${i + 1}번째 신청 저장 중...`);

        const { expectedDate } = calculateExpectedReceiptInfo({
          sourceType: 'iris_upgrade',
          productName: prod,
          baseDate: todayDate,
        });

        const trimmedComment = it.comment.trim();
        const combinedComment = isSeparateIrisApply
          ? trimmedComment
            ? `[${SEPARATE_IRIS_ADMIN_LABEL}] ${trimmedComment}`
            : `[${SEPARATE_IRIS_ADMIN_LABEL}]`
          : trimmedComment || null;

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
          comment: combinedComment,
          source_type: 'iris_upgrade',
          requester_email: emailCheck.trimmedEmail,
          expected_date: expectedDate,
          is_urgent: isUrgent,
          desired_date: isUrgent ? desiredDate : '',
        };

        const submitRes = await submitToAppsScript(payload);
        if (!submitRes.success) {
          alert(`${i + 1}번째 신청(${it.customerName}) 접수 중 오류: ${submitRes.error}`);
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
      <SubmitSuccessView
        title={`Cache → IRIS 업그레이드 신청이 완료되었습니다 (총 ${submittedCount}건)`}
        description={`입력하신 ${submittedCount}건의 정보가 각각 별도의 행으로 관리자 시트에 기록되었으며 담당자에게 알림 메일이 발송되었습니다.`}
        secondaryActionLabel="추가 업그레이드 신청하기"
        onSecondaryAction={() => {
          setItems([createEmptyItem()]);
          setIsUrgent(false);
          setDesiredDate('');
          setReapplyBanner('');
          setStep('form');
        }}
      />
    );
  }

  const firstProductForBox = (items.find((it) => it.product)?.product || 'nLO') as string;

  return (
    <main className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <BackToHomeLink />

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

          {step === 'form' && <ReapplyNoticeBanner message={reapplyBanner} />}

          {step === 'form' ? (
            <div className="space-y-6">
              {items.map((item, index) => {
                const filteredRows = getFilteredRows(item);
                const irisDriveUrl = getIrisDriveUrl(item.selectedRow);
                const alreadyHasIris = !!irisDriveUrl;

                return (
                  <div
                    key={item.uid}
                    className="border-2 border-slate-200 rounded-2xl p-5 bg-slate-50/40 space-y-5"
                  >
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

                    {/* 2. 병원 검색 */}
                    {item.product && (
                      <div className="border-t border-slate-200 pt-4">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <label className="block text-sm font-semibold text-slate-800">
                            2. 병원(End Customer) 검색 <span className="text-red-500">*</span>
                          </label>
                          <DataReadyBadge isReady={isSheetReady} />
                        </div>

                        <div className="relative">
                          <div className="relative">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                            <input
                              type="text"
                              value={item.searchQuery}
                              onFocus={() => updateItem(item.uid, { showSuggestions: true })}
                              onChange={(e) => {
                                const nextVal = e.target.value;
                                if (item.selectedRow || item.isAutoFilled) {
                                  updateItem(item.uid, {
                                    searchQuery: nextVal,
                                    selectedRow: null,
                                    isAutoFilled: false,
                                    allowSeparateApply: false,
                                    customerName: '',
                                    coreSn: '',
                                    cacheLicenseId: '',
                                    serverCores: '',
                                    isCustomCores: false,
                                    showSuggestions: true,
                                  });
                                  setFormError('');
                                } else {
                                  updateItem(item.uid, {
                                    searchQuery: nextVal,
                                    showSuggestions: true,
                                  });
                                }
                              }}
                              placeholder={
                                isSheetReady
                                  ? '병원명, Core SN 또는 Cache License ID 검색'
                                  : '시트 데이터를 불러오는 중입니다. 잠시만 기다려주세요...'
                              }
                              className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            {item.searchQuery && (
                              <button
                                type="button"
                                title="검색 및 자동입력 초기화"
                                onClick={() => clearItemAutoFill(item.uid, true)}
                                className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          {item.showSuggestions && filteredRows.length > 0 && (
                            <ul className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                              {filteredRows.map((row, idx) => {
                                const hasIris = !!getIrisDriveUrl(row);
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

                    {/* 이미 IRIS 라이센스(구글 드라이브 링크)가 발급된 경우 */}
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
                            <b>제품명:</b> {item.selectedRow.productNameRaw || item.product} /{' '}
                            <b>병원명:</b> {item.selectedRow.endCustomer}
                          </div>
                          <div>
                            <b>Core SN:</b> {item.selectedRow.coreSn || '-'} / <b>Cache ID:</b>{' '}
                            {item.selectedRow.cacheLicenseId || '-'}
                          </div>
                        </div>

                        <a
                          href={irisDriveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-xs transition"
                        >
                          <ExternalLink className="w-4 h-4" />
                          발급된 IRIS 라이센스 파일 열기 / 다운로드
                        </a>

                        {/* 별도 건 예외 신청 체크박스 */}
                        <div className="pt-3 border-t border-emerald-200">
                          <label className="flex items-start gap-2.5 cursor-pointer select-none bg-white/90 hover:bg-white p-3 rounded-xl border border-emerald-300 transition">
                            <input
                              type="checkbox"
                              checked={item.allowSeparateApply}
                              onChange={(e) => {
                                updateItem(item.uid, { allowSeparateApply: e.target.checked });
                                setFormError('');
                              }}
                              className="w-4 h-4 mt-0.5 accent-blue-600 shrink-0"
                            />
                            <span className="text-xs font-semibold text-slate-800 leading-relaxed">
                              조회된 기존 IRIS 내역과 다른 별도 시스템(타 Core SN·타 부서 등) 건이므로 새로 신청합니다
                            </span>
                          </label>
                        </div>
                      </div>
                    )}

                    {/* IRIS 미발급이거나, 예외 진행 체크박스를 선택한 경우 */}
                    {item.product && (!alreadyHasIris || item.allowSeparateApply) && (
                      <div className="border-t border-slate-200 pt-4 space-y-4">
                        <div
                          className={`rounded-xl p-3 text-xs border ${
                            alreadyHasIris && item.allowSeparateApply
                              ? 'bg-amber-50 border-amber-200 text-amber-900 font-medium'
                              : 'bg-blue-50/70 border-blue-200 text-blue-900'
                          }`}
                        >
                          {alreadyHasIris && item.allowSeparateApply
                            ? '기존 IRIS 라이센스와 별도 건으로 신청합니다. 새로 신청할 대상 시스템의 Core SN, Cache License ID 등 정보를 정확히 확인·수정해주세요.'
                            : 'IRIS 라이센스 미발급 대상입니다. 아래 필수 항목을 확인·입력해주세요.'}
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
                            <OptionChipSelector
                              options={NLO_CORE_OPTIONS}
                              value={item.serverCores}
                              isCustom={item.isCustomCores}
                              onSelectOption={(opt) =>
                                updateItem(item.uid, {
                                  isCustomCores: false,
                                  serverCores: opt,
                                })
                              }
                              onSelectCustom={() =>
                                updateItem(item.uid, {
                                  serverCores: !item.isCustomCores ? '' : item.serverCores,
                                  isCustomCores: true,
                                })
                              }
                              onChangeCustom={(val) =>
                                updateItem(item.uid, { serverCores: val })
                              }
                              customPlaceholder="서버 Core 수를 직접 입력하세요"
                            />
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
                    const isSeparateIrisApply =
                      !!getIrisDriveUrl(it.selectedRow) && it.allowSeparateApply;
                    return (
                      <div
                        key={it.uid}
                        className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 text-sm">
                              #{idx + 1}. {it.customerName}
                            </span>
                            {isSeparateIrisApply && (
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                {SEPARATE_IRIS_ADMIN_LABEL}
                              </span>
                            )}
                          </div>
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

              <FinalSubmitSection
                emailLabel="신청자 로슈 이메일 주소 (전체 건 공통 적용)"
                requesterEmail={requesterEmail}
                onEmailChange={(val) => {
                  setRequesterEmail(val);
                  if (emailError) setEmailError('');
                }}
                emailError={emailError}
                sourceType="iris_upgrade"
                productName={firstProductForBox}
                isUrgent={isUrgent}
                onUrgentChange={setIsUrgent}
                desiredDate={desiredDate}
                onDesiredDateChange={setDesiredDate}
                isSubmitting={isSubmitting}
                submitButtonText={`최종 제출하기 (총 ${items.length}건)`}
                submittingText={submitProgress || '제출 중...'}
                onBack={() => setStep('form')}
                onSubmit={handleFinalSubmit}
              />
            </div>
          )}
        </div>

        <FormFooterContact
          text="문의사항이 있으신가요? 관리자에게 Google Chat으로 문의하기"
          withBorder={false}
        />
      </div>
    </main>
  );
}