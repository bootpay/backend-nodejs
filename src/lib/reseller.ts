import { AxiosRequestConfig } from 'axios'
import { BootpayBackendNodejsResource, BootpayBinaryResponse } from './resource'

/*
 * 마켓플레이스(리셀러) API — /v2/reseller/...
 * 리셀러 본인의 client_key/secret_key 로 부른다 (Basic Auth). 하위 셀러 프로젝트의 키가 아니다.
 * 요청 본문은 넘긴 키만 직렬화한다 — undefined 는 빠지고 null 은 그대로 간다(값 비우기).
 */

// ── 공통 객체 ──────────────────────────────────────────────

export interface ResellerResourceItem {
    pg: string
    method: string
    sandbox?: boolean
    resource?: Record<string, string>
    status?: 'on' | 'off' // 리소스 갱신에서만 받는다
}

export interface ResellerRealType {
    name: string
    value: string | number
    desc?: string
}

export interface ResellerAppSummary {
    app_id: string
    provider_id: string
    app_name: string
    real: ResellerRealType
    desc?: string | null
    unit: string
    status: number
}

export interface ResellerApplicationKey {
    type: number
    name: string
    key: string
}

export interface ResellerPaymentApp {
    payment_resource_id: string
    pg_id: string
    pg_name: string
    pg_alias: string
    method_id: string
    method_name: string
    method_alias: string
    resource_mode?: string | null
    sandbox_mode: boolean
    easypay: boolean
    updated_at: string
    status: number
    resource?: Record<string, any>
    cert_expire_at?: string | null
}

export interface ResellerCommerceKeyChainCreated {
    project_key_chain_id: string
    name: string
    client_key: string
    secret_key: string
    is_supervisor: boolean
    expires_at: string
}

export interface ResellerCommerceCreateResult {
    status: 'created' | 'exists' | 'failed' | string
    seller_id?: string
    project_id?: string
    client_key?: string
    core_app_id?: string
    key_chain?: ResellerCommerceKeyChainCreated
    key_error?: string
    error_code?: string | number
    message?: string
}

export interface ResellerPaymentSettingLock {
    seller_locked: boolean
    seller_changed_at: string | null
    reseller_locked: boolean
    reseller_changed_at: string | null
}

export interface ResellerKeyChain {
    app_key_chain_id?: string
    project_key_chain_id?: string
    name: string
    client_key: string
    secret_key: string
    is_supervisor: boolean
    expires_at: string
    api_scopes?: string[]
    created_at?: string
    server_at?: string
    is_copiable?: boolean
    status?: number
}

export interface ResellerSeller {
    provider_id: string
    company_alias?: string | null
    email: string
    company_name: string
    owner_name?: string
    manager_name?: string
    mail_order_sales_number?: string | null
    information_manager_name?: string | null
    biz_tel?: string | null
    biz_email?: string | null
    phone?: string
    homepage?: string
    lv: number
    regist_no?: string
    zip?: string
    address1?: string
    address2?: string
    seller_name?: string
    apps?: ResellerAppSummary[]
}

export interface ResellerCreatedApp {
    app_id: string
    app_name: string
    real: ResellerRealType
    unit: string
    desc?: string | null
    status: number
    application_keys: ResellerApplicationKey[]
    private_key?: string
    payment_apps: ResellerPaymentApp[]
    commerce?: ResellerCommerceCreateResult
}

export interface ResellerOnboardingItem {
    provider_id: string
    onboarding_id: string
    pg_wait_id: string
    kind: string
    status: number
    status_name: string
    stage: string
    stage_owner: string | null
    due_at: string | null
    overdue: boolean
    required_documents: string[]
    reject_reason: string | null
    pg: string | null
    channel: string
    c_at: string
    u_at: string
}

export interface ResellerWebhookSetting {
    url: string | null
    events: string[]
    secret_set: boolean
    updated_at: string | null
    secret?: string
}

export interface ResellerCommerceWebhookSetting {
    app_id: string
    project_id: string
    url: string | null
    events: string[]
    retry_count: number
    content_type: string
}

