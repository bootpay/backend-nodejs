import { BootpayCommerceResource, BootpayCommerceResponse } from '../../commerce-resource'
import {
    SendTestWebhookParams,
    CommerceWebhookSetting,
    CommerceWebhookSettingParams,
    CommerceWebhookDeliveriesParams,
    CommerceWebhookEvent,
    CommerceWebhookTestResponse
} from '../types'
import { randomUUID } from 'crypto'

export class WebhookModule {
    private bootpay: BootpayCommerceResource

    constructor(bootpay: BootpayCommerceResource) {
        this.bootpay = bootpay
    }

    /**
     * 테스트 웹훅 발송
     * POST /v1/webhook/test
     * 등록된 웹훅 URL 로 테스트 페이로드를 보내 연동을 확인할 때 쓴다.
     * @param params 발송 파라미터 (header_content_type 미지정시 전송하지 않는다)
     */
    async sendTest(params?: SendTestWebhookParams): Promise<BootpayCommerceResponse<any>> {
        const { idempotency_key, ...payload } = params || {}
        return this.bootpay.post<any>('webhook/test', this.compact(payload), {
            headers: { 'Idempotency-Key': idempotency_key || randomUUID(), 'BOOTPAY-ROLE': 'supervisor' }
        })
    }

    /**
     * 커머스 웹훅(서명) 설정 조회 — 비밀값은 앞부분만 온다
     * GET /v1/webhook/commerce
     */
    async commerceSetting(idempotencyKey?: string): Promise<BootpayCommerceResponse<CommerceWebhookSetting>> {
        return this.bootpay.get<CommerceWebhookSetting>('webhook/commerce', {
            headers: this.supervisorHeaders(idempotencyKey)
        })
    }

    /**
     * 커머스 웹훅 설정 저장 — url · events · enabled · retry_count 중 보낸 것만 바뀐다
     * PUT /v1/webhook/commerce
     */
    async updateCommerceSetting(params: CommerceWebhookSettingParams): Promise<BootpayCommerceResponse<CommerceWebhookSetting>> {
        const { idempotency_key, ...payload } = params || {}
        return this.bootpay.put<CommerceWebhookSetting>('webhook/commerce', this.compact(payload), {
            headers: this.supervisorHeaders(idempotency_key)
        })
    }

    /**
     * 서명 비밀값 재발급 — 바로 이전 값은 더 이상 맞지 않는다
     * POST /v1/webhook/commerce/secret
     */
    async rotateCommerceSecret(idempotencyKey?: string): Promise<BootpayCommerceResponse<CommerceWebhookSetting>> {
        return this.bootpay.post<CommerceWebhookSetting>('webhook/commerce/secret', {}, {
            headers: this.supervisorHeaders(idempotencyKey)
        })
    }

    /**
     * 지금 비밀값 보기 — 바꾸지 않는다
     * POST /v1/webhook/commerce/secret (reveal=true)
     */
    async revealCommerceSecret(idempotencyKey?: string): Promise<BootpayCommerceResponse<CommerceWebhookSetting>> {
        return this.bootpay.post<CommerceWebhookSetting>('webhook/commerce/secret', { reveal: true }, {
            headers: this.supervisorHeaders(idempotencyKey)
        })
    }

    /**
     * 커머스 웹훅 전송 내역
     * GET /v1/webhook/commerce/deliveries
     */
    async commerceDeliveries(params?: CommerceWebhookDeliveriesParams): Promise<BootpayCommerceResponse<any>> {
        const { idempotency_key, page, per } = params || {}
        const query = new URLSearchParams()
        if (page !== undefined) query.append('page', page.toString())
        if (per !== undefined) query.append('per', per.toString())
        const qs = query.toString()
        return this.bootpay.get<any>(`webhook/commerce/deliveries${qs ? `?${qs}` : ''}`, {
            headers: this.supervisorHeaders(idempotency_key)
        })
    }

    /**
     * 커머스 웹훅 시험 발송 — 저장된 주소로 본문에 test: true 를 붙여 보낸다. 구독 이벤트와 무관하다
     * POST /v1/webhook/commerce/test
     * @param event 이벤트 이름 또는 코드 (생략하면 order.paid)
     */
    async sendCommerceTest(event?: CommerceWebhookEvent | string | number, idempotencyKey?: string): Promise<BootpayCommerceResponse<CommerceWebhookTestResponse>> {
        return this.bootpay.post<CommerceWebhookTestResponse>('webhook/commerce/test', this.compact({ event }), {
            headers: this.supervisorHeaders(idempotencyKey)
        })
    }

    private supervisorHeaders(idempotencyKey?: string): Record<string, string> {
        return { 'Idempotency-Key': idempotencyKey || randomUUID(), 'BOOTPAY-ROLE': 'supervisor' }
    }

    /**
     * null/undefined 값을 제거한다. (Ruby SDK 의 payload.compact 와 동일 동작)
     */
    private compact(payload: Record<string, any>): Record<string, any> {
        return Object.fromEntries(
            Object.entries(payload).filter(([, value]) => value !== undefined && value !== null)
        )
    }
}
