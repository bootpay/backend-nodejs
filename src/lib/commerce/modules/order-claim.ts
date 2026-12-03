import { BootpayCommerceResource, BootpayCommerceResponse } from '../../commerce-resource'
import {
    CommerceOrderClaim,
    OrderClaimActionParams,
    OrderClaimCalculateParams,
    OrderClaimCreateParams,
    OrderClaimListParams,
    OrderClaimMemberParams,
    OrderClaimWithdrawParams
} from '../types'
import { randomUUID } from 'crypto'

/**
 * 반품 · 교환(클레임) — /v1/order/claims
 *
 * 판매자 처리(approve · reject · pickup · redeliver · received · refund · complete)는 Bootpay-Role: supervisor,
 * 구매자 대신 부르는 신청 · 철회 · 미리보기는 회원(user_id 또는 user_jwt)을 정해 Bootpay-Role: user 로 보낸다.
 * 다른 요청이 먼저 상태를 바꿨으면 400 CLAIM_ALREADY_PROCESSED(11463) — 다시 조회한 뒤 처리한다.
 */
export class OrderClaimModule {
    private bootpay: BootpayCommerceResource

    constructor(bootpay: BootpayCommerceResource) {
        this.bootpay = bootpay
    }

    /**
     * 반품 · 교환 목록
     * GET /v1/order/claims
     * 회원을 정하면 그 회원 것만(user), 안 정하면 몰 전체(supervisor:order_claim_list).
     */
    async list(params?: OrderClaimListParams): Promise<BootpayCommerceResponse<{ list: CommerceOrderClaim[]; count: number; [key: string]: unknown }>> {
        const { idempotency_key, user_jwt, ...rest } = params || {}
        const query = new URLSearchParams()
        if (rest.type) query.append('type', rest.type)
        if (rest.status !== undefined && rest.status !== null) {
            const status = Array.isArray(rest.status) ? rest.status.join(',') : String(rest.status)
            if (status) query.append('status', status)
        }
        if (rest.search_date_from) query.append('search_date_from', rest.search_date_from)
        if (rest.search_date_to) query.append('search_date_to', rest.search_date_to)
        if (rest.order_number) query.append('order_number', rest.order_number)
        if (rest.user_id) query.append('user_id', rest.user_id)
        if (rest.page !== undefined) query.append('page', rest.page.toString())
        if (rest.limit !== undefined) query.append('limit', rest.limit.toString())
        const qs = query.toString()
        return this.bootpay.get(`order/claims${qs ? `?${qs}` : ''}`, {
            headers: this.headers(this.readRole(params), idempotency_key, user_jwt)
        })
    }

    /**
     * 반품 · 교환 한 건
     * GET /v1/order/claims/{claim_id}
     * 회원을 정했는데 그 회원 것이 아니면 없는 클레임과 같은 404.
     */
    async detail(claimId: string, member?: OrderClaimMemberParams & { idempotency_key?: string }): Promise<BootpayCommerceResponse<CommerceOrderClaim>> {
        const query = member?.user_id ? `?${new URLSearchParams({ user_id: member.user_id }).toString()}` : ''
        return this.bootpay.get<CommerceOrderClaim>(`order/claims/${this.path(claimId)}${query}`, {
            headers: this.headers(this.readRole(member), member?.idempotency_key, member?.user_jwt)
        })
    }

    /**
     * 반품 · 교환 신청 (구매자 대신)
     * POST /v1/order/claims — 회원 필수. 반품은 주문 상태에 따라 즉시 취소로 끝날 수 있다(응답 flow).
     */
    async request(params: OrderClaimCreateParams): Promise<BootpayCommerceResponse<any>> {
        const { idempotency_key, user_jwt, ...payload } = params
        return this.bootpay.post<any>('order/claims', this.compact(payload), {
            headers: this.headers('user', idempotency_key, user_jwt)
        })
    }

    /**
     * 신청 철회 (구매자 대신)
     * PUT /v1/order/claims/{claim_id}/withdraw — 회원 필수
     */
    async withdraw(claimId: string, params?: OrderClaimWithdrawParams): Promise<BootpayCommerceResponse<CommerceOrderClaim>> {
        const { idempotency_key, user_jwt, operator, ...payload } = params || {}
        return this.bootpay.put<CommerceOrderClaim>(`order/claims/${this.path(claimId)}/withdraw`, this.compact(payload), {
            headers: this.headers('user', idempotency_key, user_jwt, operator)
        })
    }