export interface ResellerListResponse<T> {
    list: T[]
    count: number
}

// ── 요청 파라미터 ──────────────────────────────────────────

export interface ResellerPageParams {
    page?: number
    limit?: number
}

export interface ResellerProjectParams {
    name?: string
    unit?: string
    real?: string
    timezone?: string
    desc?: string
}

export interface ResellerCreateSellerParams {
    primary_key: string
    company_name: string
    email: string
    owner_name?: string
    manager_name?: string
    regist_no?: string
    phone?: string
    homepage?: string
    zip?: string
    address1?: string
    address2?: string
    send_email?: boolean
    project?: ResellerProjectParams
    resources?: ResellerResourceItem[]
}

// null 이나 빈 문자열은 그 값을 비운다(company_name 제외). 넘기지 않은 키는 바뀌지 않는다.
export interface ResellerUpdateSellerParams {
    company_name?: string
    email?: string | null
    regist_no?: string | null
    owner_name?: string | null
    manager_name?: string | null
    phone?: string | null
    homepage?: string | null
    zip?: string | null
    address1?: string | null
    address2?: string | null
    mail_order_sales_number?: string | null
    information_manager_name?: string | null
    biz_tel?: string | null
    biz_email?: string | null
}

export interface ResellerListSellerAppsParams extends ResellerPageParams {
    provider_id: string
}

export interface ResellerCreateSellerAppParams {
    provider_id: string
    name?: string
    desc?: string
    unit?: string
    real?: string
    timezone?: string
    resources?: ResellerResourceItem[]
}

export interface ResellerUpdateCommerceWebhookParams {
    url: string // 빈 문자열이면 끈다. 키를 빼면 400
    events?: string[]
}

export interface ResellerListPgsParams {
    pg?: string
}

export interface ResellerPaymentLockParams {
    locked: boolean
}

export interface ResellerBillingParams extends ResellerPageParams {
    s_at?: string
    e_at?: string
}

export interface ResellerCreateKeyChainParams {
    app_id: string
    target: 'pg' | 'commerce'
    name: string
    is_supervisor?: boolean
    api_scopes?: string[]
    expires_at?: string
}

export interface ResellerKeyChainTargetParams {
    app_id: string
    target: 'pg' | 'commerce'
}

export interface ResellerScopesParams {
    target: 'pg' | 'commerce'
}

export interface ResellerUpdatePaymentResourcesParams {
    resources: ResellerResourceItem[]
}

export interface ResellerMemberInviteParams {
    app_id: string
    email: string
    level?: string | number
    provider_level?: string | number
}

export interface ResellerOnboardingSessionParams {
    kind: 'pg_join' | string
    mode?: 'new' | 'edit'
    pg_wait_id?: string
    allowed_pgs?: string[]
    allowed_methods?: string[]
    app_id?: string
    prefill?: Record<string, string | number>
    locked?: string[]
    return_url?: string
    brand?: { name?: string, logo_url?: string }
}

export interface ResellerListOnboardingsParams {
    onboarding_id?: string
}

export interface ResellerAgreement {
    code: string
    version: number
    agreed_at: string
    ip: string
    signer?: { name?: string, phone?: string }
}

export interface ResellerBusinessLicense {
    file_name?: string
    ext?: string
    mime_type?: string
    size?: number
}

// 신청서 칸. 표에 없는 칸(service_name · bank_code 등)도 그대로 보낸다.
export interface ResellerOnboardingFormParams {
    agreements?: ResellerAgreement[]
    pg_alias?: string
    file_ids?: string[]
    business_license?: ResellerBusinessLicense
    company_name?: string
    seller_type?: number
    regist_no?: string
    corp_reg_no?: string
    owner_name?: string
    business_type?: string
    business_item?: string
    biz_email?: string
    biz_tel?: string
    name?: string
    email?: string
    phone?: string
    site_url?: string
    real_type?: number

    [key: string]: any
}

export interface ResellerSubmitOnboardingParams extends ResellerOnboardingFormParams {
    pg_alias: string
    agreements: ResellerAgreement[]
}

