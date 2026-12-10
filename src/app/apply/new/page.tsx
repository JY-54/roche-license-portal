'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  PRODUCTS,
  PRODUCT_RULES,
  ProductType,
} from '@/lib/constants';
import { fetchMondayItems, type MondayItemParsed } from '@/lib/monday';
import { fetchCustomerSheetData, type SheetRowParsed } from '@/lib/google-sheets';
import { Search, ArrowLeft, X } from 'lucide-react';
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

const PRODUCT_SIZE_OPTIONS: Record<string, string[]> = {
  nLO: ['S', 'M'],
  nPO: ['XS', 'S'],
  nPLH: ['XS', 'S', 'M'],
  nQP: ['Plus'],
  nA: ['Intermediate'],
};

const NDP_SUB_PRODUCT_OPTIONS = [
  { name: 'Ki-67 (30-9) IA ALGO BREAST SMP', code: '9679022001' },
  { name: 'HER2 DUAL ISH IA ALGO BREAST SMP', code: '9678964001' },
  { name: 'PD-L1 (SP263) IA ALGO NSCLC SMP', code: '9678972001' },
  { name: 'HER2 (4B5) algo breast SMP', code: '9678956001' },
] as const;

const MONDAY_PRODUCT_MATCHERS: Record<ProductType, { short: string; full: string }> = {
  nLO: { short: 'nlo', full: 'navify lab operations' },
  nPO: { short: 'npo', full: 'navify poc operations' },
  nPLH: { short: 'nplh', full: 'navify pathology lab hub' },
  nDP: { short: 'ndp', full: 'navify digital pathology' },
  nQP: { short: 'nqp', full: 'navify quality performance' },
  nM: { short: 'nm', full: 'navify monitoring' },
  nA: { short: 'na', full: 'navify analytics' },
};

function matchesSelectedProduct(systemValue: string, selectedProduct: ProductType | ''): boolean {
  if (!selectedProduct) return true;
  const matcher = MONDAY_PRODUCT_MATCHERS[selectedProduct];
  if (!matcher) return true;

  const raw = String(systemValue || '').trim().toLowerCase();
  if (!raw) return false;

  if (raw.includes(matcher.full)) return true;

  const shortRegex = new RegExp(`(^|[^a-z0-9])${matcher.short}([^a-z0-9]|$)`, 'i');
  return shortRegex.test(raw);
}

