const assert = require('assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { BootpayCommerce } = require('../../dist/bootpay.js');

// 커머스 v1 반품 · 교환 · 커머스 웹훅 · 발송 · 내려받기 · 상품 이미지 · 재고 요청 규약 테스트 (네트워크 호출 없음, 키 불필요)
//   · HTTP 메서드 · 경로 · 쿼리 · 본문 · BOOTPAY-ROLE 을 메서드마다 고정한다
//   · 클레임 목록 · 상세는 회원을 정하면 user, 아니면 supervisor. 판매자 처리는 supervisor, 신청 · 철회는 user
//   · Bootpay-Operator 는 퍼센트 인코딩해 보낸다
//   · CSV 내려받기는 본문 원문 + 쪽 헤더(x-next-page 등)를 돌려준다

const BASE = 'https://dev-api.bootapi.com/v1/';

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
    const commerce = new BootpayCommerce({ client_key: 'ck', secret_key: 'sk', mode: 'development' });

    const requests = [];
    let nextResponse = null;
    commerce.$http.defaults.adapter = async (config) => {
        requests.push(config);
        if (nextResponse) {
            const make = nextResponse;
            nextResponse = null;
            return make(config);
        }
        return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config, request: {} };
    };

    const basic = `Basic ${ Buffer.from('ck:sk').toString('base64') }`;

    async function expect(name, call, method, urlPath, query, expectedBody, role) {
        const result = await call();
        const config = requests[requests.length - 1];
        const url = commerce.$http.getUri(config);
        assert.ok(url.startsWith(BASE), `${ name }: host (actual ${ url })`);
        const [actualPath, actualQuery = ''] = url.replace(BASE, '').split('?');
        assert.strictEqual(config.method.toLowerCase(), method, `${ name }: method`);
        assert.strictEqual(actualPath, urlPath, `${ name }: path`);
        assert.strictEqual(decodeURIComponent(actualQuery), query, `${ name }: query`);
        if (expectedBody !== undefined) {
            assert.deepStrictEqual(body(config.data), expectedBody, `${ name }: body`);
        }
        assert.strictEqual(header(config, 'Authorization'), basic, `${ name }: Basic auth`);
        assert.strictEqual(header(config, 'BOOTPAY-ROLE'), role, `${ name }: role`);
        return { config, result };
    }

    // 반품 · 교환
    await expect('claim.list (몰 전체)', () => commerce.orderClaim.list({ type: 'return', status: ['requested', 'collecting'], search_date_from: '2026-12-01', page: 2, limit: 50 }),
        'get', 'order/claims', 'type=return&status=requested,collecting&search_date_from=2026-12-01&page=2&limit=50', undefined, 'supervisor');
    const { config: listMember } = await expect('claim.list (회원)', () => commerce.orderClaim.list({ user_jwt: 'jwt-1', order_number: 'O1' }),
        'get', 'order/claims', 'order_number=O1', undefined, 'user');
    assert.strictEqual(header(listMember, 'Bootpay-User-JWT'), 'jwt-1');
    await expect('claim.list (user_id)', () => commerce.orderClaim.list({ user_id: 'u1' }), 'get', 'order/claims', 'user_id=u1', undefined, 'user');
    await expect('claim.detail', () => commerce.orderClaim.detail('c1'), 'get', 'order/claims/c1', '', undefined, 'supervisor');
    await expect('claim.detail (회원)', () => commerce.orderClaim.detail('c1', { user_id: 'u1' }), 'get', 'order/claims/c1', 'user_id=u1', undefined, 'user');
    await expect('claim.request', () => commerce.orderClaim.request({ type: 'exchange', order_number: 'O1', user_id: 'u1', reason_key: 'size', products: [{ product_id: 'p', product_option_id: 'o', quantity: 1, requested_product_option_id: 'o2' }], reason_text: undefined }),
        'post', 'order/claims', '', { type: 'exchange', order_number: 'O1', user_id: 'u1', reason_key: 'size', products: [{ product_id: 'p', product_option_id: 'o', quantity: 1, requested_product_option_id: 'o2' }] }, 'user');
    await expect('claim.withdraw', () => commerce.orderClaim.withdraw('c1', { user_id: 'u1' }), 'put', 'order/claims/c1/withdraw', '', { user_id: 'u1' }, 'user');
    await expect('claim.calculate (회원)', () => commerce.orderClaim.calculate({ user_id: 'u1', order_number: 'O1', type: 'return' }),
        'post', 'order/claims/calculate', '', { user_id: 'u1', order_number: 'O1', type: 'return' }, 'user');
    await expect('claim.calculate (판매자)', () => commerce.orderClaim.calculate({ claim_id: 'c1', deduction_amount: 1000, waive_return_fee: true }),
        'post', 'order/claims/calculate', '', { claim_id: 'c1', deduction_amount: 1000, waive_return_fee: true }, 'supervisor');
    const { config: approve } = await expect('claim.approve', () => commerce.orderClaim.approve('c1', { carrier_code: 'kr.cjlogistics', tracking_number: '123', operator: '홍길동' }),
        'put', 'order/claims/c1/approve', '', { carrier_code: 'kr.cjlogistics', tracking_number: '123' }, 'supervisor');
    assert.strictEqual(header(approve, 'Bootpay-Operator'), encodeURIComponent('홍길동'));
    for (const action of ['reject', 'pickup', 'redeliver', 'received', 'refund', 'complete']) {
        await expect(`claim.${ action }`, () => commerce.orderClaim[action]('c1', { reason: 'r' }), 'put', `order/claims/c1/${ action }`, '', { reason: 'r' }, 'supervisor');
    }
    const before = requests.length;
    await assert.rejects(() => commerce.orderClaim.approve(''), 'claim.approve: 빈 id 는 요청하지 않는다');
    assert.strictEqual(requests.length, before);

    // 커머스 웹훅
    await expect('webhook.commerceSetting', () => commerce.webhook.commerceSetting(), 'get', 'webhook/commerce', '', undefined, 'supervisor');
    await expect('webhook.updateCommerceSetting', () => commerce.webhook.updateCommerceSetting({ url: 'https://x.kr/hook', events: ['order.paid', 520], enabled: true, retry_count: undefined }),
        'put', 'webhook/commerce', '', { url: 'https://x.kr/hook', events: ['order.paid', 520], enabled: true }, 'supervisor');
    await expect('webhook.rotateCommerceSecret', () => commerce.webhook.rotateCommerceSecret(), 'post', 'webhook/commerce/secret', '', {}, 'supervisor');
    await expect('webhook.revealCommerceSecret', () => commerce.webhook.revealCommerceSecret(), 'post', 'webhook/commerce/secret', '', { reveal: true }, 'supervisor');
    await expect('webhook.commerceDeliveries', () => commerce.webhook.commerceDeliveries({ page: 1, per: 20 }), 'get', 'webhook/commerce/deliveries', 'page=1&per=20', undefined, 'supervisor');
    await expect('webhook.sendCommerceTest', () => commerce.webhook.sendCommerceTest('claim.updated'), 'post', 'webhook/commerce/test', '', { event: 'claim.updated' }, 'supervisor');
    await expect('webhook.sendCommerceTest (기본)', () => commerce.webhook.sendCommerceTest(), 'post', 'webhook/commerce/test', '', {}, 'supervisor');

    // 주문
    await expect('order.list (새 필터)', () => commerce.order.list({ progress_status: [0, 1], claim_status: [11], use_delivery: false }),
        'get', 'orders', 'progress_status=0,1&claim_status=11&use_delivery=false', undefined, 'user');
    nextResponse = (config) => ({
        data: '﻿주문번호\nO1\n', status: 200, statusText: 'OK', config, request: {},
        headers: { 'content-type': 'text/csv; charset=utf-8', 'x-total-count': '501', 'x-page': '1', 'x-limit': '500', 'x-next-page': '2' }
    });
    const { config: exportConfig, result: csv } = await expect('order.export', () => commerce.order.export({ status: ['payment_completed'], page: 1, limit: 500 }),
        'get', 'orders/export', 'page=1&limit=500&status=payment_completed', undefined, 'supervisor');
    assert.strictEqual(csv.body, '﻿주문번호\nO1\n');
    assert.strictEqual(csv.content_type, 'text/csv; charset=utf-8');
    assert.strictEqual(csv.headers['x-next-page'], '2');
    assert.strictEqual(csv.headers['x-total-count'], '501');
    assert.ok(String(header(exportConfig, 'Accept')).includes('text/csv'));
    await expect('order.summary', () => commerce.order.summary({ from: '2026-12-01', to: '2026-12-31', unit: 'day' }),
        'get', 'orders/summary', 'from=2026-12-01&to=2026-12-31&unit=day', undefined, 'supervisor');
    await expect('order.updatePurchasesBulk', () => commerce.order.updatePurchasesBulk([{ order_purchase_number: 'P1', status: 4, delivery_company_code: 'kr.cjlogistics', tracking_number: '1' }]),
        'put', 'order-purchases', '', { purchases: [{ order_purchase_number: 'P1', status: 4, delivery_company_code: 'kr.cjlogistics', tracking_number: '1' }] }, 'user');
    await expect('order.deliveryCompanies', () => commerce.order.deliveryCompanies(), 'get', 'delivery-companies', '', undefined, 'user');
    await expect('order.deliveryCompanies (trackable)', () => commerce.order.deliveryCompanies(true), 'get', 'delivery-companies', 'trackable=true', undefined, 'user');

    // 주문 취소 요청 — 몰 전체 목록 · 처리자
    await expect('orderCancel.list (몰 전체)', () => commerce.orderCancel.list({ status: ['cancel_requested'], search_date_from: '2026-12-01', page: 1, limit: 20 }),
        'get', 'order/cancel', 'status=cancel_requested&search_date_from=2026-12-01&page=1&limit=20', undefined, 'user');
    const { config: cancelApprove } = await expect('orderCancel.approve', () => commerce.orderCancel.approve({ order_cancellation_request_id: 'r1', message: 'ok', operator: '김직원' }),
        'put', 'order/cancel/r1/approve', '', { message: 'ok' }, 'supervisor');
    assert.strictEqual(header(cancelApprove, 'Bootpay-Operator'), encodeURIComponent('김직원'));

    // 상품
    const image = path.join(os.tmpdir(), `bootpay-sdk-test-${ process.pid }.png`);
    fs.writeFileSync(image, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const { config: upload } = await expect('product.uploadImages', () => commerce.product.uploadImages([image]), 'post', 'products/images', '', undefined, 'user');
    assert.ok(String(header(upload, 'Content-Type')).startsWith('multipart/form-data; boundary='), 'uploadImages: multipart boundary');
    fs.unlinkSync(image);
    await expect('product.operatorList', () => commerce.product.operatorList({ status_sale: false, stock_zero: true, save_status: 'draft', sort: 'stock' }),
        'get', 'products', 'sort=stock&status_sale=false&stock_zero=true&save_status=draft&view=all', undefined, 'user');
    await expect('product.operatorDetail', () => commerce.product.operatorDetail('p1'), 'get', 'products/p1', 'view=all', undefined, 'user');
    await expect('product.export', () => commerce.product.export({ keyword: '셔츠' }), 'get', 'products/export', 'keyword=셔츠', undefined, 'user');
    await expect('product.stock', () => commerce.product.stock('p1'), 'get', 'products/p1/stock', '', undefined, 'user');
    await expect('product.updateStock', () => commerce.product.updateStock('p1', { items: [{ sku: 'S-1', quantity: -2 }, { stock: 10 }], reason: '실사' }),
        'put', 'products/p1/stock', '', { items: [{ sku: 'S-1', quantity: -2 }, { stock: 10 }], reason: '실사' }, 'user');
    await expect('product.create (options)', () => commerce.product.create({ name: '셔츠', images: ['https://cdn/a.png'], options: [{ keys: ['색상'], name: ['빨강'], stock: 3 }] }),
        'post', 'products', '', { name: '셔츠', images: ['https://cdn/a.png'], options: [{ keys: ['색상'], name: ['빨강'], stock: 3 }] }, 'user');

    // 가맹점 · 회원
    await expect('store.policies', () => commerce.store.policies(), 'get', 'store/policies', '', undefined, 'user');
    await expect('store.design', () => commerce.store.design(), 'get', 'store/design', '', undefined, 'user');
    await expect('user.memo', () => commerce.user.memo('u1', { memo: '', tags: ['vip'] }), 'put', 'users/u1/memo', '', { memo: '', tags: ['vip'] }, 'user');

    console.log(`ok — ${ requests.length } requests`);
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
