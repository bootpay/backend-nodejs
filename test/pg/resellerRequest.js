const assert = require('assert');
const { AxiosError } = require('axios');
const { Bootpay } = require('../../dist/bootpay.js');

// 마켓플레이스(리셀러) API 34종 요청 규약 테스트 (네트워크 호출 없음, 키 불필요)
//   · HTTP 메서드 · 경로 · 쿼리 · 본문 · 헤더를 메서드마다 고정한다
//   · GET · DELETE 는 본문 없음, 쿼리 값이 null · undefined · 빈 문자열 · 빈 배열이면 뺀다
//   · 필수값(provider_id · app_id · target)이 null/undefined · 빈(공백뿐인) 문자열이면 요청 없이 -102
//   · 웹훅 url 은 null/undefined 만 -102, 빈 문자열은 「끄기」로 보낸다
//   · Content-Disposition 파일명 — filename*(charset'lang'value) 우선, 따옴표 안의 ; 는 파일명의 일부
//   · 본문은 넘긴 키만 — undefined 는 빠지고 null · 빈 문자열은 그대로 간다
//   · 서류 내려받기는 바이트 + content_type + filename, 2xx 라도 JSON 이면 reject
//   · 생성 계열은 타임아웃이 15초 미만이면 그 호출만 15초
//   · 테스트 삭제는 빈 본문 200 을 성공으로

const BASE = 'https://dev-api.bootpay.co.kr/v2/';

function header(config, name) {
    if (!config.headers) return undefined;
    if (typeof config.headers.get === 'function') return config.headers.get(name);
    return config.headers[name] || config.headers[name.toLowerCase()] || config.headers[name.toUpperCase()];
}

function body(data) {
    if (data === undefined || data === null || data === '') return undefined;
    return typeof data === 'string' ? JSON.parse(data) : data;
}

