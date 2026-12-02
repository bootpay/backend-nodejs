import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import { SDK_VERSION } from './version'

export interface BootpayRestApiErrorResponse<T = any> {
    error_code?: number
    pg_error_code?: number
    message?: string
}

export interface BootpayBinaryResponse {
    data: Buffer
    content_type: string
    filename?: string
}

interface BootpayEntrypoints {
    development: string
    stage: string
    production: string
}

interface BootpayConfiguration {
    application_id?: string
    private_key?: string
    client_key?: string
    secret_key?: string
    mode?: 'development' | 'production' | 'stage'
}

// error_code 가 없는 오류 객체에 -100 을 채운다(나머지 필드는 그대로).
function withErrorCode(error: any): BootpayRestApiErrorResponse {
    return error.error_code === undefined || error.error_code === null ? { ...error, error_code: -100 } : error
}

// 바이너리 요청의 오류 본문(JSON 바이트)을 오류 객체로 바꾼다. 파싱에 실패하거나 error_code 가 없으면 -100.
function decodeBinaryError(data: any): BootpayRestApiErrorResponse {
    if (data === undefined || data === null) return { error_code: -100, message: 'Empty error response from Bootpay Server' }
    if (typeof data === 'object' && !(data instanceof ArrayBuffer) && !Buffer.isBuffer(data) && !ArrayBuffer.isView(data)) {
        return withErrorCode(data)
    }
    const text = Buffer.from(data as any).toString('utf8')
    try {
        const parsed = JSON.parse(text)
        if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) return withErrorCode(parsed)
    } catch (e) {
        // 아래에서 -100 으로 돌려준다
    }
    return { error_code: -100, message: text }
}

