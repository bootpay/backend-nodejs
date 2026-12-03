### Unreleased

#### 커머스 v1 — 반품 · 교환 · 커머스 웹훅 · 발송 · 내려받기 · 상품 옵션/재고/이미지

- 반품 · 교환 `commerce.orderClaim` 12종 (`/v1/order/claims`) — `list` · `detail` · `request` · `withdraw` · `calculate` ·
  `approve` · `reject` · `pickup` · `redeliver` · `received` · `refund` · `complete`.
  목록 · 상세는 회원(`user_id` · `user_jwt`)을 정하면 `user`, 아니면 몰 전체라 `supervisor`. 판매자 처리는 `supervisor`, 신청 · 철회는 `user`.
  `operator` 는 `Bootpay-Operator` 헤더(퍼센트 인코딩)로 간다. 동시 처리 충돌은 400 `CLAIM_ALREADY_PROCESSED`(11463).
- 커머스 웹훅(서명) 6종 `commerce.webhook` — `commerceSetting` · `updateCommerceSetting` · `rotateCommerceSecret` ·
  `revealCommerceSecret` · `commerceDeliveries` · `sendCommerceTest` (`/v1/webhook/commerce`, `supervisor`).
  이벤트 상수 `COMMERCE_WEBHOOK_EVENT_*`(order.created · order.paid · shipment.updated · claim.requested · claim.updated).
- 주문 `commerce.order` — `export`(CSV, `GET /v1/orders/export`) · `summary`(`GET /v1/orders/summary`) — 둘 다 `supervisor:order_list`,
  `updatePurchasesBulk`(`PUT /v1/order-purchases`, 줄별 결과 · 100줄) · `deliveryCompanies`(`GET /v1/delivery-companies`).
  `list` 에 `progress_status` · `claim_status` · `use_delivery` 필터 추가.
- `orderCancel.list` 에 몰 전체 목록 조건(`status` · `search_date_from/to` · `page` · `limit`) 추가, `approve` · `reject` 에 `operator` 추가.
- 상품 `commerce.product` — `uploadImages`(`POST /v1/products/images`) · `stock` · `updateStock`(`/v1/products/:id/stock`) ·
  `operatorList` · `operatorDetail`(`view=all`) · `export`(`GET /v1/products/export`). `create` · `update` 는 `ProductWriteParams`
  (옵션 `ProductOptionInput[]`)도 받는다(기존 `CommerceProduct` 그대로 동작). `CommerceProduct` 에 `use_option` · `use_additional_option`.
- `commerce.store.policies` · `commerce.store.design` (`/v1/store/policies` · `/v1/store/design`), `commerce.user.memo` (`PUT /v1/users/:id/memo`).
- 몰 설정 수정 타입에 `product_detail_theme_type` · `storefront_theme_key` · `storefront_theme_options`.
- `getRaw` 응답(`BootpayCommerceRawResponse`)에 `headers`(소문자 이름) 추가 — CSV 쪽 정보 `x-total-count` · `x-page` · `x-limit` · `x-next-page`.
- 테스트: `test/commerce/commerceV1ClaimsWebhooksRequest.js` (목 어댑터, 네트워크 없음).

#### 서버 동작 변경 안내 (commerce-api 배포와 함께)

- 공개 `client_key` 로 부르는 주문 목록 · 상세 · 월별은 회원 JWT 가 있어야 한다(없으면 403). 서버 SDK 는 비밀 키로 부르므로 영향 없음.
- 상품 `images` 는 이 몰 저장소 주소(`uploadImages` 응답)나 그 상품에 이미 저장된 주소만 — 외부 주소는 422 `PRODUCT_IMAGE_URL_NOT_ALLOWED`(1521).
- `/v1/users/authenticate`(`user.userAuthenticate`)는 키에 `user:user_create` 권한이 필요하다.
- `GET /v1/projects/me` 는 몰 설정 조회 권한이 없는 연동키에 방화벽 IP · 웹훅 주소 · OAuth 키를 비워 준다.
- 인가 정책 위반 오류 코드 `-53`(`API_POLICY_DENIED`) — 현재는 기록만 하고 막지 않는다.

#### 마켓플레이스(리셀러) API 34종 추가

- PG 클라이언트(`Bootpay`)에 `/v2/reseller/...` 메서드 34개를 붙였다 — 가맹점(`createSeller` · `listSellers` · `lookupSeller` · `updateSeller` · `lookupResellerMe` · `testDestroyProvider`),
  프로젝트(`listSellerApps` · `lookupSellerApp` · `createSellerApp` · `retrySellerAppCommerce` · `memberInvite`), 결제(`listPgs` · `listSellerAppPaymentMethods` · `updateSellerPaymentResources` · `updateSellerAppPaymentLock`),
  키(`listSellerAppKeyChains` · `createSellerAppKeyChain` · `revokeSellerAppKeyChain` · `reissueSellerAppKeys` · `listKeyChainScopes`),
  온보딩(`createOnboardingSession` · `listSellerOnboardings` · `submitSellerOnboarding` · `updateSellerOnboarding` · `createSellerFileGrant` · `listAgreements` · `listOnboardingDocuments` · `downloadOnboardingDocument`),
  웹훅(`lookupResellerWebhook` · `updateResellerWebhook` · `lookupCommerceWebhook` · `updateCommerceWebhook`), `linkAlimtalkChannel` · `lookupResellerBilling`.
