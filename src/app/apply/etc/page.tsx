'use client';

import { useState, useEffect } from 'react';
import {
  ReapplyNoticeBanner,
  BackToHomeLink,
  FormFooterContact,
  SubmitSuccessView,
  FinalSubmitSection,
} from '@/components/FormCommon';
import {
  validateRocheEmail,
  consumeReapplyPrefillData,
  submitToAppsScript,
} from '@/lib/apply-helpers';
import type { ReapplySourceItem } from '@/components/ReapplyModal';
import { calculateExpectedReceiptInfo } from '@/lib/schedule';
import { FileQuestion, AlertCircle, Building2 } from 'lucide-react';

export default function EtcReapplyPage() {
  const [sourceItem, setSourceItem] = useState<ReapplySourceItem | null>(null);
  const [reapplyBanner, setReapplyBanner] = useState('');

  // 자유 기재 필드 (직접 접근 시에도 입력 가능하도록 기본값 지원)
  const [customerName, setCustomerName] = useState('');
  const [productName, setProductName] = useState('');
  const [freeContent, setFreeContent] = useState('');

  const [isUrgent, setIsUrgent] = useState(false);
  const [desiredDate, setDesiredDate] = useState('');
  const [requesterEmail, setRequesterEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  useEffect(() => {
    const saved = consumeReapplyPrefillData();
    if (!saved) return;

    setSourceItem(saved);
    setCustomerName(saved.customer_name || '');
    setProductName(saved.product_name || '');
    setReapplyBanner(
      `기존 처리완료 건 [${saved.product_name || '-'}] ${saved.customer_name || ''} 정보를 불러왔습니다. 발생한 이슈나 요청 사항을 자유롭게 적어주세요.`
    );
  }, []);

  const handleSubmit = async () => {
    setFormError('');
    setEmailError('');

    if (!freeContent.trim()) {
      setFormError('이슈 및 요청 내용을 자유롭게 입력해주세요.');
      return;
    }

    const emailCheck = validateRocheEmail(requesterEmail);
    if (!emailCheck.isValid) {
      setEmailError(emailCheck.errorMessage);
      return;
    }

    if (isUrgent && !desiredDate) {
      setEmailError('긴급 건으로 체크하신 경우 희망 수령일을 선택해주세요.');
      return;
    }

    setIsSubmitting(true);
    const todayDate = new Date().toISOString().slice(0, 10);
    const { expectedDate } = calculateExpectedReceiptInfo({
      sourceType: 'etc_reapply',
      productName: productName || 'nLO',
      baseDate: todayDate,
    });

    const payload = {
      request_category: '기타 재신청/이슈 요청',
      division: sourceItem?.division || '',
      request_date: todayDate,
      billing_type: '기타요청',
      product_name: productName.trim() || '기타',
      product_code: sourceItem?.product_code || '',
      distributor_code: sourceItem?.distributor_code || '',
      distributor_name: sourceItem?.distributor_name || '',
      customer_code: sourceItem?.customer_code || '',
      customer_name: customerName.trim() || '(직접 입력)',
      size: sourceItem?.size || null,
      english_customer_name: sourceItem?.english_customer_name || null,
      sub_product_name: sourceItem?.sub_product_name || null,
      source_item_id: sourceItem?.id || '',
      comment: freeContent.trim(),
      source_type: 'etc_reapply',
      requester_email: emailCheck.trimmedEmail,
      expected_date: expectedDate,
      is_urgent: isUrgent,
      desired_date: isUrgent ? desiredDate : '',
    };

    try {
      const submitRes = await submitToAppsScript(payload);
      if (!submitRes.success) {
        alert(submitRes.error);
        return;
      }
      setIsSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      alert('네트워크 오류가 발생했습니다. 다시 시도해주세요.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <SubmitSuccessView
        title="기타 라이센스 요청이 접수되었습니다"
        description={
          <>
            입력하신 내용이 관리자 시트에 기록되었으며 담당자에게 알림 메일이 발송되었습니다. 검토 후{' '}
            <strong className="text-slate-900">{requesterEmail}</strong> 주소로 회신됩니다.
          </>
        }
      />
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <BackToHomeLink />

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
          <div className="flex items-center gap-2.5 mb-1">
            <FileQuestion className="w-6 h-6 text-purple-600" />
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              5. 기타 (이슈·예외 건 자유 신청)
            </h1>
          </div>
          <p className="text-sm text-slate-600 mb-6">
            1~4번 양식에 해당하지 않는 이슈 발생 시 요청 내용을 자유롭게 작성하고 라이센스를 수령할 이메일 주소를 입력해주세요.
          </p>

          <ReapplyNoticeBanner message={reapplyBanner} />

          <div className="space-y-6">
            {/* 기존 처리완료 건 요약 카드 (재신청으로 진입한 경우 자동 표시) */}
            {sourceItem ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 text-sm">
                  <Building2 className="w-4 h-4 text-purple-600" />
                  <span>참조된 기존 라이센스 정보</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-700 pt-1">
                  <div>
                    <span className="text-slate-500">고객명: </span>
                    <strong>{sourceItem.customer_name || '-'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">제품명: </span>
                    <strong className="text-blue-700">{sourceItem.product_name || '-'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">대리점: </span>
                    <span>{sourceItem.distributor_name || '-'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">기존 신청번호: </span>
                    <span className="font-mono">{sourceItem.id}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    고객명(병원명) <span className="text-slate-400 font-normal">(선택)</span>
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="예: 서울대학교병원"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    제품명 <span className="text-slate-400 font-normal">(선택)</span>
                  </label>
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="예: nLO, nDP 등"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
            )}

            {/* 자유 요청 내용 입력 */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                이슈 및 요청 내용 (자유 기재) <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={6}
                value={freeContent}
                onChange={(e) => {
                  setFreeContent(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="발생한 이슈 상황, 필요한 라이센스 조치 내용, 서버/키 관련 참고사항 등을 자유롭게 적어주세요."
                className="w-full px-4 py-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            {formError && (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-sm text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* 이메일 입력 + 예상 수령일 + 제출 버튼 (공통 컴포넌트 재사용) */}
            <FinalSubmitSection
              emailLabel="라이센스를 수령할 로슈 이메일 주소"
              showDomainHint
              requesterEmail={requesterEmail}
              onEmailChange={(val) => {
                setRequesterEmail(val);
                if (emailError) setEmailError('');
              }}
              emailError={emailError}
              sourceType="etc_reapply"
              productName={productName || 'nLO'}
              isUrgent={isUrgent}
              onUrgentChange={setIsUrgent}
              desiredDate={desiredDate}
              onDesiredDateChange={setDesiredDate}
              isSubmitting={isSubmitting}
              submitButtonText="기타 요청 제출하기"
              onSubmit={handleSubmit}
            />
          </div>
        </div>

        <FormFooterContact
          text="문의사항이 있으신가요? 관리자에게 Google Chat으로 문의하기"
          withBorder={false}
        />
      </div>
    </main>
  );
}