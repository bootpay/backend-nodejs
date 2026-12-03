import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import FormData from 'form-data'
import { SDK_VERSION } from './version'

export interface BootpayCommerceRestApiErrorResponse<T = any> {
    error_code?: number
    message?: string
}

interface CommerceEntrypoints {
    development: string
    stage: string
    production: string
}

export interface CommerceConfiguration {
    client_key?: string
    secret_key?: string
    mode?: 'development' | 'production' | 'stage'
}

/**
 * 응답 본문 타입.
 * 응답 인터셉터가 `response.data`(서버 원문 본문)를 그대로 돌려주므로 { success, data } 래퍼는 없다.
 * 서버가 주는 JSON 자체가 T 다 (목록은 { list, count } 등).
 *
 * 하위 호환: 예전 선언({ success, data, error })으로 짠 코드가 업그레이드 뒤에도 컴파일되도록
 * T 에 없는 옛 필드를 deprecated optional 로 덧붙인다. 런타임 값은 예전과 같이 undefined 다.
 */
export type BootpayCommerceResponse<T = any> = [T] extends [null | undefined | void]
    ? BootpayCommerceLegacyResponseFields
    : T & Omit<BootpayCommerceLegacyResponseFields, keyof T>

/**
 * @deprecated 서버 본문에 없는 필드 — 예전 타입 선언과의 컴파일 호환용이다. 값은 항상 undefined 다.
 * 목록은 `res.list` · `res.count`, 단건은 `res` 자체를 쓴다.
 */
export interface BootpayCommerceLegacyResponseFields {
    /** @deprecated 서버 본문에 없다 (항상 undefined) */
    success?: boolean
    /** @deprecated 서버 본문에 없다 (항상 undefined) — 본문은 응답 자체다 */
    data?: any
    /** @deprecated 서버 본문에 없다 (항상 undefined) */
    error?: string
}

/**
 * JSON 이 아닌 본문(CSV 등)을 파싱하지 않고 그대로 담아 돌려주는 응답.
 * 알림톡 템플릿 내보내기(format=csv)처럼 서버가 JSON 을 주지 않는 endpoint 에서 쓴다.
 */
export interface BootpayCommerceRawResponse {
    body: string
    content_type: string
    /**
     * 응답 헤더 (이름은 소문자). CSV 내려받기(주문 · 상품 export)는 쪽 정보를
     * x-total-count · x-page · x-limit · x-next-page(다음 쪽이 있을 때만) 로 준다.
     */
    headers?: Record<string, string>
}

export class BootpayCommerceResource {
    $http: AxiosInstance
    $token?: string
    $role: string
    mode: 'development' | 'production' | 'stage'
    commerceConfiguration: CommerceConfiguration
    API_ENTRYPOINTS: CommerceEntrypoints
    MESSAGE_API_ENTRYPOINTS: CommerceEntrypoints
    apiVersion: string = '1.0.0'
    sdkVersion: string = SDK_VERSION

    constructor() {
        this.mode = 'production'
        this.$role = 'user'
        this.$http = axios.create({
            timeout: 60000
        })
        this.$token = undefined
        this.commerceConfiguration = {
            client_key: '',
            secret_key: '',
            mode: 'production'
        }
        this.API_ENTRYPOINTS = {
            development: 'https://dev-api.bootapi.com/v1',
            stage: 'https://stage-api.bootapi.com/v1',
            production: 'https://api.bootapi.com/v1'
        }
        // 알림톡 API 전용 — 메시지 API 가 직접 받는다(경로에 /v1 없음). entrypoints 가 경로를 보고 고른다.
        this.MESSAGE_API_ENTRYPOINTS = {
            development: 'https://dev-m.bootapi.com',
            stage: 'https://stage-m.bootapi.com',
            production: 'https://message.bootapi.com'
        }

        this.$http.interceptors.response.use(
            (response: AxiosResponse): any => {
                // ⚠️ 원문 응답을 요청한 경우(CSV 등)에는 파싱된 data 만 돌려주면 Content-Type 이 사라진다.
                //    호출부가 JSON 인지 CSV 인지 구분할 수 없게 되므로 본문과 함께 실어 보낸다.
                if ((response.config as any)?.__bootpayRaw === true) {
                    return {
                        body: typeof response.data === 'string' ? response.data : String(response.data ?? ''),
                        content_type: String(response.headers?.['content-type'] ?? ''),
                        headers: Object.fromEntries(
                            Object.entries(
                                typeof (response.headers as any)?.toJSON === 'function' ? (response.headers as any).toJSON() : (response.headers || {})
                            )
                                .filter(([, value]) => value !== undefined && value !== null)
                                .map(([key, value]) => [key.toLowerCase(), Array.isArray(value) ? value.join(', ') : String(value)])
                        )
                    }
                }
                return response.data
            },
            (error: any) => {
                if (error.response !== undefined) {
                    return Promise.reject(error.response.data)
                } else {
                    return Promise.reject({
                        error: `Request Rest Api Failed to Bootpay Commerce Server, ${error.message}`
                    })
                }
            }
        )

        this.$http.interceptors.request.use(
            (config: InternalAxiosRequestConfig) => {
                // ⚠️ 요청이 Content-Type 을 직접 지정한 경우(multipart/form-data 등) 덮어쓰지 않는다.
                // 덮어쓰면 form-data 가 붙인 boundary 가 사라져 본문이 서버에서 null 로 파싱된다.
                if (!config.headers.has('Content-Type')) {
                    config.headers.set('Content-Type', 'application/json')
                }
                // ⚠️ 원문 응답 요청(CSV 등)만 요청이 지정한 Accept 를 살린다.
                //    axios 가 기본 Accept 를 항상 채워 두므로 'has' 로는 구분할 수 없다.
                if ((config as any).__bootpayRaw !== true) {
                    config.headers.set('Accept', 'application/json')
                }
                config.headers.set('Accept-Charset', 'utf-8')
                config.headers.set('BOOTPAY-SDK-VERSION', this.sdkVersion)
                config.headers.set('BOOTPAY-API-VERSION', this.apiVersion)
                config.headers.set('BOOTPAY-SDK-TYPE', '301')
                // 요청별로 role 이 지정된 경우(supervisor 전용 endpoint 등)에는 그 값을 유지한다.
                if (!config.headers.has('BOOTPAY-ROLE')) {
                    config.headers.set('BOOTPAY-ROLE', this.$role || 'user')
                }

                const authorization = this.authorizationHeader()
                if (authorization) {
                    config.headers.set('Authorization', authorization)
                }
                return config
            },
            (error: any) => {
                return Promise.reject(error)
            }
        )
    }

