import { BootpayCommerceResource, BootpayCommerceResponse, BootpayCommerceRawResponse } from '../../commerce-resource'
import {
    CommerceProduct,
    ProductListParams,
    MallProductListParams,
    ProductStatusParams,
    ProductWriteParams,
    ProductOperatorListParams,
    ProductStockUpdateParams
} from '../types'
import FormData from 'form-data'
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'

export class ProductModule {
    private bootpay: BootpayCommerceResource

    constructor(bootpay: BootpayCommerceResource) {
        this.bootpay = bootpay
    }

    /**
     * 상품 목록 조회
     * GET /v1/products
     *
     * ⚠️ 서버(v1/products_controller#index)가 읽는 것은
     *    page · limit · keyword · category_id · ex_uid · sort **뿐**이다.
     *    type / period_type / s_at / e_at / category_code 는 보내도 에러 없이 무시되고
     *    전체 목록이 돌아온다 (하위호환을 위해 전송 자체는 유지한다).
     *    keyword 는 26-08-26 서버 변경부터 적용된다 — 그 이전 배포본에서는 무시된다.
     * @param params 조회 파라미터
     */
    async list(params?: ProductListParams): Promise<BootpayCommerceResponse<{ list: CommerceProduct[]; count: number; page?: number; limit?: number; server_now?: string }>> {
        const queryParams = new URLSearchParams()
        if (params) {
            if (params.page !== undefined) queryParams.append('page', params.page.toString())
            if (params.limit !== undefined) queryParams.append('limit', params.limit.toString())
            if (params.keyword) queryParams.append('keyword', params.keyword)
            if (params.category_id) queryParams.append('category_id', params.category_id)
            if (params.ex_uid) queryParams.append('ex_uid', params.ex_uid)
            if (params.sort) queryParams.append('sort', params.sort)
            // 아래 4개는 서버가 읽지 않는다 — 기존 호출을 깨지 않으려고 전송만 유지한다
            if (params.type !== undefined) queryParams.append('type', params.type.toString())
            if (params.period_type) queryParams.append('period_type', params.period_type)
            if (params.s_at) queryParams.append('s_at', params.s_at)
            if (params.e_at) queryParams.append('e_at', params.e_at)
            if (params.category_code) queryParams.append('category_code', params.category_code)
        }
        const query = queryParams.toString()
        return this.bootpay.get<{ list: CommerceProduct[]; count: number; page?: number; limit?: number; server_now?: string }>(`products${query ? `?${query}` : ''}`, {
            headers: { 'BOOTPAY-ROLE': 'user' }
        })
    }


    /**
     * 상품 목록 조회 (V1 Mall API)
     * GET /v1/products
     * page/limit 은 미지정시 각각 1 / 20 이 적용되고, 나머지 값은 지정된 것만 전송한다.
     * ⚠️ keyword 는 서버(v1/products_controller#index)가 읽지 않는다 — page/limit/category_id/ex_uid/sort 만 사용하며
     *    keyword 를 보내도 조용히 무시된다. 하위호환 때문에 인자는 남겨두되, 검색이 필요하면 서버 지원이 선행되어야 한다.
     * @param params 조회 파라미터
     */
    async products(params?: MallProductListParams): Promise<BootpayCommerceResponse<{ list: CommerceProduct[]; count: number; page?: number; limit?: number; server_now?: string }>> {
        const { user_jwt, idempotency_key, ...rest } = params || {}
        const queryParams = new URLSearchParams()
        queryParams.append('page', (rest.page === undefined ? 1 : rest.page).toString())
        queryParams.append('limit', (rest.limit === undefined ? 20 : rest.limit).toString())
        if (rest.category_id) queryParams.append('category_id', rest.category_id)
        if (rest.ex_uid) queryParams.append('ex_uid', rest.ex_uid)
        if (rest.sort) queryParams.append('sort', rest.sort)
        if (rest.keyword) queryParams.append('keyword', rest.keyword)
        if (rest.type !== undefined) queryParams.append('type', rest.type.toString())
        if (rest.period_type) queryParams.append('period_type', rest.period_type)
        if (rest.s_at) queryParams.append('s_at', rest.s_at)
        if (rest.e_at) queryParams.append('e_at', rest.e_at)
        if (rest.category_code) queryParams.append('category_code', rest.category_code)

        return this.bootpay.get<{ list: CommerceProduct[]; count: number; page?: number; limit?: number; server_now?: string }>(`products?${queryParams.toString()}`, {
            headers: this.mallHeaders(user_jwt, idempotency_key)
        })
    }

