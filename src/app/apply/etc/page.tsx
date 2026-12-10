'use client';

import { useState, useEffect, useRef } from 'react';
import {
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
import { fetchJsonp } from '@/lib/jsonp';
import type { ReapplySourceItem } from '@/components/ReapplyModal';
import { calculateExpectedReceiptInfo } from '@/lib/schedule';
import { FileQuestion, RotateCcw, AlertCircle, Building2, ImagePlus, X } from 'lucide-react';

interface AttachedScreenshot {
  id: string;
  file: File;
  previewUrl: string;
}

interface UploadedFileMeta {
  uploadId: string;
  name: string;
  mimeType: string;
  totalChunks: number;
}

const MAX_SCREENSHOTS = 3;
const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10MB
const CHUNK_CHAR_SIZE = 1500;

/**
 * 이미지 파일을 읽어 Base64 문자열로 변환합니다.
 * 500KB를 초과하는 고해상도 스크린샷은 최대 1600px JPEG로 자동 경량화하여 JSONP 청크 업로드를 빠르게 처리합니다.
 */
async function prepareImageBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  const readAsDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('파일을 읽는 중 오류가 발생했습니다.'));
      reader.readAsDataURL(blob);
    });

  const originalDataUrl = await readAsDataUrl(file);

  if (file.size <= 500 * 1024) {
    const commaIdx = originalDataUrl.indexOf(',');
    return {
      base64: commaIdx !== -1 ? originalDataUrl.slice(commaIdx + 1) : originalDataUrl,
      mimeType: file.type || 'image/png',
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const commaIdx = originalDataUrl.indexOf(',');
        resolve({
          base64: commaIdx !== -1 ? originalDataUrl.slice(commaIdx + 1) : originalDataUrl,
          mimeType: file.type || 'image/png',
        });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const commaIdx = compressedDataUrl.indexOf(',');
      resolve({
        base64: commaIdx !== -1 ? compressedDataUrl.slice(commaIdx + 1) : compressedDataUrl,
        mimeType: 'image/jpeg',
      });
    };
    img.onerror = () => {
      const commaIdx = originalDataUrl.indexOf(',');
      resolve({
        base64: commaIdx !== -1 ? originalDataUrl.slice(commaIdx + 1) : originalDataUrl,
        mimeType: file.type || 'image/png',
      });
    };
    img.src = originalDataUrl;
  });
}

