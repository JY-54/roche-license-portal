import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // 1. Monday.com Webhook URL 초기 등록 시 Challenge 검증 응답 (필수)
    if (body.challenge) {
      return NextResponse.json({ challenge: body.challenge }, { status: 200 });
    }

    // 2. 실제 보드 이벤트 수신 시 로그 출력 및 Apps Script 전달
    const event = body.event;
    if (event) {
      console.log('Monday.com Event Received:', JSON.stringify(event, null, 2));

      const appsScriptUrl = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
      const appsScriptToken = process.env.NEXT_PUBLIC_APPS_SCRIPT_TOKEN;

      // 기존 Google Apps Script로 데이터 전달하여 시트 동기화
      if (appsScriptUrl) {
        await fetch(appsScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: appsScriptToken,
            action: 'monday_webhook',
            itemId: event.pulseId,       // Monday 아이템 고유 ID
            itemName: event.pulseName,   // 아이템 제목 (신청 건명)
            columnId: event.columnId,    // 변경된 컬럼 ID
            value: event.value,          // 변경된 새 값
            previousValue: event.previousValue,
            boardId: event.boardId,
            rawEvent: event,
          }),
        });
      }
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error('Monday Webhook Error:', error);
    return NextResponse.json({ error: 'Invalid webhook payload' }, { status: 400 });
  }
}