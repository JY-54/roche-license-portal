'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  PRODUCTS,
  PRODUCT_RULES,
  ProductType,
  ALLOWED_EMAIL_DOMAINS,
  ADMIN_CHAT_URL,
} from '@/lib/constants';
import { fetchMondayItems, type MondayItemParsed } from '@/lib/monday';
import { fetchJsonp } from '@/lib/jsonp';
import { fetchCustomerSheetData, type SheetRowParsed } from '@/lib/google-sheets';
import { CheckCircle2, MessageCircle, Search, ArrowLeft, RefreshCw, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import ExpectedReceiptBox from '@/components/ExpectedReceiptBox';
import { calculateExpectedReceiptInfo } from '@/lib/schedule';
import type { ReapplySourceItem } from '@/components/ReapplyModal';

const PRODUCT_SIZE_OPTIONS: Record<string, string[]> = {
  nLO: ['S', 'M'],
  nPO: ['XS', 'S'],
  nPLH: ['XS', 'S', 'M'],
  nQP: ['Plus'],
  nA: ['Intermediate'],
};

export default function NewLicenseApplyPage() {
  const [product, setProduct] = useState<ProductType | ''>('');
  const [comment, setComment] = useState('');
  const [subProductName, setSubProductName] = useState('');
  const [labId, setLabId] = useState('');
  const [billingType, setBillingType] = useState<'과금' | '데모' | ''>('');
  const [demoPeriod, setDemoPeriod] = useState('');
  const [hasMondayInfo, setHasMondayInfo] = useState<'Yes' | 'No' | ''>('');

  const [distributorCode, setDistributorCode] = useState('');
  const [distributorName, setDistributorName] = useState('');
  const [customerCode, setCustomerCode] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [productCode, setProductCode] = useState('');
  const [monthlyFee, setMonthlyFee] = useState('');
  const [size, setSize] = useState('');
  const [isCustomSize, setIsCustomSize] = useState(false);
  const [englishCustomerName, setEnglishCustomerName] = useState('');

  // 재신청 불러오기 안내 상태
  const [reapplyBanner, setReapplyBanner] = useState<string>('');
  const skipProductResetRef = useRef(false);

  const [mondayItems, setMondayItems] = useState<MondayItemParsed[]>([]);
  const [sheetRows, setSheetRows] = useState<SheetRowParsed[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [mondayLoaded, setMondayLoaded] = useState(false);
  const [sheetLoaded, setSheetLoaded] = useState(false);

  const [isUrgent, setIsUrgent] = useState(false);
  const [desiredDate, setDesiredDate] = useState('');

  // No(직접 검색) 통합 검색어 상태
  const [sheetUnifiedSearch, setSheetUnifiedSearch] = useState('');
  const [showSheetSuggestions, setShowSheetSuggestions] = useState(false);

  // Yes(먼데이닷컴) 검색어 상태
  const [mondayCustSearch, setMondayCustSearch] = useState('');
  const [mondayDistSearch, setMondayDistSearch] = useState('');

  const [isSummaryStep, setIsSummaryStep] = useState(false);
  const [requesterEmail, setRequesterEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const todayDate = new Date().toISOString().split('T')[0];

  // 기존 처리완료 건 불러오기(reapply=1) 초기 데이터 주입
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('reapply') !== '1') return;

    try {
      const raw = sessionStorage.getItem('reapply_prefill_data');
      if (!raw) return;
      const saved: ReapplySourceItem = JSON.parse(raw);
      sessionStorage.removeItem('reapply_prefill_data');

      const matchedProd = PRODUCTS.find((p) => p === saved.product_name);
      if (matchedProd) {
        skipProductResetRef.current = true;
        setProduct(matchedProd);
        setProductCode(saved.product_code || PRODUCT_RULES[matchedProd].defaultCode);
      } else if (saved.product_code) {
        setProductCode(saved.product_code);
      }

      if (saved.billing_type === '데모') {
        setBillingType('데모');
      } else {
        setBillingType('과금');
      }

      setHasMondayInfo('No');
      setCustomerName(saved.customer_name || '');
      setCustomerCode(saved.customer_code || '');
      setDistributorName(saved.distributor_name || '');
      setDistributorCode(saved.distributor_code || '');
      setSubProductName(saved.sub_product_name || '');
      setEnglishCustomerName(
        saved.english_customer_name
          ? saved.english_customer_name.replace(/[^a-zA-Z0-9\s]/g, '')
          : ''
      );

      if (saved.size && matchedProd) {
        const trimmedSize = saved.size.trim();
        setSize(trimmedSize);
        const opts = PRODUCT_SIZE_OPTIONS[matchedProd] || [];
        setIsCustomSize(opts.length > 0 && !opts.includes(trimmedSize) && trimmedSize !== '모름');
      }

      if (saved.customer_name || saved.distributor_name) {
        setSheetUnifiedSearch(
          [saved.customer_name, saved.distributor_name].filter(Boolean).join(' | ')
        );
      }

      setReapplyBanner(
        `기존 처리완료 건 [${saved.product_name || '-'}] ${saved.customer_name || ''} 정보를 불러왔습니다. 필요한 부분을 확인·수정한 뒤 제출해주세요.`
      );
    } catch {
      // ignore parse errors
    }
  }, []);

  useEffect(() => {
    if (!product) return;
    if (skipProductResetRef.current) {
      skipProductResetRef.current = false;
      return;
    }
    setSubProductName('');
    setLabId('');
    setSize('');
    setIsCustomSize(false);
    setEnglishCustomerName('');
    setProductCode(PRODUCT_RULES[product].defaultCode);
  }, [product]);

  useEffect(() => {
    if (product === 'nDP' && hasMondayInfo === 'No') {
      if (subProductName.trim().length > 0) {
        setProductCode('');
      } else {
        setProductCode(PRODUCT_RULES.nDP.defaultCode);
      }
    }
  }, [product, subProductName, hasMondayInfo]);

  useEffect(() => {
    if (hasMondayInfo === 'Yes' && !mondayLoaded) {
      setLoadingData(true);
      fetchMondayItems()
        .then((items) => setMondayItems(items))
        .finally(() => {
          setLoadingData(false);
          setMondayLoaded(true);
        });
    } else if (hasMondayInfo === 'No' && !sheetLoaded) {
      setLoadingData(true);
      fetchCustomerSheetData()
        .then((rows) => setSheetRows(rows))
        .finally(() => {
          setLoadingData(false);
          setSheetLoaded(true);
        });
    }
  }, [hasMondayInfo, mondayLoaded, sheetLoaded]);

  // No(직접 검색) 통합 검색 필터링 (고객명 또는 대리점명 기준)
  const filteredSheetRows = useMemo(() => {
    const q = sheetUnifiedSearch.trim().toLowerCase();
    if (!q) return [];
    const uniqueMap = new Map<string, SheetRowParsed>();
    for (const r of sheetRows) {
      if (
        r.customerName.toLowerCase().includes(q) ||
        r.distributorName.toLowerCase().includes(q) ||
        r.customerCode.toLowerCase().includes(q) ||
        r.distributorCode.toLowerCase().includes(q)
      ) {
        const key = `${r.customerCode}_${r.customerName}_${r.distributorCode}_${r.distributorName}`;
        if (!uniqueMap.has(key)) {
          uniqueMap.set(key, r);
        }
      }
      if (uniqueMap.size >= 15) break;
    }
    return Array.from(uniqueMap.values());
  }, [sheetUnifiedSearch, sheetRows]);

  const handleEnglishNameChange = (val: string) => {
    const sanitized = val.replace(/[^a-zA-Z0-9\s]/g, '');
    setEnglishCustomerName(sanitized);
  };

  const selectMondayItem = (item: MondayItemParsed) => {
    setCustomerName(item.customerNameKo);
    setMondayCustSearch(item.customerNameKo);
    setDistributorName(item.distributorName);
    setMondayDistSearch(item.distributorName);
    setDistributorCode(item.distributorCode);
    setCustomerCode(item.customerCode);
    if (item.productCode) setProductCode(item.productCode);
    if (item.subscriptionFee) setMonthlyFee(item.subscriptionFee);

    setSize('');
    setIsCustomSize(false);
    if (product && PRODUCT_RULES[product].requiresSize && item.size && item.size.trim()) {
      const trimmedSize = item.size.trim();
      setSize(trimmedSize);
      const opts = PRODUCT_SIZE_OPTIONS[product] || [];
      setIsCustomSize(opts.length > 0 && !opts.includes(trimmedSize));
    }

    if (product === 'nDP') {
      setEnglishCustomerName(
        item.customerNameEn ? item.customerNameEn.replace(/[^a-zA-Z0-9\s]/g, '') : ''
      );
    }
  };

  const selectSheetRowUnified = (row: SheetRowParsed) => {
    setCustomerName(row.customerName);
    setCustomerCode(row.customerCode);
    setDistributorName(row.distributorName);
    setDistributorCode(row.distributorCode);
    setSheetUnifiedSearch(`${row.customerName} | ${row.distributorName}`);
    setShowSheetSuggestions(false);
  };

  const handleProceedToSummary = () => {
    if (!product) return alert('제품을 선택해주세요.');
    if (product === 'nQP' && !labId.trim()) return alert('nQP 제품은 Lab ID가 필수입니다.');
    if (!billingType) return alert('과금 또는 데모를 선택해주세요.');
    if (billingType === '데모' && !demoPeriod.trim()) {
      return alert('데모 선택 시 평가기간을 입력해주세요. (예: 90일)');
    }
    if (!hasMondayInfo) return alert('먼데이닷컴 정보 기재 여부를 선택해주세요.');
    if (!distributorCode.trim() || !distributorName.trim() || !customerCode.trim() || !customerName.trim()) {
      return alert('고객명, 고객번호, 대리점명, 대리점번호를 모두 입력해주세요.');
    }
    if (!productCode.trim()) return alert('제품번호를 입력해주세요.');
    if (PRODUCT_RULES[product].requiresSize && !size.trim()) {
      return alert('Size를 선택하거나 입력해주세요.');
    }
    if (product === 'nDP' && !englishCustomerName.trim()) {
      return alert('nDP 제품은 영문 고객명이 필수입니다.');
    }
    setIsSummaryStep(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalSubmit = async () => {
    const trimmedEmail = requesterEmail.trim().toLowerCase();
    const isValid = ALLOWED_EMAIL_DOMAINS.some((domain) => trimmedEmail.endsWith(domain));

    if (!trimmedEmail || !isValid) {
      setEmailError('로슈 메일 주소만 신청 가능합니다.');
      return;
    }

    if (isUrgent && !desiredDate) {
      setEmailError('긴급 건으로 체크하신 경우 희망 수령일을 선택해주세요.');
      return;
    }

    setEmailError('');
    setIsSubmitting(true);

    const currentSourceType = hasMondayInfo === 'Yes' ? 'monday' : 'sheets';
    const { expectedDate } = calculateExpectedReceiptInfo({
      sourceType: currentSourceType,
      productName: product,
    });

    const combinedCommentParts: string[] = [];
    if (billingType === '데모' && demoPeriod.trim()) {
      combinedCommentParts.push(`평가기간: ${demoPeriod.trim()}`);
    }
    if (comment.trim()) {
      combinedCommentParts.push(comment.trim());
    }
    const finalComment = combinedCommentParts.join(' / ');

    const payload = {
      division: PRODUCT_RULES[product as ProductType].division,
      request_date: todayDate,
      billing_type: billingType,
      demo_period: billingType === '데모' ? demoPeriod.trim() : null,
      product_name: product,
      product_code: productCode.trim(),
      distributor_code: distributorCode.trim(),
      distributor_name: distributorName.trim(),
      customer_code: customerCode.trim(),
      customer_name: customerName.trim(),
      monthly_fee: hasMondayInfo === 'Yes' ? (monthlyFee.trim() || null) : (billingType === '데모' ? '0' : null),
      size: PRODUCT_RULES[product as ProductType].requiresSize ? size.trim() : null,
      english_customer_name: product === 'nDP' ? englishCustomerName.trim() : null,
      lab_id: product === 'nQP' ? labId.trim() : null,
      sub_product_name: product === 'nDP' && subProductName.trim() ? subProductName.trim() : null,
      comment: finalComment || null,
      source_type: hasMondayInfo === 'Yes' ? 'monday' : 'sheets',
      requester_email: trimmedEmail,
      expected_date: expectedDate,
      is_urgent: isUrgent,
      desired_date: isUrgent ? desiredDate : '',
    };

    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok) {
        alert(result.error || '신청 처리 중 오류가 발생했습니다.');
        setIsSubmitting(false);
        return;
      }

      const appsScriptUrl = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
      const appsScriptToken = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
      if (!appsScriptUrl) {
        alert('Apps Script URL이 설정되지 않았습니다.');
        setIsSubmitting(false);
        return;
      }

      const encodedData = encodeURIComponent(JSON.stringify(payload));
      const submitRes = await fetchJsonp<{ success?: boolean; error?: string; id?: string }>(
        `${appsScriptUrl}?type=submit&token=${appsScriptToken}&data=${encodedData}`
      );
      if (!submitRes.success) {
        alert(submitRes.error || '시트 저장 및 메일 발송 중 오류가 발생했습니다.');
        setIsSubmitting(false);
        return;
      }

      setIsSubmitted(true);
      setIsSubmitting(false);
    } catch {
      alert('네트워크 오류가 발생했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
          <CheckCircle2 className="w-14 h-14 text-green-600 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-900">라이센스 신청이 완료되었습니다</h2>
          <p className="text-sm text-slate-600 mt-2">
            라이센스 관리자에게 알림이 발송되었습니다. 검수 완료 후 입력하신{' '}
            <strong className="text-slate-900">{requesterEmail}</strong> 주소로 회신됩니다.
          </p>
          <Link
            href="/"
            className="inline-block mt-6 px-6 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
          >
            메인 화면으로 돌아가기
          </Link>
        </div>
      </div>
    );
  }

  if (isSummaryStep && product) {
    const division = PRODUCT_RULES[product].division;
    return (
      <main className="min-h-screen bg-slate-50 py-10 px-4">
        <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
          <button
            type="button"
            onClick={() => setIsSummaryStep(false)}
            className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 mb-4 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> 이전 단계로 수정하기
          </button>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">신청 내역 최종 확인</h1>
          <p className="text-sm text-slate-600 mb-6">
            입력하신 내용을 확인하신 후 아래 이메일 주소를 입력하여 최종 제출해주세요.
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 grid grid-cols-3 gap-y-2.5 text-sm">
            <span className="text-slate-500">사업부 / 제품</span>
            <span className="col-span-2 font-semibold text-slate-900">
              {division} / {product} ({productCode})
            </span>

            <span className="text-slate-500">신청일</span>
            <span className="col-span-2 text-slate-900">{todayDate}</span>

            <span className="text-slate-500">과금 / 데모</span>
            <span className="col-span-2 text-slate-900">
              {billingType}
              {billingType === '데모' && demoPeriod.trim() ? ` (평가기간: ${demoPeriod.trim()})` : ''}
            </span>

            <span className="text-slate-500">대리점</span>
            <span className="col-span-2 text-slate-900">
              {distributorName} ({distributorCode})
            </span>

            <span className="text-slate-500">고객</span>
            <span className="col-span-2 font-semibold text-slate-900">
              {customerName} ({customerCode})
            </span>

            {englishCustomerName && (
              <>
                <span className="text-slate-500">영문 고객명</span>
                <span className="col-span-2 text-slate-900">{englishCustomerName}</span>
              </>
            )}

            {size && (
              <>
                <span className="text-slate-500">Size</span>
                <span className="col-span-2 text-slate-900">{size}</span>
              </>
            )}

            {hasMondayInfo === 'Yes' && monthlyFee && (
              <>
                <span className="text-slate-500">월 금액</span>
                <span className="col-span-2 text-slate-900">{monthlyFee}</span>
              </>
            )}

            {comment.trim() && (
              <>
                <span className="text-slate-500">Comment</span>
                <span className="col-span-2 text-slate-800 whitespace-pre-wrap">{comment}</span>
              </>
            )}
          </div>

          <div className="mt-6">
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              라이센스를 회신받을 이메일 주소 <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              placeholder="name@roche.com"
              value={requesterEmail}
              onChange={(e) => {
                setRequesterEmail(e.target.value);
                if (emailError) setEmailError('');
              }}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-blue-600"
            />
            <p className="text-xs text-slate-500 mt-1">
              허용 도메인: @roche.com, @contractors.roche.com, @external.roche.com
            </p>
            {emailError && (
              <p className="text-xs font-semibold text-red-600 mt-1.5">{emailError}</p>
            )}
          </div>

          <div className="mt-6">
            <ExpectedReceiptBox
              sourceType={hasMondayInfo === 'Yes' ? 'monday' : 'sheets'}
              productName={product}
              isUrgent={isUrgent}
              onUrgentChange={setIsUrgent}
              desiredDate={desiredDate}
              onDesiredDateChange={setDesiredDate}
            />
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleFinalSubmit}
            className="w-full mt-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white font-semibold rounded-xl transition cursor-pointer"
          >
            {isSubmitting ? '제출 중...' : '최종 제출하기'}
          </button>

          <FooterContact />
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <Link href="/" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 mb-4">
          <ArrowLeft className="w-4 h-4" /> 메인으로
        </Link>
        <h1 className="text-2xl font-bold text-slate-900 mb-1">1. 신규 라이센스 신청</h1>
        <p className="text-xs font-medium text-blue-700 mb-6">
          지원 제품: nLO, nPO, nPLH, nDP, nQP, nM, nA
        </p>

        {reapplyBanner && (
          <div className="mb-6 p-3.5 bg-purple-50 border border-purple-300 rounded-xl flex items-start gap-2.5 text-xs text-purple-950">
            <RotateCcw className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
            <span className="font-medium">{reapplyBanner}</span>
          </div>
        )}

        {/* Step 1. 제품 선택 */}
        <section className="mb-6">
          <label className="block text-sm font-bold text-slate-800 mb-2">
            Step 1. 제품 선택 <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {PRODUCTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProduct(p)}
                className={`py-2.5 rounded-lg text-sm font-semibold border transition cursor-pointer ${product === p
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
              >
                {p}
              </button>
            ))}
          </div>
        </section>

        {product === 'nDP' && (
          <section className="mb-6 p-4 bg-blue-50/60 rounded-xl border border-blue-100">
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              세부 제품명 (선택 입력)
            </label>
            <input
              type="text"
              placeholder="예: Ki-67 (30-9) ALGO BREAST IVD"
              value={subProductName}
              onChange={(e) => setSubProductName(e.target.value)}
              className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm"
            />
          </section>
        )}

        {product === 'nQP' && (
          <section className="mb-6 p-4 bg-blue-50/60 rounded-xl border border-blue-100">
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              Lab ID <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Lab ID를 입력하세요"
              value={labId}
              onChange={(e) => setLabId(e.target.value)}
              className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm"
            />
          </section>
        )}

        {/* Step 3. 과금 / 데모 선택 */}
        {product && (
          <section className="mb-6">
            <label className="block text-sm font-bold text-slate-800 mb-2">
              Step 3. 과금 / 데모 선택 <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['과금', '데모'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setBillingType(type);
                    if (type === '데모') {
                      if (!monthlyFee) setMonthlyFee('0');
                    } else {
                      setDemoPeriod('');
                    }
                  }}
                  className={`py-2.5 rounded-lg text-sm font-semibold border transition cursor-pointer ${billingType === type
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                >
                  {type}
                </button>
              ))}
            </div>

            {billingType === '데모' && (
              <div className="mt-3 p-4 bg-blue-50/60 border border-blue-200 rounded-xl">
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  평가기간 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="ex. 90일"
                  value={demoPeriod}
                  onChange={(e) => setDemoPeriod(e.target.value)}
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}
          </section>
        )}

        {/* Step 4. 먼데이닷컴 기재 여부 */}
        {billingType && (
          <section className="mb-8">
            <label className="block text-sm font-bold text-slate-800 mb-2">
              Step 4. 먼데이닷컴에 해당 건 정보가 기재되어 있나요? <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['Yes', 'No'] as const).map((ans) => (
                <button
                  key={ans}
                  type="button"
                  onClick={() => {
                    setHasMondayInfo(ans);
                    setDistributorCode('');
                    setDistributorName('');
                    setCustomerCode('');
                    setCustomerName('');
                    setSheetUnifiedSearch('');
                    setMondayCustSearch('');
                    setMondayDistSearch('');
                    setSize('');
                    setIsCustomSize(false);
                  }}
                  className={`py-2.5 rounded-lg text-sm font-semibold border transition cursor-pointer ${hasMondayInfo === ans
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                >
                  {ans} ({ans === 'Yes' ? '먼데이닷컴 자동완성' : '직접 검색 입력'})
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Yes: 먼데이닷컴 자동완성 */}
        {hasMondayInfo === 'Yes' && (
          <div className="space-y-5 border-t border-slate-200 pt-6">
            <div className="bg-slate-100 px-4 py-2.5 rounded-lg text-xs text-slate-700 flex items-center justify-between gap-2">
              <span>
                먼데이닷컴 <strong>Pending</strong> 그룹 항목을 실시간으로 검색합니다.
              </span>
              {!loadingData && mondayLoaded ? (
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
              <label className="block text-sm font-semibold text-slate-800 mb-1">
                고객명 검색 (한국어 기준) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder={
                    !loadingData && mondayLoaded
                      ? '병원/고객명을 입력하세요'
                      : '데이터를 불러오는 중입니다. 잠시만 기다려주세요...'
                  }
                  value={mondayCustSearch}
                  onChange={(e) => setMondayCustSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              {mondayCustSearch && mondayCustSearch !== customerName && (
                <ul className="mt-1 border border-slate-200 rounded-lg bg-white shadow-md max-h-48 overflow-y-auto divide-y">
                  {mondayItems
                    .filter((i) => {
                      const q = mondayCustSearch.trim().toLowerCase();
                      return (
                        (i.customerNameKo || '').toLowerCase().includes(q) ||
                        (i.customerNameEn || '').toLowerCase().includes(q)
                      );
                    })
                    .map((item) => (
                      <li
                        key={item.id}
                        onClick={() => selectMondayItem(item)}
                        className="px-4 py-2.5 text-sm hover:bg-blue-50 cursor-pointer"
                      >
                        {item.customerNameKo} | {item.distributorName} | {item.productName}
                      </li>
                    ))}
                </ul>
              )}
            </div>

            <div className="relative">
              <label className="block text-sm font-semibold text-slate-800 mb-1">
                대리점명 검색 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="대리점명을 입력하세요"
                value={mondayDistSearch}
                onChange={(e) => setMondayDistSearch(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
              />
              {mondayDistSearch && mondayDistSearch !== distributorName && (
                <ul className="mt-1 border border-slate-200 rounded-lg bg-white shadow-md max-h-48 overflow-y-auto divide-y">
                  {mondayItems
                    .filter((i) =>
                      (i.distributorName || '')
                        .toLowerCase()
                        .includes(mondayDistSearch.trim().toLowerCase())
                    )
                    .map((item) => (
                      <li
                        key={item.id}
                        onClick={() => selectMondayItem(item)}
                        className="px-4 py-2.5 text-sm hover:bg-blue-50 cursor-pointer"
                      >
                        {item.distributorName} | {item.customerNameKo} | {item.productName}
                      </li>
                    ))}
                </ul>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 text-sm">
              <div>
                <span className="text-xs text-slate-500 block">대리점번호</span>
                <input
                  type="text"
                  value={distributorCode}
                  onChange={(e) => setDistributorCode(e.target.value)}
                  className="w-full mt-1 px-3 py-1.5 bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <span className="text-xs text-slate-500 block">고객번호</span>
                <input
                  type="text"
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value)}
                  className="w-full mt-1 px-3 py-1.5 bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <span className="text-xs text-slate-500 block">제품번호</span>
                <input
                  type="text"
                  value={productCode}
                  onChange={(e) => setProductCode(e.target.value)}
                  className="w-full mt-1 px-3 py-1.5 bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <span className="text-xs text-slate-500 block">월금액 (자동완성)</span>
                <input
                  type="text"
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(e.target.value)}
                  className="w-full mt-1 px-3 py-1.5 bg-white border border-slate-300 rounded"
                />
              </div>
            </div>

            {product && PRODUCT_RULES[product].requiresSize && PRODUCT_SIZE_OPTIONS[product] && (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Size <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {PRODUCT_SIZE_OPTIONS[product].map((opt) => {
                    const selected = !isCustomSize && size === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setIsCustomSize(false);
                          setSize(opt);
                        }}
                        className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${selected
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
                    onClick={() => {
                      if (!isCustomSize) setSize('');
                      setIsCustomSize(true);
                    }}
                    className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${isCustomSize
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                  >
                    직접 입력
                  </button>
                </div>
                {isCustomSize && (
                  <input
                    type="text"
                    placeholder="Size를 직접 입력하세요"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full mt-2 px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                )}
              </div>
            )}

            {product === 'nDP' && (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  영문 고객명 (특수문자 입력 불가) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={englishCustomerName}
                  onChange={(e) => handleEnglishNameChange(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            )}
          </div>
        )}

        {/* No: 통합 검색 및 자동완성 */}
        {hasMondayInfo === 'No' && (
          <div className="space-y-5 border-t border-slate-200 pt-6">
            <div className="bg-blue-50 px-4 py-3 rounded-xl text-xs text-blue-900 border border-blue-200 flex items-center justify-between gap-2">
              <span className="font-medium">
                고객명 또는 대리점명 검색 시 고객번호, 대리점번호 자동완성이 가능합니다.
              </span>
              {!loadingData && sheetLoaded ? (
                <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  검색 준비 완료
                </span>
              ) : (
                <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white text-amber-700 border border-amber-300">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  검색 준비중...
                </span>
              )}
            </div>

            {/* 통합 검색 입력란 */}
            <div className="relative">
              <label className="block text-sm font-semibold text-slate-800 mb-1">
                고객명 / 대리점명 통합 검색 <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder={
                    !loadingData && sheetLoaded
                      ? '고객명 또는 대리점명을 입력하세요 (예: 서울대학교병원, 세브란스 등)'
                      : '데이터를 불러오는 중입니다. 잠시만 기다려주세요...'
                  }
                  value={sheetUnifiedSearch}
                  onFocus={() => setShowSheetSuggestions(true)}
                  onChange={(e) => {
                    setSheetUnifiedSearch(e.target.value);
                    setShowSheetSuggestions(true);
                  }}
                  className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {showSheetSuggestions && filteredSheetRows.length > 0 && (
                <ul className="absolute z-10 w-full mt-1 border border-slate-200 rounded-xl bg-white shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
                  {filteredSheetRows.map((row, idx) => (
                    <li
                      key={idx}
                      onClick={() => selectSheetRowUnified(row)}
                      className="px-4 py-2.5 text-sm hover:bg-blue-50 cursor-pointer"
                    >
                      <div className="font-semibold text-slate-900">
                        {row.customerName}{' '}
                        <span className="text-slate-400 font-normal">|</span>{' '}
                        <span className="text-blue-700">{row.distributorName}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        고객번호: {row.customerCode} · 대리점번호: {row.distributorCode}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* 자동완성 결과 4개 필드 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  고객명 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="통합 검색 선택 시 자동완성"
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  고객번호 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value)}
                  placeholder="통합 검색 선택 시 자동완성"
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  대리점명 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={distributorName}
                  onChange={(e) => setDistributorName(e.target.value)}
                  placeholder="통합 검색 선택 시 자동완성"
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  대리점번호 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={distributorCode}
                  onChange={(e) => setDistributorCode(e.target.value)}
                  placeholder="통합 검색 선택 시 자동완성"
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">
                제품번호 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={productCode}
                readOnly={!(product === 'nDP' && subProductName.trim().length > 0)}
                onChange={(e) => setProductCode(e.target.value)}
                placeholder={
                  product === 'nDP' && subProductName.trim().length > 0
                    ? '세부 제품명에 해당하는 제품번호를 수기 입력하세요'
                    : ''
                }
                className={`w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm ${!(product === 'nDP' && subProductName.trim().length > 0)
                    ? 'bg-slate-100 text-slate-600 cursor-not-allowed'
                    : 'bg-white'
                  }`}
              />
            </div>

            {/* Size 선택 ('모름' + '직접 입력' 포함) */}
            {product && PRODUCT_RULES[product].requiresSize && PRODUCT_SIZE_OPTIONS[product] && (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Size <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {PRODUCT_SIZE_OPTIONS[product].map((opt) => {
                    const selected = !isCustomSize && size === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setIsCustomSize(false);
                          setSize(opt);
                        }}
                        className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${selected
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
                    onClick={() => {
                      setIsCustomSize(false);
                      setSize('모름');
                    }}
                    className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${!isCustomSize && size === '모름'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                  >
                    모름
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isCustomSize) setSize('');
                      setIsCustomSize(true);
                    }}
                    className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${isCustomSize
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                  >
                    직접 입력
                  </button>
                </div>
                {isCustomSize && (
                  <input
                    type="text"
                    placeholder="Size를 직접 입력하세요"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full mt-2 px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                )}
              </div>
            )}

            {product === 'nDP' && (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  영문 고객명 (특수문자 입력 불가) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="예: Asan Medical Center"
                  value={englishCustomerName}
                  onChange={(e) => handleEnglishNameChange(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            )}
          </div>
        )}

        {hasMondayInfo && (
          <>
            <div className="mt-6">
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Comment (추가 요청사항 - 선택)
              </label>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="긴급 요청, 특이사항 등 담당자에게 전달할 내용이 있다면 입력해주세요."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="button"
              onClick={handleProceedToSummary}
              className="w-full mt-6 py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl shadow-sm transition cursor-pointer"
            >
              저장 및 최종 확인
            </button>
          </>
        )}

        <FooterContact />
      </div>
    </main>
  );
}

function FooterContact() {
  return (
    <div className="mt-8 pt-5 border-t border-slate-200 text-center">
      <a
        href={ADMIN_CHAT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-blue-600 font-medium"
      >
        <MessageCircle className="w-4 h-4" />
        관리자에게 문의하기 (Google Chat)
      </a>
    </div>
  );
}