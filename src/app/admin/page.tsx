'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { fetchJsonp } from '@/lib/jsonp';
import { PRODUCTS, PRODUCT_RULES, ProductType } from '@/lib/constants';
import {
  Lock,
  ShieldCheck,
  Search,
  RefreshCw,
  CheckCircle2,
  Eye,
  EyeOff,
  Save,
  Plus,
  X,
  ArrowLeft,
  Calendar,
  SlidersHorizontal,
  FileSpreadsheet,
  Database,
  Mail,
  Send,
  MessageSquare,
  Lightbulb,
  ExternalLink,
} from 'lucide-react';

export interface AdminRequestItem {
  rowNumber: number;
  id: string;
  created_at: string;
  status: string;
  division: string;
  request_date: string;
  billing_type: string;
  product_name: string;
  product_code: string;
  distributor_code: string;
  distributor_name: string;
  customer_code: string;
  customer_name: string;
  monthly_fee: string;
  size: string;
  english_customer_name: string;
  lab_id: string;
  sub_product_name: string;
  source_type: string;
  requester_email: string;
  is_public: boolean;
  visible_fields: string;
  progress_stage: string;
  expected_date: string;
  admin_public_note: string;
  smp_required: string;
  stage_durations: string;
  sheet_a_pushed_at?: string;
  master_pushed_at?: string;
  approval_mail_sent_at?: string;
}

export interface AdminQnaItem {
  rowNumber: number;
  created_at: string;
  category: string;
  content: string;
  file_links: string;
  email: string;
  status: string;
  reply_content?: string;
  replied_at?: string;
}

export interface AdminFeedbackItem {
  rowNumber: number;
  created_at: string;
  content: string;
  email: string;
  status: string;
  reply_content?: string;
  replied_at?: string;
}

type UnifiedInquiryItem =
  | ({ kind: 'qna' } & AdminQnaItem)
  | ({ kind: 'feedback' } & AdminFeedbackItem);

  function getProcessStages(
    sourceType: string,
    productName: string,
    smpRequired: string
  ): string[] {
    if (sourceType === 'etc_reapply' || sourceType === 'reapply') {
      return ['이슈접수', '해결'];
    }
  if (sourceType === 'cache_file_request') {
    return ['접수완료', '글로벌팀 메일문의중', '라이센스 수령완료'];
  }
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
  if (['nQP', 'nM', 'nA'].includes(productName)) {
    return ['신청접수', 'SMP 생성중', '라이센스 생성중(글로벌팀)', 'REXIS 반영완료'];
  }
  return ['신청접수', 'SMP 생성중', '라이센스 생성중(글로벌팀)', '라이센스 수령완료'];
}

function getDefaultStageDuration(stageName: string, sourceType?: string): string {
  if (
    sourceType === 'etc_reapply' ||
    sourceType === 'reapply' ||
    stageName === '이슈접수' ||
    stageName === '해결'
  )
    return '';
  if (stageName.includes('완료') && stageName !== '접수완료') return '';
  if (stageName === '신청접수' || stageName === '접수완료') return '1영업일 예상';
  if (stageName.includes('SMP')) return '3영업일 예상';
  if (sourceType === 'cache_file_request' && stageName === '글로벌팀 메일문의중') {
    return '4영업일 예상';
  }
  if (stageName.includes('글로벌')) return '7영업일 예상';
  return '';
}