export interface ResellerUpdateOnboardingParams extends ResellerOnboardingFormParams {
    agreements: ResellerAgreement[]
    remove_business_license?: boolean
}

export interface ResellerFileGrantParams {
    kind: 'business_license' | string
    app_id?: string
}

export interface ResellerListAgreementsParams {
    codes?: string | string[] // 배열이면 쉼표로 잇는다
}

export interface ResellerUpdateWebhookParams {
    url: string // 빈 문자열이면 끈다. 비밀만 바꿀 때도 현재 url · events 를 같이 보낸다
    events?: string[]
    rotate_secret?: boolean
}

export interface ResellerLinkAlimtalkChannelParams {
    ksp_id: string
    app_ids: string[]
}

// ── 응답 ──────────────────────────────────────────────────

export interface ResellerCreateSellerResponse extends Omit<ResellerSeller, 'apps'> {
    apps: ResellerCreatedApp[]
}

export interface ResellerSellerListItem extends ResellerSeller {
    pg_wait?: { status: number, stage: string, due_at: string | null } | null
    commerce_status?: 'exists' | 'none' | 'failed' | string
    monthly_amount?: number
}

export interface ResellerMeResponse {
    provider_id: string
    company_name: string
    reseller_contract: {
        status: string | null
        type: string | null
        fee_rate: number | null
        fee_rate_overrides: Record<string, number>
        signed_at: string | null
        expires_at: string | null
        message_billing_payer: boolean
    }
    webhook: ResellerWebhookSetting
    apps: { app_id: string, app_name: string, status: number, key_chains: ResellerKeyChain[] }[]
}

export interface ResellerSellerAppDetail extends ResellerAppSummary {
    application_keys: ResellerApplicationKey[]
    commerce: {
        status: 'exists' | 'none' | 'failed' | string
        project_id?: string
        core_app_id?: string
        seller_id?: string
        name?: string
        seller_name?: string
        client_key?: string
        error_code?: string | number
        message?: string
    }
    payment_setting_lock: ResellerPaymentSettingLock
}

export interface ResellerCreateSellerAppResponse extends ResellerAppSummary {
    application_keys: ResellerApplicationKey[]
    private_key: string
    payment_apps: ResellerPaymentApp[]
    commerce: ResellerCommerceCreateResult
}

export interface ResellerRetryCommerceResponse {
    app_id: string
    commerce: ResellerCommerceCreateResult
}

export interface ResellerPaymentMethodsResponse {
    app_id: string
    list: ResellerPaymentApp[]
    payment_setting_lock: ResellerPaymentSettingLock
}

export interface ResellerPgResourceKey {
    key: string
    description?: string
    input_type?: string
    required: boolean
}

export interface ResellerPgMethod {
    method: string
    method_name: string
    display_name?: string
    symbols: string[]
    group?: number
    sandbox_supported: boolean
    resource_keys: ResellerPgResourceKey[]
}

export interface ResellerPg {
    pg: string
    pg_name: string
    symbols: string[]
    methods: ResellerPgMethod[]
}

export interface ResellerPaymentLockResponse {
    app_id: string
    payment_setting_lock: ResellerPaymentSettingLock
}

export interface ResellerBillingResponse {
    period?: { from: string, to: string }
    balance: number
    available: number
    held: number
    paid_total: number
    payer_count: number
    pays_children: boolean
    children: { provider_id?: string, name?: string, payer: string, success: number, paid_amount: number }[]
    count: number
    page?: number
    limit?: number
}

export interface ResellerKeyChainsResponse {
    pg: ResellerKeyChain[]
    commerce: ResellerKeyChain[] | null
    commerce_error?: { status: string, error_code?: string | number, message?: string }
}

export interface ResellerRevokeKeyChainResponse {
    app_id: string
    target: string
    revoked: { key_id: string, name: string, revoked_at: string }
}

export interface ResellerScopesResponse {
    target: string
    list: { api_scope_id: string, key: string, name: string, description?: string, group_key: string, group_name: string }[]
}

