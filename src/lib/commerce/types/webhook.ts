/**
 * 테스트 웹훅 발송 파라미터 (POST /v1/webhook/test)
 */
export interface SendTestWebhookParams {
    /** 웹훅 본문 Content-Type (미지정시 서버 기본값) */
    header_content_type?: number
    /** 미지정시 자동 생성 (Idempotency-Key 헤더로 전송, body 에는 포함되지 않는다) */
    idempotency_key?: string
}

/**
 * 커머스 웹훅(서명) 이벤트 — PUT /v1/webhook/commerce 의 events 에 이름 또는 코드로 넣는다.
 * 옛 주문 · 구독 웹훅(주문 webhook_url · 프로젝트 통합 웹훅)과 따로 나간다.
 */
export const COMMERCE_WEBHOOK_EVENT_ORDER_CREATED = 'order.created' // 500 — 주문 접수(처음 한 번)
export const COMMERCE_WEBHOOK_EVENT_ORDER_PAID = 'order.paid' // 501 — 결제 완료(무통장은 입금 확인)
export const COMMERCE_WEBHOOK_EVENT_SHIPMENT_UPDATED = 'shipment.updated' // 510 — 배송중 · 배송완료
export const COMMERCE_WEBHOOK_EVENT_CLAIM_REQUESTED = 'claim.requested' // 520 — 반품 · 교환 신청
export const COMMERCE_WEBHOOK_EVENT_CLAIM_UPDATED = 'claim.updated' // 521 — 반품 · 교환 단계 · 송장 · 처리 결과 변경

export type CommerceWebhookEvent =
    | 'order.created'
    | 'order.paid'
    | 'shipment.updated'
    | 'claim.requested'
    | 'claim.updated'

/**
 * 커머스 웹훅 설정 저장 (PUT /v1/webhook/commerce) — 보낸 키만 바뀐다.
 */
export interface CommerceWebhookSettingParams {
    /** 수신 주소 (https · 공개 주소) */
    url?: string
    /** 받을 이벤트 — 이름(order.paid) 또는 코드(501). 빈 배열이면 전부 */
    events?: Array<CommerceWebhookEvent | string | number>
    enabled?: boolean
    /** 실패한 한 건을 다시 보낼 횟수 */
    retry_count?: number
    idempotency_key?: string
}

export interface CommerceWebhookSetting {
    url?: string
    events?: number[]
    event_names?: string[]
    enabled?: boolean
    /** 비밀값 — 조회에서는 앞부분만 온다 */
    secret?: string
    [key: string]: unknown
}

export interface CommerceWebhookDeliveriesParams {
    page?: number
    per?: number
    idempotency_key?: string
}

export interface CommerceWebhookTestResponse {
    delivery_id?: string
    url?: string
    event?: string
    queued?: boolean
}