    setConfiguration(configuration: CommerceConfiguration): void {
        if (configuration.mode === undefined) {
            configuration.mode = 'production'
        }
        this.commerceConfiguration = configuration
    }

    private requireCommerceCredentials(): void {
        const { client_key, secret_key } = this.commerceConfiguration
        if (!client_key || !secret_key) {
            throw {
                error_code: -101,
                message: 'Commerce API에는 client_key/secret_key를 함께 입력해주세요.'
            }
        }
    }

    setApiVersion(version: string) {
        this.apiVersion = version
    }

    setToken(token: string): void {
        this.$token = token
    }

    getToken(): string | undefined {
        return this.$token
    }

    setRole(role: string): void {
        this.$role = role
    }

    getRole(): string {
        return this.$role
    }

    /**
     * user_or_supervisor 엔드포인트용 role.
     * 인스턴스 role 이 supervisor 일 때만 supervisor, 그 밖(manager 등)은 user 로 보낸다.
     * 서버가 "<role>:<scope>" 를 정확히 비교하므로 manager 가 그대로 새면 401 API_ROLE_NOT_SUPPORT(-50) 가 난다.
     */
    userOrSupervisorRole(): 'user' | 'supervisor' {
        return this.$role === 'supervisor' ? 'supervisor' : 'user'
    }

    /**
     * Authorization 헤더
     * Commerce API는 항상 client_key/secret_key Basic Auth 를 사용한다.
     */
    authorizationHeader(): string {
        return this.getBasicAuthHeader()
    }

    /**
     * client_key/secret_key Basic Auth 헤더
     * 계산 결과를 $token 에 저장하지 않는다 — 저장하면 다음 요청부터 Basic 값이
     * Bearer 토큰으로 오인되어 인증이 깨진다.
     */
    private getBasicAuthHeader(): string {
        this.requireCommerceCredentials()
        const { client_key, secret_key } = this.commerceConfiguration
        const credentials = `${client_key}:${secret_key}`
        const encoded = Buffer.from(credentials).toString('base64')
        return `Basic ${encoded}`
    }

    /**
     * 알림톡(메시지 API) URL 을 변경한다 (현재 mode 기준)
     */
    setMessageApiUrl(url: string): void {
        const mode = this.commerceConfiguration.mode || 'production'
        this.MESSAGE_API_ENTRYPOINTS[mode] = url
    }