export interface ResellerReissueKeysResponse {
    app_id: string
    target: string
    keys: Record<string, any>
    revoked: { key_id: string | null, revoked_at: string } | null
}

export interface ResellerUpdatePaymentResourcesResponse {
    app_id: string
    app_name: string
    real: ResellerRealType
    unit: string
    application_keys: ResellerApplicationKey[]
    payment_apps: ResellerPaymentApp[]
    status: number
}

export interface ResellerMemberInviteResponse {
    invite_id: string
    app_id: string
    provider_id: string
    email: string
    level: number
    level_name: string
    provider_level: number
    provider_level_name: string
    status: string
    member_exists: boolean
    expired_at: string
}

export interface ResellerOnboardingSessionResponse {
    token: string
    url: string
    expires_at: string
}

export interface ResellerFileGrantResponse {
    grant: string
    upload_url: string
    expires_at: string
}

export interface ResellerAgreementTerm {
    code: string
    version: number
    title: string
    body: string
    effective_at: string
    hash: string
    required: boolean
}

export interface ResellerOnboardingDocumentsResponse {
    onboarding_id: string
    list: { kind: string, file_name?: string, mime_type?: string, size?: number, uploaded_at?: string }[]
}

export interface ResellerLinkAlimtalkChannelResponse {
    ksp_id: string
    list: {
        app_id: string
        status: 'linked' | 'exists' | 'failed' | string
        project_id?: string
        ksp_id?: string
        yellow_id?: string
        channel_name?: string
        group_key_registered?: boolean
        error_code?: string | number
        message?: string
    }[]
    success_count: number
    failure_count: number
}

// ── 메서드 ────────────────────────────────────────────────

const CREATE_TIMEOUT_MS = 15000

function segment(value: string): string {
    if (value === undefined || value === null || `${ value }`.trim() === '') {
        throw { error_code: -102, message: '요청 경로에 빈 id 가 있습니다.' }
    }
    return encodeURIComponent(`${ value }`)
}

// null · undefined · 빈(공백뿐인) 문자열을 막는다. allowEmpty 면 null · undefined 만 막는다(웹훅 url 의 빈 문자열은 「끄기」).
function required(value: any, name: string, allowEmpty: boolean = false): void {
    if (value === undefined || value === null || (!allowEmpty && typeof value === 'string' && value.trim() === '')) {
        throw { error_code: -102, message: `${ name } 값이 없습니다.` }
    }
}

// 쿼리는 null · undefined · 빈 문자열 · 빈 배열을 뺀다.
function query(params?: Record<string, any>): Record<string, any> | undefined {
    if (params === undefined || params === null) return undefined
    const result: Record<string, any> = {}
    Object.keys(params).forEach((key) => {
        const value = params[key]
        if (value === undefined || value === null || value === '') return
        if (Array.isArray(value) && value.length === 0) return
        result[key] = value
    })
    return result
}

/**
 * 마켓플레이스(리셀러) API — PG 클라이언트(Bootpay)에 붙는다.
 * 리셀러 키(client_key/secret_key)로 부른다.
 * @comment_by ehowlsla
 */
export class BootpayResellerResource extends BootpayBackendNodejsResource {

    private async resellerGet<T>(path: string, params?: Record<string, any>): Promise<T> {
        return this.get<T>(path, { params: query(params) })
    }

    // 생성 계열은 서버 처리가 길어 타임아웃이 15초 미만이면 그 호출만 15초로 늘린다. 0(무제한)은 그대로 둔다.
    private createConfig(): AxiosRequestConfig | undefined {
        const current = this.$http.defaults.timeout
        if (!current || current >= CREATE_TIMEOUT_MS) return undefined
        return { timeout: CREATE_TIMEOUT_MS }
    }

    /** 하위 가맹점 생성 — POST /v2/reseller/seller */
    async createSeller(params: ResellerCreateSellerParams): Promise<ResellerCreateSellerResponse> {
        return this.post<ResellerCreateSellerResponse>('reseller/seller', params, this.createConfig())
    }

