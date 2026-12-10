'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ADMIN_CHAT_URL } from '@/lib/constants';
import ExpectedReceiptBox from '@/components/ExpectedReceiptBox';
import {
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  MessageCircle,
  ArrowLeft,
  Send,
  Search,
  X,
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

/** 6. Size / Server Cores 등 선택 버튼 + '모름' / '직접 입력' 공통 컴포넌트 */
export function OptionChipSelector({
  options,
  value,
  isCustom,
  onSelectOption,
  onSelectCustom,
  onChangeCustom,
  allowUnknown = false,
  customPlaceholder = '직접 입력하세요',
  activeColor = 'blue',
  compact = false,
}: {
  options: string[];
  value: string;
  isCustom: boolean;
  onSelectOption: (val: string) => void;
  onSelectCustom: () => void;
  onChangeCustom: (val: string) => void;
  allowUnknown?: boolean;
  customPlaceholder?: string;
  activeColor?: 'blue' | 'slate';
  compact?: boolean;
}) {
  const activeClass =
    activeColor === 'slate'
      ? 'bg-slate-800 border-slate-800 text-white shadow-xs'
      : 'bg-blue-600 border-blue-600 text-white shadow-xs';
  const inactiveClass =
    'bg-white text-slate-700 border-slate-300 hover:bg-slate-50';
  const sizeClass = compact
    ? 'px-3 py-1.5 text-xs font-semibold rounded-lg'
    : 'px-4 py-2 text-sm font-medium rounded-xl';

  return (
    <div>
      <div className={`flex flex-wrap ${compact ? 'gap-1.5' : 'gap-2'}`}>
        {options.map((opt) => {
          const selected = !isCustom && value === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onSelectOption(opt)}
              className={`${sizeClass} border transition cursor-pointer ${
                selected ? activeClass : inactiveClass
              }`}
            >
              {opt}
            </button>
          );
        })}

        {allowUnknown && (
          <button
            type="button"
            onClick={() => onSelectOption('모름')}
            className={`${sizeClass} border transition cursor-pointer ${
              !isCustom && value === '모름' ? activeClass : inactiveClass
            }`}
          >
            모름
          </button>
        )}

        <button
          type="button"
          onClick={onSelectCustom}
          className={`${sizeClass} border transition cursor-pointer ${
            isCustom ? activeClass : inactiveClass
          }`}
        >
          직접 입력
        </button>
      </div>

      {isCustom && (
        <input
          type="text"
          placeholder={customPlaceholder}
          value={value}
          onChange={(e) => onChangeCustom(e.target.value)}
          className="w-full mt-2 px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm"
        />
      )}
    </div>
  );
}

/** 7. 최종 확인 단계 공통 섹션 (이메일 입력 + 예상 수령일 박스 + 수정/제출 버튼) */
export function FinalSubmitSection({
  emailLabel = '신청자 로슈 이메일 주소',
  showDomainHint = false,
  requesterEmail,
  onEmailChange,
  emailError,
  sourceType,
  productName,
  isUrgent,
  onUrgentChange,
  desiredDate,
  onDesiredDateChange,
  isSubmitting,
  submitButtonText = '최종 제출하기',
  submittingText = '제출 중...',
  onBack,
  backButtonText = '수정하기',
  onSubmit,
}: {
  emailLabel?: string;
  showDomainHint?: boolean;
  requesterEmail: string;
  onEmailChange: (val: string) => void;
  emailError: string;
  sourceType: string;
  productName: string;
  isUrgent: boolean;
  onUrgentChange: (val: boolean) => void;
  desiredDate: string;
  onDesiredDateChange: (val: string) => void;
  isSubmitting: boolean;
  submitButtonText?: string;
  submittingText?: string;
  onBack?: () => void;
  backButtonText?: string;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <label className="block text-sm font-semibold text-slate-800 mb-1.5">
          {emailLabel} <span className="text-red-500">*</span>
        </label>
        <input
          type="email"
          value={requesterEmail}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="name@roche.com"
          className="w-full px-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {showDomainHint && (
          <p className="text-xs text-slate-500 mt-1">
            허용 도메인: @roche.com, @contractors.roche.com, @external.roche.com
          </p>
        )}
        {emailError && (
          <p className="text-xs font-semibold text-red-600 mt-1.5">{emailError}</p>
        )}
      </div>

      {sourceType !== 'etc_reapply' && sourceType !== 'reapply' && (
        <ExpectedReceiptBox
          sourceType={sourceType}
          productName={productName}
          isUrgent={isUrgent}
          onUrgentChange={onUrgentChange}
          desiredDate={desiredDate}
          onDesiredDateChange={onDesiredDateChange}
        />
      )}

      {onBack ? (
        <div className="flex gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onBack}
            className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition cursor-pointer"
          >
            {backButtonText}
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onSubmit}
            className="flex-2 py-3 px-6 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold rounded-xl shadow-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {isSubmitting ? submittingText : submitButtonText}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onSubmit}
          className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white font-semibold rounded-xl transition cursor-pointer"
        >
          {isSubmitting ? submittingText : submitButtonText}
        </button>
      )}
    </div>
  );
}

