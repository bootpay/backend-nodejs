/**
 * 반품 · 교환(클레임) — /v1/order/claims
 *
 * 반품(return)과 교환(exchange)은 서버 상태 번호 체계가 달라 같은 단어로 내보낸다.
 * status_code 는 관리자 화면과 대조할 때 쓰는 원래 숫자다.
 */
export type OrderClaimType = 'return' | 'exchange'

/**
 * requested 신청됨 · collecting 수거 중 · collected 입고됨 · redelivering 교환 재배송 중(옛 데이터) ·
 * completed 완료 · refunded 교환을 환불로 끝냄 · rejected 판매자 반려 · withdrawn 구매자 철회
 */
export type OrderClaimStatus =
    | 'requested'
    | 'collecting'
    | 'collected'
    | 'redelivering'
    | 'completed'
    | 'refunded'
    | 'rejected'
    | 'withdrawn'

export interface CommerceOrderClaim {
    claim_id?: string
    type?: OrderClaimType
    status?: OrderClaimStatus | string
    status_code?: number
    order_id?: string
    order_number?: string
    [key: string]: unknown
}

/**
 * 회원 지정 — 쇼핑몰 서버가 구매자 대신 부를 때.
 * user_jwt 는 Bootpay-User-JWT 헤더로, user_id 는 쿼리 · 본문으로 간다. 둘 다 같은 회원이어야 한다.
 */
export interface OrderClaimMemberParams {
    /** 이 몰 회원 id (가맹점 비밀 키 인증일 때만) */
    user_id?: string
    /** 회원 JWT — Bootpay-User-JWT 헤더로 전송된다 */
    user_jwt?: string
}

/**
 * 반품 · 교환 목록 (GET /v1/order/claims)
 * 회원(user_id · user_jwt)을 정하면 그 회원 주문의 클레임만 본다(Bootpay-Role: user).
 * 회원 없이 부르면 몰 전체 목록이라 supervisor:order_claim_list 권한이 필요하다(Bootpay-Role: supervisor).
 */
export interface OrderClaimListParams extends OrderClaimMemberParams {
    /** return · exchange */
    type?: OrderClaimType
    /** 상태 이름(requested 등) 또는 숫자, 여러 개면 배열 */
    status?: Array<OrderClaimStatus | string | number> | OrderClaimStatus | string
    /** YYYY-MM-DD (신청일 기준) */
    search_date_from?: string
    /** YYYY-MM-DD — 그날 끝까지 */
    search_date_to?: string
    /** 이 주문의 클레임만 — 이 몰(회원을 정했으면 그 회원) 주문이 아니면 404 */
    order_number?: string
    page?: number
    limit?: number
    idempotency_key?: string
}

/**
 * 신청 · 미리보기에 실을 상품 줄
 * requested_product_option_id 는 교환에서 바꿔 받을 옵션이다.
 */
export interface OrderClaimProduct {
    product_id?: string
    product_option_id?: string
    quantity?: number
    requested_product_option_id?: string
    [key: string]: unknown
}

/**
 * 반품 · 교환 신청 (POST /v1/order/claims) — 회원 필수.
 * 반품은 쇼핑몰 반품 신청과 같은 통합 라우터를 타서 주문 상태에 따라 즉시 취소로 끝날 수 있다(응답의 flow).
 */
export interface OrderClaimCreateParams extends OrderClaimMemberParams {
    type: OrderClaimType
    order_number: string
    products?: OrderClaimProduct[]
    reason_key?: string
    reason_text?: string
    /** 사진 주소 — 이 몰 저장소에 올린 주소 */
    photos?: string[]
    /** 교환 수거 방법 */
    collect_method?: string | number
    /** 교환 추가 결제액 */
    extra_payment_amount?: number
    idempotency_key?: string
    [key: string]: unknown
}

/**
 * 환불 · 차액 미리보기 (POST /v1/order/claims/calculate)
 * - 회원을 정하면 신청 전 미리보기(order_number · type · products · reason_key) — user:order_claim_calculate
 * - 회원 없이 claim_id 를 보내면 받은 반품을 조정값으로 환불하면 얼마인지 — supervisor:order_claim_calculate
 */
export interface OrderClaimCalculateParams extends OrderClaimMemberParams, OrderClaimRefundAdjustment {
    claim_id?: string
    type?: OrderClaimType
    order_number?: string
    products?: OrderClaimProduct[]
    reason_key?: string
    idempotency_key?: string
}

/**
 * 환불 조정 3종 — 보낸 것만 반영되고 안 보내면 자동 환불 그대로다.
 * deduction_amount 와 final_amount 를 함께 보내면 400 ORDER_REFUND_OVERRIDE_INVALID(3824).
 */
export interface OrderClaimRefundAdjustment {
    /** 재량 차감액 (0 이상) */
    deduction_amount?: number
    /** 반품 배송비 면제 */
    waive_return_fee?: boolean
    /** 최종 환불액 직접 입력 (0 이상) */
    final_amount?: number
}

/**
 * 판매자 처리 공통 (approve · reject · pickup · redeliver · received · refund · complete)
 * 다른 요청이 먼저 상태를 바꿨으면 400 CLAIM_ALREADY_PROCESSED(11463) — 다시 조회한 뒤 처리한다.
 */
export interface OrderClaimActionParams extends OrderClaimRefundAdjustment {
    /** 택배사 코드 — 수거 · 재배송 송장 (commerce.order.deliveryCompanies() 의 code) */
    carrier_code?: string
    tracking_number?: string
    /** 반려 사유 */
    reason?: string
    /** 입고 일시 (YYYY-MM-DD 등) */
    received_at?: string
    /**
     * 처리한 직원 표시 — Bootpay-Operator 헤더로 간다(권한 근거가 아니라 기록용).
     * 한글은 퍼센트 인코딩해 보낸다.
     */
    operator?: string
    idempotency_key?: string
}

export interface OrderClaimWithdrawParams extends OrderClaimMemberParams {
    operator?: string
    idempotency_key?: string
}
