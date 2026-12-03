import { BootpayCommerceResource, BootpayCommerceResponse, BootpayCommerceRawResponse } from '../../commerce-resource'
import {
    CommerceDeliveryCompany,
    CommerceOrder,
    CommerceOrderPurchase,
    OrderExportParams,
    OrderListParams,
    OrderPurchaseBulkUpdateItem,
    OrderPurchaseBulkUpdateResponse,
    OrderPurchaseUpdateItem,
    OrderSummaryParams
} from '../types'
import { randomUUID } from 'crypto'

export class OrderModule {
    private bootpay: BootpayCommerceResource

    constructor(bootpay: BootpayCommerceResource) {
        this.bootpay = bootpay
    }

    /**
     * 주문 목록 조회
     * GET /v1/orders
     * limit 은 서버 기본 20 · 최대 50 (초과분은 서버가 50 으로 클램프한다).
     * @param params 조회 파라미터
     */
    async list(params?: OrderListParams): Promise<BootpayCommerceResponse<{ list: CommerceOrder[]; count: number }>> {
        const query = this.listQuery(params).toString()
        return this.bootpay.get<{ list: CommerceOrder[]; count: number }>(`orders${query ? `?${query}` : ''}`, {
            headers: { 'BOOTPAY-ROLE': 'user' }
        })
    }

    /**
     * 주문 CSV 내려받기 — 목록과 같은 조건으로 한 쪽(기본 · 최대 500건)
     * GET /v1/orders/export
     *
     * 가맹점 서버 전용(비밀 키 인증)이고 몰 전체 주문이라 supervisor:order_list 권한이 필요하다.
     * 본문은 CSV(UTF-8 BOM) 원문이다. 전체 건수 · 쪽 정보는 headers 의
     * x-total-count · x-page · x-limit, 다음 쪽이 있으면 x-next-page 로 온다.
     */
    async export(params?: OrderExportParams & { page?: number; limit?: number }): Promise<BootpayCommerceRawResponse> {
        const { idempotency_key, ...rest } = params || {}
        const query = this.listQuery(rest).toString()
        return this.bootpay.getRaw(`orders/export${query ? `?${query}` : ''}`, {
            headers: { ...this.supervisorHeaders(idempotency_key), Accept: 'text/csv, application/json' }
        })
    }

    /**
     * 결제일 기준 매출 · 주문 통계 — 날 · 달마다 결제 주문 수 · 결제액 · 취소액 · 순매출
     * GET /v1/orders/summary?from=YYYY-MM-DD&to=YYYY-MM-DD&unit=day|month
     * 가맹점 서버 전용 · supervisor:order_list 권한.
     */
    async summary(params?: OrderSummaryParams): Promise<BootpayCommerceResponse<any>> {
        const { idempotency_key, ...rest } = params || {}
        const query = new URLSearchParams()
        if (rest.from) query.append('from', rest.from)
        if (rest.to) query.append('to', rest.to)
        if (rest.unit) query.append('unit', rest.unit)
        const qs = query.toString()
        return this.bootpay.get<any>(`orders/summary${qs ? `?${qs}` : ''}`, {
            headers: this.supervisorHeaders(idempotency_key)
        })
    }

    /**
     * 여러 주문 발송처리 — 줄마다 따로 처리하고 줄별 결과를 돌려준다(한 줄이 실패해도 나머지는 반영된다)
     * PUT /v1/order-purchases
     * 주문 하나의 발송처리(updatePurchases)와 같은 권한(user:order_purchase_update)이다. 한 번에 100줄까지.
     */
    async updatePurchasesBulk(
        purchases: OrderPurchaseBulkUpdateItem[],
        idempotencyKey?: string
    ): Promise<BootpayCommerceResponse<OrderPurchaseBulkUpdateResponse>> {
        return this.bootpay.put<OrderPurchaseBulkUpdateResponse>('order-purchases', { purchases }, {
            headers: this.userHeaders(idempotencyKey)
        })
    }

    /**
     * 택배사 코드 목록 — 발송처리의 delivery_company_code 로 보낼 값
     * GET /v1/delivery-companies
     * @param trackable true 면 배송 추적이 붙는 택배사만, false 면 안 붙는 택배사만
     */
    async deliveryCompanies(
        trackable?: boolean,
        idempotencyKey?: string
    ): Promise<BootpayCommerceResponse<{ list: CommerceDeliveryCompany[]; count: number }>> {
        const query = trackable === undefined || trackable === null ? '' : `?trackable=${trackable ? 'true' : 'false'}`
        return this.bootpay.get<{ list: CommerceDeliveryCompany[]; count: number }>(`delivery-companies${query}`, {
            headers: this.userHeaders(idempotencyKey)
        })
    }