    /** 하위 가맹점 목록 — GET /v2/reseller/seller */
    async listSellers(params?: ResellerPageParams): Promise<ResellerListResponse<ResellerSellerListItem>> {
        return this.resellerGet('reseller/seller', params)
    }

    /** 하위 가맹점 조회 — GET /v2/reseller/seller/{provider_id} */
    async lookupSeller(providerId: string): Promise<ResellerSeller> {
        return this.resellerGet(`reseller/seller/${ segment(providerId) }`)
    }

    /** 하위 가맹점 정보 수정, 넘긴 키만 바뀐다 — PUT /v2/reseller/seller/{provider_id} */
    async updateSeller(providerId: string, params: ResellerUpdateSellerParams): Promise<ResellerSeller> {
        return this.put<ResellerSeller>(`reseller/seller/${ segment(providerId) }`, params)
    }

    /** 리셀러 본인 정보 — GET /v2/reseller/me */
    async lookupResellerMe(): Promise<ResellerMeResponse> {
        return this.resellerGet('reseller/me')
    }

    /** 하위 가맹점의 프로젝트 목록 — GET /v2/reseller/seller/app */
    async listSellerApps(params: ResellerListSellerAppsParams): Promise<ResellerListResponse<ResellerAppSummary>> {
        required(params?.provider_id, 'provider_id')
        return this.resellerGet('reseller/seller/app', params)
    }

    /** 프로젝트 조회 — GET /v2/reseller/seller/app/{app_id} */
    async lookupSellerApp(appId: string): Promise<ResellerSellerAppDetail> {
        return this.resellerGet(`reseller/seller/app/${ segment(appId) }`)
    }

    /** 프로젝트 생성 — POST /v2/reseller/seller/app */
    async createSellerApp(params: ResellerCreateSellerAppParams): Promise<ResellerCreateSellerAppResponse> {
        return this.post<ResellerCreateSellerAppResponse>('reseller/seller/app', params, this.createConfig())
    }

    /** 커머스 연결 재시도, 멱등이고 본문 없음 — PUT /v2/reseller/seller/app/commerce/{app_id} */
    async retrySellerAppCommerce(appId: string): Promise<ResellerRetryCommerceResponse> {
        return this.put<ResellerRetryCommerceResponse>(`reseller/seller/app/commerce/${ segment(appId) }`)
    }

    /** 커머스 웹훅 조회 — GET /v2/reseller/seller/app/commerce/{app_id}/webhook */
    async lookupCommerceWebhook(appId: string): Promise<ResellerCommerceWebhookSetting> {
        return this.resellerGet(`reseller/seller/app/commerce/${ segment(appId) }/webhook`)
    }

    /** 커머스 웹훅 설정, url 빈 문자열은 끄기 — PUT /v2/reseller/seller/app/commerce/{app_id}/webhook */
    async updateCommerceWebhook(appId: string, params: ResellerUpdateCommerceWebhookParams): Promise<ResellerCommerceWebhookSetting> {
        const path = `reseller/seller/app/commerce/${ segment(appId) }/webhook`
        required(params?.url, 'url', true)
        return this.put<ResellerCommerceWebhookSetting>(path, params)
    }

    /** 프로젝트 결제수단 목록 — GET /v2/reseller/seller/app/{app_id}/payment-methods */
    async listSellerAppPaymentMethods(appId: string): Promise<ResellerPaymentMethodsResponse> {
        return this.resellerGet(`reseller/seller/app/${ segment(appId) }/payment-methods`)
    }

    /** PG · 결제수단 · 필요한 키 목록 — GET /v2/reseller/pgs */
    async listPgs(params?: ResellerListPgsParams): Promise<{ list: ResellerPg[] }> {
        return this.resellerGet('reseller/pgs', params)
    }

    /** 결제 설정 잠금(리셀러 잠금) — PUT /v2/reseller/seller/app/{app_id}/payment-lock */
    async updateSellerAppPaymentLock(appId: string, params: ResellerPaymentLockParams): Promise<ResellerPaymentLockResponse> {
        return this.put<ResellerPaymentLockResponse>(`reseller/seller/app/${ segment(appId) }/payment-lock`, params)
    }