- 리셀러 본인의 `client_key` / `secret_key` 로 부른다(매 요청 Basic Auth).
- 본문은 넘긴 키만 보낸다(`undefined` 제외, `null` 은 그대로). GET · DELETE 는 본문 없이 쿼리로, 값이 `null` · `undefined` · 빈 문자열 · 빈 배열인 쿼리는 뺀다.
- `updateSellerPaymentResources` 는 `PATCH`. `submitSellerOnboarding(providerId, params, idempotencyKey?)` 의 세 번째 인자는 `Idempotency-Key` 헤더.
- `downloadOnboardingDocument` 는 `{ data: Buffer, content_type, filename }` 을 돌려준다. 실패(JSON)는 다른 메서드처럼 `{ error_code, message }` 로 reject — 2xx 라도 JSON 이면 오류로 보고, `error_code` 가 없으면 `-100` 을 채운다.
- `testDestroyProvider` 는 성공 시 빈 본문 200 을 `{}` 로 돌려준다.
- 경로 id 는 URL 인코딩하고, 비어 있거나 공백뿐이면 요청을 보내지 않고 `{ error_code: -102 }` 로 reject 한다(빈 id 가 목록 경로로 라우팅되는 것을 막는다).
- 필수값(`listSellerApps` 의 `provider_id`, `revokeSellerAppKeyChain` · `reissueSellerAppKeys` 의 `app_id` · `target`, `listKeyChainScopes` 의 `target`)이 `null` · `undefined` · 빈(공백뿐인) 문자열이면 요청 없이 `{ error_code: -102 }` 로 reject 한다. 웹훅 `url` 은 `null` · `undefined` 만 막고 빈 문자열은 「끄기」로 보낸다.
- `downloadOnboardingDocument` 의 `filename` 은 `filename*`(RFC 5987 `charset'lang'value`)을 먼저 읽고, 없으면 `filename` 을 읽는다.

#### 요청기 확장 (기존 메서드 동작 변경 없음)

- `BootpayBackendNodejsResource` 에 `patch` · `getBinary` 추가. 응답 인터셉터는 `getBinary` 요청일 때만 응답 전체를 넘기고 `Accept: */*` 를 쓴다.
- 테스트: `test/pg/resellerRequest.js` (목 어댑터, 네트워크 없음).

### 2.17.0

#### 청구서 발송 타입 상수를 서버 값에 맞춤 (동작 변경)

- 알림톡 1 · 문자 2 로 고쳤다. 이전에는 `INVOICE_SEND_TYPE_SMS = 1` · `INVOICE_SEND_TYPE_KAKAO = 2` 로 뒤바뀌어 SMS 를 고르면 알림톡이 나갔다.
- `INVOICE_SEND_TYPE_PUSH`(4) 는 청구서 발송에 쓰이지 않아(서버가 무시) deprecated.

#### `checkExist` · `userJoinCheck` · `uidExist` 반환 타입을 `{ exist }` 로 맞춤

- 서버는 `exist` 를 돌려준다. 타입이 `exists` 라 TS 에서 값이 undefined 로 읽혔다.

#### TypeScript 타입을 서버에 맞춤 (런타임 동작 변경 없음)

- `requestSubscribeBillingKey` · `requestSubscribeAutomaticTransferBillingKey` 의 `extra` · `user` 를 선택으로 바꿨다 — 서버도 선택이다.
- `subscribePaymentReserve` 의 `reserve_execute_at` 이 `Date | string` 을 받는다 (`'2025-02-01T09:00:00+09:00'`).
- 응답 필드 추가: `AuthenticateData.di`, `BankData.cash_receipt_url`, `UserModel.address` · `zipcode` (에스크로 배송시작 `user`).
- 커머스: `CommerceInvoice` 에 `products`(`CommerceInvoiceProduct[]`) · `use_notification` · `invoice_url`, `CommerceProduct.desc`, `RequestCancelParameter` 에 `cancel_id` · `cancel_price` · `cancel_tax_free_price` · `cancel_message` · `cancel_requester`.
- `ProductStatusParams` 에 재고 필드 `use_stock` · `stock` · `use_stock_safe` · `stock_safe` · `use_option_stock` 추가 — 서버 `PUT /v1/products/:id/status` 가 읽는다. 「재고는 update 로」 안내를 정정했다.
  ⚠️ stock · stock_safe 를 보내지 않으면 서버가 0 으로 저장한다(서버 수정 전) — 상태만 바꿀 때도 현재 재고를 함께 보낸다.
- 주문 · 구독 `status` 가 enum 문자열도 받는다: `CommerceOrder.status` · `CommerceOrderSubscription.status` 는 `number | string`(응답이 `'payment_completed'` 같은 문자열로 온다), `OrderListParams.status` · `payment_status` 는 `Array<number | string>`, `OrderSubscriptionListParams.status` 는 `number | string`.
  ⚠️ 응답 `status` 를 `number` 변수에 바로 대입하던 TS 코드는 컴파일 오류가 난다 — 값은 예전에도 문자열이었다.

### 2.16.0

> **TypeScript 사용자** — 응답 타입을 실제 서버 본문에 맞췄다(목록은 `res.list` · `res.count`). 예전 선언으로 짠 코드(`res.success` · `res.data.items` 등)도
> 그대로 컴파일되도록 옛 필드를 deprecated optional 로 남겼다 — 값은 예전과 같이 undefined 다. 런타임 동작은 바뀌지 않았다.

#### 빈 id 경로 조각 요청 차단 (`79594ea5`)

- `order.detail('')` 처럼 id 가 비어 경로가 `orders/`(끝이 `/`) 나 `orders//purchases`(`//` 포함)가 되면 서버가 목록·다른 endpoint 로 라우팅해 오류 없이 엉뚱한 응답이 왔다.
  → `get`·`getRaw`·`post`·`postWithBasicAuth`·`put`·`delete` 가 요청을 보내지 않고 `{ success: false, message: '요청 경로에 빈 id 가 있습니다: …' }` 로 reject 한다(query 는 검사하지 않는다).
- 테스트: `commerceRouteContract.js` 에 빈 경로 조각 차단을 고정했다.

#### 발송 정보 조회·발송처리 role 고정

- `order.purchases` / `order.updatePurchases` 가 인스턴스 역할(asManager 등)을 그대로 실어 401 API_ROLE_NOT_SUPPORT 가 날 수 있었다 → BOOTPAY-ROLE user + Idempotency-Key(선택 인자, 미지정시 자동 생성)로 고정.

#### 가입 이메일 인증 대기 상태 조회 — `commerce.user.userAuthenticate` (`eb76d9c4`)

- `userAuthenticate(userStandbyId, verificationContext?, idempotencyKey?)` — `GET /v1/users/authenticate/{user_standby_id}`.
  `verification_context` 는 선택(미지정시 query 에 넣지 않는다). 서버는 이 조회에 스코프 검사를 걸지 않지만,
  다른 회원 API 와 맞춰 `BOOTPAY-ROLE: user` + `Idempotency-Key`(미지정시 자동 생성)로 보낸다.