    /**
     * 요청 경로에 맞는 API 기본 주소.
     * 알림톡 API 는 커머스 API(api.bootapi.com/v1)가 아니라 메시지 API(message.bootapi.com, /v1 없음)가 받는다.
     * 경로·파라미터·응답은 그대로이고 호스트만 다르다 — 그래서 알림톡 모듈은 고치지 않고 여기서 주소만 가른다.
     * 옛 주소(/alimtalk/*)는 410 으로 응답한다.
     */
    apiBaseUrl(url: string): string {
        const mode = this.commerceConfiguration.mode || 'production'
        const table = String(url).replace(/^\//, '').startsWith('alimtalk') ? this.MESSAGE_API_ENTRYPOINTS : this.API_ENTRYPOINTS
        return table[mode]
    }

    entrypoints(url: string): string {
        return [this.apiBaseUrl(url), url].join('/')
    }

    /**
     * 경로 조각이 빈 요청을 막는다.
     * 빈 id 로 상세 메서드를 부르면 "orders/" 처럼 / 로 끝나거나 "orders//purchases" 처럼 // 가 생겨
     * 서버가 목록이나 다른 endpoint 로 라우팅한다(오류 없이 엉뚱한 응답). 이런 요청은 보내지 않고 실패 응답으로 reject 한다.
     */
    blankPathSegment(url: string): boolean {
        const path = String(url ?? '').split('?')[0].replace(/^\//, '')
        return path === '' || path.endsWith('/') || path.includes('//')
    }

    private rejectBlankPath(url: string): void {
        if (this.blankPathSegment(url)) {
            throw {
                success: false,
                message: `요청 경로에 빈 id 가 있습니다: ${url}`
            }
        }
    }

    async get<T = any, D = any>(url: string, config?: AxiosRequestConfig<D>): Promise<BootpayCommerceResponse<T>> {
        try {
            // 경로 id 가 비면 요청하지 않는다(blankPathSegment 참고).
            this.rejectBlankPath(url)
            this.requireCommerceCredentials()
            const response = await this.$http.get(this.entrypoints(url), config)
            return Promise.resolve(response as unknown as BootpayCommerceResponse<T>)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    /**
     * JSON 이 아닌 본문을 파싱하지 않고 그대로 받는다.
     * ⚠️ 일반 get 은 axios 가 JSON 으로 파싱하려 하므로, CSV 를 돌려주는 endpoint
     *    (알림톡 템플릿 내보내기 format=csv)에서는 본문이 깨지거나 Content-Type 이 유실된다.
     *    성공 시 { body: '<원문 문자열>', content_type: '...' } 를 돌려준다.
     */
    async getRaw(url: string, config?: AxiosRequestConfig): Promise<BootpayCommerceRawResponse> {
        try {
            // 경로 id 가 비면 요청하지 않는다(blankPathSegment 참고).
            this.rejectBlankPath(url)
            this.requireCommerceCredentials()
            const response = await this.$http.get(this.entrypoints(url), {
                ...config,
                responseType: 'text',
                transformResponse: [(data: any) => data],
                __bootpayRaw: true
            } as AxiosRequestConfig)
            return Promise.resolve(response as unknown as BootpayCommerceRawResponse)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    async post<T = any, D = any>(
        url: string,
        data?: D,
        config?: AxiosRequestConfig<D>
    ): Promise<BootpayCommerceResponse<T>> {
        try {
            // 경로 id 가 비면 요청하지 않는다(blankPathSegment 참고).
            this.rejectBlankPath(url)
            this.requireCommerceCredentials()
            const response = await this.$http.post(this.entrypoints(url), data, config)
            return Promise.resolve(response as unknown as BootpayCommerceResponse<T>)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    /**
     * multipart/form-data 전송 (파일 업로드용)
     * ⚠️ Content-Type 은 form-data 가 생성한 값(boundary 포함)을 그대로 사용한다.
     *    직접 지정하거나 인터셉터가 덮어쓰면 boundary 가 사라져 본문이 깨진다.
     * 기존 post 는 JSON 고정이라 손대지 않고 별도 메서드로 둔다.
     */
    async postMultipart<T = any>(
        url: string,
        form: FormData,
        config?: AxiosRequestConfig
    ): Promise<BootpayCommerceResponse<T>> {
        try {
            this.requireCommerceCredentials()
            const response = await this.$http.post(this.entrypoints(url), form, {
                ...config,
                headers: {
                    ...config?.headers,
                    ...form.getHeaders()
                }
            })
            return Promise.resolve(response as unknown as BootpayCommerceResponse<T>)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    async postWithBasicAuth<T = any, D = any>(
        url: string,
        data?: D,
        config?: AxiosRequestConfig<D>
    ): Promise<BootpayCommerceResponse<T>> {
        try {
            // 경로 id 가 비면 요청하지 않는다(blankPathSegment 참고).
            this.rejectBlankPath(url)
            this.requireCommerceCredentials()
            const authConfig: AxiosRequestConfig = {
                ...config,
                headers: {
                    ...config?.headers,
                    Authorization: this.getBasicAuthHeader()
                }
            }
            const response = await this.$http.post(this.entrypoints(url), data, authConfig)
            return Promise.resolve(response as unknown as BootpayCommerceResponse<T>)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    async put<T = any, D = any>(
        url: string,
        data?: D,
        config?: AxiosRequestConfig<D>
    ): Promise<BootpayCommerceResponse<T>> {
        try {
            // 경로 id 가 비면 요청하지 않는다(blankPathSegment 참고).
            this.rejectBlankPath(url)
            this.requireCommerceCredentials()
            const response = await this.$http.put(this.entrypoints(url), data, config)
            return Promise.resolve(response as unknown as BootpayCommerceResponse<T>)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    async delete<T = any, D = any>(url: string, config?: AxiosRequestConfig<D>): Promise<BootpayCommerceResponse<T>> {
        try {
            // 경로 id 가 비면 요청하지 않는다(blankPathSegment 참고).
            this.rejectBlankPath(url)
            this.requireCommerceCredentials()
            const response = await this.$http.delete(this.entrypoints(url), config)
            return Promise.resolve(response as unknown as BootpayCommerceResponse<T>)
        } catch (e) {
            return Promise.reject(e)
        }
    }
}