    /**
     * 상품 생성
     * POST /v1/products
     * imagePaths 가 있으면 multipart/form-data, 없으면 JSON 으로 보낸다.
     * ⚠️ product.images 에 넣는 주소는 이 몰 저장소 주소(uploadImages 응답)만 받는다 — 외부 주소는 422 PRODUCT_IMAGE_URL_NOT_ALLOWED(1521).
     * ⚠️ options 같은 객체 배열은 JSON 본문으로 보낸다. multipart(imagePaths)에서는 문자열로 직렬화돼 서버가 400 으로 거절하므로,
     *    옵션이 있는 상품은 uploadImages 로 주소를 먼저 받아 images 에 넣고 imagePaths 없이 부른다.
     * @param product 상품 정보 (여기 명시되지 않은 값도 서버 _product_params 로 그대로 전달된다)
     * @param imagePaths 이미지 파일 경로 배열
     * @param idempotencyKey 미지정시 자동 생성
     */
    async create(
        product: CommerceProduct | ProductWriteParams,
        imagePaths?: string[],
        idempotencyKey?: string
    ): Promise<BootpayCommerceResponse<CommerceProduct>> {
        const payload = this.compact(product as Record<string, any>)
        const headers = this.writeHeaders(idempotencyKey)

        if (!imagePaths || imagePaths.length === 0) {
            return this.bootpay.post<CommerceProduct>('products', payload, { headers })
        }

        const formData = new FormData()
        Object.entries(payload).forEach(([key, value]) => {
            formData.append(key, this.multipartValue(value))
        })

        // ⚠️ Rails 는 반복된 `images` 를 배열로 받지 않는다. images[0], images[1] ... 로 인덱싱해야 한다.
        imagePaths.forEach((imagePath, index) => {
            formData.append(`images[${index}]`, fs.createReadStream(imagePath), path.basename(imagePath))
        })

        return this.bootpay.postMultipart<CommerceProduct>('products', formData, { headers })
    }

    /**
     * 상품 상세 조회
     * GET /v1/products/{product_id}
     * productDetail 과 uri·동작이 같다. 중복이지만 기존 사용자가 있어 남겨둔다 — 신규 코드는 productDetail 을 쓸 것.
     * @param productId 상품 ID
     * @param userJwt 회원 JWT (선택) — 있으면 회원 컨텍스트로 조회한다
     * @param idempotencyKey 미지정시 자동 생성
     */
    async detail(
        productId: string,
        userJwt?: string,
        idempotencyKey?: string
    ): Promise<BootpayCommerceResponse<CommerceProduct>> {
        return this.bootpay.get<CommerceProduct>(`products/${productId}`, {
            headers: this.mallHeaders(userJwt, idempotencyKey)
        })
    }

    /**
     * 상품 상세 조회 (V1 Mall API)
     * GET /v1/products/{product_id}
     * @param productId 상품 ID
     * @param userJwt 회원 JWT (선택)
     * @param idempotencyKey 미지정시 자동 생성
     */
    async productDetail(
        productId: string,
        userJwt?: string,
        idempotencyKey?: string
    ): Promise<BootpayCommerceResponse<CommerceProduct>> {
        return this.bootpay.get<CommerceProduct>(`products/${productId}`, {
            headers: this.mallHeaders(userJwt, idempotencyKey)
        })
    }

    /**
     * 상품 수정
     * PUT /v1/products/{product_id}
     * 바뀐 값만 보내면 된다. ⚠️ category_id 는 키 존재 여부로 '해제 의사'를 판별하므로 주의.
     * @param product 상품 정보
     * @param idempotencyKey 미지정시 자동 생성
     */
    async update(product: CommerceProduct | ProductWriteParams, idempotencyKey?: string): Promise<BootpayCommerceResponse<CommerceProduct>> {
        if (!product.product_id) {
            return Promise.reject({ success: false, error: 'product_id is required' })
        }
        return this.bootpay.put<CommerceProduct>(
            `products/${product.product_id}`,
            this.compact(product as Record<string, any>),
            { headers: this.writeHeaders(idempotencyKey) }
        )
    }

