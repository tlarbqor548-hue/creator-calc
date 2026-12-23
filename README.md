# 셀러 원장 · SELLER LEDGER (`creator-calc`)

1인 제작자·디지털 셀러를 위한 정적 수수료 계산기 사이트 (1차 범위 3종).
시각 방향: **A · Editorial Ledger** (`#F7F5F0` paper / `#141413` ink / `#1B4332` deep forest, Pretendard 로컬 번들, 1px 헤어라인 영수증 표, `tabular-nums`).

배포: GitHub Pages → https://tlarbqor548-hue.github.io/creator-calc/

## 페이지

| 경로 | 내용 |
| --- | --- |
| `/` | 허브 — 3종 계산기 안내, 원칙, 요율 스냅샷, FAQ |
| `/kmong-fee/` | 크몽 수수료 실수령 계산기 (누진 3구간 + 결제망 3.3% + 부가세 10%, 판매가 역산) |
| `/gumroad-fee/` | Gumroad 수수료 실수령 계산기 (Direct 10% + $0.50 + 카드 2.9% + $0.30 / Discover 30%, 원화 환산) |
| `/side-income-goal/` | 부업 목표 역산기 (월 목표 실수령액 → 건당 순수익·필요 판매 건수·월 매출, 플랫폼 비교) |

## 구조

```
creator-calc/
├── index.html
├── kmong-fee/index.html
├── gumroad-fee/index.html
├── side-income-goal/index.html
├── 404.html
├── data/rates.json           # 모든 요율·세율·환율·기준일·출처의 단일 설정 파일
├── assets/
│   ├── css/style.css
│   ├── js/calc-core.js       # 순수 계산 코어 (브라우저 + Node 공용)
│   ├── js/ui.js              # DOM 바인딩·렌더링
│   ├── fonts/PretendardVariable.woff2 (+ LICENSE)
│   ├── favicon.svg
│   └── og-cover.png
├── scripts/test-calc.mjs     # Node 검산 단위 테스트
├── sitemap.xml
└── robots.txt
```

## 요율 갱신 방법

1. `data/rates.json`의 해당 값(`rate`, `paymentNetworkRate`, `vatRate`, `usdKrw` 등)과 `lastChecked`·`asOf` 날짜를 갱신합니다.
2. `npm test` (= `node scripts/test-calc.mjs`) 로 검산 테스트를 다시 돌립니다. 테스트 케이스 기대값은 `scripts/test-calc.mjs` 상단에 있습니다.
3. HTML의 정적 예시표·기준일 문구도 함께 갱신한 뒤 push 합니다.

> 요율은 공식 문서(크몽 전문가센터 판매 수수료 정책 / Gumroad Help Gumroad's fees) 기준이며, 카테고리·계약·환율에 따라 실제 정산액과 다를 수 있습니다.

## 검산 테스트

```bash
npm test
# 또는
node scripts/test-calc.mjs --out ../downloads/creator-calc-v1
```

현재 74개 단언 전체 통과. 필수 케이스: 크몽 19,000원 → 14,883원(21.67%) / 39,000원 → 30,549원 / 700,000경계 → 548,310원 / 700,001 → 548,311원 / 2,000,000 → 1,666,700원 / 2,000,001 → 1,666,701원 / 3,500,000 → 3,039,650원(공식 예시) / 5,000,000 → 4,412,600원. Gumroad Direct $19 → $15.75 / Discover $19 → $13.30. 부업 역산 39,000원·월 100만 원 → 크몽 33건 / Gumroad Direct 31건 / Discover 37건 / 직접 판매 26건.

## 광고

애드센스 코드는 아직 삽입하지 않았습니다. 각 페이지에 빈 예약 슬롯(`.ad-slot` + `<!-- AD SLOT RESERVED ... -->` 주석)만 준비되어 있습니다.

## Search Console

각 페이지 `<head>`에 `google-site-verification` 메타 태그 주석 자리를 준비했습니다. Search Console에서 받은 토큰을 넣고 주석을 해제한 뒤, `sitemap.xml`을 제출하세요.