function parseStageDurations(raw: string): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function formatInputDate(raw?: string): string {
  if (!raw) return '';
  const str = String(raw).trim();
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

function getFormTypeLabel(sourceType: string): { label: string; isStatusTarget: boolean } {
  if (sourceType === 'change_request') {
    return { label: '2. 정보변경', isStatusTarget: true };
  }
  if (sourceType === 'iris_upgrade') {
    return { label: '3. IRIS 업그레이드', isStatusTarget: true };
  }
  if (sourceType === 'cache_file_request') {
    return { label: '4. Cache 파일요청', isStatusTarget: true };
  }
  if (sourceType === 'etc_reapply') {
    return { label: '5. 기타문의', isStatusTarget: true };
  }
  if (sourceType === 'reapply') {
    return { label: '6. 재신청', isStatusTarget: true };
  }
  return { label: '1. 신규 신청', isStatusTarget: true };
}

function isNewApplyItem(sourceType: string): boolean {
  return sourceType === 'monday' || sourceType === 'sheets';
}

function isMasterReadyStage(progressStage: string): boolean {
  const stage = String(progressStage || '').trim();
  return stage === '라이센스 수령완료' || stage === 'REXIS 반영완료';
}

const PUBLIC_FIELD_OPTIONS: { key: string; label: string; defaultChecked: boolean }[] = [
  { key: 'request_date', label: '신청일', defaultChecked: true },
  { key: 'source_type', label: '신청 유형 (신규/변경/IRIS)', defaultChecked: true },
  { key: 'division', label: '사업부', defaultChecked: true },
  { key: 'product_name', label: '제품명', defaultChecked: true },
  { key: 'billing_type', label: '과금 / 데모', defaultChecked: true },
  { key: 'customer_name', label: '병원명 (고객명)', defaultChecked: true },
  { key: 'distributor_name', label: '대리점명', defaultChecked: true },
  { key: 'expected_date', label: '예상 작업 완료일', defaultChecked: true },
  { key: 'admin_public_note', label: '관리자 안내메모', defaultChecked: true },
  { key: 'size', label: 'Size / Cores', defaultChecked: false },
  { key: 'sub_product_name', label: '세부 제품명', defaultChecked: false },
  { key: 'english_customer_name', label: '영문 고객명', defaultChecked: false },
  { key: 'product_code', label: '제품번호 (민감)', defaultChecked: false },
  { key: 'customer_code', label: '고객번호 / Core SN (민감)', defaultChecked: false },
  { key: 'distributor_code', label: '대리점번호 (민감)', defaultChecked: false },
  { key: 'monthly_fee', label: '월금액 / 상세요약 (민감)', defaultChecked: false },
  { key: 'requester_email', label: '신청자 이메일 (민감)', defaultChecked: false },
];

const DEFAULT_VISIBLE_FIELDS =
  'request_date,source_type,division,product_name,billing_type,customer_name,distributor_name,progress_stage,expected_date,admin_public_note';

const IRIS_DEFAULT_VISIBLE_FIELDS =
  'request_date,source_type,product_name,customer_name,english_customer_name,progress_stage,expected_date,size,admin_public_note';

function getDefaultVisibleFields(sourceType?: string): string {
  if (sourceType === 'iris_upgrade') {
    return IRIS_DEFAULT_VISIBLE_FIELDS;
  }
  return DEFAULT_VISIBLE_FIELDS;
}

export default function AdminPage() {
  const [passwordInput, setPasswordInput] = useState('');
  const [adminPw, setAdminPw] = useState('');
  const [authError, setAuthError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const [items, setItems] = useState<AdminRequestItem[]>([]);
  const [qnaItems, setQnaItems] = useState<AdminQnaItem[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<AdminFeedbackItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'public' | 'private' | 'inquiries'>('all');
  const [inquirySubFilter, setInquirySubFilter] = useState<'all' | 'qna' | 'feedback' | 'unanswered'>('all');

  const [editingItem, setEditingItem] = useState<AdminRequestItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [pushingSalesId, setPushingSalesId] = useState<string | null>(null);
  const [pushingMasterId, setPushingMasterId] = useState<string | null>(null);
  const [sendingApprovalMailId, setSendingApprovalMailId] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newRecord, setNewRecord] = useState({
    source_type: 'monday',
    product_name: 'nLO' as ProductType,
    billing_type: '과금',
    request_date: new Date().toISOString().split('T')[0],
    customer_name: '',
    customer_code: '',
    distributor_name: '',
    distributor_code: '',
    product_code: '09523260001',
    size: '',
    monthly_fee: '',
    smp_required: 'Yes',
    progress_stage: '신청접수',
    expected_date: '',
    admin_public_note: '',
    stage_durations: '',
    is_public: true,
  });

  const loadAdminItems = async (pwToUse: string) => {
    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) {
      setAuthError('Apps Script URL 환경변수가 설정되지 않았습니다.');
      return;
    }

    setIsLoading(true);
    setAuthError('');
    try {
      const res = await fetchJsonp<{
        items?: AdminRequestItem[];
        qnaItems?: AdminQnaItem[];
        feedbackItems?: AdminFeedbackItem[];
        error?: string;
      }>(
        `${url}?type=admin_list&token=${token}&admin_pw=${encodeURIComponent(pwToUse)}`
      );
      if (res.error) {
        setAuthError(res.error);
        setAdminPw('');
      } else {
        setAdminPw(pwToUse);
        setItems(res.items || []);
        setQnaItems(res.qnaItems || []);
        setFeedbackItems(res.feedbackItems || []);
      }
    } catch {
      setAuthError('서버 통신 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) {
      setAuthError('관리자 비밀번호를 입력해주세요.');
      return;
    }
    loadAdminItems(passwordInput.trim());
  };

  const filteredItems = useMemo(() => {
    if (filterMode === 'inquiries') return [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filterMode === 'public' && !item.is_public) return false;
      if (filterMode === 'private' && item.is_public) return false;

      if (!q) return true;
      return (
        (item.customer_name || '').toLowerCase().includes(q) ||
        (item.distributor_name || '').toLowerCase().includes(q) ||
        (item.product_name || '').toLowerCase().includes(q) ||
        (item.requester_email || '').toLowerCase().includes(q) ||
        (item.id || '').toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, filterMode]);

  const unifiedInquiries = useMemo<UnifiedInquiryItem[]>(() => {
    const merged: UnifiedInquiryItem[] = [
      ...qnaItems.map((q) => ({ kind: 'qna' as const, ...q })),
      ...feedbackItems.map((f) => ({ kind: 'feedback' as const, ...f })),
    ];
    merged.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    return merged;
  }, [qnaItems, feedbackItems]);

  const filteredInquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedInquiries.filter((it) => {
      if (inquirySubFilter === 'qna' && it.kind !== 'qna') return false;
      if (inquirySubFilter === 'feedback' && it.kind !== 'feedback') return false;
      if (inquirySubFilter === 'unanswered') {
        const isPending = it.kind === 'qna' ? it.status !== '답변완료' : it.status === '검토대기';
        if (!isPending) return false;
      }

      if (!q) return true;
      return (
        it.content.toLowerCase().includes(q) ||
        it.email.toLowerCase().includes(q) ||
        it.status.toLowerCase().includes(q) ||
        (it.kind === 'qna' && it.category.toLowerCase().includes(q))
      );
    });
  }, [unifiedInquiries, inquirySubFilter, searchQuery]);

  const unhandledInquiriesCount = useMemo(() => {
    const qnaPending = qnaItems.filter((it) => it.status !== '답변완료').length;
    const fbPending = feedbackItems.filter((it) => it.status === '검토대기').length;
    return qnaPending + fbPending;
  }, [qnaItems, feedbackItems]);

  // 문의 및 피드백 답변 모달 상태
  const [replyTarget, setReplyTarget] = useState<UnifiedInquiryItem | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState('');
  const [sendReplyEmail, setSendReplyEmail] = useState(true);
  const [isSendingReply, setIsSendingReply] = useState(false);

  const openInquiryReplyModal = (item: UnifiedInquiryItem) => {
    const hasEmail = !!item.email && item.email !== '(미입력)';
    setReplyTarget(item);
    setReplyText(item.reply_content || '');
    setSendReplyEmail(hasEmail);
    setReplyStatus(hasEmail ? '답변완료' : '검토완료');
  };

  const handleSubmitInquiryReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTarget) return;

    const hasEmail = !!replyTarget.email && replyTarget.email !== '(미입력)';
    if (sendReplyEmail && !hasEmail) {
      alert('이메일이 입력되지 않은 항목은 메일 발송을 할 수 없습니다.');
      return;
    }
    if (sendReplyEmail && !replyText.trim()) {
      alert('답변 메일 내용을 입력해주세요.');
      return;
    }

    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) return;

    const endpointType =
      replyTarget.kind === 'qna' ? 'admin_reply_qna' : 'admin_reply_feedback';

    setIsSendingReply(true);
    try {
      const payload = {
        rowNumber: replyTarget.rowNumber,
        reply_text: replyText.trim(),
        send_email: sendReplyEmail,
        new_status: replyStatus,
      };
      const encoded = encodeURIComponent(JSON.stringify(payload));
      const res = await fetchJsonp<{
        success?: boolean;
        status?: string;
        replied_at?: string;
        threaded?: boolean;
        error?: string;
      }>(
        `${url}?type=${endpointType}&token=${token}&admin_pw=${encodeURIComponent(adminPw)}&data=${encoded}`
      );

      if (!res.success) {
        alert(res.error || '처리 중 오류가 발생했습니다.');
        return;
      }

      const updatedStatus = res.status || replyStatus;
      const updatedTime = res.replied_at || '';

      if (replyTarget.kind === 'qna') {
        setQnaItems((prev) =>
          prev.map((it) =>
            it.rowNumber === replyTarget.rowNumber
              ? {
                  ...it,
                  status: updatedStatus,
                  reply_content: replyText.trim() || it.reply_content,
                  replied_at: updatedTime,
                }
              : it
          )
        );
      } else {
        setFeedbackItems((prev) =>
          prev.map((it) =>
            it.rowNumber === replyTarget.rowNumber
              ? {
                  ...it,
                  status: updatedStatus,
                  reply_content: replyText.trim() || it.reply_content,
                  replied_at: updatedTime,
                }
              : it
          )
        );
      }

      alert(
        sendReplyEmail
          ? res.threaded
            ? '기존 접수확인 메일의 답장으로 회신 및 상태 업데이트가 완료되었습니다.'
            : '답변 메일 발송 및 상태 업데이트가 완료되었습니다.'
          : '상태 및 메모가 저장되었습니다.'
      );
      setReplyTarget(null);
    } catch {
      alert('네트워크 오류가 발생했습니다.');
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleSaveEdit = async (closeAfterSave = true): Promise<boolean> => {
    if (!editingItem) return false;
    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) return false;

    setIsSaving(true);
    try {
      const payload = {
        ...editingItem,
        status: editingItem.is_public ? 'approved' : 'pending',
      };
      const encoded = encodeURIComponent(JSON.stringify(payload));
      const res = await fetchJsonp<{ success?: boolean; error?: string }>(
        `${url}?type=admin_update&token=${token}&admin_pw=${encodeURIComponent(adminPw)}&data=${encoded}`
      );
      if (!res.success) {
        alert(res.error || '저장 중 오류가 발생했습니다.');
        return false;
      }
      setItems((prev) =>
        prev.map((it) => (it.id === editingItem.id ? { ...payload } : it))
      );
      if (closeAfterSave) {
        setEditingItem(null);
      }
      return true;
    } catch {
      alert('네트워크 오류가 발생했습니다.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handlePushToSalesPosting = async (targetItem: AdminRequestItem, saveEditingFirst = false) => {
    if (!isNewApplyItem(targetItem.source_type)) {
      alert('1번 신규 라이센스 신청 건만 Sales Posting에 입력할 수 있습니다.');
      return;
    }
    if (!targetItem.is_public) {
      alert('먼저 검수 완료(현황판 공개 승인 ON) 상태로 승인한 뒤 Sales Posting에 입력해주세요.');
      return;
    }
    if (targetItem.sheet_a_pushed_at) {
      alert(`이미 Sales Posting에 입력된 건입니다. (${targetItem.sheet_a_pushed_at})`);
      return;
    }

    const ok = confirm(
      `[${targetItem.product_name}] ${targetItem.customer_name} 건을\nSales Posting ('라이센스요청(SMP)' 탭)에 자동 입력하시겠습니까?`
    );
    if (!ok) return;

    if (saveEditingFirst && editingItem && editingItem.id === targetItem.id) {
      const saved = await handleSaveEdit(false);
      if (!saved) return;
    }

    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) return;

    setPushingSalesId(targetItem.id);
    try {
      const res = await fetchJsonp<{
        success?: boolean;
        pushedAt?: string;
        insertedRow?: number;
        error?: string;
      }>(
        `${url}?type=push_sheet_a&token=${token}&admin_pw=${encodeURIComponent(adminPw)}&id=${encodeURIComponent(targetItem.id)}`
      );
      if (!res.success) {
        alert(res.error || 'Sales Posting 입력 중 오류가 발생했습니다.');
        return;
      }

      const pushedTime = res.pushedAt || '입력완료';
      setItems((prev) =>
        prev.map((it) =>
          it.id === targetItem.id ? { ...it, sheet_a_pushed_at: pushedTime } : it
        )
      );
      if (editingItem && editingItem.id === targetItem.id) {
        setEditingItem((prev) => (prev ? { ...prev, sheet_a_pushed_at: pushedTime } : null));
      }
      alert(
        `Sales Posting ('라이센스요청(SMP)' 탭 ${res.insertedRow || ''}행)에 정상 입력되었습니다.`
      );
    } catch {
      alert('네트워크 오류가 발생했습니다.');
    } finally {
      setPushingSalesId(null);
    }
  };

  const handlePushToMasterFile = async (targetItem: AdminRequestItem, saveEditingFirst = false) => {
    if (!isNewApplyItem(targetItem.source_type)) {
      alert('1번 신규 라이센스 신청 건만 라이센스 마스터파일에 입력할 수 있습니다.');
      return;
    }
    if (!isMasterReadyStage(targetItem.progress_stage)) {
      alert('진행 단계가 [라이센스 수령완료] 또는 [REXIS 반영완료]일 때만 라이센스 마스터파일에 입력할 수 있습니다.');
      return;
    }
    if (targetItem.master_pushed_at) {
      alert(`이미 라이센스 마스터파일에 입력된 건입니다. (${targetItem.master_pushed_at})`);
      return;
    }

    const ok = confirm(
      `[${targetItem.product_name}] ${targetItem.customer_name} 건을\n라이센스 마스터파일에 자동 입력하시겠습니까?`
    );
    if (!ok) return;

    if (saveEditingFirst && editingItem && editingItem.id === targetItem.id) {
      const saved = await handleSaveEdit(false);
      if (!saved) return;
    }

    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) return;

    setPushingMasterId(targetItem.id);
    try {
      const res = await fetchJsonp<{
        success?: boolean;
        pushedAt?: string;
        targetTab?: string;
        insertedRows?: number[];
        error?: string;
      }>(
        `${url}?type=push_master&token=${token}&admin_pw=${encodeURIComponent(adminPw)}&id=${encodeURIComponent(targetItem.id)}`
      );
      if (!res.success) {
        alert(res.error || '라이센스 마스터파일 입력 중 오류가 발생했습니다.');
        return;
      }

      const pushedTime = res.pushedAt || '입력완료';
      setItems((prev) =>
        prev.map((it) =>
          it.id === targetItem.id ? { ...it, master_pushed_at: pushedTime } : it
        )
      );
      if (editingItem && editingItem.id === targetItem.id) {
        setEditingItem((prev) => (prev ? { ...prev, master_pushed_at: pushedTime } : null));
      }
      const rowsLabel = Array.isArray(res.insertedRows) ? `${res.insertedRows.join(', ')}행` : '';
      alert(
        `라이센스 마스터파일 ('${res.targetTab || ''}' 탭 ${rowsLabel})에 정상 입력되었습니다.`
      );
    } catch {
      alert('네트워크 오류가 발생했습니다.');
    } finally {
      setPushingMasterId(null);
    }
  };

  const handleApproveAndSendEmail = async () => {
    if (!editingItem) return;
    if (!editingItem.requester_email?.trim()) {
      alert('신청자 이메일 주소가 없습니다. 시트 또는 신청 정보를 확인해주세요.');
      return;
    }

    const ok = confirm(
      `현황판 공개를 승인(ON)하고, 신청자(${editingItem.requester_email})에게\n기존 접수확인 메일의 답장으로 현황판 등록 안내메일을 발송하시겠습니까?`
    );
    if (!ok) return;

    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) return;

    setIsSaving(true);
    setSendingApprovalMailId(editingItem.id);
    try {
      // 1. 공개 승인 ON 상태로 변경사항 먼저 저장
      const approvedPayload: AdminRequestItem = {
        ...editingItem,
        is_public: true,
        status: 'approved',
      };
      const encoded = encodeURIComponent(JSON.stringify(approvedPayload));
      const saveRes = await fetchJsonp<{ success?: boolean; error?: string }>(
        `${url}?type=admin_update&token=${token}&admin_pw=${encodeURIComponent(adminPw)}&data=${encoded}`
      );
      if (!saveRes.success) {
        alert(saveRes.error || '공개 승인 저장 중 오류가 발생했습니다.');
        return;
      }

      // 2. 신청자에게 현황판 등록 안내메일(답장 스레드) 발송
      const statusUrl = `${window.location.origin}/status`;
      const mailRes = await fetchJsonp<{
        success?: boolean;
        sentAt?: string;
        threaded?: boolean;
        error?: string;
      }>(
        `${url}?type=send_approval_email&token=${token}&admin_pw=${encodeURIComponent(adminPw)}&id=${encodeURIComponent(editingItem.id)}&status_url=${encodeURIComponent(statusUrl)}`
      );

      if (!mailRes.success) {
        setItems((prev) =>
          prev.map((it) => (it.id === editingItem.id ? approvedPayload : it))
        );
        setEditingItem(approvedPayload);
        alert(`현황판 공개는 승인되었으나 메일 발송 중 오류가 발생했습니다: ${mailRes.error || ''}`);
        return;
      }

      const sentTime = mailRes.sentAt || '발송완료';
      const finalItem: AdminRequestItem = {
        ...approvedPayload,
        approval_mail_sent_at: sentTime,
      };
      setItems((prev) =>
        prev.map((it) => (it.id === editingItem.id ? finalItem : it))
      );
      setEditingItem(finalItem);
      alert(
        mailRes.threaded
          ? '현황판 공개 승인 및 기존 접수확인 메일 답장으로 안내메일 발송이 완료되었습니다.'
          : '현황판 공개 승인 및 신청자 안내메일 발송이 완료되었습니다.'
      );
    } catch {
      alert('네트워크 오류가 발생했습니다.');
    } finally {
      setIsSaving(false);
      setSendingApprovalMailId(null);
    }
  };

  const handleCreateRecord = async () => {
    if (!newRecord.customer_name.trim()) {
      alert('병원명(고객명)은 필수입니다.');
      return;
    }
    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    const token = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;
    if (!url) return;

    setIsSaving(true);
    try {
      const division = PRODUCT_RULES[newRecord.product_name]?.division || 'Core Lab';
      const payload = {
        ...newRecord,
        division,
        visible_fields: getDefaultVisibleFields(newRecord.source_type),
      };
      const encoded = encodeURIComponent(JSON.stringify(payload));
      const res = await fetchJsonp<{ success?: boolean; error?: string }>(
        `${url}?type=admin_create&token=${token}&admin_pw=${encodeURIComponent(adminPw)}&data=${encoded}`
      );
      if (!res.success) {
        alert(res.error || '등록 중 오류가 발생했습니다.');
      } else {
        setIsCreateOpen(false);
        await loadAdminItems(adminPw);
      }
    } catch {
      alert('네트워크 오류가 발생했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleVisibleField = (fieldKey: string) => {
    if (!editingItem) return;
    const currentSet = new Set(
      editingItem.visible_fields
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    if (currentSet.has(fieldKey)) {
      currentSet.delete(fieldKey);
    } else {
      currentSet.add(fieldKey);
    }
    currentSet.add('progress_stage');
    setEditingItem({
      ...editingItem,
      visible_fields: Array.from(currentSet).join(','),
    });
  };

  const handleUpdateStageDuration = (stageName: string, newVal: string) => {
    if (!editingItem) return;
    const currentMap = parseStageDurations(editingItem.stage_durations);
    currentMap[stageName] = newVal;
    setEditingItem({
      ...editingItem,
      stage_durations: JSON.stringify(currentMap),
    });
  };

  if (!adminPw) {
    return (
      <main className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 mb-6"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> 메인 포털로 돌아가기
          </Link>

          <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">관리자 전용 페이지</h1>
          <p className="text-sm text-slate-600 mt-1 mb-6">
            신청 내역 검수, 진행 단계 업데이트 및 현황판 공개 승인을 위해 관리자 비밀번호를 입력하세요.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                관리자 비밀번호
              </label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="비밀번호 입력"
                autoFocus
                className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            {authError && (
              <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-semibold rounded-xl transition cursor-pointer"
            >
              {isLoading ? '인증 확인 중...' : '관리자 로그인'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 py-8 px-4">
      <div className="max-w-6xl mx-auto">
        {/* 상단 헤더 */}
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6 mb-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-blue-600" />
                <h1 className="text-2xl font-bold text-slate-900">
                  라이센스 신청 관리 및 현황판 승인 콘솔
                </h1>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                접수된 신청 건을 검수·수정한 뒤 <strong>현황판 공개 승인</strong>을 켜면 현황판에 게시되며, 1번 신규 신청 건은 <strong>Sales Posting</strong> 및 <strong>라이센스 마스터파일</strong>에 자동 입력할 수 있습니다.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                새 현황 직접 추가 (예외건)
              </button>
              <button
                type="button"
                onClick={() => loadAdminItems(adminPw)}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-xl transition cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                새로고침
              </button>
              <Link
                href="/"
                className="px-3.5 py-2.5 border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-xl"
              >
                메인으로
              </Link>
            </div>
          </div>

          {/* 필터 및 검색바 */}
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'all', label: `전체 접수내역 (${items.length})` },
                  {
                    key: 'public',
                    label: `승인완료(공개중) (${items.filter((i) => i.is_public).length})`,
                  },
                  {
                    key: 'private',
                    label: `미승인(비공개) (${items.filter((i) => !i.is_public).length})`,
                  },
                  {
                    key: 'inquiries',
                    label: `문의 및 피드백 (${unifiedInquiries.length})`,
                    badge: unhandledInquiriesCount,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterMode(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    filterMode === tab.key
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span>{tab.label}</span>
                  {'badge' in tab && tab.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        filterMode === tab.key
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-red-500 text-white'
                      }`}
                    >
                      미처리 {tab.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="병원명, 대리점, 제품, 신청번호 검색"
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* 신청 목록 또는 문의 및 피드백 목록 */}
        {isLoading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
            데이터를 불러오는 중입니다...
          </div>
        ) : filterMode === 'inquiries' ? (
          <div className="space-y-3">
            {/* 문의 및 피드백 탭 내 소분류 필터 */}
            <div className="flex flex-wrap items-center gap-1.5 bg-white p-3 rounded-xl border border-slate-200">
              {(
                [
                  { key: 'all', label: `전체 (${unifiedInquiries.length})` },
                  { key: 'qna', label: `1:1 문의 (Q&A) (${qnaItems.length})` },
                  { key: 'feedback', label: `기능 제안 (피드백) (${feedbackItems.length})` },
                  { key: 'unanswered', label: `미답변 / 검토대기 (${unhandledInquiriesCount})` },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.key}
                  type="button"
                  onClick={() => setInquirySubFilter(sub.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    inquirySubFilter === sub.key
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            {filteredInquiries.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
                표시할 문의 또는 피드백 내역이 없습니다.
              </div>
            ) : (
              filteredInquiries.map((inq) => {
                const isQna = inq.kind === 'qna';
                const hasEmail = !!inq.email && inq.email !== '(미입력)';
                const isDone = isQna ? inq.status === '답변완료' : inq.status !== '검토대기';

                return (
                  <div
                    key={`${inq.kind}-${inq.rowNumber}`}
                    className={`bg-white rounded-2xl border p-5 shadow-2xs transition ${
                      isDone ? 'border-slate-200' : 'border-amber-300'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {isQna ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              <MessageSquare className="w-3 h-3" /> 1:1 문의 (Q&A)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <Lightbulb className="w-3 h-3" /> 기능 제안 (피드백)
                            </span>
                          )}

                          {isQna && inq.category && (
                            <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                              {inq.category}
                            </span>
                          )}

                          <span
                            className={`px-2.5 py-0.5 rounded-md text-xs font-bold ${
                              isDone
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {inq.status}
                          </span>

                          <span className="text-xs text-slate-400">
                            접수: {inq.created_at}
                          </span>
                        </div>

                        <div className="text-sm text-slate-900 whitespace-pre-wrap bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                          {inq.content}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span>
                            회신 이메일:{' '}
                            <strong className="text-slate-800">{inq.email || '(미입력)'}</strong>
                          </span>

                          {isQna && inq.file_links && inq.file_links !== '첨부 없음' && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-700">첨부파일:</span>
                              {inq.file_links.split('\n').map((line, i) => {
                                const urlMatch = line.match(/(https?:\/\/[^\s]+)/);
                                if (!urlMatch) return <span key={i}>{line}</span>;
                                const label =
                                  line.replace(urlMatch[0], '').replace(/:\s*$/, '').trim() ||
                                  '파일 보기';
                                return (
                                  <a
                                    key={i}
                                    href={urlMatch[0]}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
                                  >
                                    {label} <ExternalLink className="w-3 h-3" />
                                  </a>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {inq.reply_content && (
                          <div className="text-xs text-blue-950 bg-blue-50/80 border border-blue-200 px-3.5 py-2.5 rounded-xl space-y-1">
                            <div className="font-bold text-blue-800">
                              관리자 답변 / 메모 {inq.replied_at ? `(${inq.replied_at})` : ''}
                            </div>
                            <div className="whitespace-pre-wrap">{inq.reply_content}</div>
                          </div>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center">
                        <button
                          type="button"
                          onClick={() => openInquiryReplyModal(inq)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                            hasEmail
                              ? 'bg-blue-600 hover:bg-blue-700 text-white'
                              : 'bg-slate-800 hover:bg-slate-700 text-white'
                          }`}
                        >
                          <Mail className="w-3.5 h-3.5" />
                          {hasEmail
                            ? inq.reply_content
                              ? '답변 수정 / 재발송'
                              : '답변 메일 발송'
                            : '검토 메모 / 상태 변경'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
            조건에 해당하는 신청 내역이 없습니다.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => {
              const formMeta = getFormTypeLabel(item.source_type);
              const eligible = isNewApplyItem(item.source_type);
              const masterReady = isMasterReadyStage(item.progress_stage);
              const canClickSales = eligible && item.is_public && !item.sheet_a_pushed_at;
              const canClickMaster = eligible && masterReady && !item.master_pushed_at;

              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl border p-5 transition shadow-2xs ${
                    item.is_public ? 'border-emerald-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            item.is_public
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {item.is_public ? (
                            <>
                              <Eye className="w-3 h-3" /> 현황판 공개중
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" /> 비공개 (검토대기)
                            </>
                          )}
                        </span>

                        <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-blue-50 text-blue-700">
                          {formMeta.label}
                        </span>

                        <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                          현재 단계: {item.progress_stage || '신청접수'}
                        </span>

                        {item.source_type === 'iris_upgrade' &&
                          (item.monthly_fee || '').includes('기존 IRIS 라이센스와 별도 건 신청') && (
                            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              기존 IRIS 라이센스와 별도 건 신청
                            </span>
                          )}

                        {item.expected_date && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                            <Calendar className="w-3 h-3" /> 예상완료: {formatInputDate(item.expected_date)}
                          </span>
                        )}

                        {eligible && item.sheet_a_pushed_at && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200">
                            <CheckCircle2 className="w-3 h-3" /> Sales Posting 입력완료 ({item.sheet_a_pushed_at})
                          </span>
                        )}

                        {eligible && item.master_pushed_at && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-purple-50 text-purple-800 border border-purple-200">
                            <CheckCircle2 className="w-3 h-3" /> 마스터파일 입력완료 ({item.master_pushed_at})
                          </span>
                        )}
                    
                        {item.approval_mail_sent_at && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200">
                            <Mail className="w-3 h-3" /> 안내메일 발송완료 ({item.approval_mail_sent_at})
                          </span>
                        )}
                      </div>  

                      <div className="text-base font-bold text-slate-900">
                        [{item.product_name}] {item.customer_name || '(고객명 미기재)'}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          · 대리점: {item.distributor_name || '-'} · 신청일: {formatInputDate(item.request_date)}
                        </span>
                      </div>

                      <div className="text-xs text-slate-500">
                        신청번호: {item.id} · 신청자: {item.requester_email || '-'}
                        {item.monthly_fee ? ` · 상세: ${item.monthly_fee}` : ''}
                      </div>
                    </div>

                    <div className="shrink-0 flex flex-wrap items-center gap-2">
                      {eligible && (
                        <>
                          <button
                            type="button"
                            disabled={!canClickSales || pushingSalesId === item.id}
                            onClick={() => handlePushToSalesPosting(item, false)}
                            title={
                              item.sheet_a_pushed_at
                                ? `이미 입력됨 (${item.sheet_a_pushed_at})`
                                : !item.is_public
                                  ? '검수 완료(공개 승인 ON) 후 활성화됩니다'
                                  : 'Sales Posting(라이센스요청(SMP))에 자동 입력'
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-xl border transition ${
                              item.sheet_a_pushed_at
                                ? 'bg-teal-50 text-teal-700 border-teal-200 cursor-not-allowed'
                                : canClickSales
                                  ? 'bg-teal-600 hover:bg-teal-700 text-white border-teal-600 cursor-pointer shadow-2xs'
                                  : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                            }`}
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            {pushingSalesId === item.id
                              ? '입력 중...'
                              : item.sheet_a_pushed_at
                                ? 'Sales Posting 완료'
                                : 'Sales Posting 입력'}
                          </button>

                          <button
                            type="button"
                            disabled={!canClickMaster || pushingMasterId === item.id}
                            onClick={() => handlePushToMasterFile(item, false)}
                            title={
                              item.master_pushed_at
                                ? `이미 입력됨 (${item.master_pushed_at})`
                                : !masterReady
                                  ? '진행 단계가 [라이센스 수령완료] 또는 [REXIS 반영완료]일 때 활성화됩니다'
                                  : '라이센스 마스터파일 해당 제품 탭에 자동 입력'
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-xl border transition ${
                              item.master_pushed_at
                                ? 'bg-purple-50 text-purple-700 border-purple-200 cursor-not-allowed'
                                : canClickMaster
                                  ? 'bg-purple-600 hover:bg-purple-700 text-white border-purple-600 cursor-pointer shadow-2xs'
                                  : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                            }`}
                          >
                            <Database className="w-3.5 h-3.5" />
                            {pushingMasterId === item.id
                              ? '입력 중...'
                              : item.master_pushed_at
                                ? '마스터파일 완료'
                                : '마스터파일 입력'}
                          </button>
                        </>
                      )}

<button
                        type="button"
                        onClick={() =>
                          setEditingItem({
                            ...item,
                            request_date: formatInputDate(item.request_date),
                            expected_date: formatInputDate(item.expected_date),
                            visible_fields: item.visible_fields?.trim()
                              ? item.visible_fields
                              : getDefaultVisibleFields(item.source_type),
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        검수 · 단계변경 · 공개설정
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 모달 1: 신청 건 검수, 수정, 진행단계 변경 및 현황판 공개 통제 모달 */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-5">
              <div>
                <span className="text-xs font-semibold text-blue-600">
                  {getFormTypeLabel(editingItem.source_type).label} · {editingItem.id}
                </span>
                <h2 className="text-xl font-bold text-slate-900">
                  신청 내용 검수 및 진행상황 관리
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingItem.source_type === 'iris_upgrade' &&
              (editingItem.monthly_fee || '').includes('기존 IRIS 라이센스와 별도 건 신청') && (
                <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-900">
                  기존 IRIS 라이센스와 별도 건 신청 (동일 고객명 내 타 시스템·타 Core SN 여부 확인)
                </div>
              )}

            <div className="space-y-6">
              {/* 1. 현황판 공개 승인 스위치 및 신청자 안내메일 발송 */}
              <div
                className={`p-4 rounded-xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  editingItem.is_public
                    ? 'bg-emerald-50/70 border-emerald-500'
                    : 'bg-slate-50 border-slate-300'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      현황판 공개 승인 여부
                    </span>
                    {editingItem.approval_mail_sent_at && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-100 text-sky-800">
                        <Mail className="w-3 h-3" /> 안내메일 발송됨 ({editingItem.approval_mail_sent_at})
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    켜짐(ON) 상태로 저장하면 현황판에 게시되며, 우측 메일 발송 버튼을 누르면 신청자({editingItem.requester_email || '이메일 없음'})에게 접수확인 메일의 답장으로 현황판 링크가 발송됩니다.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingItem({ ...editingItem, is_public: !editingItem.is_public })
                    }
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                      editingItem.is_public
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-300 text-slate-800'
                    }`}
                  >
                    {editingItem.is_public ? 'ON (공개 승인됨)' : 'OFF (비공개)'}
                  </button>

                  <button
                    type="button"
                    disabled={
                      !editingItem.requester_email ||
                      isSaving ||
                      sendingApprovalMailId === editingItem.id
                    }
                    onClick={handleApproveAndSendEmail}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 text-white shadow-xs transition cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    {sendingApprovalMailId === editingItem.id
                      ? '메일 발송 중...'
                      : editingItem.approval_mail_sent_at
                        ? '승인 저장 + 안내메일 재발송'
                        : '승인 저장 + 안내메일 발송'}
                  </button>
                </div>
              </div>

              {/* 1-2. [1번 신규 신청 전용] 외부 시트 2종 자동 입력 패널 */}
              {isNewApplyItem(editingItem.source_type) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Sales Posting 입력 카드 */}
                  <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/60 flex flex-col justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm text-teal-950 flex items-center gap-1.5">
                        <FileSpreadsheet className="w-4 h-4 text-teal-700" />
                        Sales Posting (SMP 요청)
                      </div>
                      <p className="text-xs text-teal-800 mt-1">
                        {editingItem.sheet_a_pushed_at
                          ? `입력 완료 (${editingItem.sheet_a_pushed_at})`
                          : editingItem.is_public
                            ? '수정사항 저장 후 Sales Posting에 자동 기입합니다.'
                            : '상단 공개 승인 ON 후 활성화됩니다.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={
                        !editingItem.is_public ||
                        !!editingItem.sheet_a_pushed_at ||
                        pushingSalesId === editingItem.id ||
                        isSaving
                      }
                      onClick={() => handlePushToSalesPosting(editingItem, true)}
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                        editingItem.sheet_a_pushed_at
                          ? 'bg-teal-100 text-teal-800 cursor-not-allowed'
                          : editingItem.is_public
                            ? 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer shadow-xs'
                            : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      {pushingSalesId === editingItem.id
                        ? '입력 중...'
                        : editingItem.sheet_a_pushed_at
                          ? 'Sales Posting 입력완료'
                          : 'Sales Posting 자동 입력'}
                    </button>
                  </div>

                  {/* 라이센스 마스터파일 입력 카드 */}
                  <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/60 flex flex-col justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm text-purple-950 flex items-center gap-1.5">
                        <Database className="w-4 h-4 text-purple-700" />
                        라이센스 마스터파일
                      </div>
                      <p className="text-xs text-purple-800 mt-1">
                        {editingItem.master_pushed_at
                          ? `입력 완료 (${editingItem.master_pushed_at})`
                          : isMasterReadyStage(editingItem.progress_stage)
                            ? '수정사항 저장 후 제품 전용 탭에 자동 기입합니다.'
                            : '진행 단계를 [라이센스 수령완료] 또는 [REXIS 반영완료]로 변경하면 활성화됩니다.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={
                        !isMasterReadyStage(editingItem.progress_stage) ||
                        !!editingItem.master_pushed_at ||
                        pushingMasterId === editingItem.id ||
                        isSaving
                      }
                      onClick={() => handlePushToMasterFile(editingItem, true)}
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                        editingItem.master_pushed_at
                          ? 'bg-purple-100 text-purple-800 cursor-not-allowed'
                          : isMasterReadyStage(editingItem.progress_stage)
                            ? 'bg-purple-600 hover:bg-purple-700 text-white cursor-pointer shadow-xs'
                            : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Database className="w-4 h-4" />
                      {pushingMasterId === editingItem.id
                        ? '입력 중...'
                        : editingItem.master_pushed_at
                          ? '마스터파일 입력완료'
                          : '라이센스 마스터파일 자동 입력'}
                    </button>
                  </div>
                </div>
              )}

              {/* 2. 진행 단계(프로세스), 단계별 예상 소요기간 및 예상 완료일 설정 */}
              <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    프로세스 진행 단계 및 단계별 예상 소요기간
                  </h3>

                  {editingItem.source_type === 'change_request' && (
                    <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-blue-200">
                      <span className="text-xs font-semibold text-slate-700">
                        SMP 변경 필요 여부:
                      </span>
                      {(['Yes', 'No'] as const).map((ans) => (
                        <button
                          key={ans}
                          type="button"
                          onClick={() => {
                            const nextStages = getProcessStages(
                              editingItem.source_type,
                              editingItem.product_name,
                              ans
                            );
                            setEditingItem({
                              ...editingItem,
                              smp_required: ans,
                              progress_stage: nextStages.includes(editingItem.progress_stage)
                                ? editingItem.progress_stage
                                : nextStages[0],
                            });
                          }}
                          className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                            (editingItem.smp_required || 'Yes') === ans
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {ans}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 표준 단계 원클릭 버튼 */}
                <div className="flex flex-wrap gap-2">
                  {getProcessStages(
                    editingItem.source_type,
                    editingItem.product_name,
                    editingItem.smp_required || 'Yes'
                  ).map((stage, idx) => (
                    <button
                      key={stage}
                      type="button"
                      onClick={() =>
                        setEditingItem({ ...editingItem, progress_stage: stage })
                      }
                      className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        editingItem.progress_stage === stage
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {idx + 1}. {stage}
                    </button>
                  ))}
                </div>

                {/* 단계별 예상 소요기간 자유 수정 영역 */}
                {editingItem.source_type !== 'etc_reapply' && editingItem.source_type !== 'reapply' && (
                  <div className="bg-white border border-blue-100 rounded-xl p-3">
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      단계별 예상 소요기간 (기본값 자동 적용 · 필요 시 자유 수정 가능)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {getProcessStages(
                        editingItem.source_type,
                        editingItem.product_name,
                        editingItem.smp_required || 'Yes'
                      )
                        .filter((st) => !st.includes('완료') || st === '접수완료')
                        .map((st) => {
                          const customMap = parseStageDurations(editingItem.stage_durations);
                          const currentVal =
                            customMap[st] !== undefined
                              ? customMap[st]
                              : getDefaultStageDuration(st, editingItem.source_type);
                          return (
                            <div
                              key={st}
                              className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200"
                            >
                              <span className="text-xs font-medium text-slate-700 truncate">
                                {st}
                              </span>
                              <input
                                type="text"
                                value={currentVal}
                                onChange={(e) => handleUpdateStageDuration(st, e.target.value)}
                                placeholder="예: 3일"
                                className="w-24 px-2 py-1 text-xs font-semibold text-right bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      현재 진행 단계 (직접 수정 가능)
                    </label>
                    <input
                      type="text"
                      value={editingItem.progress_stage}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, progress_stage: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-semibold"
                    />
                  </div>
                  {editingItem.source_type !== 'etc_reapply' && editingItem.source_type !== 'reapply' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        예상 작업 완료일
                      </label>
                      <input
                        type="date"
                        value={editingItem.expected_date}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, expected_date: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    현황판 공개용 관리자 안내메모 (선택)
                  </label>
                  <input
                    type="text"
                    value={editingItem.admin_public_note}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, admin_public_note: e.target.value })
                    }
                    placeholder="예: 글로벌팀 시차로 인해 내일 오전 중 발급 예정입니다."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              {/* 3. 신청 내용 검수 및 자유 수정 */}
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-2">
                  신청 상세 정보 검수 · 수정 (시트 원본 반영)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">신청일</label>
                    <input
                      type="date"
                      value={editingItem.request_date}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, request_date: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">신청 유형</label>
                    <select
                    value={editingItem.source_type}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, source_type: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="monday">1. 신규 신청 (먼데이)</option>
                    <option value="sheets">1. 신규 신청 (직접입력)</option>
                    <option value="change_request">2. 라이센스 정보변경</option>
                    <option value="iris_upgrade">3. Cache → IRIS 업그레이드</option>
                    <option value="cache_file_request">4. Cache 라이센스 파일요청</option>
                    <option value="etc_reapply">5. 기타문의</option>
                    <option value="reapply">6. 재신청</option>
                  </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">제품명</label>
                    <input
                      type="text"
                      value={editingItem.product_name}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, product_name: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">병원명 (고객명)</label>
                    <input
                      type="text"
                      value={editingItem.customer_name}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, customer_name: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">고객번호 / Core SN</label>
                    <input
                      type="text"
                      value={editingItem.customer_code}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, customer_code: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">대리점명</label>
                    <input
                      type="text"
                      value={editingItem.distributor_name}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, distributor_name: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">대리점번호</label>
                    <input
                      type="text"
                      value={editingItem.distributor_code}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, distributor_code: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">제품번호</label>
                    <input
                      type="text"
                      value={editingItem.product_code}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, product_code: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">과금 / 데모</label>
                    <input
                      type="text"
                      value={editingItem.billing_type}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, billing_type: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Size / Server Cores</label>
                    <input
                      type="text"
                      value={editingItem.size}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, size: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">영문 고객명</label>
                    <input
                      type="text"
                      value={editingItem.english_customer_name}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, english_customer_name: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  {editingItem.product_name === 'nQP' && (
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Lab ID (nQP)</label>
                      <input
                        type="text"
                        value={editingItem.lab_id}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, lab_id: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  )}

                  {editingItem.product_name === 'nDP' && (
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">세부 제품명 (nDP)</label>
                      <input
                        type="text"
                        value={editingItem.sub_product_name}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, sub_product_name: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-600 mb-1">
                      상세 내역 / 월금액 / 변경요약 (내부용)
                    </label>
                    <textarea
                      rows={2}
                      value={editingItem.monthly_fee}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, monthly_fee: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* 4. 현황판 공개 범위(필드) 선택 체크박스 */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="text-sm font-bold text-slate-900">
                    현황판 공개 항목 선택 (체크한 항목만 직원에게 표시됨)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingItem({
                        ...editingItem,
                        visible_fields: getDefaultVisibleFields(editingItem.source_type),
                      })
                    }
                    className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg transition cursor-pointer"
                  >
                    {editingItem.source_type === 'iris_upgrade'
                      ? 'IRIS 기본 프리셋(8항목) 적용'
                      : '기본 프리셋 적용'}
                  </button>
                </div>
                <p className="text-xs text-slate-500 mb-3">
                  체크하지 않은 항목은 응답 데이터에서 완전히 제외되어 외부에 노출되지 않습니다.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  {PUBLIC_FIELD_OPTIONS.map((opt) => {
                    const checked = editingItem.visible_fields
                      .split(',')
                      .map((s) => s.trim())
                      .includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleVisibleField(opt.key)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className={opt.label.includes('(민감)') ? 'text-amber-800 font-medium' : ''}>
                          {opt.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded-xl"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveEdit(true)}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold rounded-xl shadow-xs cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {isSaving ? '저장 중...' : '변경사항 및 공개설정 저장'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 모달 2: 예외 건 관리자 직접 현황 추가 모달 */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                새 신청 현황 직접 추가 (예외 접수 건)
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">신청 유형</label>
                  <select
                    value={newRecord.source_type}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      const stages = getProcessStages(nextType, newRecord.product_name, newRecord.smp_required);
                      const autoBillingMap: Record<string, string> = {
                        monday: '과금',
                        change_request: '정보변경',
                        iris_upgrade: 'IRIS업그레이드',
                        cache_file_request: 'Cache 파일 요청',
                        etc_reapply: '기타문의',
                        reapply: '재신청',
                      };
                      setNewRecord({
                        ...newRecord,
                        source_type: nextType,
                        billing_type: autoBillingMap[nextType] ?? newRecord.billing_type,
                        progress_stage: stages[0],
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="monday">1. 신규 신청</option>
                    <option value="change_request">2. 정보변경</option>
                    <option value="iris_upgrade">3. Cache → IRIS 업그레이드</option>
                    <option value="cache_file_request">4. Cache 라이센스 파일요청</option>
                    <option value="etc_reapply">5. 기타문의</option>
                    <option value="reapply">6. 재신청</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">제품 선택</label>
                  <select
                    value={newRecord.product_name}
                    onChange={(e) => {
                      const nextProd = e.target.value as ProductType;
                      const stages = getProcessStages(newRecord.source_type, nextProd, newRecord.smp_required);
                      setNewRecord({
                        ...newRecord,
                        product_name: nextProd,
                        product_code: PRODUCT_RULES[nextProd]?.defaultCode || '',
                        progress_stage: stages[0],
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    {PRODUCTS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    병원명 (고객명) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newRecord.customer_name}
                    onChange={(e) => setNewRecord({ ...newRecord, customer_name: e.target.value })}
                    placeholder="예: 서울대학교병원"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">대리점명</label>
                  <input
                    type="text"
                    value={newRecord.distributor_name}
                    onChange={(e) => setNewRecord({ ...newRecord, distributor_name: e.target.value })}
                    placeholder="대리점명 입력"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">과금 / 데모 (구분 배지)</label>
                  <select
                    value={newRecord.billing_type}
                    onChange={(e) => setNewRecord({ ...newRecord, billing_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="과금">과금</option>
                    <option value="데모">데모</option>
                    <option value="정보변경">정보변경</option>
                    <option value="IRIS업그레이드">IRIS업그레이드</option>
                    <option value="Cache 파일 요청">Cache 파일 요청</option>
                    <option value="기타문의">기타문의</option>
                    <option value="재신청">재신청</option>
                    <option value="">해당 없음 (배지 미표시)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">신청일</label>
                  <input
                    type="date"
                    value={newRecord.request_date}
                    onChange={(e) => setNewRecord({ ...newRecord, request_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">초기 진행 단계</label>
                  <select
                    value={newRecord.progress_stage}
                    onChange={(e) => setNewRecord({ ...newRecord, progress_stage: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    {getProcessStages(
                      newRecord.source_type,
                      newRecord.product_name,
                      newRecord.smp_required
                    ).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">예상 작업 완료일</label>
                  <input
                    type="date"
                    value={newRecord.expected_date}
                    onChange={(e) => setNewRecord({ ...newRecord, expected_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">관리자 안내메모</label>
                <input
                  type="text"
                  value={newRecord.admin_public_note}
                  onChange={(e) => setNewRecord({ ...newRecord, admin_public_note: e.target.value })}
                  placeholder="현황판에 함께 표시할 메모 (선택)"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 pt-2 font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newRecord.is_public}
                  onChange={(e) => setNewRecord({ ...newRecord, is_public: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                등록과 동시에 일반 현황판에 바로 공개 승인
              </label>
            </div>

            <div className="mt-5 pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleCreateRecord}
                className="inline-flex items-center gap-1 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isSaving ? '등록 중...' : '현황 등록하기'}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* ===================================================================== */}
      {/* 문의(Q&A) 및 피드백 답변 메일 발송 / 상태 변경 모달                   */}
      {/* ===================================================================== */}
      {replyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-6 relative">
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="text-lg font-bold text-slate-900 mb-1">
              {replyTarget.kind === 'qna'
                ? '1:1 문의 (Q&A) 답변하기'
                : '기능 제안 (피드백) 회신 및 검토'}
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              수신 이메일:{' '}
              <strong className="text-slate-800">{replyTarget.email || '(미입력)'}</strong> ·
              접수일시: {replyTarget.created_at}
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 whitespace-pre-wrap max-h-36 overflow-y-auto mb-4">
              {replyTarget.content}
            </div>

            <form onSubmit={handleSubmitInquiryReply} className="space-y-4 text-xs">
              {replyTarget.email && replyTarget.email !== '(미입력)' && (
                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendReplyEmail}
                    onChange={(e) => setSendReplyEmail(e.target.checked)}
                    className="w-4 h-4 accent-blue-600"
                  />
                  <span>작성자에게 답변 메일 발송 (기존 접수확인 메일 답장으로 회신)</span>
                </label>
              )}

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  {sendReplyEmail ? '답변 메일 본문 *' : '관리자 검토 메모 (선택)'}
                </label>
                <textarea
                  rows={5}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={
                    sendReplyEmail
                      ? '문의자/제안자에게 발송할 답변 내용을 입력하세요.'
                      : '내부 검토 메모를 남겨둘 수 있습니다.'
                  }
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">처리 상태</label>
                <select
                  value={replyStatus}
                  onChange={(e) => setReplyStatus(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                >
                  {replyTarget.kind === 'qna' ? (
                    <>
                      <option value="답변완료">답변완료</option>
                      <option value="미답변">미답변</option>
                    </>
                  ) : (
                    <>
                      <option value="답변완료">답변완료</option>
                      <option value="검토완료">검토완료</option>
                      <option value="반영예정">반영예정</option>
                      <option value="검토대기">검토대기</option>
                    </>
                  )}
                </select>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded-xl cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isSendingReply}
                  className="flex-2 py-2.5 px-5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {isSendingReply
                    ? '처리 중...'
                    : sendReplyEmail
                      ? '답변 메일 발송 및 저장'
                      : '상태 및 메모 저장'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}