    /**
     * 환불 · 교환 차액 미리보기
     * POST /v1/order/claims/calculate
     * 회원을 정하면 신청 전 미리보기(user), 회원 없이 claim_id 를 보내면 판매자 환불 미리보기(supervisor · 조정 3종).
     */
    async calculate(params: OrderClaimCalculateParams): Promise<BootpayCommerceResponse<any>> {
        const { idempotency_key, user_jwt, ...payload } = params
        const role = params.claim_id && !params.user_id && !user_jwt ? 'supervisor' : 'user'
        return this.bootpay.post<any>('order/claims/calculate', this.compact(payload), {
            headers: this.headers(role, idempotency_key, user_jwt)
        })
    }

    /** 승인 — 반품은 수거 송장(carrier_code · tracking_number)과 함께. PUT /v1/order/claims/{id}/approve */
    async approve(claimId: string, params?: OrderClaimActionParams): Promise<BootpayCommerceResponse<CommerceOrderClaim>> {
        return this.process(claimId, 'approve', params)
    }

    /** 반려 — reason. PUT /v1/order/claims/{id}/reject */
    async reject(claimId: string, params?: OrderClaimActionParams): Promise<BootpayCommerceResponse<CommerceOrderClaim>> {
        return this.process(claimId, 'reject', params)
    }

    /** 수거 송장 등록 — carrier_code · tracking_number. PUT /v1/order/claims/{id}/pickup */
    async pickup(claimId: string, params?: OrderClaimActionParams): Promise<BootpayCommerceResponse<CommerceOrderClaim>> {
        return this.process(claimId, 'pickup', params)
    }

    /** 교환 재배송 송장 등록 — carrier_code · tracking_number. PUT /v1/order/claims/{id}/redeliver */
    async redeliver(claimId: string, params?: OrderClaimActionParams): Promise<BootpayCommerceResponse<CommerceOrderClaim>> {
        return this.process(claimId, 'redeliver', params)
    }

    /** 입고(수거 완료) — received_at. PUT /v1/order/claims/{id}/received */
    async received(claimId: string, params?: OrderClaimActionParams): Promise<BootpayCommerceResponse<CommerceOrderClaim>> {
        return this.process(claimId, 'received', params)
    }

    /**
     * 환불 — 반품을 환불로 끝내거나 교환을 환불로 전환한다.
     * 조정은 deduction_amount · waive_return_fee · final_amount 셋뿐이다. PUT /v1/order/claims/{id}/refund
     */
    async refund(claimId: string, params?: OrderClaimActionParams): Promise<BootpayCommerceResponse<CommerceOrderClaim>> {
        return this.process(claimId, 'refund', params)
    }

    /** 완료 — 반품은 자동 환불, 교환은 완료. PUT /v1/order/claims/{id}/complete */
    async complete(claimId: string, params?: OrderClaimActionParams): Promise<BootpayCommerceResponse<CommerceOrderClaim>> {
        return this.process(claimId, 'complete', params)
    }

    private async process(claimId: string, action: string, params?: OrderClaimActionParams): Promise<BootpayCommerceResponse<CommerceOrderClaim>> {
        const { idempotency_key, operator, ...payload } = params || {}
        return this.bootpay.put<CommerceOrderClaim>(`order/claims/${this.path(claimId)}/${action}`, this.compact(payload), {
            headers: this.headers('supervisor', idempotency_key, undefined, operator)
        })
    }

    /** 회원을 정했으면 user, 아니면 몰 전체를 보는 supervisor */
    private readRole(member?: OrderClaimMemberParams): 'user' | 'supervisor' {
        return member && (member.user_id || member.user_jwt) ? 'user' : 'supervisor'
    }

    private path(id: string): string {
        return encodeURIComponent(String(id ?? '').trim())
    }

    private headers(role: 'user' | 'supervisor', idempotencyKey?: string, userJwt?: string, operator?: string): Record<string, string> {
        const headers: Record<string, string> = {
            'Idempotency-Key': idempotencyKey || randomUUID(),
            'BOOTPAY-ROLE': role
        }
        if (userJwt) headers['Bootpay-User-JWT'] = userJwt
        // 헤더 값은 ASCII 만 안전하다 — 한글 이름은 퍼센트 인코딩해 보낸다(서버가 되돌려 읽는다)
        if (operator) headers['Bootpay-Operator'] = encodeURIComponent(operator)
        return headers
    }

    /** null/undefined 값을 제거한다. (Ruby SDK 의 payload.compact 와 동일 동작) */
    private compact(payload: Record<string, any>): Record<string, any> {
        return Object.fromEntries(
            Object.entries(payload).filter(([, value]) => value !== undefined && value !== null)
        )
    }
}