    /** 알림톡 이용료 잔액 · 대납 현황 — GET /v2/reseller/billing */
    async lookupResellerBilling(params?: ResellerBillingParams): Promise<ResellerBillingResponse> {
        return this.resellerGet('reseller/billing', params)
    }

    /** 프로젝트 키 목록 — GET /v2/reseller/seller/app/key-chain/{app_id} */
    async listSellerAppKeyChains(appId: string): Promise<ResellerKeyChainsResponse> {
        return this.resellerGet(`reseller/seller/app/key-chain/${ segment(appId) }`)
    }

    /** 프로젝트 키 발급, secret_key 는 이 응답에서만 평문 — POST /v2/reseller/seller/app/key-chain */
    async createSellerAppKeyChain(params: ResellerCreateKeyChainParams): Promise<ResellerKeyChain> {
        return this.post<ResellerKeyChain>('reseller/seller/app/key-chain', params)
    }

    /** 프로젝트 키 폐기, app_id · target 은 쿼리 — DELETE /v2/reseller/seller/app/key-chain/{key_chain_id} */
    async revokeSellerAppKeyChain(keyChainId: string, params: ResellerKeyChainTargetParams): Promise<ResellerRevokeKeyChainResponse> {
        const path = `reseller/seller/app/key-chain/${ segment(keyChainId) }`
        required(params?.app_id, 'app_id')
        required(params?.target, 'target')
        return this.delete<ResellerRevokeKeyChainResponse>(path, { params: query(params) })
    }

    /** 키에 줄 수 있는 범위(scope) 목록 — GET /v2/reseller/scopes */
    async listKeyChainScopes(params: ResellerScopesParams): Promise<ResellerScopesResponse> {
        required(params?.target, 'target')
        return this.resellerGet('reseller/scopes', params)
    }

    /** 키 재발급, 기존 키는 즉시 차단된다 — POST /v2/reseller/seller/app/keys/reissue */
    async reissueSellerAppKeys(params: ResellerKeyChainTargetParams): Promise<ResellerReissueKeysResponse> {
        required(params?.app_id, 'app_id')
        required(params?.target, 'target')
        return this.post<ResellerReissueKeysResponse>('reseller/seller/app/keys/reissue', params)
    }

    /** 결제수단 리소스 갱신, 같은 pg+method 의 resource 는 통째로 덮어쓴다 — PATCH /v2/reseller/seller/app/resource/{app_id} */
    async updateSellerPaymentResources(appId: string, params: ResellerUpdatePaymentResourcesParams): Promise<ResellerUpdatePaymentResourcesResponse> {
        return this.patch<ResellerUpdatePaymentResourcesResponse>(`reseller/seller/app/resource/${ segment(appId) }`, params)
    }

    /** 프로젝트 · 가맹점 멤버 초대 — POST /v2/reseller/invite */
    async memberInvite(params: ResellerMemberInviteParams): Promise<ResellerMemberInviteResponse> {
        return this.post<ResellerMemberInviteResponse>('reseller/invite', params)
    }

    /** 등록 폼 세션 발급, token 은 이 응답에서만 — POST /v2/reseller/seller/{provider_id}/onboarding/session */
    async createOnboardingSession(providerId: string, params: ResellerOnboardingSessionParams): Promise<ResellerOnboardingSessionResponse> {
        return this.post<ResellerOnboardingSessionResponse>(`reseller/seller/${ segment(providerId) }/onboarding/session`, params)
    }

    /** 등록(신청서) 상태 목록 — GET /v2/reseller/seller/{provider_id}/onboarding */
    async listSellerOnboardings(providerId: string, params?: ResellerListOnboardingsParams): Promise<{ list: ResellerOnboardingItem[] }> {
        return this.resellerGet(`reseller/seller/${ segment(providerId) }/onboarding`, params)
    }