    /**
     * 상품 판매/노출 상태 변경
     * PUT /v1/products/{product_id}/status
     * 재고(use_stock · stock · use_stock_safe · stock_safe · use_option_stock)도 여기서 바꾼다.
     * ⚠️ stock · stock_safe 를 보내지 않으면 서버가 0 으로 저장한다(서버 수정 전) — 상태만 바꿀 때도 현재 재고를 함께 보낸다.
     * @param params 상태 변경 파라미터
     */
    async status(params: ProductStatusParams): Promise<BootpayCommerceResponse<CommerceProduct>> {
        if (!params.product_id) {
            return Promise.reject({ success: false, error: 'product_id is required' })
        }
        const { product_id, idempotency_key, ...payload } = params
        return this.bootpay.put<CommerceProduct>(`products/${product_id}/status`, this.compact(payload), {
            headers: this.writeHeaders(idempotency_key)
        })
    }

    /**
     * 상품 삭제
     * DELETE /v1/products/{product_id}
     * @param productId 상품 ID
     * @param idempotencyKey 미지정시 자동 생성
     */
    async delete(productId: string, idempotencyKey?: string): Promise<BootpayCommerceResponse<null>> {
        return this.bootpay.delete<null>(`products/${productId}`, {
            headers: this.writeHeaders(idempotencyKey)
        })
    }

    /**
     * 상품 이미지 올리기 — 돌려준 주소를 상품 등록 · 수정의 images 와 상세 설명(content)에 넣는다
     * POST /v1/products/images (multipart images[])
     * 한 번에 20장 · 한 장 10MB 까지(넘으면 422 PRODUCT_IMAGE_LIMIT_EXCEEDED 1522, 저장 실패는 1523).
     * user:product_update 권한을 쓴다.
     * @param imagePaths 이미지 파일 경로 배열
     */
    async uploadImages(imagePaths: string[], idempotencyKey?: string): Promise<BootpayCommerceResponse<{ urls: string[] }>> {
        if (!imagePaths || imagePaths.length === 0) {
            return Promise.reject({ success: false, error: 'imagePaths is required' })
        }
        const formData = new FormData()
        // ⚠️ Rails 는 반복된 `images` 를 배열로 받지 않는다. images[0], images[1] ... 로 인덱싱해야 한다.
        imagePaths.forEach((imagePath, index) => {
            formData.append(`images[${index}]`, fs.createReadStream(imagePath), path.basename(imagePath))
        })
        return this.bootpay.postMultipart<{ urls: string[] }>('products/images', formData, {
            headers: this.writeHeaders(idempotencyKey)
        })
    }

    /**
     * 운영자 상품 목록 — 숨김 · 판매중지 · 임시저장 상품까지 상태 필터와 함께
     * GET /v1/products?view=all
     * 쇼핑몰 목록(list · products)과 달리 user:product_status 권한이 함께 필요하다.
     */
    async operatorList(params?: ProductOperatorListParams): Promise<BootpayCommerceResponse<{ list: CommerceProduct[]; count: number; page?: number; limit?: number }>> {
        const { idempotency_key, ...rest } = params || {}
        const query = this.operatorQuery(rest)
        query.set('view', 'all')
        return this.bootpay.get<{ list: CommerceProduct[]; count: number; page?: number; limit?: number }>(`products?${query.toString()}`, {
            headers: this.writeHeaders(idempotency_key)
        })
    }

    /**
     * 운영자 상품 상세 — 숨김 · 임시저장 · 심사 중 상품도 연다
     * GET /v1/products/{product_id}?view=all
     */
    async operatorDetail(productId: string, idempotencyKey?: string): Promise<BootpayCommerceResponse<CommerceProduct>> {
        return this.bootpay.get<CommerceProduct>(`products/${productId}?view=all`, {
            headers: this.writeHeaders(idempotencyKey)
        })
    }

    /**
     * 상품 CSV 내려받기 — 운영자 목록(operatorList)과 같은 조건 · 권한으로 한 쪽(기본 · 최대 500건)
     * GET /v1/products/export
     * 쪽 정보는 headers 의 x-total-count · x-page · x-limit · x-next-page 로 온다.
     */
    async export(params?: ProductOperatorListParams): Promise<BootpayCommerceRawResponse> {
        const { idempotency_key, ...rest } = params || {}
        const query = this.operatorQuery(rest).toString()
        return this.bootpay.getRaw(`products/export${query ? `?${query}` : ''}`, {
            headers: { ...this.writeHeaders(idempotency_key), Accept: 'text/csv, application/json' }
        })
    }

