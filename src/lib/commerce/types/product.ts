import { ListParams } from './common'

export interface CommerceProduct {
    product_id?: string
    category_id?: string
    project_id?: string
    seller_id?: string
    subscription_setting_id?: string
    delivery_shipping_id?: string
    brand_id?: string
    manufacturer_id?: string

    ex_uid?: string

    name?: string
    /** 상품 설명 — 서버가 생성·수정에서 읽는 키 */
    desc?: string
    description?: string
    images?: string[]
    type?: number
    tax_type?: number
    use_stock?: boolean
    stock?: number
    use_option_stock?: boolean
    /** 선택형 옵션 사용 — 등록에서 안 보내면 options 의 사용 옵션 종류에 맞춰 서버가 켠다 */
    use_option?: boolean
    /** 추가 상품(추가형 옵션) 사용 */
    use_additional_option?: boolean
    use_stock_safe?: boolean
    stock_safe?: number

    display_price?: number
    tax_free_price?: number
    use_discount?: boolean
    discount_price?: number
    discount_price_type?: number
    use_discount_period?: boolean
    discount_start_at?: string
    discount_end_at?: string

    use_accumulation?: boolean
    accumulation_point?: number
    accumulation_point_type?: number

    status_display?: boolean
    use_display_period?: boolean
    display_start_at?: string
    display_end_at?: string
    status_sale?: boolean
    use_sale_period?: boolean
    sale_start_at?: string
    sale_end_at?: string

    count_sale?: number
    count_qna?: number
    count_like?: number
    count_review?: number

    barcode?: string
    sku?: string
    search_tags?: string[]
    event_tags?: string[]
    target_user_tags?: string[]
    delivery_tags?: string[]
    emotion_tags?: string[]

    use_coupon?: boolean
    use_minor?: boolean
    use_free_gift?: boolean
    free_gift?: string

    use_bulk_purchase_discount?: boolean
    bulk_purchase_discount?: Record<string, any>

    use_review_point?: boolean
    review_point?: Record<string, any>

    use_seo?: boolean
    seo_page_title?: string
    seo_meta_description?: string
    seo_meta_tags?: string[]

    model_id?: string
    model_name?: string
    manufacturer_name?: string
    brand_name?: string
    origin_code?: string
    origin_name?: string
    importer?: string

    used?: boolean
    expired_at?: string
    manufactured_at?: string

    use_setup_fee?: boolean
    setup_fee_value?: number
    setup_fee_type?: number
    setup_fee_name?: string
    setup_fee_text?: string

    use_delivery_shipping?: boolean
    delivery_shipping_fee_type?: number
    use_overseas_shipping?: boolean
    use_delivery_shipping_bundle?: boolean
    delivery_shipping_bundle_id?: string

    use_subscription?: boolean
    use_subscription_times?: boolean
    use_product_price?: boolean

    use_cancel?: boolean
    use_able_refund?: boolean
    use_able_cart?: boolean

    created_at?: string
    updated_at?: string

    options?: CommerceProductOption[]
    subscription_setting?: CommerceSubscriptionSetting
}

export interface CommerceProductOption {
    option_id?: string
    name?: string
    price?: number
    stock?: number
}

export interface CommerceSubscriptionSetting {
    subscription_setting_id?: string
    period_type?: string
    period_value?: number
    billing_day?: number
    billing_count?: number
}

/**
 * 상품 목록 조회 파라미터 (GET /v1/products)
 *
 * ⚠️ 서버(v1/products_controller#index)가 실제로 읽는 것은
 *    page · limit · keyword · category_id · ex_uid · sort **뿐**이다.
 *    아래 `type` / `period_type` / `s_at` / `e_at` / `category_code` 는 전송되더라도
 *    에러 없이 무시되고 전체 목록이 돌아온다 — 필터가 걸린 것으로 착각하지 말 것.
 *    keyword 는 26-08-26 서버 변경부터 적용된다 — 그 이전 배포본에서는 무시된다.
 */
export interface ProductListParams extends ListParams {
    /** 카테고리 ID 로 필터한다 (하위 카테고리 포함) */
    category_id?: string
    /** 외부 UID 로 상품을 찾는다 */
    ex_uid?: string
    /** 정렬 키 — position | created_at | -created_at | price | -price | -sold */
    sort?: string
    /**
     * @deprecated 서버가 읽지 않는다. 서버의 상품 타입 필터는 문자열
     * (`subscription` | `discount` | `normal`)이라 이 숫자 필드와는 값 체계가 다르다.
     */
    type?: number
    /** @deprecated 서버(v1/products_controller#index)가 읽지 않는다 */
    period_type?: string
    /** @deprecated 서버(v1/products_controller#index)가 읽지 않는다 */
    s_at?: string
    /** @deprecated 서버(v1/products_controller#index)가 읽지 않는다 */
    e_at?: string
    /** @deprecated 서버(v1/products_controller#index)가 읽지 않는다 */
    category_code?: string
}

/**
 * 상품 목록 조회 파라미터 (V1 Mall API)
 * GET /v1/products
 */