/** 8. 통합검색 자동완성 + 선택 해제/지우기 시 자동 초기화 컴포넌트 */
export function AutocompleteSearchInput<T>({
  value,
  onChangeValue,
  isSelected,
  onClearSelection,
  onClearAll,
  suggestions,
  renderSuggestion,
  onSelectSuggestion,
  placeholder,
  emptyMessage,
  showSearchIcon = true,
  inputClassName = 'py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500',
  dropdownPosition = 'absolute',
  dropdownZIndex = 'z-10',
  dropdownMaxHeight = 'max-h-56',
  open,
  onOpenChange,
}: {
  value: string;
  onChangeValue: (nextVal: string) => void;
  isSelected: boolean;
  onClearSelection: () => void;
  onClearAll: () => void;
  suggestions: T[];
  renderSuggestion: (item: T, index: number) => React.ReactNode;
  onSelectSuggestion: (item: T) => void;
  placeholder: string;
  emptyMessage?: string;
  showSearchIcon?: boolean;
  inputClassName?: string;
  dropdownPosition?: 'absolute' | 'static';
  dropdownZIndex?: string;
  dropdownMaxHeight?: string;
  open?: boolean;
  onOpenChange?: (nextOpen: boolean) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [internalOpen, setInternalOpen] = useState(false);

  const isOpen = open !== undefined ? open : internalOpen;
  const setIsOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setInternalOpen(next);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  });

  const shouldRenderDropdown = emptyMessage
    ? isOpen && value.trim().length > 0 && !isSelected
    : isOpen && suggestions.length > 0;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        {showSearchIcon && (
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
        )}
        <input
          type="text"
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            const nextVal = e.target.value;
            if (isSelected) {
              onClearSelection();
            }
            onChangeValue(nextVal);
            setIsOpen(true);
          }}
          placeholder={placeholder}
          className={`w-full ${showSearchIcon ? 'pl-10' : 'px-3.5'} pr-9 bg-white border border-slate-300 text-sm ${inputClassName}`}
        />
        {value && (
          <button
            type="button"
            title="검색 및 자동입력 초기화"
            onClick={() => {
              onClearAll();
              setIsOpen(false);
            }}
            className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {shouldRenderDropdown && (
        <ul
          className={`${
            dropdownPosition === 'absolute' ? `absolute ${dropdownZIndex} w-full` : ''
          } mt-1 bg-white border border-slate-200 rounded-xl shadow-lg ${dropdownMaxHeight} overflow-y-auto divide-y divide-slate-100`}
        >
          {suggestions.length === 0 && emptyMessage ? (
            <li className="px-4 py-2.5 text-xs text-slate-500">{emptyMessage}</li>
          ) : (
            suggestions.map((item, idx) => (
              <li
                key={idx}
                onClick={() => {
                  onSelectSuggestion(item);
                  setIsOpen(false);
                }}
                className="cursor-pointer"
              >
                {renderSuggestion(item, idx)}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

/** 9. 제품 선택 버튼 그리드 공통 컴포넌트 */
export function ProductButtonGrid<T extends string>({
  products,
  selectedProduct,
  onSelect,
  renderLabel,
  gridClassName = 'grid-cols-4 sm:grid-cols-7 gap-2',
  buttonClassName = 'py-2.5 rounded-lg text-sm font-semibold',
}: {
  products: readonly T[];
  selectedProduct: T | '';
  onSelect: (product: T) => void;
  renderLabel?: (product: T) => React.ReactNode;
  gridClassName?: string;
  buttonClassName?: string;
}) {
  return (
    <div className={`grid ${gridClassName}`}>
      {products.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onSelect(p)}
          className={`${buttonClassName} border transition cursor-pointer ${
            selectedProduct === p
              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          {renderLabel ? renderLabel(p) : p}
        </button>
      ))}
    </div>
  );
}

/** 10. 고객명 / 고객번호 / 대리점명 / 대리점번호 2x2 입력 그리드 공통 컴포넌트 */
export function CustomerBasicFieldsGrid({
  customerName,
  onCustomerNameChange,
  customerCode,
  onCustomerCodeChange,
  distributorName,
  onDistributorNameChange,
  distributorCode,
  onDistributorCodeChange,
  withCardWrapper = false,
  inputRoundedClass = 'rounded-lg',
  labels = {
    customerName: '고객명',
    customerCode: '고객번호',
    distributorName: '대리점명',
    distributorCode: '대리점번호',
  },
  placeholders = {
    customerName: '통합 검색 선택 시 자동완성',
    customerCode: '통합 검색 선택 시 자동완성',
    distributorName: '통합 검색 선택 시 자동완성',
    distributorCode: '통합 검색 선택 시 자동완성',
  },
  distributorRequired = true,
}: {
  customerName: string;
  onCustomerNameChange: (val: string) => void;
  customerCode: string;
  onCustomerCodeChange: (val: string) => void;
  distributorName: string;
  onDistributorNameChange: (val: string) => void;
  distributorCode: string;
  onDistributorCodeChange: (val: string) => void;
  withCardWrapper?: boolean;
  inputRoundedClass?: string;
  labels?: {
    customerName: string;
    customerCode: string;
    distributorName: string;
    distributorCode: string;
  };
  placeholders?: {
    customerName: string;
    customerCode: string;
    distributorName: string;
    distributorCode: string;
  };
  distributorRequired?: boolean;
}) {
  return (
    <div
      className={
        withCardWrapper
          ? 'grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200'
          : 'grid grid-cols-1 sm:grid-cols-2 gap-3'
      }
    >
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          {labels.customerName} <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={customerName}
          onChange={(e) => onCustomerNameChange(e.target.value)}
          placeholder={placeholders.customerName}
          className={`w-full px-3.5 py-2 bg-white border border-slate-300 ${inputRoundedClass} text-sm`}
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          {labels.customerCode} <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={customerCode}
          onChange={(e) => onCustomerCodeChange(e.target.value)}
          placeholder={placeholders.customerCode}
          className={`w-full px-3.5 py-2 bg-white border border-slate-300 ${inputRoundedClass} text-sm`}
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          {labels.distributorName}{' '}
          {distributorRequired ? (
            <span className="text-red-500">*</span>
          ) : (
            <span>(선택)</span>
          )}
        </label>
        <input
          type="text"
          value={distributorName}
          onChange={(e) => onDistributorNameChange(e.target.value)}
          placeholder={placeholders.distributorName}
          className={`w-full px-3.5 py-2 bg-white border border-slate-300 ${inputRoundedClass} text-sm`}
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          {labels.distributorCode}{' '}
          {distributorRequired ? (
            <span className="text-red-500">*</span>
          ) : (
            <span>(선택)</span>
          )}
        </label>
        <input
          type="text"
          value={distributorCode}
          onChange={(e) => onDistributorCodeChange(e.target.value)}
          placeholder={placeholders.distributorCode}
          className={`w-full px-3.5 py-2 bg-white border border-slate-300 ${inputRoundedClass} text-sm`}
        />
      </div>
    </div>
  );
}