    /**
     * 상품 · 옵션 재고 조회 — 옵션의 재고 · sku 를 내린다(공개 상세에는 없다)
     * GET /v1/products/{product_id}/stock
     * 숨김 · 임시저장 상품은 user:product_status 권한이 있는 키만 본다.
     */
    async stock(productId: string, idempotencyKey?: string): Promise<BootpayCommerceResponse<any>> {
        return this.bootpay.get<any>(`products/${productId}/stock`, {
            headers: this.writeHeaders(idempotencyKey)
        })
    }

    /**
     * 상품 · 옵션 재고 수정 — 주문 차감과 겹쳐도 틀어지지 않게 서버가 원자 연산으로 쓴다
     * PUT /v1/products/{product_id}/stock
     * items: { product_option_id | sku (없으면 상품 본체), stock(맞춤) | quantity(더하기 · 빼기) }
     */
    async updateStock(productId: string, params: ProductStockUpdateParams): Promise<BootpayCommerceResponse<any>> {
        const { idempotency_key, ...payload } = params || ({} as ProductStockUpdateParams)
        return this.bootpay.put<any>(`products/${productId}/stock`, this.compact(payload), {
            headers: this.writeHeaders(idempotency_key)
        })
    }

    private operatorQuery(params: Omit<ProductOperatorListParams, 'idempotency_key'>): URLSearchParams {
        const query = new URLSearchParams()
        if (params.page !== undefined) query.append('page', params.page.toString())
        if (params.limit !== undefined) query.append('limit', params.limit.toString())
        if (params.keyword) query.append('keyword', params.keyword)
        if (params.category_id) query.append('category_id', params.category_id)
        if (params.sort) query.append('sort', params.sort)
        if (params.status_sale !== undefined && params.status_sale !== null) query.append('status_sale', String(params.status_sale))
        if (params.status_display !== undefined && params.status_display !== null) query.append('status_display', String(params.status_display))
        if (params.stock_zero) query.append('stock_zero', 'true')
        if (params.save_status) query.append('save_status', params.save_status)
        return query
    }

    /**
     * 상품 쓰기(등록/수정/삭제/상태변경) 요청 헤더
     * 26-11-02 BOOTPAY-ROLE manager → user. 서버 스코프는 user:product_create/update/delete/status 뿐이라
     * manager 로 보내면 manager:product_* 를 찾다 401 API_ROLE_NOT_SUPPORT(-50) 로 막혔다.
     * 인스턴스 role(asManager() 등)과 무관하게 항상 user 로 고정한다.
     */
    private writeHeaders(idempotencyKey?: string): Record<string, string> {
        return {
            'Idempotency-Key': idempotencyKey || randomUUID(),
            'BOOTPAY-ROLE': 'user'
        }
    }

    /**
     * null/undefined 값을 제거한다. (Ruby SDK 의 payload.compact 와 동일 동작)
     */
    private compact(payload: Record<string, any>): Record<string, any> {
        return Object.fromEntries(
            Object.entries(payload).filter(([, value]) => value !== undefined && value !== null)
        )
    }

    /**
     * multipart form 값 정규화 — 배열/객체는 JSON, 나머지는 문자열로 보낸다.
     */
    private multipartValue(value: any): string {
        if (typeof value === 'object') return JSON.stringify(value)
        return String(value)
    }

    /**
     * V1 Mall API 요청 헤더
     * Idempotency-Key 는 미지정시 매 호출마다 생성되고, Bootpay-User-JWT 는 값이 있을 때만 붙는다.
     */
    private mallHeaders(userJwt?: string, idempotencyKey?: string): Record<string, string> {
        const headers: Record<string, string> = {
            'Idempotency-Key': idempotencyKey || randomUUID(),
            'BOOTPAY-ROLE': 'user'
        }
        if (userJwt !== undefined && userJwt !== null && userJwt !== '') {
            headers['Bootpay-User-JWT'] = userJwt
        }
        return headers
    }
}