(async () => {
    Bootpay.setConfiguration({ client_key: 'ck', secret_key: 'sk', mode: 'development' });

    const requests = [];
    let nextResponse = null;
    Bootpay.$http.defaults.adapter = async (config) => {
        requests.push(config);
        if (nextResponse) {
            const make = nextResponse;
            nextResponse = null;
            return make(config);
        }
        return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config, request: {} };
    };

    const basic = `Basic ${ Buffer.from('ck:sk').toString('base64') }`;
    const seen = new Set();

    // (method, 경로, 쿼리 문자열, 본문) 을 검증한다. query 는 '' 이면 쿼리 없음.
    async function expect(name, call, method, path, query, expectedBody) {
        seen.add(name);
        await call();
        const config = requests[requests.length - 1];
        const url = Bootpay.$http.getUri(config);
        assert.strictEqual(config.method.toLowerCase(), method, `${ name }: method`);
        const [actualPath, actualQuery = ''] = url.replace(BASE, '').split('?');
        assert.ok(url.startsWith(BASE), `${ name }: host (actual ${ url })`);
        assert.strictEqual(actualPath, path, `${ name }: path`);
        assert.strictEqual(actualQuery, query, `${ name }: query`);
        if (method === 'get' || method === 'delete') {
            assert.strictEqual(body(config.data), undefined, `${ name }: GET/DELETE 는 본문 없음`);
        } else {
            assert.deepStrictEqual(body(config.data), expectedBody, `${ name }: body`);
        }
        assert.strictEqual(header(config, 'Authorization'), basic, `${ name }: Basic auth`);
        return config;
    }

    const resources = [{ pg: 'nicepay', method: 'card', sandbox: false, resource: { mid: 'm', mkey: 'k' } }];

    // 1~5 가맹점
    await expect('createSeller', () => Bootpay.createSeller({
        primary_key: 'pk_1', company_name: '상점', email: 'a@b.com', manager_name: undefined,
        project: { name: '프로젝트', real: '실물' }, resources
    }), 'post', 'reseller/seller', '', {
        primary_key: 'pk_1', company_name: '상점', email: 'a@b.com', project: { name: '프로젝트', real: '실물' }, resources
    });
    await expect('listSellers', () => Bootpay.listSellers({ page: 2, limit: 50 }), 'get', 'reseller/seller', 'page=2&limit=50');
    await expect('listSellers', () => Bootpay.listSellers(), 'get', 'reseller/seller', '');
    await expect('lookupSeller', () => Bootpay.lookupSeller('prov_1'), 'get', 'reseller/seller/prov_1', '');
    await expect('updateSeller', () => Bootpay.updateSeller('prov_1', { homepage: 'https://x.kr', biz_tel: null, zip: '', owner_name: undefined }),
        'put', 'reseller/seller/prov_1', '', { homepage: 'https://x.kr', biz_tel: null, zip: '' });
    await expect('lookupResellerMe', () => Bootpay.lookupResellerMe(), 'get', 'reseller/me', '');

    // 6~9 프로젝트
    await expect('listSellerApps', () => Bootpay.listSellerApps({ provider_id: 'prov_1', page: undefined, limit: null }),
        'get', 'reseller/seller/app', 'provider_id=prov_1');
    await expect('lookupSellerApp', () => Bootpay.lookupSellerApp('app_1'), 'get', 'reseller/seller/app/app_1', '');
    // real 을 넘기지 않으면 보내지 않는다(서버 기본 비실물)
    await expect('createSellerApp', () => Bootpay.createSellerApp({ provider_id: 'prov_1', name: '두번째' }),
        'post', 'reseller/seller/app', '', { provider_id: 'prov_1', name: '두번째' });
    await expect('retrySellerAppCommerce', () => Bootpay.retrySellerAppCommerce('app_1'),
        'put', 'reseller/seller/app/commerce/app_1', '', undefined);

    // 10 커머스 웹훅 — url 빈 문자열(끄기)도 그대로 보낸다
    await expect('lookupCommerceWebhook', () => Bootpay.lookupCommerceWebhook('app_1'), 'get', 'reseller/seller/app/commerce/app_1/webhook', '');
    await expect('updateCommerceWebhook', () => Bootpay.updateCommerceWebhook('app_1', { url: '' }),
        'put', 'reseller/seller/app/commerce/app_1/webhook', '', { url: '' });
    await expect('updateCommerceWebhook', () => Bootpay.updateCommerceWebhook('app_1', { url: 'https://hook.kr/c', events: ['order.done'] }),
        'put', 'reseller/seller/app/commerce/app_1/webhook', '', { url: 'https://hook.kr/c', events: ['order.done'] });

    // 11~14 결제
    await expect('listSellerAppPaymentMethods', () => Bootpay.listSellerAppPaymentMethods('app_1'), 'get', 'reseller/seller/app/app_1/payment-methods', '');
    await expect('listPgs', () => Bootpay.listPgs({ pg: 'nicepay' }), 'get', 'reseller/pgs', 'pg=nicepay');
    await expect('listPgs', () => Bootpay.listPgs(), 'get', 'reseller/pgs', '');
    await expect('updateSellerAppPaymentLock', () => Bootpay.updateSellerAppPaymentLock('app_1', { locked: false }),
        'put', 'reseller/seller/app/app_1/payment-lock', '', { locked: false });
    await expect('lookupResellerBilling', () => Bootpay.lookupResellerBilling({ s_at: '2026-11-01', e_at: '2026-11-30', page: 1, limit: 20 }),
        'get', 'reseller/billing', 's_at=2026-11-01&e_at=2026-11-30&page=1&limit=20');

    // 15~19 키
    await expect('listSellerAppKeyChains', () => Bootpay.listSellerAppKeyChains('app_1'), 'get', 'reseller/seller/app/key-chain/app_1', '');
    await expect('createSellerAppKeyChain', () => Bootpay.createSellerAppKeyChain({ app_id: 'app_1', target: 'pg', name: 'k1', api_scopes: ['s1'] }),
        'post', 'reseller/seller/app/key-chain', '', { app_id: 'app_1', target: 'pg', name: 'k1', api_scopes: ['s1'] });
    await expect('revokeSellerAppKeyChain', () => Bootpay.revokeSellerAppKeyChain('kc_1', { app_id: 'app_1', target: 'commerce' }),
        'delete', 'reseller/seller/app/key-chain/kc_1', 'app_id=app_1&target=commerce');
    await expect('listKeyChainScopes', () => Bootpay.listKeyChainScopes({ target: 'commerce' }), 'get', 'reseller/scopes', 'target=commerce');
    await expect('reissueSellerAppKeys', () => Bootpay.reissueSellerAppKeys({ app_id: 'app_1', target: 'pg' }),
        'post', 'reseller/seller/app/keys/reissue', '', { app_id: 'app_1', target: 'pg' });

    // 20 리소스 갱신 — PATCH
    const patchResources = [{ pg: 'nicepay', method: 'card', status: 'off' }];
    await expect('updateSellerPaymentResources', () => Bootpay.updateSellerPaymentResources('app_1', { resources: patchResources }),
        'patch', 'reseller/seller/app/resource/app_1', '', { resources: patchResources });

    // 21 초대 — invite_type 은 보내지 않는다
    await expect('memberInvite', () => Bootpay.memberInvite({ app_id: 'app_1', email: 'm@b.com', provider_level: 'none', level: 'manager' }),
        'post', 'reseller/invite', '', { app_id: 'app_1', email: 'm@b.com', provider_level: 'none', level: 'manager' });

    // 22~28 온보딩
    const session = { kind: 'pg_join', allowed_pgs: ['nicepay'], prefill: { company_name: '상점' }, locked: ['company_name'], brand: { name: '리셀러' } };
    await expect('createOnboardingSession', () => Bootpay.createOnboardingSession('prov_1', session),
        'post', 'reseller/seller/prov_1/onboarding/session', '', session);
    await expect('listSellerOnboardings', () => Bootpay.listSellerOnboardings('prov_1'), 'get', 'reseller/seller/prov_1/onboarding', '');
    await expect('listSellerOnboardings', () => Bootpay.listSellerOnboardings('prov_1', { onboarding_id: 'ob_1' }),
        'get', 'reseller/seller/prov_1/onboarding', 'onboarding_id=ob_1');

    const agreements = [{ code: 'pg_terms', version: 3, agreed_at: '2026-12-01T10:00:00+09:00', ip: '1.2.3.4' }];
    const form = { pg_alias: 'nicepay', agreements, company_name: '상점', seller_type: 3, regist_no: '1234567890', bank_code: '088' };
    const submitted = await expect('submitSellerOnboarding', () => Bootpay.submitSellerOnboarding('prov_1', form, 'idem-1'),
        'post', 'reseller/seller/prov_1/onboarding', '', form);
    assert.strictEqual(header(submitted, 'Idempotency-Key'), 'idem-1', 'submitSellerOnboarding: Idempotency-Key');
    const submittedNoKey = await expect('submitSellerOnboarding', () => Bootpay.submitSellerOnboarding('prov_1', form),
        'post', 'reseller/seller/prov_1/onboarding', '', form);
    assert.strictEqual(header(submittedNoKey, 'Idempotency-Key'), undefined, 'submitSellerOnboarding: 키를 안 주면 헤더 없음');

    await expect('updateSellerOnboarding', () => Bootpay.updateSellerOnboarding('prov_1', 'ob_1', { agreements, remove_business_license: true }),
        'put', 'reseller/seller/prov_1/onboarding/ob_1', '', { agreements, remove_business_license: true });
    await expect('createSellerFileGrant', () => Bootpay.createSellerFileGrant('prov_1', { kind: 'business_license' }),
        'post', 'reseller/seller/prov_1/files/grant', '', { kind: 'business_license' });
    await expect('listAgreements', () => Bootpay.listAgreements({ codes: ['pg_terms', 'privacy_third_party'] }),
        'get', 'reseller/agreements', 'codes=pg_terms,privacy_third_party');
    await expect('listAgreements', () => Bootpay.listAgreements(), 'get', 'reseller/agreements', '');
    await expect('listOnboardingDocuments', () => Bootpay.listOnboardingDocuments('prov_1', 'ob_1'),
        'get', 'reseller/seller/prov_1/onboarding/ob_1/documents', '');

    // 28 서류 원문 — 바이트 반환
    const pdf = Buffer.from('%PDF-1.4 test');
    nextResponse = (config) => ({
        data: pdf, status: 200, statusText: 'OK', config, request: {},
        headers: { 'content-type': 'application/pdf', 'content-disposition': 'inline; filename="license.pdf"' }
    });
    let file;
    const download = await expect('downloadOnboardingDocument', async () => { file = await Bootpay.downloadOnboardingDocument('prov_1', 'ob_1', 'business_license'); },
        'get', 'reseller/seller/prov_1/onboarding/ob_1/documents/business_license', '');
    assert.strictEqual(download.responseType, 'arraybuffer');
    assert.strictEqual(header(download, 'Accept'), '*/*');
    assert.ok(Buffer.isBuffer(file.data));
    assert.strictEqual(file.data.toString(), '%PDF-1.4 test');
    assert.strictEqual(file.content_type, 'application/pdf');
    assert.strictEqual(file.filename, 'license.pdf');

    // 실패는 JSON 오류로 reject (다른 메서드와 같은 모양)
    nextResponse = (config) => {
        const response = {
            data: Buffer.from(JSON.stringify({ error_code: 2224, message: '사업자등록증이 없습니다' })),
            status: 404, statusText: 'Not Found', config, request: {}, headers: { 'content-type': 'application/json' }
        };
        throw new AxiosError('Request failed with status code 404', 'ERR_BAD_REQUEST', config, {}, response);
    };
    await assert.rejects(
        () => Bootpay.downloadOnboardingDocument('prov_1', 'ob_1', 'business_license'),
        (error) => error.error_code === 2224 && error.message === '사업자등록증이 없습니다'
    );

    // 29~30
    await expect('lookupResellerWebhook', () => Bootpay.lookupResellerWebhook(), 'get', 'reseller/webhook', '');
    await expect('updateResellerWebhook', () => Bootpay.updateResellerWebhook({ url: 'https://hook.kr/r', events: [], rotate_secret: true }),
        'put', 'reseller/webhook', '', { url: 'https://hook.kr/r', events: [], rotate_secret: true });
    await expect('linkAlimtalkChannel', () => Bootpay.linkAlimtalkChannel({ ksp_id: 'ksp_1', app_ids: ['app_1', 'app_2'] }),
        'post', 'reseller/alimtalk/channel/link', '', { ksp_id: 'ksp_1', app_ids: ['app_1', 'app_2'] });

    // 31 테스트 삭제 — 빈 본문 200 은 성공
    nextResponse = (config) => ({ data: '', status: 200, statusText: 'OK', headers: {}, config, request: {} });
    let destroyed;
    await expect('testDestroyProvider', async () => { destroyed = await Bootpay.testDestroyProvider('prov_1'); },
        'delete', 'reseller/test/seller/prov_1', '');
    assert.deepStrictEqual(destroyed, {});

    // 경로 id 는 인코딩하고, 비어 있으면 요청을 보내지 않는다
    await expect('lookupSeller', () => Bootpay.lookupSeller('a/b c'), 'get', 'reseller/seller/a%2Fb%20c', '');
    const before = requests.length;
    await assert.rejects(() => Bootpay.lookupSeller(''), (error) => error.error_code === -102);
    await assert.rejects(() => Bootpay.lookupSeller('   '), (error) => error.error_code === -102);
    await assert.rejects(() => Bootpay.revokeSellerAppKeyChain(' ', { app_id: 'app_1', target: 'pg' }), (error) => error.error_code === -102);
    await assert.rejects(() => Bootpay.updateSellerOnboarding('prov_1', '\t', {}), (error) => error.error_code === -102);
    assert.strictEqual(requests.length, before, '빈(공백뿐인) id 는 요청을 보내지 않는다');

    // 쿼리의 빈 문자열 · 빈 배열은 뺀다
    await expect('listSellers', () => Bootpay.listSellers({ page: '', limit: 10 }), 'get', 'reseller/seller', 'limit=10');
    await expect('listAgreements', () => Bootpay.listAgreements({ codes: [] }), 'get', 'reseller/agreements', '');
    await expect('listAgreements', () => Bootpay.listAgreements({ codes: '' }), 'get', 'reseller/agreements', '');
    await expect('listSellerOnboardings', () => Bootpay.listSellerOnboardings('prov_1', { onboarding_id: '' }),
        'get', 'reseller/seller/prov_1/onboarding', '');

    // 필수값이 null/undefined · 빈(공백뿐인) 문자열이면 요청 없이 -102 (빈 문자열 웹훅 url 은 위에서 「끄기」로 보냈다)
    const missing = [
        ['listSellerApps', () => Bootpay.listSellerApps({ provider_id: '' })],
        ['listSellerApps', () => Bootpay.listSellerApps({ provider_id: '  ' })],
        ['revokeSellerAppKeyChain', () => Bootpay.revokeSellerAppKeyChain('k1', { app_id: '', target: 'pg' })],
        ['revokeSellerAppKeyChain', () => Bootpay.revokeSellerAppKeyChain('k1', { app_id: 'app_1', target: ' ' })],
        ['listKeyChainScopes', () => Bootpay.listKeyChainScopes({ target: '' })],
        ['reissueSellerAppKeys', () => Bootpay.reissueSellerAppKeys({ app_id: '\n', target: 'pg' })],
        ['reissueSellerAppKeys', () => Bootpay.reissueSellerAppKeys({ app_id: 'app_1', target: '' })],
        ['listSellerApps', () => Bootpay.listSellerApps({ provider_id: undefined })],
        ['listSellerApps', () => Bootpay.listSellerApps(undefined)],
        ['revokeSellerAppKeyChain', () => Bootpay.revokeSellerAppKeyChain('kc_1', { app_id: null, target: 'pg' })],
        ['revokeSellerAppKeyChain', () => Bootpay.revokeSellerAppKeyChain('kc_1', { app_id: 'app_1' })],
        ['listKeyChainScopes', () => Bootpay.listKeyChainScopes({})],
        ['reissueSellerAppKeys', () => Bootpay.reissueSellerAppKeys({ target: 'pg' })],
        ['reissueSellerAppKeys', () => Bootpay.reissueSellerAppKeys({ app_id: 'app_1', target: null })],
        ['updateCommerceWebhook', () => Bootpay.updateCommerceWebhook('app_1', { events: ['order.done'] })],
        ['updateResellerWebhook', () => Bootpay.updateResellerWebhook({ url: null, events: [] })]
    ];
    for (const [name, call] of missing) {
        const count = requests.length;
        await assert.rejects(call, (error) => error.error_code === -102, `${ name }: 필수값 누락은 -102`);
        assert.strictEqual(requests.length, count, `${ name }: 필수값 누락은 요청을 보내지 않는다`);
    }

    // 2xx 라도 JSON 이면 파일이 아니라 오류 — error_code 가 없으면 -100 을 채워 reject(다른 필드는 그대로)
    nextResponse = (config) => ({
        data: Buffer.from(JSON.stringify({ message: '준비 중', retry_after: 3 })), status: 200, statusText: 'OK', config, request: {},
        headers: { 'content-type': 'application/json; charset=utf-8' }
    });
    await assert.rejects(
        () => Bootpay.downloadOnboardingDocument('prov_1', 'ob_1', 'business_license'),
        (error) => error.message === '준비 중' && error.error_code === -100 && error.retry_after === 3
    );
    // 오류 상태(4xx)의 JSON 본문에 error_code 가 없어도 -100
    nextResponse = (config) => {
        const response = {
            data: Buffer.from(JSON.stringify({ message: '권한 없음' })),
            status: 403, statusText: 'Forbidden', config, request: {}, headers: { 'content-type': 'application/json' }
        };
        throw new AxiosError('Request failed with status code 403', 'ERR_BAD_REQUEST', config, {}, response);
    };
    await assert.rejects(
        () => Bootpay.downloadOnboardingDocument('prov_1', 'ob_1', 'business_license'),
        (error) => error.error_code === -100 && error.message === '권한 없음'
    );
    nextResponse = (config) => ({
        data: Buffer.from('not json'), status: 200, statusText: 'OK', config, request: {},
        headers: { 'content-type': 'application/json' }
    });
    await assert.rejects(
        () => Bootpay.downloadOnboardingDocument('prov_1', 'ob_1', 'business_license'),
        (error) => error.error_code === -100 && error.message === 'not json'
    );

    // 파일명 — filename* 의 언어 태그 · 다른 charset, 따옴표 안의 ;
    const filenames = [
        ["attachment; filename*=UTF-8'ko'%ED%95%9C%EA%B8%80.pdf", '한글.pdf'],
        ["attachment; filename*=utf-8''%ED%95%9C%EA%B8%80.pdf", '한글.pdf'],
        ["attachment; filename=\"fallback.pdf\"; filename*=UTF-8'en-US'a%20b.pdf", 'a b.pdf'],
        ["attachment; filename*=ISO-8859-1'en'caf%E9.pdf", 'caf\u00e9.pdf'],
        ['attachment; filename="a;b.pdf"', 'a;b.pdf'],
        ['attachment; filename="a;b.pdf"; size=10', 'a;b.pdf'],
        ['attachment; filename=plain.pdf; size=10', 'plain.pdf'],
        ['attachment', undefined]
    ];
    for (const [disposition, expected] of filenames) {
        nextResponse = (config) => ({
            data: pdf, status: 200, statusText: 'OK', config, request: {},
            headers: { 'content-type': 'application/pdf', 'content-disposition': disposition }
        });
        const named = await Bootpay.downloadOnboardingDocument('prov_1', 'ob_1', 'business_license');
        assert.strictEqual(named.filename, expected, `filename: ${ disposition }`);
    }

    // 생성 계열 타임아웃 — 15초 미만이면 그 호출만 15초, 다른 호출 · 기본값은 그대로
    const defaultTimeout = Bootpay.$http.defaults.timeout;
    assert.strictEqual(defaultTimeout, 60000);
    const created = await expect('createSeller', () => Bootpay.createSeller({ primary_key: 'pk_1', company_name: '상점', email: 'a@b.com' }),
        'post', 'reseller/seller', '', { primary_key: 'pk_1', company_name: '상점', email: 'a@b.com' });
    assert.strictEqual(created.timeout, 60000, '기본 60초면 그대로');
    Bootpay.$http.defaults.timeout = 5000;
    const shortSeller = await expect('createSeller', () => Bootpay.createSeller({ primary_key: 'pk_1', company_name: '상점', email: 'a@b.com' }),
        'post', 'reseller/seller', '', { primary_key: 'pk_1', company_name: '상점', email: 'a@b.com' });
    assert.strictEqual(shortSeller.timeout, 15000, 'createSeller 는 15초로');
    const shortApp = await expect('createSellerApp', () => Bootpay.createSellerApp({ provider_id: 'prov_1' }),
        'post', 'reseller/seller/app', '', { provider_id: 'prov_1' });
    assert.strictEqual(shortApp.timeout, 15000, 'createSellerApp 은 15초로');
    const shortOther = await expect('lookupSeller', () => Bootpay.lookupSeller('prov_1'), 'get', 'reseller/seller/prov_1', '');
    assert.strictEqual(shortOther.timeout, 5000, '다른 호출은 설정값 그대로');
    assert.strictEqual(Bootpay.$http.defaults.timeout, 5000, '전역 기본값은 건드리지 않는다');
    Bootpay.$http.defaults.timeout = 0;
    const unlimited = await expect('createSeller', () => Bootpay.createSeller({ primary_key: 'pk_1', company_name: '상점', email: 'a@b.com' }),
        'post', 'reseller/seller', '', { primary_key: 'pk_1', company_name: '상점', email: 'a@b.com' });
    assert.strictEqual(unlimited.timeout, 0, '0(무제한)은 그대로');
    Bootpay.$http.defaults.timeout = defaultTimeout;

    // 기존 JSON 응답 처리는 그대로
    const plain = await Bootpay.lookupResellerMe();
    assert.deepStrictEqual(plain, { ok: true });

    assert.strictEqual(seen.size, 34, `리셀러 메서드 34개 (actual ${ seen.size })`);
    console.log(`reseller request contract: ${ seen.size } methods OK`);
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