export default function EtcReapplyPage() {
  const [sourceItem, setSourceItem] = useState<ReapplySourceItem | null>(null);

  // 자유 기재 필드 (직접 접근 시에도 입력 가능하도록 기본값 지원)
  const [customerName, setCustomerName] = useState('');
  const [productName, setProductName] = useState('');
  const [freeContent, setFreeContent] = useState('');

  // 스크린샷 첨부 상태 (최대 3장)
  const [screenshots, setScreenshots] = useState<AttachedScreenshot[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isUrgent, setIsUrgent] = useState(false);
  const [desiredDate, setDesiredDate] = useState('');
  const [requesterEmail, setRequesterEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  useEffect(() => {
    let saved = consumeReapplyPrefillData();
    if (!saved) {
      try {
        const raw = sessionStorage.getItem('etc_reapply_source_item');
        if (raw) {
          sessionStorage.removeItem('etc_reapply_source_item');
          saved = JSON.parse(raw);
        }
      } catch {
        // storage 파싱 실패 무시
      }
    }
    if (!saved) return;

    setSourceItem(saved);
    setCustomerName(saved.customer_name || '');
    setProductName(saved.product_name || '');
  }, []);

  // 언마운트 시 미리보기 ObjectURL 해제
  useEffect(() => {
    return () => {
      screenshots.forEach((sc) => URL.revokeObjectURL(sc.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addScreenshotFiles = (incomingFiles: File[]) => {
    if (incomingFiles.length === 0) return;

    const imageFiles = incomingFiles.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length < incomingFiles.length) {
      alert('이미지 파일(PNG, JPG, GIF, WEBP 등 스크린샷)만 첨부할 수 있습니다.');
    }
    if (imageFiles.length === 0) return;

    const oversized = imageFiles.find((f) => f.size > MAX_RAW_FILE_BYTES);
    if (oversized) {
      alert(`파일 크기가 너무 큽니다: ${oversized.name} (10MB 이하 이미지로 첨부해주세요.)`);
      return;
    }

    setScreenshots((prev) => {
      const remainingSlots = MAX_SCREENSHOTS - prev.length;
      if (remainingSlots <= 0) {
        alert(`스크린샷은 최대 ${MAX_SCREENSHOTS}장까지 첨부할 수 있습니다.`);
        return prev;
      }
      if (imageFiles.length > remainingSlots) {
        alert(`스크린샷은 최대 ${MAX_SCREENSHOTS}장까지 첨부 가능하여 앞의 ${remainingSlots}장만 추가됩니다.`);
      }
      const toAdd = imageFiles.slice(0, remainingSlots).map((file, idx) => ({
        id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...prev, ...toAdd];
    });
  };

  const removeScreenshot = (targetId: string) => {
    setScreenshots((prev) => {
      const target = prev.find((sc) => sc.id === targetId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((sc) => sc.id !== targetId);
    });
  };

  const handlePasteImage = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedImages: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const blobFile = item.getAsFile();
        if (blobFile) {
          const ext = blobFile.type.split('/')[1] || 'png';
          const namedFile = new File(
            [blobFile],
            `screenshot_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}_${i + 1}.${ext}`,
            { type: blobFile.type }
          );
          pastedImages.push(namedFile);
        }
      }
    }
    if (pastedImages.length > 0) {
      e.preventDefault();
      addScreenshotFiles(pastedImages);
    }
  };

  const uploadScreenshotsInChunks = async (): Promise<UploadedFileMeta[]> => {
    if (screenshots.length === 0) return [];

    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) throw new Error('서버 연동 설정(APPS_SCRIPT_URL)이 누락되었습니다.');

    const metas: UploadedFileMeta[] = [];

    for (let fIdx = 0; fIdx < screenshots.length; fIdx++) {
      const sc = screenshots[fIdx];
      setUploadProgressText(`스크린샷 업로드 중... (${fIdx + 1}/${screenshots.length})`);

      const { base64, mimeType } = await prepareImageBase64(sc.file);
      const totalChunks = Math.ceil(base64.length / CHUNK_CHAR_SIZE);
      const uploadId = `etc_${Date.now()}_${fIdx}_${Math.random().toString(36).slice(2, 7)}`;

      for (let cIdx = 0; cIdx < totalChunks; cIdx++) {
        const chunk = base64.slice(cIdx * CHUNK_CHAR_SIZE, (cIdx + 1) * CHUNK_CHAR_SIZE);
        const res = await fetchJsonp<{ success?: boolean; error?: string }>(
          `${url}?type=qna_chunk&token=${token}&uploadId=${encodeURIComponent(uploadId)}&index=${cIdx}&chunk=${encodeURIComponent(chunk)}`
        );
        if (!res.success) {
          throw new Error(res.error || `${sc.file.name} 업로드 중 오류가 발생했습니다.`);
        }
      }

      const finalName =
        mimeType === 'image/jpeg' && !/\.jpe?g$/i.test(sc.file.name)
          ? sc.file.name.replace(/\.[^.]+$/, '') + '.jpg'
          : sc.file.name;

      metas.push({
        uploadId,
        name: finalName,
        mimeType,
        totalChunks,
      });
    }

    return metas;
  };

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
    setUploadProgressText('');
    const todayDate = new Date().toISOString().slice(0, 10);
    const { expectedDate } = calculateExpectedReceiptInfo({
      sourceType: 'etc_reapply',
      productName: productName || 'nLO',
      baseDate: todayDate,
    });

    try {
      const fileMeta = await uploadScreenshotsInChunks();
      setUploadProgressText('신청서를 접수하고 있습니다...');

      const payload = {
        request_category: sourceItem ? '기존 건 재신청' : '기타 이슈/예외 요청',
        division: sourceItem?.division || '',
        request_date: todayDate,
        billing_type: sourceItem ? '재신청' : '기타문의',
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
        original_item: sourceItem || null,
        fileMeta,
        comment: freeContent.trim(),
        source_type: sourceItem ? 'reapply' : 'etc_reapply',
        requester_email: emailCheck.trimmedEmail,
        expected_date: expectedDate,
        is_urgent: isUrgent,
        desired_date: isUrgent ? desiredDate : '',
      };

      const submitRes = await submitToAppsScript(payload);
      if (!submitRes.success) {
        alert(submitRes.error);
        return;
      }
      setIsSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : '네트워크 오류가 발생했습니다. 다시 시도해주세요.'
      );
    } finally {
      setIsSubmitting(false);
      setUploadProgressText('');
    }
  };

  if (isSubmitted) {
    return (
      <SubmitSuccessView
        title={sourceItem ? '기존 건 재신청이 접수되었습니다' : '기타 라이센스 요청이 접수되었습니다'}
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
    <main className="min-h-screen bg-slate-50 py-10 px-4" onPaste={handlePasteImage}>
      <div className="max-w-2xl mx-auto">
        <BackToHomeLink />

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
          <div className="flex items-center gap-2.5 mb-2">
            {sourceItem ? (
              <RotateCcw className="w-6 h-6 text-purple-600" />
            ) : (
              <FileQuestion className="w-6 h-6 text-purple-600" />
            )}
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              {sourceItem ? '기존 건 재신청' : '5. 기타 (이슈·예외 건 자유 신청)'}
            </h1>
          </div>

          {sourceItem ? (
            <p className="text-sm sm:text-base text-slate-700 font-medium mb-6 leading-relaxed">
              기존 처리완료 건{' '}
              <strong className="text-purple-700 font-bold">
                [{sourceItem.product_name || '-'}] {sourceItem.customer_name || ''}
              </strong>{' '}
              정보를 불러왔습니다. 발생한 이슈나 요청 사항을 자유롭게 적어주세요.
            </p>
          ) : (
            <p className="text-sm text-slate-600 mb-6">
              1~4번 양식에 해당하지 않는 이슈 발생 시 요청 내용을 자유롭게 작성하고 라이센스를 수령할 이메일 주소를 입력해주세요.
            </p>
          )}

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

            {/* 스크린샷 첨부 영역 (최대 3장) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-semibold text-slate-800">
                  스크린샷 첨부 <span className="text-xs font-normal text-slate-500">(선택 · 최대 {MAX_SCREENSHOTS}장)</span>
                </label>
                <span className="text-xs font-medium text-slate-500">
                  {screenshots.length} / {MAX_SCREENSHOTS}장
                </span>
              </div>

              {screenshots.length < MAX_SCREENSHOTS && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const dropped = Array.from(e.dataTransfer.files || []);
                    addScreenshotFiles(dropped);
                  }}
                  className={`border-2 border-dashed rounded-xl p-5 text-center transition cursor-pointer ${
                    isDragging
                      ? 'border-purple-500 bg-purple-50/70'
                      : 'border-slate-300 hover:border-purple-400 hover:bg-slate-50'
                  }`}
                >
                  <ImagePlus className="w-6 h-6 text-purple-600 mx-auto mb-1.5" />
                  <p className="text-xs font-semibold text-slate-700">
                    클릭하여 이미지 선택, 파일을 여기로 드래그, 또는 화면에서{' '}
                    <span className="text-purple-700 underline">Ctrl+V 붙여넣기</span>
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    PNG, JPG, GIF, WEBP 지원 (장당 최대 10MB, 최대 3장)
                  </p>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  const selected = Array.from(e.target.files || []);
                  addScreenshotFiles(selected);
                  e.target.value = '';
                }}
                className="hidden"
              />

              {screenshots.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                  {screenshots.map((sc) => (
                    <div
                      key={sc.id}
                      className="relative group border border-slate-200 rounded-xl overflow-hidden bg-slate-50"
                    >
                      <img
                        src={sc.previewUrl}
                        alt={sc.file.name}
                        className="w-full h-28 object-cover bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => removeScreenshot(sc.id)}
                        title="첨부 삭제"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/75 hover:bg-red-600 text-white flex items-center justify-center transition cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <div className="px-2.5 py-1.5 text-[11px] text-slate-700 truncate border-t border-slate-200 bg-white">
                        {sc.file.name}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {formError && (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-sm text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {uploadProgressText && (
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs font-semibold text-purple-800 text-center">
                {uploadProgressText}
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
              submitButtonText={
                isSubmitting && uploadProgressText
                  ? uploadProgressText
                  : sourceItem
                    ? '재신청 요청 제출하기'
                    : '기타 요청 제출하기'
              }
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