export interface MallProductListParams extends ProductListParams {
    /** 회원 JWT — Bootpay-User-JWT 헤더로 전송된다 (query 에는 포함되지 않는다) */
    user_jwt?: string
    idempotency_key?: string
}

/**
 * 상품 판매/노출 상태 변경 파라미터 (PUT /v1/products/{product_id}/status)
 * 서버 _status_params 기준. 재고 필드도 여기서 바꾼다.
 * ⚠️ stock · stock_safe 를 보내지 않으면 서버가 0 으로 저장한다(서버 수정 전) — 상태만 바꿀 때도 현재 재고를 함께 보낸다.
 */
export interface ProductStatusParams {
    product_id: string
    status?: number
    status_display?: boolean
    status_sale?: boolean
    status_frozen?: boolean
    status_review?: boolean
    use_display_period?: boolean
    display_start_at?: string
    display_end_at?: string
    use_sale_period?: boolean
    sale_start_at?: string
    sale_end_at?: string
    use_stock?: boolean
    stock?: number
    use_stock_safe?: boolean
    stock_safe?: number
    use_option_stock?: boolean
    /** 미지정시 자동 생성 (Idempotency-Key 헤더로 전송, body 에는 포함되지 않는다) */
    idempotency_key?: string
    [extra: string]: unknown
}

/**
 * 상품 등록 · 수정에 싣는 옵션 한 줄 (options[])
 *
 * options 는 목록 그대로 맞추는 전량 대체다 — 키를 안 보내면 옵션 유지, 빈 배열이면 옵션 전체 해제.
 * 기존 옵션은 product_option_id 로 가리키고, 빠진 필드는 저장값을 둔다.
 * ⚠️ 기존 옵션의 stock 은 받지 않는다(400) — 재고는 product.updateStock 으로 바꾼다.
 * 한 상품에 500줄까지, sku 는 상품 안에서 겹치면 400.
 */
export interface ProductOptionInput {
    /** 기존 옵션 id — 없으면 새 옵션 */
    product_option_id?: string
    /** 1 선택형 · 2 추가형 (새 옵션 기본 선택형) */
    type?: number
    /** 옵션 이름들 (예: ['색상', '사이즈']) — name 과 길이가 같아야 한다(1571) */
    keys: string[]
    /** 옵션 값들 (예: ['빨강', 'L']) */
    name: string[]
    img?: string[]
    price?: number
    tax_free_price?: number
    /** 새 옵션만 — 보내면 재고 관리가 켜진다(0 이면 바로 품절) */
    stock?: number
    use_stock?: boolean
    /** 빈 문자열이면 기존 옵션의 sku 를 지운다 */
    sku?: string
    storage_location?: string
    /** 1 사용 · 0 사용 안 함 */
    status?: number
    /** 구독 상품 옵션 — duration 은 상품 회차에 있어야 한다 */
    subscription_periods?: Array<{ duration: number; [key: string]: unknown }>
    [key: string]: unknown
}

/**
 * 상품 등록 · 수정 입력 — CommerceProduct 에 서버가 받는 옵션 모양(ProductOptionInput)을 허용한다.
 *
 * images 는 이 몰 저장소 주소(product.uploadImages 응답) 또는 이 상품에 이미 저장된 주소만 받는다.
 * 외부 주소는 422 PRODUCT_IMAGE_URL_NOT_ALLOWED(1521). 보낸 목록으로 통째로 바뀌고 첫 장이 대표다.
 */
export type ProductWriteParams = Omit<CommerceProduct, 'options'> & {
    options?: ProductOptionInput[] | CommerceProductOption[]
    [key: string]: unknown
}

/**
 * 운영자 상품 목록 (GET /v1/products?view=all) · 상품 CSV 내려받기 (GET /v1/products/export)
 * 숨김 · 판매중지 · 임시저장 상품까지 본다. user:product_list 와 user:product_status 권한이 필요하다.
 */
export interface ProductOperatorListParams {
    page?: number
    /** 목록 기본 20 · 최대 100 / 내려받기 기본 · 최대 500 */
    limit?: number
    keyword?: string
    category_id?: string
    /** stock 이면 재고 적은순, 생략하면 최신순 */
    sort?: 'stock'
    status_sale?: boolean
    status_display?: boolean
    /** true 면 재고 0 인 상품만 */
    stock_zero?: boolean
    /** published 게시 · draft 임시저장 */
    save_status?: 'published' | 'draft'
    idempotency_key?: string
}

/**
 * 재고 수정 한 줄 (PUT /v1/products/{id}/stock)
 * product_option_id 또는 sku 로 옵션을 고르고(둘 다 없으면 상품 본체),
 * stock(이 값으로 맞춤) 또는 quantity(더하기 · 빼기) 중 하나를 보낸다.
 */
export interface ProductStockItem {
    product_option_id?: string
    sku?: string
    stock?: number
    quantity?: number
}

export interface ProductStockUpdateParams {
    /** 한 요청 200줄까지 — 하나라도 틀리면 전부 안 바뀐다 */
    items: ProductStockItem[]
    /** 변경 사유 (200자) */
    reason?: string
    idempotency_key?: string
}