    /** 신청서 접수, idempotencyKey 는 Idempotency-Key 헤더로 간다 — POST /v2/reseller/seller/{provider_id}/onboarding */
    async submitSellerOnboarding(providerId: string, params: ResellerSubmitOnboardingParams, idempotencyKey?: string): Promise<ResellerOnboardingItem> {
        const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined
        return this.post<ResellerOnboardingItem>(`reseller/seller/${ segment(providerId) }/onboarding`, params, headers ? { headers } : undefined)
    }

    /** 신청서 보완 · 재제출, 넘긴 칸만 바뀐다 — PUT /v2/reseller/seller/{provider_id}/onboarding/{onboarding_id} */
    async updateSellerOnboarding(providerId: string, onboardingId: string, params: ResellerUpdateOnboardingParams): Promise<ResellerOnboardingItem> {
        return this.put<ResellerOnboardingItem>(`reseller/seller/${ segment(providerId) }/onboarding/${ segment(onboardingId) }`, params)
    }

    /** 사업자등록증 업로드 허가, 업로드는 upload_url 로 따로 — POST /v2/reseller/seller/{provider_id}/files/grant */
    async createSellerFileGrant(providerId: string, params: ResellerFileGrantParams): Promise<ResellerFileGrantResponse> {
        return this.post<ResellerFileGrantResponse>(`reseller/seller/${ segment(providerId) }/files/grant`, params)
    }

    /** 약관 목록, 응답이 최상위 배열 — GET /v2/reseller/agreements */
    async listAgreements(params?: ResellerListAgreementsParams): Promise<ResellerAgreementTerm[]> {
        const codes = params?.codes
        return this.resellerGet('reseller/agreements', { codes: Array.isArray(codes) ? codes.join(',') : codes })
    }

    /** 신청서 서류 목록 — GET /v2/reseller/seller/{provider_id}/onboarding/{onboarding_id}/documents */
    async listOnboardingDocuments(providerId: string, onboardingId: string): Promise<ResellerOnboardingDocumentsResponse> {
        return this.resellerGet(`reseller/seller/${ segment(providerId) }/onboarding/${ segment(onboardingId) }/documents`)
    }

    /** 서류 원문 내려받기, 바이트를 돌려주고 실패는 JSON 오류로 reject — GET /v2/reseller/seller/{provider_id}/onboarding/{onboarding_id}/documents/{kind} */
    async downloadOnboardingDocument(providerId: string, onboardingId: string, kind: string): Promise<BootpayBinaryResponse> {
        return this.getBinary(`reseller/seller/${ segment(providerId) }/onboarding/${ segment(onboardingId) }/documents/${ segment(kind) }`)
    }

    /** 리셀러 웹훅 조회 — GET /v2/reseller/webhook */
    async lookupResellerWebhook(): Promise<ResellerWebhookSetting> {
        return this.resellerGet('reseller/webhook')
    }

    /** 리셀러 웹훅 설정, 보낸 값으로 전체를 바꾼다 — PUT /v2/reseller/webhook */
    async updateResellerWebhook(params: ResellerUpdateWebhookParams): Promise<ResellerWebhookSetting> {
        required(params?.url, 'url', true)
        return this.put<ResellerWebhookSetting>('reseller/webhook', params)
    }

    /** 리셀러 알림톡 채널을 하위 프로젝트에 연결 — POST /v2/reseller/alimtalk/channel/link */
    async linkAlimtalkChannel(params: ResellerLinkAlimtalkChannelParams): Promise<ResellerLinkAlimtalkChannelResponse> {
        return this.post<ResellerLinkAlimtalkChannelResponse>('reseller/alimtalk/channel/link', params)
    }

    /** 테스트 가맹점 삭제, 개발 환경 전용이고 빈 본문 200 은 {} — DELETE /v2/reseller/test/seller/{provider_id} */
    async testDestroyProvider(providerId: string): Promise<Record<string, any>> {
        const response: any = await this.delete<any>(`reseller/test/seller/${ segment(providerId) }`)
        return response === undefined || response === null || response === '' ? {} : response
    }
}