// Content-Disposition 에서 파일명을 꺼낸다. filename*(RFC 5987 charset'lang'value) 우선.
function dispositionFilename(disposition?: string): string | undefined {
    if (!disposition) return undefined
    const encoded = /filename\*\s*=\s*"?([^';"]*)'[^']*'([^;"]+)"?/i.exec(disposition)
    if (encoded) {
        const value = encoded[2].trim()
        try {
            if (/^iso-8859-1$/i.test(encoded[1].trim())) {
                return value.replace(/%([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
            }
            return decodeURIComponent(value)
        } catch (e) {
            return value
        }
    }
    const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(disposition)
    if (plain) return (plain[2] !== undefined ? plain[2] : plain[1]).trim()
    return undefined
}

export class BootpayBackendNodejsResource {
    $http: AxiosInstance
    $token?: string
    mode: 'development' | 'production' | 'stage'
    bootpayConfiguration: BootpayConfiguration
    API_ENTRYPOINTS: BootpayEntrypoints
    apiVersion: string = '5.0.0'
    sdkVersion: string = SDK_VERSION

    constructor() {
        this.mode                 = 'production'
        this.$http                = axios.create({
            timeout: 60000
        })
        this.$token               = undefined
        this.bootpayConfiguration = {
            application_id: '',
            private_key:    '',
            client_key:     '',
            secret_key:     '',
            mode:           'production'
        }
        this.API_ENTRYPOINTS      = {
            development: 'https://dev-api.bootpay.co.kr/v2',
            stage:       'https://stage-api.bootpay.co.kr/v2',
            production:  'https://api.bootpay.co.kr/v2'
        }
        this.$http.interceptors.response.use((response: AxiosResponse): any => {
            // 바이너리 요청(getBinary)은 헤더가 필요해 응답 전체를 넘긴다
            if ((response.config as any)?.bootpayBinary === true) {
                return response
            }
            if (response.request !== undefined && response.headers !== undefined) {
                return response.data
            } else {
                // 오류를 리턴
                return response.data as BootpayRestApiErrorResponse
            }
        }, (error: any) => {
            if (error.response !== undefined) {
                if (error.config?.bootpayBinary === true) {
                    return Promise.reject(decodeBinaryError(error.response.data))
                }
                return Promise.reject(error.response.data as BootpayRestApiErrorResponse)
            } else {
                return Promise.reject({
                    error_code: -100,
                    message:    `Request Rest Api Failed to Bootpay Server, ${ error.message }`
                }) as BootpayRestApiErrorResponse
            }
        })
        // @ts-expect-error
        this.$http.interceptors.request.use((config: AxiosRequestConfig) => {
            if (config.headers !== undefined) {
                const { client_key, secret_key } = this.bootpayConfiguration

                // 인증 우선순위:
                // 1) client_key/secret_key가 있으면 새 Basic Auth 사용
                // 2) 없으면 기존 application_id/private_key token 방식 유지
                if (client_key && secret_key) {
                    config.headers.authorization = `Basic ${Buffer.from(`${client_key}:${secret_key}`).toString('base64')}`
                } else {
                    if (this.$token !== undefined) {
                        config.headers.authorization = `Bearer ${ this.$token }`
                    }
                }
                config.headers['Content-Type']        = 'application/json'
                config.headers['Accept']              = (config as any).bootpayBinary === true ? '*/*' : 'application/json'
                config.headers['BOOTPAY-SDK-VERSION'] = this.sdkVersion
                config.headers['BOOTPAY-API-VERSION'] = this.apiVersion
                config.headers['BOOTPAY-SDK-TYPE']    = 301

            }
            return config
        }, (error: any) => {
            return Promise.reject(error)
        })
    }

    /**
     * Environments
     * Comment by GOSOMI
     * @date: 2022-04-12
     * @param configuration: BootpayConfiguration
     * @returns void
     */
    setConfiguration(configuration: BootpayConfiguration): void {
        if (configuration.mode === undefined) {
            configuration.mode = 'production'
        }
        this.bootpayConfiguration = configuration
    }

    private validateCredentialPairs(): void {
        const { application_id, private_key, client_key, secret_key } = this.bootpayConfiguration
        if (!!client_key !== !!secret_key) {
            throw {
                error_code: -101,
                message: 'client_key/secret_key를 함께 입력해주세요.'
            }
        }
        if (!!application_id !== !!private_key) {
            throw {
                error_code: -101,
                message: 'application_id/private_key를 함께 입력해주세요.'
            }
        }
    }

    protected requireAuthentication(): void {
        this.validateCredentialPairs()
        const { application_id, private_key, client_key, secret_key } = this.bootpayConfiguration
        if (client_key && secret_key) return
        if (application_id && private_key && this.$token) return
        if (application_id && private_key) {
            throw {
                error_code: -101,
                message: 'legacy application_id/private_key 인증은 getAccessToken()으로 토큰을 먼저 발급해야 합니다.'
            }
        }
        throw {
            error_code: -101,
            message: '인증 정보가 없습니다. client_key/secret_key 또는 application_id/private_key를 지정하세요.'
        }
    }

    protected validateTokenRequestCredentials(): void {
        this.validateCredentialPairs()
        const { application_id, private_key, client_key, secret_key } = this.bootpayConfiguration
        if ((client_key && secret_key) || (application_id && private_key)) return
        throw {
            error_code: -101,
            message: '인증 정보가 없습니다. client_key/secret_key 또는 application_id/private_key를 지정하세요.'
        }
    }

    /**
     * SET API Version
     * Comment by GOSOMI
     * @date: 2022-07-29
     */
    setApiVersion(version: string) {
        this.apiVersion = version
    }

    /**
     * Set Access Token
     * Comment by GOSOMI
     * @date: 2022-04-12
     */
    setToken(token: string): void {
        this.$token = token
    }

    entrypoints(url: string): string {
        return [this.API_ENTRYPOINTS[this.bootpayConfiguration.mode === undefined ? 'production' : this.bootpayConfiguration.mode], url].join('/')
    }

    async get<T = any, D = any>(url: string, config?: AxiosRequestConfig<D>): Promise<T> {
        try {
            this.requireAuthentication()
            const response: T = await this.$http.get(this.entrypoints(url), config)
            return Promise.resolve(response)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    async post<T = any, D = any>(url: string, data?: D, config?: AxiosRequestConfig<D>): Promise<T> {
        try {
            this.requireAuthentication()
            const response: T = await this.$http.post(this.entrypoints(url), data, config)
            return Promise.resolve(response)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    async put<T = any, D = any>(url: string, data?: D, config?: AxiosRequestConfig<D>): Promise<T> {
        try {
            this.requireAuthentication()
            const response: T = await this.$http.put(this.entrypoints(url), data, config)
            return Promise.resolve(response)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    async delete<T = any, D = any>(url: string, config?: AxiosRequestConfig<D>): Promise<T> {
        try {
            this.requireAuthentication()
            const response: T = await this.$http.delete(this.entrypoints(url), config)
            return Promise.resolve(response)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    async patch<T = any, D = any>(url: string, data?: D, config?: AxiosRequestConfig<D>): Promise<T> {
        try {
            this.requireAuthentication()
            const response: T = await this.$http.patch(this.entrypoints(url), data, config)
            return Promise.resolve(response)
        } catch (e) {
            return Promise.reject(e)
        }
    }

    /**
     * 파일 내려받기 — 성공 본문을 바이트로 돌려준다. 실패(JSON)는 다른 요청과 같은 오류 객체로 reject 한다.
     * @comment_by ehowlsla
     */
    async getBinary(url: string, config?: AxiosRequestConfig): Promise<BootpayBinaryResponse> {
        try {
            this.requireAuthentication()
            const response: AxiosResponse = await this.$http.get(this.entrypoints(url), {
                ...(config || {}),
                responseType: 'arraybuffer',
                bootpayBinary: true
            } as AxiosRequestConfig)
            const headers: any     = response.headers || {}
            const read             = (name: string): string | undefined => typeof headers.get === 'function' ? headers.get(name) : (headers[name] ?? headers[name.toLowerCase()])
            const contentType      = `${ read('content-type') || '' }`
            const data             = Buffer.from(response.data || [])
            // 2xx 라도 JSON 이면 파일이 아니라 오류다
            if (/json/i.test(contentType)) return Promise.reject(decodeBinaryError(data))
            return Promise.resolve({
                data,
                content_type: contentType,
                filename:     dispositionFilename(read('content-disposition'))
            })
        } catch (e) {
            return Promise.reject(e)
        }
    }
}