- 기존 `authenticationData(standId)` 는 `userAuthenticate` 로 위임하는 호환용 별칭이 됐다(deprecated) — 이제 `BOOTPAY-ROLE: user`·`Idempotency-Key` 를 함께 보낸다.
- 테스트: `commerceRouteContract.js` 에 경로·동사·role·query 를 고정했고, 실행 스크립트 `userAuthenticate.js` 를 추가했다.

#### 엔드포인트별 BOOTPAY-ROLE 고정

- 서버가 `"<role>:<scope>"` 를 정확히 비교하므로, role 헤더를 안 넘기던 메서드가 `asManager()` 뒤 401 `API_ROLE_NOT_SUPPORT(-50)` 가 날 수 있었다.
  → 서버 규칙표대로 모든 commerce 메서드가 인스턴스 role 과 무관하게 `user` / `supervisor` / `manager` 를 명시한다
  (`order_subscription_bills.update` 는 supervisor 로 고정, `order_subscriptions/{}` 수정은 supervisor).
- `user_or_supervisor` 엔드포인트(`coupon.list/available`, `orderCancel.request`, `orderSubscriptionBill.detail`)는 인스턴스가 supervisor 일 때만
  supervisor, 그 밖(manager 등)은 user 로 보낸다. `BootpayCommerceResource.userOrSupervisorRole()` 을 추가했다. 기존 supervisor 호출자는 그대로 동작한다.
- 이미 role 을 명시하던 엔드포인트는 기존 동작을 그대로 둔다 — supervisor 인스턴스여도 바뀌지 않는다.
  `faq·notice.detail`·`productQna.delete` 는 `supervisor: true` 일 때만 supervisor(그 외 user),
  `orderSubscriptionBill.list` 는 user, `orderSubscriptionRequest.list/detail` 은 `project_id` 가 있을 때만 supervisor(그 외 user).
- 테스트: `commerceRouteContract.js` 에 규칙표 기반 점검을 넣었다(manager 모드 → supervisor 모드).

#### SDK 버전 헤더를 package.json 버전으로

- `BOOTPAY-SDK-VERSION` 이 commerce `1.0.0`, PG `2.3.0` 으로 낡아 있었다 → `src/lib/version.ts` 가 `package.json` 의 `version` 을 읽어 둘 다 기본값으로 쓴다(`sdkVersion` 속성명 유지).
- 테스트: 헤더가 `package.json` 버전과 같은지 고정했다.

#### 입금대기 `accounts()`·`detail()` Idempotency-Key

- `deposit.accounts(idempotencyKey?)`, `deposit.detail(depositId, idempotencyKey?)` — 선택 인자. 미지정시 자동 생성, supervisor role 은 그대로.

#### 응답 타입을 실제 응답에 맞춤 (⚠️ 타입만 변경)

- 타입만 바뀌고 런타임 동작은 같다. `.data`/`.items`/`.total` 은 원래 런타임에서 undefined 였다 — 컴파일 호환을 위해 `success` · `data` · `error` 를 deprecated optional(`BootpayCommerceLegacyResponseFields`)로 남겨 기존 코드가 깨지지 않는다. 새 코드는 `res.list` · `res.count` 를 쓴다.
- `BootpayCommerceResponse<T>` 는 `{ success, data }` 래퍼가 아니라 서버 본문 자체(`= T`)다(응답 인터셉터가 `response.data` 를 돌려준다).
- 목록 응답 타입을 `{ items, total }` → `{ list, count }` 로 고쳤다: `user.list`, `userGroup.list`, `product.list/products`(+ `page`·`limit`·`server_now`),
  `order.list`, `orderCancel.list`, `orderSubscription.list`(+ 합계 키), `orderSubscriptionBill.list`, `orderSubscriptionRequest.list`(+ 합계 키).

### 2.15.1

#### 청구서 생성 `BOOTPAY-ROLE` 을 user 로 고정 (`40b5d45`)