    /**
     * 목록 · 내려받기 공통 쿼리
     */
    private listQuery(params?: OrderListParams): URLSearchParams {
        const queryParams = new URLSearchParams()
        if (params) {
            if (params.page !== undefined) queryParams.append('page', params.page.toString())
            if (params.limit !== undefined) queryParams.append('limit', params.limit.toString())
            if (params.keyword) queryParams.append('keyword', params.keyword)
            if (params.user_id) queryParams.append('user_id', params.user_id)
            if (params.user_group_id) queryParams.append('user_group_id', params.user_group_id)
            if (params.cs_type) queryParams.append('cs_type', params.cs_type)
            if (params.search_date_from) queryParams.append('search_date_from', params.search_date_from)
            if (params.search_date_to) queryParams.append('search_date_to', params.search_date_to)
            if (params.css_at) queryParams.append('css_at', params.css_at)
            if (params.cse_at) queryParams.append('cse_at', params.cse_at)
            if (params.subscription_billing_type !== undefined) {
                queryParams.append('subscription_billing_type', params.subscription_billing_type.toString())
            }
            if (params.status && params.status.length > 0) {
                queryParams.append('status', params.status.join(','))
            }
            if (params.payment_status && params.payment_status.length > 0) {
                queryParams.append('payment_status', params.payment_status.join(','))
            }
            if (params.order_subscription_ids && params.order_subscription_ids.length > 0) {
                queryParams.append('order_subscription_ids', params.order_subscription_ids.join(','))
            }
            if (params.progress_status && params.progress_status.length > 0) {
                queryParams.append('progress_status', params.progress_status.join(','))
            }
            if (params.claim_status && params.claim_status.length > 0) {
                queryParams.append('claim_status', params.claim_status.join(','))
            }
            if (params.use_delivery !== undefined && params.use_delivery !== null) {
                queryParams.append('use_delivery', params.use_delivery ? 'true' : 'false')
            }
        }
        return queryParams
    }

    /**
     * 주문 상세 조회
     * @param orderId 주문 ID
     */
    async detail(orderId: string): Promise<BootpayCommerceResponse<CommerceOrder>> {
        return this.bootpay.get<CommerceOrder>(`orders/${orderId}`, {
            headers: { 'BOOTPAY-ROLE': 'user' }
        })
    }

    /**
     * 배송추적 조회 — 발주(배송) 단위 운송장·택배사·배송추적 상태·추적 이력
     * GET /v1/orders/:order_number/purchases
     *
     * 주문 상세의 order_purchases 와 같은 값이다. 배송만 확인하려는 서버가
     * 결제·상품·고객까지 받지 않도록 이 면만 떼어 둔 것이다.
     *
     * BOOTPAY-ROLE 은 인스턴스 역할(asManager 등)과 무관하게 user 로 고정한다 — 서버 스코프가 user 뿐이다.
     *
     * @param orderNumber 주문번호 (order_id 아님)
     * @param idempotencyKey 미지정시 자동 생성
     */
    async purchases(orderNumber: string, idempotencyKey?: string): Promise<BootpayCommerceResponse<CommerceOrderPurchase[]>> {
        return this.bootpay.get<CommerceOrderPurchase[]>(`orders/${encodeURIComponent(orderNumber)}/purchases`, {
            headers: this.userHeaders(idempotencyKey)
        })
    }

    /**
     * 발송처리 — 발주(배송) 단위 상태·운송장 갱신
     * PUT /v1/orders/:order_number/purchases
     *
     * 발송 완료(status 4)로 넘기면서 운송장을 같이 넣으면 배송 추적이 자동으로 붙는다.
     * 그 뒤 택배사가 알려주는 단계는 주문 상세의 order_purchases[].d_ts 로 읽는다 —
     * 따로 폴링할 필요가 없고, 배송 완료를 받으면 발주 상태도 스스로 넘어간다.
     *
     * ⚠️ 배송은 주문이 아니라 발주 단위다. 경로의 주문에 딸리지 않은
     *    order_purchase_number 를 섞으면 요청 전체가 ORDER_PURCHASE_NOT_FOUND 로 거절된다.
     *
     * BOOTPAY-ROLE 은 인스턴스 역할(asManager 등)과 무관하게 user 로 고정한다 — 서버 스코프가 user 뿐이다.
     *
     * @param orderNumber 주문번호 (order_id 아님)
     * @param purchases 갱신할 발주 목록 (한 번에 최대 50건)
     * @param idempotencyKey 미지정시 자동 생성
     */
    async updatePurchases(
        orderNumber: string,
        purchases: OrderPurchaseUpdateItem[],
        idempotencyKey?: string
    ): Promise<BootpayCommerceResponse<CommerceOrderPurchase[]>> {
        return this.bootpay.put<CommerceOrderPurchase[]>(`orders/${encodeURIComponent(orderNumber)}/purchases`, { purchases }, {
            headers: this.userHeaders(idempotencyKey)
        })
    }

    /**
     * 월별 주문 조회
     * @param userGroupId 사용자 그룹 ID
     * @param searchDate 검색 날짜 (YYYY-MM 형식)
     */
    async month(userGroupId: string, searchDate: string): Promise<BootpayCommerceResponse<any>> {
        const queryParams = new URLSearchParams()
        queryParams.append('user_group_id', userGroupId)
        queryParams.append('search_date', searchDate)
        return this.bootpay.get<any>(`orders/month?${queryParams.toString()}`, {
            headers: { 'BOOTPAY-ROLE': 'user' }
        })
    }

    private supervisorHeaders(idempotencyKey?: string): Record<string, string> {
        return {
            'Idempotency-Key': idempotencyKey || randomUUID(),
            'BOOTPAY-ROLE': 'supervisor'
        }
    }

    /**
     * 요청 헤더 — Idempotency-Key 는 미지정시 매 호출마다 생성된다.
     */
    private userHeaders(idempotencyKey?: string): Record<string, string> {
        return {
            'Idempotency-Key': idempotencyKey || randomUUID(),
            'BOOTPAY-ROLE': 'user'
        }
    }
}