export default function NewLicenseApplyPage() {
  const [product, setProduct] = useState<ProductType | ''>('');
  const [gdcCompleted, setGdcCompleted] = useState(false);
  const [comment, setComment] = useState('');

  // nDP 세부 제품 선택 상태
  const [selectedNdpSubProducts, setSelectedNdpSubProducts] = useState<string[]>([]);
  const [isCustomNdpSubProduct, setIsCustomNdpSubProduct] = useState(false);
  const [customNdpSubName, setCustomNdpSubName] = useState('');
  const [customNdpSubCode, setCustomNdpSubCode] = useState('');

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

  const [reapplyBanner, setReapplyBanner] = useState('');
  const skipProductResetRef = useRef(false);

  const [mondayItems, setMondayItems] = useState<MondayItemParsed[]>([]);
  const [sheetRows, setSheetRows] = useState<SheetRowParsed[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [mondayLoaded, setMondayLoaded] = useState(false);
  const [sheetLoaded, setSheetLoaded] = useState(false);

  const [isUrgent, setIsUrgent] = useState(false);
  const [desiredDate, setDesiredDate] = useState('');

  const [sheetUnifiedSearch, setSheetUnifiedSearch] = useState('');
  const [showSheetSuggestions, setShowSheetSuggestions] = useState(false);
  const [isSheetAutoFilled, setIsSheetAutoFilled] = useState(false);

  const [mondayCustSearch, setMondayCustSearch] = useState('');
  const [mondayDistSearch, setMondayDistSearch] = useState('');
  const [selectedMondayItemId, setSelectedMondayItemId] = useState<string | null>(null);

  const [isSummaryStep, setIsSummaryStep] = useState(false);
  const [requesterEmail, setRequesterEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const todayDate = new Date().toISOString().split('T')[0];

  // nDP 선택된 세부 제품명 & 제품번호 자동 계산
  const resolvedNdpSubProductName = useMemo(() => {
    if (product !== 'nDP') return '';
    const names = [...selectedNdpSubProducts];
    if (isCustomNdpSubProduct && customNdpSubName.trim()) {
      names.push(customNdpSubName.trim());
    }
    return names.join(', ');
  }, [product, selectedNdpSubProducts, isCustomNdpSubProduct, customNdpSubName]);

  const resolvedNdpProductCode = useMemo(() => {
    if (product !== 'nDP') return '';
    const codes: string[] = [];
    for (const opt of NDP_SUB_PRODUCT_OPTIONS) {
      if (selectedNdpSubProducts.includes(opt.name)) {
        codes.push(opt.code);
      }
    }
    if (isCustomNdpSubProduct && customNdpSubCode.trim()) {
      codes.push(customNdpSubCode.trim());
    }
    return codes.join(', ');
  }, [product, selectedNdpSubProducts, isCustomNdpSubProduct, customNdpSubCode]);

  const hasAnyNdpSubSelection =
    product === 'nDP' && (selectedNdpSubProducts.length > 0 || isCustomNdpSubProduct);

  useEffect(() => {
    const saved = consumeReapplyPrefillData();
    if (!saved) return;

    const matchedProd = PRODUCTS.find((p) => p === saved.product_name);
    if (matchedProd) {
      skipProductResetRef.current = true;
      setProduct(matchedProd);
      setProductCode(saved.product_code || PRODUCT_RULES[matchedProd].defaultCode);
    } else if (saved.product_code) {
      setProductCode(saved.product_code);
    }

    setBillingType(saved.billing_type === '데모' ? '데모' : '과금');
    setHasMondayInfo('No');
    setCustomerName(saved.customer_name || '');
    setCustomerCode(saved.customer_code || '');
    setDistributorName(saved.distributor_name || '');
    setDistributorCode(saved.distributor_code || '');

    if (saved.sub_product_name) {
      const parts = saved.sub_product_name
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const matchedPresets: string[] = [];
      const leftovers: string[] = [];

      parts.forEach((part) => {
        const found = NDP_SUB_PRODUCT_OPTIONS.find((opt) => opt.name === part);
        if (found) matchedPresets.push(found.name);
        else leftovers.push(part);
      });

      setSelectedNdpSubProducts(matchedPresets);
      if (leftovers.length > 0) {
        setIsCustomNdpSubProduct(true);
        setCustomNdpSubName(leftovers.join(', '));
        if (matchedPresets.length === 0 && saved.product_code) {
          setCustomNdpSubCode(saved.product_code);
        }
      }
    }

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
      setIsSheetAutoFilled(true);
    }

    setReapplyBanner(
      `기존 처리완료 건 [${saved.product_name || '-'}] ${saved.customer_name || ''} 정보를 불러왔습니다. 필요한 부분을 확인·수정한 뒤 제출해주세요.`
    );
  }, []);

  useEffect(() => {
    if (!product) return;
    if (skipProductResetRef.current) {
      skipProductResetRef.current = false;
      return;
    }
    setGdcCompleted(false);
    setSelectedNdpSubProducts([]);
    setIsCustomNdpSubProduct(false);
    setCustomNdpSubName('');
    setCustomNdpSubCode('');
    setLabId('');
    setSize('');
    setIsCustomSize(false);
    setEnglishCustomerName('');
    setProductCode(PRODUCT_RULES[product].defaultCode);
  }, [product]);

  // nDP 세부 제품 체크 상태 변경 시 productCode 자동 동기화
  useEffect(() => {
    if (product !== 'nDP') return;
    if (hasAnyNdpSubSelection) {
      setProductCode(resolvedNdpProductCode);
    } else {
      setProductCode(PRODUCT_RULES.nDP.defaultCode);
    }
  }, [product, hasAnyNdpSubSelection, resolvedNdpProductCode]);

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

  const toggleNdpSubProduct = (name: string) => {
    setSelectedNdpSubProducts((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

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
        if (!uniqueMap.has(key)) uniqueMap.set(key, r);
      }
      if (uniqueMap.size >= 15) break;
    }
    return Array.from(uniqueMap.values());
  }, [sheetUnifiedSearch, sheetRows]);

  const productFilteredMondayItems = useMemo(() => {
    return mondayItems.filter((item) => matchesSelectedProduct(item.productName ?? '', product));
  }, [mondayItems, product]);

  const handleEnglishNameChange = (val: string) => {
    setEnglishCustomerName(val.replace(/[^a-zA-Z0-9\s]/g, ''));
  };

  // 먼데이 자동완성 선택 해제 시 자동 채워진 모든 항목 초기화
  const clearMondayAutoFill = (clearSearchBoxes = false) => {
    setSelectedMondayItemId(null);
    setCustomerName('');
    setCustomerCode('');
    setDistributorName('');
    setDistributorCode('');
    setMonthlyFee(billingType === '데모' ? '0' : '');
    setSize('');
    setIsCustomSize(false);
    setEnglishCustomerName('');
    if (product && !(product === 'nDP' && hasAnyNdpSubSelection)) {
      setProductCode(PRODUCT_RULES[product].defaultCode);
    }
    if (clearSearchBoxes) {
      setMondayCustSearch('');
      setMondayDistSearch('');
    }
  };

  const selectMondayItem = (item: MondayItemParsed) => {
    setSelectedMondayItemId(item.id);
    setCustomerName(item.customerNameKo);
    setMondayCustSearch(item.customerNameKo);
    setDistributorName(item.distributorName);
    setMondayDistSearch(item.distributorName);
    setDistributorCode(item.distributorCode);
    setCustomerCode(item.customerCode);

    if (!(product === 'nDP' && hasAnyNdpSubSelection)) {
      setProductCode(
        item.productCode || (product ? PRODUCT_RULES[product].defaultCode : '')
      );
    }

    setMonthlyFee(item.subscriptionFee || (billingType === '데모' ? '0' : ''));

    setSize('');
    setIsCustomSize(false);
    if (product && PRODUCT_RULES[product].requiresSize && item.size?.trim()) {
      const trimmedSize = item.size.trim();
      setSize(trimmedSize);
      const opts = PRODUCT_SIZE_OPTIONS[product] || [];
      setIsCustomSize(opts.length > 0 && !opts.includes(trimmedSize));
    }

    if (product === 'nDP') {
      setEnglishCustomerName(
        item.customerNameEn ? item.customerNameEn.replace(/[^a-zA-Z0-9\s]/g, '') : ''
      );
    } else {
      setEnglishCustomerName('');
    }
  };

  // 시트 통합검색 선택 해제 시 자동 채워진 모든 항목 초기화
  const clearSheetAutoFill = (clearSearchInput = false) => {
    setIsSheetAutoFilled(false);
    setCustomerName('');
    setCustomerCode('');
    setDistributorName('');
    setDistributorCode('');
    if (clearSearchInput) {
      setSheetUnifiedSearch('');
      setShowSheetSuggestions(false);
    }
  };

  const selectSheetRowUnified = (row: SheetRowParsed) => {
    setCustomerName(row.customerName);
    setCustomerCode(row.customerCode);
    setDistributorName(row.distributorName);
    setDistributorCode(row.distributorCode);
    setSheetUnifiedSearch(`${row.customerName} | ${row.distributorName}`);
    setIsSheetAutoFilled(true);
    setShowSheetSuggestions(false);
  };

  const handleProceedToSummary = () => {
    if (!product) return alert('제품을 선택해주세요.');
    if (product === 'nDP' && isCustomNdpSubProduct) {
      if (!customNdpSubName.trim() || !customNdpSubCode.trim()) {
        return alert('직접입력 세부 제품명과 제품번호를 모두 입력해주세요.');
      }
    }
    if (product === 'nQP' && !labId.trim()) return alert('nQP 제품은 Lab ID가 필수입니다.');
    if (!gdcCompleted) return alert('GDC 생성 완료 여부를 확인하고 체크해주세요.');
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
    const emailCheck = validateRocheEmail(requesterEmail);
    if (!emailCheck.isValid) {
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
    if (comment.trim()) combinedCommentParts.push(comment.trim());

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
      sub_product_name:
        product === 'nDP' && resolvedNdpSubProductName ? resolvedNdpSubProductName : null,
      comment: combinedCommentParts.join(' / ') || null,
      source_type: currentSourceType,
      requester_email: emailCheck.trimmedEmail,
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
        return;
      }

      const submitRes = await submitToAppsScript(payload);
      if (!submitRes.success) {
        alert(submitRes.error);
        return;
      }

      setIsSubmitted(true);
    } catch {
      alert('네트워크 오류가 발생했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <SubmitSuccessView
        title="라이센스 신청이 완료되었습니다"
        description={
          <>
            라이센스 관리자에게 알림이 발송되었습니다. 검수 완료 후 입력하신{' '}
            <strong className="text-slate-900">{requesterEmail}</strong> 주소로 회신됩니다.
          </>
        }
      />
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

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 grid grid-cols-3 gap-y-2.5 text-sm mb-6">
            <span className="text-slate-500">사업부 / 제품</span>
            <span className="col-span-2 font-semibold text-slate-900">
              {division} / {product} ({productCode})
            </span>

            {product === 'nDP' && resolvedNdpSubProductName && (
              <>
                <span className="text-slate-500">세부 제품명</span>
                <span className="col-span-2 text-slate-900">{resolvedNdpSubProductName}</span>
              </>
            )}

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

          <FinalSubmitSection
            emailLabel="라이센스를 회신받을 이메일 주소"
            showDomainHint
            requesterEmail={requesterEmail}
            onEmailChange={(val) => {
              setRequesterEmail(val);
              if (emailError) setEmailError('');
            }}
            emailError={emailError}
            sourceType={hasMondayInfo === 'Yes' ? 'monday' : 'sheets'}
            productName={product}
            isUrgent={isUrgent}
            onUrgentChange={setIsUrgent}
            desiredDate={desiredDate}
            onDesiredDateChange={setDesiredDate}
            isSubmitting={isSubmitting}
            onSubmit={handleFinalSubmit}
          />

          <FormFooterContact />
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <BackToHomeLink label="메인으로" />
        <h1 className="text-2xl font-bold text-slate-900 mb-1">1. 신규 라이센스 신청</h1>
        <p className="text-xs font-medium text-blue-700 mb-6">
          지원 제품: nLO, nPO, nPLH, nDP, nQP, nM, nA
        </p>

        <ReapplyNoticeBanner message={reapplyBanner} />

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
                className={`py-2.5 rounded-lg text-sm font-semibold border transition cursor-pointer ${
                  product === p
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
          <section className="mb-6 p-4 bg-blue-50/60 rounded-xl border border-blue-100 space-y-2.5">
            <label className="block text-sm font-semibold text-slate-800">
              세부 제품명 선택 (선택 입력 · 중복 선택 가능. 미선택시 기본 nDP 제품번호 반영)
            </label>

            <div className="space-y-2">
              {NDP_SUB_PRODUCT_OPTIONS.map((opt) => {
                const checked = selectedNdpSubProducts.includes(opt.name);
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => toggleNdpSubProduct(opt.name)}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border text-left text-sm transition cursor-pointer ${
                      checked
                        ? 'bg-blue-50 border-blue-600 text-blue-950 font-semibold'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {}}
                      className="w-4 h-4 accent-blue-600 pointer-events-none shrink-0"
                    />
                    <span>
                      {opt.name} <span className="text-slate-400 font-normal">|</span>{' '}
                      <span className="font-mono text-xs text-blue-700">{opt.code}</span>
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  const next = !isCustomNdpSubProduct;
                  setIsCustomNdpSubProduct(next);
                  if (!next) {
                    setCustomNdpSubName('');
                    setCustomNdpSubCode('');
                  }
                }}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border text-left text-sm transition cursor-pointer ${
                  isCustomNdpSubProduct
                    ? 'bg-blue-50 border-blue-600 text-blue-950 font-semibold'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isCustomNdpSubProduct}
                  onChange={() => {}}
                  className="w-4 h-4 accent-blue-600 pointer-events-none shrink-0"
                />
                <span>제품명 직접입력</span>
              </button>
            </div>

            {isCustomNdpSubProduct && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 pl-2 border-l-2 border-blue-300">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    세부 제품명 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="세부 제품명 직접 입력"
                    value={customNdpSubName}
                    onChange={(e) => setCustomNdpSubName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    제품번호 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="제품번호 수기 입력"
                    value={customNdpSubCode}
                    onChange={(e) => setCustomNdpSubCode(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>
            )}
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

        {/* Step 2. GDC 생성 완료 확인 */}
        {product && (
          <section className="mb-6">
            <label className="block text-sm font-bold text-slate-800 mb-2">
              Step 2. GDC 생성 완료 확인 <span className="text-red-500">*</span>
            </label>
            <label
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm transition cursor-pointer select-none ${
                gdcCompleted
                  ? 'bg-blue-50 border-blue-600 text-blue-950 font-semibold'
                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <span>
                해당 건 GDC 생성이 완료되었습니다 <span className="text-red-500">*</span>
              </span>
              <input
                type="checkbox"
                checked={gdcCompleted}
                onChange={(e) => setGdcCompleted(e.target.checked)}
                className="w-4 h-4 accent-blue-600 shrink-0 cursor-pointer"
              />
            </label>
          </section>
        )}

        {/* Step 3. 과금 / 데모 선택 */}
        {product && gdcCompleted && (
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
                  className={`py-2.5 rounded-lg text-sm font-semibold border transition cursor-pointer ${
                    billingType === type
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
              Step 4. 먼데이닷컴 Pending 그룹에 해당 건 정보가 기재되어 있나요? <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['Yes', 'No'] as const).map((ans) => (
                <button
                  key={ans}
                  type="button"
                  onClick={() => {
                    setHasMondayInfo(ans);
                    setSelectedMondayItemId(null);
                    setIsSheetAutoFilled(false);
                    setDistributorCode('');
                    setDistributorName('');
                    setCustomerCode('');
                    setCustomerName('');
                    setSheetUnifiedSearch('');
                    setMondayCustSearch('');
                    setMondayDistSearch('');
                    setSize('');
                    setIsCustomSize(false);
                    setEnglishCustomerName('');
                  }}
                  className={`py-2.5 rounded-lg text-sm font-semibold border transition cursor-pointer ${
                    hasMondayInfo === ans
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
                먼데이닷컴 <strong>Pending</strong> 그룹에서{' '}
                {product ? (
                  <strong className="text-blue-700">[{product}]</strong>
                ) : (
                  '선택한 제품'
                )}{' '}
                항목만 필터링하여 검색합니다.
              </span>
              <DataReadyBadge isReady={!loadingData && mondayLoaded} />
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
                      ? `${product || '선택 제품'} 병원/고객명을 입력하세요`
                      : '데이터를 불러오는 중입니다. 잠시만 기다려주세요...'
                  }
                  value={mondayCustSearch}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (selectedMondayItemId) {
                      clearMondayAutoFill(false);
                      setMondayDistSearch('');
                    }
                    setMondayCustSearch(nextVal);
                  }}
                  className="w-full pl-9 pr-9 py-2 border border-slate-300 rounded-lg text-sm"
                />
                {mondayCustSearch && (
                  <button
                    type="button"
                    title="검색 및 자동입력 초기화"
                    onClick={() => clearMondayAutoFill(true)}
                    className="absolute right-2.5 top-2.5 p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              {mondayCustSearch && !selectedMondayItemId && (() => {
                const q = mondayCustSearch.trim().toLowerCase();
                const matched = productFilteredMondayItems.filter(
                  (i) =>
                    (i.customerNameKo || '').toLowerCase().includes(q) ||
                    (i.customerNameEn || '').toLowerCase().includes(q)
                );
                return (
                  <ul className="mt-1 border border-slate-200 rounded-lg bg-white shadow-md max-h-48 overflow-y-auto divide-y">
                    {matched.length === 0 ? (
                      <li className="px-4 py-2.5 text-xs text-slate-500">
                        일치하는 {product} Pending 항목이 없습니다.
                      </li>
                    ) : (
                      matched.map((item) => (
                        <li
                          key={item.id}
                          onClick={() => selectMondayItem(item)}
                          className="px-4 py-2.5 text-sm hover:bg-blue-50 cursor-pointer"
                        >
                          {item.customerNameKo} | {item.distributorName} | {item.productName}
                        </li>
                      ))
                    )}
                  </ul>
                );
              })()}
            </div>

            <div className="relative">
              <label className="block text-sm font-semibold text-slate-800 mb-1">
                대리점명 검색 <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder={`${product || '선택 제품'} 대리점명을 입력하세요`}
                  value={mondayDistSearch}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (selectedMondayItemId) {
                      clearMondayAutoFill(false);
                      setMondayCustSearch('');
                    }
                    setMondayDistSearch(nextVal);
                  }}
                  className="w-full px-3.5 pr-9 py-2 border border-slate-300 rounded-lg text-sm"
                />
                {mondayDistSearch && (
                  <button
                    type="button"
                    title="검색 및 자동입력 초기화"
                    onClick={() => clearMondayAutoFill(true)}
                    className="absolute right-2.5 top-2.5 p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              {mondayDistSearch && !selectedMondayItemId && (() => {
                const q = mondayDistSearch.trim().toLowerCase();
                const matched = productFilteredMondayItems.filter((i) =>
                  (i.distributorName || '').toLowerCase().includes(q)
                );
                return (
                  <ul className="mt-1 border border-slate-200 rounded-lg bg-white shadow-md max-h-48 overflow-y-auto divide-y">
                    {matched.length === 0 ? (
                      <li className="px-4 py-2.5 text-xs text-slate-500">
                        일치하는 {product} Pending 항목이 없습니다.
                      </li>
                    ) : (
                      matched.map((item) => (
                        <li
                          key={item.id}
                          onClick={() => selectMondayItem(item)}
                          className="px-4 py-2.5 text-sm hover:bg-blue-50 cursor-pointer"
                        >
                          {item.distributorName} | {item.customerNameKo} | {item.productName}
                        </li>
                      ))
                    )}
                  </ul>
                );
              })()}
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
                <OptionChipSelector
                  options={PRODUCT_SIZE_OPTIONS[product]}
                  value={size}
                  isCustom={isCustomSize}
                  onSelectOption={(val) => {
                    setIsCustomSize(false);
                    setSize(val);
                  }}
                  onSelectCustom={() => {
                    if (!isCustomSize) setSize('');
                    setIsCustomSize(true);
                  }}
                  onChangeCustom={setSize}
                  customPlaceholder="Size를 직접 입력하세요"
                />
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
              <DataReadyBadge isReady={!loadingData && sheetLoaded} />
            </div>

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
                    const nextVal = e.target.value;
                    if (isSheetAutoFilled) {
                      clearSheetAutoFill(false);
                    }
                    setSheetUnifiedSearch(nextVal);
                    setShowSheetSuggestions(true);
                  }}
                  className="w-full pl-10 pr-9 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {sheetUnifiedSearch && (
                  <button
                    type="button"
                    title="검색 및 자동입력 초기화"
                    onClick={() => clearSheetAutoFill(true)}
                    className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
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
                readOnly
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-slate-100 text-slate-600 cursor-not-allowed"
              />
            </div>

            {product && PRODUCT_RULES[product].requiresSize && PRODUCT_SIZE_OPTIONS[product] && (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Size <span className="text-red-500">*</span>
                </label>
                <OptionChipSelector
                  options={PRODUCT_SIZE_OPTIONS[product]}
                  value={size}
                  isCustom={isCustomSize}
                  allowUnknown
                  onSelectOption={(val) => {
                    setIsCustomSize(false);
                    setSize(val);
                  }}
                  onSelectCustom={() => {
                    if (!isCustomSize) setSize('');
                    setIsCustomSize(true);
                  }}
                  onChangeCustom={setSize}
                  customPlaceholder="Size를 직접 입력하세요"
                />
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

        <FormFooterContact />
      </div>
    </main>
  );
}