`invoice.create` 가 헤더를 넘기지 않아 인스턴스 role 을 탔다 — `asManager()` 뒤 호출하면 `manager:invoice_create` 로 나가
401 `API_ROLE_NOT_SUPPORT(-50)` 였다(Sentry #2132). 서버 스코프는 `user:invoice_create` 뿐이다.
이제 list·detail·notify 와 같이 `user` + `Idempotency-Key`(선택 인자 `idempotencyKey`, 미지정시 자동 생성)로 보낸다.
go·python·php·java·dotnet 도 같은 수정을 넣었다.

### 2.15.0

#### 뱅크알람 입금대기 API 5종 — `commerce.deposit`

가맹점 서버가 아직 입금되지 않은 주문을 등록하면, 판매자 폰의 입금 알림 중 금액·입금자명이 맞는 것을
뱅크알람이 그 주문에 연결해 입금을 확인하고 입금 웹훅으로 알린다.

- `accounts()` — `GET /v1/sdk/deposits/accounts`. 판매자 입금 계좌 목록(첫 계좌가 대표, `primary: true`).
- `webhookSecret()` — `POST /v1/sdk/deposits/webhook_secret`. 웹훅 서명 비밀값을 새로 발급한다.
  ⚠️ 원문은 이 응답에서만 오고, 부를 때마다 바뀐다.
- `create(params)` — `POST /v1/sdk/deposits`. `merchant_order_id` · `price` · `depositor` 필수,
  `order_name`(미지정시 '무통장 입금') · `memo` · `buyer_name` · `buyer_phone` · `buyer_email` · `account_id` · `webhook_url` ·
  `notify`(구매자 알림톡, 유료) 선택.
  같은 `merchant_order_id` 로 금액·입금자명·계좌가 같은 재호출은 기존 주문을 돌려주고, 하나라도 다르면 `18110` 으로 거절된다.
- `detail(id)` / `cancel(id)` — `GET` · `DELETE /v1/sdk/deposits/{id}`. id 는 가맹점 주문번호 또는 부트페이 주문번호이며
  경로 구분자가 섞일 수 있어 URL 인코딩한다.
- 전부 supervisor scope(`order_deposit_*`)라 인스턴스 role 과 무관하게 `BOOTPAY-ROLE: supervisor` 로 나간다.
  `Idempotency-Key` 는 다른 커머스 요청처럼 미지정 시 자동 생성한다.
- 웹훅 이벤트 상수 `BANK_DEPOSIT_WEBHOOK_EVENT_*`(400~407)와 응답 타입 `CommerceDeposit` 을 추가했다.
- 테스트: `commerceRouteContract.js` 에 경로·동사·role·본문을 고정했고, 실행 스크립트 `deposit*.js` 5종을 추가했다.

- `create` 의 `notify` 안에 있는 `null` 도 본문에서 뺀다 (`false` 는 유지).

#### 입점사 지급 요청 API 3종 — `commerce.payout`

가맹점 지정 금액(`manual`) 정산 방식의 쇼핑몰이 입점사와 지급액을 정해 지급 원장에 등록한다. 실제 송금은 부트페이 배치가 한다.

- `create(params)` — `POST /v1/sdk/payouts`. `sub_seller_id` · `amount` · `merchant_payout_id` 필수, `order_number` · `payout_date`(YYYY-MM-DD) 선택.
  같은 `merchant_payout_id` 재호출은 처음 항목을 돌려준다.
- `detail(id)` — `GET /v1/sdk/payouts/{id}`. id 는 `merchant_payout_id` 또는 지급 항목 id, URL 인코딩한다.
- `list(params)` — `GET /v1/sdk/payouts`. `status` · `sub_seller_id` · `from` · `to` · `page` · `limit` 필터. 응답은 항목 배열이다(전체 개수 없음).
- 전부 supervisor scope(`payout_*`)라 인스턴스 role 과 무관하게 `BOOTPAY-ROLE: supervisor` 로 나간다. `Idempotency-Key` 는 미지정 시 자동 생성한다.
- 응답 타입 `CommercePayout` · 상태 타입 `PayoutStatus`. 실행 스크립트 `payout*.js` 3종 (`payoutCreate` 는 `BOOTPAY_TEST_PAYOUT_LIVE=true` 일 때만).

#### 상품 등록·수정·삭제·상태변경 `BOOTPAY-ROLE` manager → user (봇 sync `9a8bb2bf`)

`product.create` · `update` · `delete` · `status` 가 `BOOTPAY-ROLE: manager` 로 나가던 것을 `user` 로 바꿨다.
서버 스코프는 `user:product_*` 만 있어 manager 로 보내면 401 `API_ROLE_NOT_SUPPORT(-50)` 로 막혔다. 인스턴스 role 과 무관하게 항상 `user` 로 보낸다.

#### 알림톡 웹훅 설정에 `retry_count` (봇 sync `e424a9d8`)

`alimtalkWebhook.update` 가 건별 재시도 횟수 `retry_count`(1~25, 기본 10)를 받는다. 생략하면 기존 값을 유지한다.

### 2.14.0

#### 게시판 API 28종 — 공지사항 · FAQ · 1:1문의 · 상품문의 · 상품평

몰 게시판 API 를 SDK 에 추가했다. `commerce.notice` · `commerce.faq` · `commerce.inquiry` ·
`commerce.productQna` · `commerce.productReview` 5개 모듈이다.

- `notice` / `faq` — `list` / `detail` / `create` / `update` / `delete`.
  조회는 고객 모드가 기본이고 `supervisor: true` 로 운영자 모드(`view: 'all'` 이면 비공개 글까지)가 된다.
  등록·수정·삭제는 supervisor 전용이다.
- `inquiry` — `list` / `detail` / `create` / `update` / `delete` / `answer`.
  회원 모드는 본인 문의만 보고, `supervisor: true` 면 몰 전체다. 답변(`answer`)은 supervisor 전용이며
  없으면 만들고 있으면 바꾼다.
- `productQna` — `list` / `detail` / `create` / `update` / `delete` / `answer`.
  회원(`user_id`·`login_id`·`user_jwt`) 또는 비회원(`guest_name` + `guest_password`)이 작성한다.
  ⚠️ `delete` 의 `guest_password` 는 액세스 로그 노출을 막기 위해 **쿼리가 아니라 본문**으로 보낸다.
- `productReview` — `list` / `detail` / `create` / `update` / `delete` / `reply`.
  경로가 `product-reviews` 가 아니라 **`reviews`** 다. 상품 상세의 공개 상품평 목록은 기존
  `GET /v1/products/{product_id}/reviews` 를 그대로 쓴다.
- `supervisor` · `user_jwt` · `idempotency_key` 는 전송 값이 아니라 헤더(`BOOTPAY-ROLE` ·
  `Bootpay-User-JWT` · `Idempotency-Key`)로 나간다. role 은 호출마다 고정되므로 인스턴스 role 을
  `asManager()` 로 바꿔 놔도 게시판 요청의 role 은 바뀌지 않는다.
- ⚠️ `inquiry.list({ answered: false })`(미답변만) · `is_display: false` · `is_secret: false` 처럼
  `false` 는 미지정과 뜻이 다르다 — `compact` 가 `null`/`undefined` 만 걷어내므로 그대로 전달된다.
- 테스트: `test/commerce/commerceRouteContract.js` 가 경로·동사·role·헤더/쿼리/바디 분리를 고정하고,
  모듈별 실행 스크립트 34종(`faq*` · `notice*` · `inquiry*` · `productQna*` · `productReview*`)을 추가했다.
  fixture 는 `.env` 의 `BOOTPAY_TEST_COMMERCE_FAQ_ID` · `_NOTICE_ID` · `_INQUIRY_ID` ·
  `_PRODUCT_QNA_ID` · `_PRODUCT_REVIEW_ID` 로 주입한다.

#### 알림톡 발송의 건별 웹훅 주소 `webhook_url`

`alimtalkSend.send()` · `alimtalkSend.bulk()` 에 `webhook_url` 을 추가했다. 지금까지 결과 웹훅은
프로젝트 웹훅 설정으로만 받을 수 있어, 발송 성격별로 다른 주소에서 받으려면 설정을 바꿔야 했다.

- `webhook_url` 을 주면 그 발송의 성공·실패·문자 대체발송·예약취소 웹훅이 **그 주소로만** 간다
  (프로젝트 웹훅 설정은 쓰이지 않는다). 생략하면 종전대로 프로젝트 설정을 따른다.
- `https` 만 허용하며 2,000자를 넘으면 **3028** 로 거부된다. 벌크는 요청 단위 값 하나라
  형식이 틀리면 요청 전체가 3028 이다.
- 서명은 프로젝트 시크릿으로 한다 — 시크릿만 필요하면 `alimtalkWebhook.rotateSecret()` 으로
  웹훅 설정 없이 발급받을 수 있다.
- ⚠️ 같은 `ref_id` 로 이미 접수·성공한 건을 다시 요청하면 기존 접수가 그대로 돌아와 새 주소는 무시된다.
- 테스트: `test/commerce/commerceRouteContract.js` 가 `webhook_url` 이 그대로 실리는지와
  미지정시 키가 아예 빠지는지(단건·벌크)를 고정한다.

#### 알림톡 API 를 메시지 호스트로

알림톡 API 는 이제 커머스 API(`api.bootapi.com/v1`)가 아니라 메시지 API(`message.bootapi.com`, 경로에 `/v1` 없음)가 받는다.
경로·파라미터·응답은 그대로이고 호스트만 다르므로, 알림톡 모듈은 그대로 두고 `BootpayCommerceResource.entrypoints` 에서
`alimtalk/…` 경로만 메시지 API 로 보낸다. 옛 주소(`/v1/alimtalk/…`)는 410 으로 응답한다.

- 호스트: development `https://dev-m.bootapi.com` · stage `https://stage-m.bootapi.com` · production `https://message.bootapi.com`
- `MESSAGE_API_ENTRYPOINTS` · `setMessageApiUrl(url)` 추가 — 현재 mode 의 알림톡 주소를 바꿀 수 있다.
- 알림톡이 아닌 경로는 기존 `API_ENTRYPOINTS`(`/v1`)로 그대로 나간다.
- 테스트: `test/commerce/commerceRouteContract.js` 가 경로별 호스트(알림톡 → dev-m, 그 외 → dev-api/v1)와
  mode 별 주소·`setMessageApiUrl` 를 검증한다.

#### 주문 발주 단위 배송 — `order.purchases` · `order.updatePurchases`

- `order.purchases(orderNumber)` — `GET /v1/orders/{order_number}/purchases`. 발주 단위 배송 상태(`d_ts`)를 조회한다.
- `order.updatePurchases(orderNumber, params)` — `PUT /v1/orders/{order_number}/purchases`. 발송처리(상태·운송장 갱신).
  발송 완료로 넘기면서 운송장을 넣으면 배송 추적이 자동으로 붙는다.
- 배송은 주문이 아니라 발주 단위라 `CommerceOrderPurchase` 타입을 따로 둔다. `status`(가맹점 처리 단계)와
  `d_ts`(택배사가 알려준 단계)는 따로 움직인다.

### 2.13.1

#### 별건 현금영수증 발행의 `pg` 를 선택값으로

`Bootpay.requestCashReceipt()` 의 `pg` 가 필수였다. 서버는 `pg` 가 없으면 가맹점에 설정된 기본 PG사로
발행하는데, SDK 타입이 이를 막고 있어 기본 PG를 쓰려는 가맹점도 PG명을 문자열로 적어 넣어야 했다.
PG를 바꾸면 SDK 호출부까지 같이 고쳐야 하는, 서버에 없는 제약이었다.

- `RequestCashReceiptParameters.pg` 를 `pg?: string` 으로 변경 — 생략하면 기본 PG사로 발행된다.
- 기존처럼 `pg` 를 지정하는 호출은 그대로 동작한다 (전송값 변화 없음).
- 테스트: `test/pg/requestCashReceiptRequest.js` 추가 — `pg` 미지정시 SDK 가 임의의 기본값을 채워 넣지
  않고 `pg` 키 없이 보내는지, `pg` 를 주면 그대로 전달되는지 고정한다.

### 2.13.0

#### 알림톡 v1 API 35종 추가

카카오 알림톡 API(`/v1/alimtalk/…`)를 SDK 에 추가했다. 발송·발송내역·공식 카탈로그·자체 템플릿·
발신프로필·수신거부·알림톡 웹훅 7개 모듈이며, `commerce.alimtalk*` 로 접근한다.

- `alimtalkSend` — `send` / `bulk` / `cancel`
  - ⚠️ `fallback` 은 **미지정과 `false` 가 다르다**. 미지정이면 프로젝트 기본값을 따르고 `false` 는
    문자(LMS) 대체발송을 명시적으로 끈다. `compact` 가 `null`/`undefined` 만 걷어내므로 `false` 는 그대로 전달된다.
  - 멱등은 `ref_id` 로만 성립한다 — 같은 (프로젝트, `ref_id`) 로 재요청하면 기존 receipt 를 돌려준다.
- `alimtalkMessage` — `list` / `stats` / `detail`
- `alimtalkOfficial` — `list` / `recommend` / `detail`. `keyword` 는 서버 정본 키인 **`q`** 로 전송한다
  (서버는 `q` 를 먼저 보고 없으면 `keyword` 를 본다).
- `alimtalkTemplate` — `list` / `create` / `detail` / `update` / `delete` / `register` / `inspect` /
  `export` / `image` / `highlightImage`
  - `export` 의 **기본 `format` 을 `json` 으로 둔다.** 서버 기본은 `csv` 지만 csv 본문은 JSON 이 아니라
    일반 조회 경로로는 파싱이 깨져 "통신 실패" 라는 틀린 메시지가 된다. `format: 'csv'` 를 주면 파싱 없이
    `{ body, content_type }` 으로 원문을 돌려준다.
  - 본문 이미지(2:1, 가로 500px↑)와 하이라이트 썸네일(1:1, 가로 108px↑)은 **규격이 다른 별개 endpoint** 다.
- `alimtalkSender` — `categories` / `otp` / `create` / `list` / `detail` / `release` / `variableExamples`
- `alimtalkOptout` — `list` / `create` / `check` / `release`. 전역 차단은 해제되지 않고 `global_blocked: true` 로 알려 준다.
- `alimtalkWebhook` — `detail` / `update` / `test` / `rotateSecret` / `deliveries`
  - ⚠️ 주문·구독 통합 웹훅(`webhook.sendTest`, `POST /v1/webhook/test`)과 **완전히 별개 경로**다.

공통 규약:

- **`BOOTPAY-ROLE` 은 항상 `user`** 다. 알림톡 스코프 키가 전부 `user:alimtalk_*` 라서, 인스턴스 role 이
  `asManager()` 등으로 바뀌어 있어도 알림톡 요청은 `user` 로 고정해 보낸다.
- **`Idempotency-Key` 를 보내지 않는다.** 서버가 이 헤더를 읽지 않으므로, 다른 커머스 endpoint 처럼
  무조건 붙이면 서버가 주지 않는 멱등을 주는 것처럼 보인다.
- ⚠️ 알림톡에는 **샌드박스가 없다.** 발송·채널등록·템플릿등록·검수요청·웹훅발송은 실제로 나가고 과금된다.

부수 변경:

- `BootpayCommerceResource.getRaw()` 와 `BootpayCommerceRawResponse` 추가 — JSON 이 아닌 본문을
  파싱하지 않고 `{ body, content_type }` 으로 받는다. 현재는 템플릿 내보내기 csv 만 사용한다.
  일반 요청의 `Accept` 는 기존대로 `application/json` 으로 고정되고, 원문 요청일 때만 호출부 값(`*/*`)이 살아난다.
- 테스트: `test/commerce/commerceRouteContract.js` 에 알림톡 35종 회귀 테스트(경로·동사·role·`Idempotency-Key`
  미전송·`fallback: false` 보존·csv 원문 수신·multipart boundary)를 추가하고,
  `test/commerce/alimtalk*.js` 35개 스크립트를 추가했다. 부작용이 있는 스크립트는
  `BOOTPAY_TEST_ALIMTALK_LIVE=true` 일 때만 실제로 호출한다.

### 2.12.0

#### `product.list` 의 조회 필터를 서버 실제 계약에 맞춤

서버(`v1/products_controller#index`)가 읽는 것은 **page · limit · keyword · category_id · ex_uid · sort** 뿐인데,
``product.list()`` 은 정작 그중 `category_id` · `ex_uid` · `sort` 를 **보내지 않고**, 서버가 읽지 않는
`type` · `period_type` · `s_at` · `e_at` · `category_code` 만 보내고 있었다.
필터가 걸린 줄 알았는데 전체 목록이 돌아오는, `member_type` → `membership_type` 과 같은 조용한 실패였다.

- ``ProductListParams`` 에 **`category_id` / `ex_uid` / `sort`** 추가 — 서버가 읽는 값이라 이제 실제로 필터가 걸린다.
- 서버가 읽지 않는 `type` / `period_type` / `s_at` / `e_at` / `category_code` 는 **전송은 그대로 유지**하되(기존 호출 보호) 무시된다는 경고를 문서에 달았다.
  `type` 은 서버의 상품 타입 필터가 문자열(`subscription`/`discount`/`normal`)이라 이 숫자 필드와 값 체계 자체가 다르다.
- ⚠️ `keyword` 는 **26-08-26 서버 변경부터** 실제로 적용된다 (그 이전 배포본에서는 무시된다).
  같은 라운드에서 `GET /v1/products` 의 `sort` 가 항상 무시되던 서버 버그도 함께 고쳤다 — SDK 쪽 변경은 없다.


#### 누락된 파라미터 추가

서버가 이미 읽고 있는데 SDK 에 인자가 없어 쓸 수 없던 파라미터들을 채웠다. 요청 경로·동사·scope 는 변경 없다.

- `user.list` 의 회원등급 필터 키 정정 — 서버(`v1/users_controller#index`)가 읽는 이름은 `membership_type` 인데 `member_type` 을 보내고 있어 등급 필터가 **조용히 무시됐다** (에러 없이 전체 목록이 돌아온다). 기존 호출 호환을 위해 `member_type` 인자는 남기고 `membership_type` 으로 매핑해 전송한다.
- `orderSubscription.list` 에 `order_number` 추가 — 주문번호로 구독 계약을 역조회한다.
- `orderSubscription.update` 에 `memo` 추가 — 변경이력(`SUBSCRIPTION_ACTION_UPDATE`)에 남길 사유다.
- `product.products` 에 `ex_uid` 추가 — 외부 UID 로 상품을 찾는다.
- `product.detail` 에 `userJwt` / `idempotencyKey` 추가 — 매뉴얼이 `GET /v1/products/:id` 에 `user_jwt` 를 안내하는데 이 메서드만 헤더를 안 보내 회원 컨텍스트 조회가 안 됐다. 이제 `productDetail` 과 동작이 같다 (부수 효과로 `Idempotency-Key` 가 자동 부착된다).
- `order.list` 의 `order_subscription_ids` / `subscription_billing_type` (구독 계약별·결제유형별 필터)에 회귀 테스트를 추가했다. 빈 배열이면 `status=` / `payment_status=` 를 실어 보내지 않는다.
- `test/commerce/commerceRouteContract.js` · `test/commerce/productMallRequest.js` 에 회귀 테스트를 추가했다.

### 2.11.0

#### 구독 가격 변경 · 범위로 회차조정

- `orderSubscription.update` 에 `price` 추가 — 회차별 결제 금액의 **기준금액**이다. 바꾸면 결제예정(READY) 회차의 청구액이 즉시 다시 계산되고, 이후 회차도 이 금액으로 만들어진다. 이미 결제된 회차는 그대로다. 0 이하는 받지 않는다. 특정 회차만 가감하려면 `orderSubscriptionAdjustment.create` 를 쓴다.
- `orderSubscriptionAdjustment.create` 에 `duration_from` / `duration_to` / `is_unlimited` 추가 — 회차를 범위로 지정한다.
  - `duration: 5` → 5회차 한 건만
  - `duration_from: 3, duration_to: 7` → 3~7회차 각각 한 건씩 (총 5건)
  - `duration_from: 3, is_unlimited: true` → 3회차부터 계약 끝까지 (레코드는 1건, `duration_to` 는 무시)
  - 상한은 계약 총회차이며, 총회차가 무제한인 계약은 60회차까지다. 이미 결제가 끝난 회차는 거절되고, 범위 중 한 회차라도 최종 금액이 음수면 전부 거절된다(부분 반영 없음).
- 요청 경로·동사·scope 는 변경 없다. `test/commerce/commerceRouteContract.js` 에 회귀 테스트를 추가했다.

### 2.10.0

#### Commerce scope(BOOTPAY-ROLE) 정합성 (동작 변경)

서버(commerce-api)가 `scope_invalid!` 로 supervisor / manager scope 를 요구하는 10개 엔드포인트가 `BOOTPAY-ROLE: user` 로 나가고 있었다. 요청 단위로 올바른 scope 를 붙인다. Java SDK 3.3.0 · Ruby SDK 와 같은 규약이다.

- `orderSubscription` — `supervisorApprove` / `supervisorReject` / `supervisorTerminate` / `supervisorPause` / `supervisorResume` → **supervisor**
- `category` — `create` / `update` / `destroy` → **supervisor**
- `userGroup` — `userCreate` / `userDelete` → **manager**

부수 효과로 이 10개 호출에 `Idempotency-Key` 가 자동 부착된다 (다른 supervisor 메서드·Ruby SDK 와 동일). 요청 경로·바디는 변경 없다.
⚠️ 그동안 이 API 들은 올바른 키로도 scope 오류로 거절됐다. 우회하려고 role 을 직접 조작하던 코드가 있다면 제거해도 된다.

- 각 메서드의 파라미터에 `idempotency_key` (optional) 를 추가했다. 지정하면 그 값이 `Idempotency-Key` 헤더로 나가고 바디에는 실리지 않는다. `category.destroy(categoryId, idempotencyKey?)` / `userGroup.userCreate(userGroupId, userId, idempotencyKey?)` / `userGroup.userDelete(userGroupId, userId, idempotencyKey?)` 는 선택 인자로 받는다.
- `test/commerce/commerceRouteContract.js` 에 10개 엔드포인트의 scope·Idempotency-Key 회귀 테스트를 추가했다.

### 2.9.0
* Commerce: 죽은 경로 정정 — 회원 endpoint 는 단수 `user/...` 가 아니라 복수 `users/...` 다 (commerce-api v1 에 단수 라우트가 없다)
  - `user.userLogin`: `POST users/login` (v1/users/login#create) — `POST users/session` 은 라우트만 있고 create 액션이 없으므로 쓰지 않는다
  - `user.userSession`: `GET users/session` / `user.userLogout`: `DELETE users/session`
  - `user.userJoin`: `POST users/join` / `user.userJoinCheck`: `GET users/join/{type}?pk={pk}`
  - `userJoin`↔`join`, `userJoinCheck`↔`checkExist` 는 같은 endpoint 를 부르지만 서버가 파라미터 조합으로 분기하므로 둘 다 유지
* Commerce: 신규 endpoint 추가
  - `user.uidExist(uid)`: `GET users/join/uid-exist?pk={uid}` — `*_exist` 전용형 5종 완성
  - `webhook.sendTest({ header_content_type })`: `POST webhook/test` — 테스트 웹훅 발송
  - `orderSubscription.requestIng.purchase`: `POST order_subscriptions/requests/ing/purchase` (중도인수 요청)
  - `orderSubscription.requestIng.transfer`: `POST order_subscriptions/requests/ing/transfer` (이전/승계 요청)
* Commerce: multipart 전송 계층 신설 — `postMultipart` 추가 및 요청 인터셉터가 지정된 `Content-Type` 을 덮어쓰지 않도록 수정
  - 덮어쓰면 form-data 의 boundary 가 사라져 서버가 본문을 null 로 읽는 버그가 있었다
  - `product.create` 는 이미지가 없으면 JSON, 있으면 multipart(`images[0]`, `images[1]` … 인덱싱)로 전송
* Commerce: 인자·응답 규약 정정
  - `invoice.list` 응답은 `{ items, total }` 이 아니라 `{ list, count }` — 타입 선언 정정, `limit` 기본값 24, `cs_type`/`user_id`/`product_type`/`css_at`/`cse_at` 파라미터 추가
  - `invoice.notify` 의 `sendTypes` 를 선택 인자로 변경 (미전달시 서버가 빈 배열로 처리)
  - `orderCancel.approve`/`reject`/`withdraw` 인자명을 `order_cancellation_request_id` 로 통일 (구 이름 `order_cancel_request_history_id` 도 계속 지원)
  - `orderSubscriptionAdjustment.delete` 는 대상 ID 를 query 가 아니라 body 로 전송
  - `orderSubscriptionAdjustment.update` 에 `adjustments` 배열 지원 (서버는 `duration` 회차 단위로 교체)
  - `userGroup.limit` 에 `limit_month_purchase`/`limit_week_purchase` 추가 (서버 정식 인자명; `update` 로는 한도가 반영되지 않는다)
  - `order.list` 에 `search_date_from`/`search_date_to` 추가 (`css_at`/`cse_at` 는 서버 별칭으로 계속 지원)
  - `orderSubscription.list` 에 `search_date_from`/`search_date_to`/`status` 추가
  - `orderSubscriptionRequest.list` 에 `order_subscription_id`/`user_id`/`user_group_id` 추가
  - `product.products` 의 `keyword` 는 서버가 읽지 않음을 문서화 (인자는 하위호환 유지)
* Commerce: 서버가 요구하는 scope 를 endpoint 별로 명시 — 상품 쓰기/그룹 한도는 `manager`, 구독 계약변경·조정항목·요청 승인은 `supervisor`, 나머지는 `user`
  - `orderSubscriptionRequest.list`/`detail` 은 `project_id` 가 있으면 `supervisor`, 없으면 `user`
* PG: `lookupSequentialBillingKey(widgetKey, billingKey, userId)` — `user_id` 쿼리 파라미터 추가
* 의존성: `form-data` 를 dependencies 에 명시 (multipart 전송에 직접 사용)

### 2.8.0
* Commerce: 쇼핑몰(V1 Mall API) 회원 endpoint 정정 및 추가 — 단수형 `user/...` 경로 사용 (기존 `users/...` 외부 회원 연동 API 는 그대로 유지)
  - `user.userLogin({ login_id, password, corporate_type })`: `POST user/login` — corporate_type 미지정시 0
  - `user.userSession(userJwt)`: `GET user/session`
  - `user.userLogout(userJwt)`: `DELETE user/session`
  - `user.userJoin({ login_id, password, name, ... })`: `POST user/join` — null/undefined 값은 전송하지 않음
  - `user.userJoinCheck(type, pk)`: `GET user/join/{type}?pk={pk}`
  - 세션이 필요한 호출은 회원 JWT 를 `Bootpay-User-JWT` 헤더로 전달 (값이 있을 때만 부착)
* Commerce: 상품 조회 Mall API parity
  - `product.products`: `GET products` — `page`/`limit` 기본값 1/20, `category_id`/`sort` 파라미터 및 `user_jwt` 지원
  - `product.productDetail(productId, userJwt)`: `GET products/{product_id}` — 회원 JWT 지원
* Commerce: `store.getStore`/`getStoreDetail` 에 `Idempotency-Key` 헤더 부착 (`idempotencyKey` 인자로 직접 지정 가능)

### 2.7.0
* PG: 우선순위(순차) 결제 빌링키 조회 `lookupSequentialBillingKey(widgetKey, billingKey)` 추가 — `GET subscribe/sequential_billing_key/{billing_key}?widget_key={widget_key}`
* Commerce: 수시결제(온디맨드) charge_key 결제/해지 추가 (supervisor 전용)
  - `orderSubscription.supervisorCharge`: `POST order_subscriptions/charge` — charge_key 는 body 로만 전송 (URL/query 금지)
  - `orderSubscription.supervisorChargeRevoke`: `DELETE order_subscriptions/charge` — 해지 후 해당 키로 재결제 불가
  - 두 endpoint 모두 `Idempotency-Key` 헤더 자동 생성 (`idempotency_key` 파라미터로 직접 지정 가능)
* Commerce: 몰 설정 모듈 `mallSetting` 추가 (supervisor 전용)
  - `getMallSetting`/`detail`: `GET mall-setting`
  - `updateMallSetting`/`update`: `PUT mall-setting` — flatten 바디, null/undefined 값은 전송하지 않음
* Commerce: 요청별로 지정된 `BOOTPAY-ROLE` 헤더를 인터셉터가 덮어쓰지 않도록 수정 (supervisor 전용 endpoint 대응, 미지정시 기존 동작 그대로)

### 2.6.0
* 인증: client_key/secret_key Basic Auth 지원 (PG + Commerce 공통)
  - 기존 application_id/private_key Bearer 방식 하위 호환 유지
  - ck/sk 모드에서는 request/token 호출 불필요 (getAccessToken 합성 응답)
  - ck 또는 sk 한쪽만 지정 + legacy 키도 없으면 NEED_CLIENT_KEY(-101) reject
* Commerce: V1 신설 모듈 추가 — category, coupon, point, orderSubscriptionRequest, cart
  - cart.orderPreview: 권위적 배송비/할인 계산 응답 (guest/member 모드)
* Commerce: userGroup URL parity 정정 — `/add_user` → `/user`, `/remove_user` → `/user/{userId}` (서버 routes.rb 와 정렬, 옛 URL 은 서버 미존재)
* Commerce: 서버에 존재하지 않는 endpoint 3종 제거 (`coupon.preview`, `point.previewUsage`, `point.calculateLimit`) — npm 미공개 모듈이라 사용자 영향 없음
* Wallet API (`requestWalletPayment`, `WalletRequestParameters`, `WalletPaymentResponseParameters`) `@deprecated` 표시 — 다음 메이저 버전에서 제거 예정
* `http_status` 응답 필드 `@deprecated` 표시 — 다음 메이저 버전에서 제거 예정 (성공 여부는 `status` 필드 사용)
* 테스트 인프라: `.env` / `BOOTPAY_AUTH_MODE=new|legacy` 토글로 ck/sk · legacy 양쪽 검증, PG 테스트 디렉터리 분리(`test/pg/`)
* docs: CHANGELOG 파일명 오타 정정 (`CHNAGELOG.md` → `CHANGELOG.md`)

### 2.4.1
* Commerce 응답포맷 개선 

### 2.4.0
* Commerce 기능 추가

### 2.3.6

* 본인인증 REST API로 요청시 client_ip 파라메터 필수 추가

### 2.3.5

* walletPayment response type bug fixed

### 2.3.3

* wallet api 추가

### 2.3.2

* 배송등록 api 필드 추가

### 2.3.1

* requestSubscribePayment 함수 추가

### 2.3.0

* 계좌 자동 결제 추가

### 2.1.11

* 필드명 back_username -> bank_username 으로 오타 수정

### 2.1.4

* 날짜 타입을 string -> Date 로 명시적으로 수정

### 2.1.3

* 정기결제요청시 feedback_url, metadata, content_type 파라미터 정의 추가

### 2.1.2

* 버전 재배포

### 2.1.1

* 정기결제 예약시 order_id 파라미터 정의 추가

### 2.1.0

* 결제취소 요청시 refund optional 로 수정

### 2.0.9 ( Stable )

* 네이버페이 포인트, 페이코포인트, 카카오머니, 토스포인트 결제시 리턴되는 포맷 interface 추가 정의

### 2.0.8

* 현금영수증 cash_receipt_data interface 정의

### 2.0.7

* inteface model 정의 parameters 누락 및 optional 체크
* 현금영수증 별건 발행 / 취소 API 추가

### 2.0.6

* SubscriptionBillingResponseParameters interface 누락된 값 추가 ( status, status_locale, gateway_url, method_symbol )

### 2.0.5

* typescript에서 TS7016 root에서 import가 되지 않는 문제 해결

### 2.0.4

* package.json import가 되지 않는 환경 예외처리

### 2.0.3

* 기존 결제 현금영수증 발행
* 별건 현금영수증 발행
* REST API 통신 요청시 Header에 버전 및 SDK 종류 명시 ( 부트페이 서버에서 CS용으로 수집 )

### 2.0.0

새로운 v2 API에 맞도록 수정