#!/usr/bin/env node
/*
 * 셀러 원장 — 계산 코어 검산 테스트
 * 사용법: node scripts/test-calc.mjs [--out <디렉터리>] [--json]
 *   통과 시 종료 코드 0, 실패 시 1.
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');

const Calc = require(resolve(repoRoot, 'assets/js/calc-core.js'));
const rates = JSON.parse(readFileSync(resolve(repoRoot, 'data/rates.json'), 'utf8'));

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outDir = outIdx >= 0 ? args[outIdx + 1] : null;

let failures = 0;
const assertions = [];
function check(name, cond, detail) {
  assertions.push({ name, ok: !!cond, detail: detail ?? '' });
  if (!cond) {
    failures++;
    console.error(`  ✗ FAIL  ${name}  ${detail ?? ''}`);
  }
}

function won(n) {
  return Math.round(n).toLocaleString('en-US');
}
function pct(x) {
  return (Math.round(x * 10000 + 1e-9) / 100).toFixed(2) + '%';
}
function near(a, b, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}

/* ------------------------------------------------------------------ *
 * 1. 크몽 — 필수 검산 케이스
 * ------------------------------------------------------------------ */
const kmongCases = [
  { price: 19000, note: '1구간 일반 (브리프 검산)' },
  { price: 39000, note: '1구간 · 실수령 약 30,549원' },
  { price: 700000, note: '1구간 경계값' },
  { price: 700001, note: '2구간 시작 경계값' },
  { price: 2000000, note: '2구간 경계값' },
  { price: 2000001, note: '3구간 시작 경계값' },
  { price: 3500000, note: '공식 예시 1 (크몽 공지)' },
  { price: 5000000, note: '공식 예시 2 (브리프 검산)' }
];

const kmongRows = kmongCases.map(c => {
  const k = Calc.kmongCalc(c.price, rates);
  return {
    price: c.price,
    note: c.note,
    serviceFee: k.serviceFee,
    networkFee: k.networkFee,
    vat: k.vat,
    totalFee: k.totalFee,
    net: k.net,
    netRounded: k.netRounded,
    effectiveRate: k.effectiveRate,
    brackets: k.bracketRows.map(b => ({
      label: b.label, from: b.from, to: b.to, taxable: b.taxable, rate: b.rate, fee: b.fee
    }))
  };
});

const byPrice = Object.fromEntries(kmongRows.map(r => [r.price, r]));

// 브리프·공식 문서 검산
check('크몽 19,000원 실수령 = 14,883원(반올림)', byPrice[19000].netRounded === 14883, `got ${byPrice[19000].netRounded}`);
check('크몽 19,000원 실효 수수료율 ≈ 21.67%', near(byPrice[19000].effectiveRate, 0.2167, 1e-6), pct(byPrice[19000].effectiveRate));
check('크몽 39,000원 실수령 = 30,549원(반올림)', byPrice[39000].netRounded === 30549, `got ${byPrice[39000].netRounded}`);
check('크몽 39,000원 실효 수수료율 ≈ 21.67%', near(byPrice[39000].effectiveRate, 0.2167, 1e-6), pct(byPrice[39000].effectiveRate));
check('크몽 700,000원 서비스 이용료 = 114,800원', near(byPrice[700000].serviceFee, 114800), `${byPrice[700000].serviceFee}`);
check('크몽 700,000원 실수령 = 548,310원', byPrice[700000].netRounded === 548310, `got ${byPrice[700000].netRounded}`);
check('크몽 700,001원 → 2구간 진입(서비스 이용료 114,800.094원)', near(byPrice[700001].serviceFee, 114800.094, 1e-6), `${byPrice[700001].serviceFee}`);
check('크몽 700,001원 실수령 = 548,311원', byPrice[700001].netRounded === 548311, `got ${byPrice[700001].netRounded}`);
check('크몽 2,000,000원 서비스 이용료 = 237,000원', near(byPrice[2000000].serviceFee, 237000), `${byPrice[2000000].serviceFee}`);
check('크몽 2,000,000원 실수령 = 1,666,700원', byPrice[2000000].netRounded === 1666700, `got ${byPrice[2000000].netRounded}`);
check('크몽 2,000,001원 → 3구간 진입(서비스 이용료 237,000.044원)', near(byPrice[2000001].serviceFee, 237000.044, 1e-6), `${byPrice[2000001].serviceFee}`);
check('크몽 2,000,001원 실수령 = 1,666,701원', byPrice[2000001].netRounded === 1666701, `got ${byPrice[2000001].netRounded}`);
check('크몽 3,500,000원 서비스 이용료 = 303,000원', near(byPrice[3500000].serviceFee, 303000), `${byPrice[3500000].serviceFee}`);
check('크몽 3,500,000원 결제망 이용료 = 115,500원', near(byPrice[3500000].networkFee, 115500), `${byPrice[3500000].networkFee}`);
check('크몽 3,500,000원 부가세 = 41,850원', near(byPrice[3500000].vat, 41850), `${byPrice[3500000].vat}`);
check('크몽 3,500,000원 실수령 = 정확히 3,039,650원', near(byPrice[3500000].net, 3039650, 1e-6) && byPrice[3500000].netRounded === 3039650, `${byPrice[3500000].net}`);
check('크몽 3,500,000원 실효 수수료율 = 13.15%', near(byPrice[3500000].effectiveRate, 0.131529, 1e-5), pct(byPrice[3500000].effectiveRate));
check('크몽 5,000,000원 서비스 이용료 = 369,000원', near(byPrice[5000000].serviceFee, 369000), `${byPrice[5000000].serviceFee}`);
check('크몽 5,000,000원 결제망 이용료 = 165,000원', near(byPrice[5000000].networkFee, 165000), `${byPrice[5000000].networkFee}`);
check('크몽 5,000,000원 부가세 = 53,400원', near(byPrice[5000000].vat, 53400), `${byPrice[5000000].vat}`);
check('크몽 5,000,000원 실수령 = 정확히 4,412,600원', near(byPrice[5000000].net, 4412600, 1e-6) && byPrice[5000000].netRounded === 4412600, `${byPrice[5000000].net}`);
check('크몽 5,000,000원 실효 수수료율 = 11.75%', near(byPrice[5000000].effectiveRate, 0.11748, 1e-5), pct(byPrice[5000000].effectiveRate));

// 단일 21.67% 적용 금지 확인 (2구간 이상에서 실효율이 21.67%보다 낮아야 함)
check('크몽 700,001원 실효율 < 21.67% (누진 확인)', byPrice[700001].effectiveRate < 0.2167, pct(byPrice[700001].effectiveRate));
check('크몽 2,000,000원 실효율 ≈ 16.67%', near(byPrice[2000000].effectiveRate, 1 - 1666700 / 2000000, 1e-9), pct(byPrice[2000000].effectiveRate));

// 실수령 단조 증가 확인
let monotonic = true;
let prev = -Infinity;
for (let p = 1; p <= 3000; p++) {
  const cur = Calc.kmongCalc(p, rates).net;
  if (cur <= prev) { monotonic = false; break; }
  prev = cur;
}
check('크몽 실수령액 단조 증가(1~3,000원)', monotonic);
let monotonic2 = true;
prev = -Infinity;
for (let p = 100000; p <= 6200000; p += 973) {
  const cur = Calc.kmongCalc(p, rates).net;
  if (cur <= prev) { monotonic2 = false; break; }
  prev = cur;
}
check('크몽 실수령액 단조 증가(10만~620만 샘플)', monotonic2);

// 역산(목표 실수령액 → 판매가)
const kmongInverseCases = [
  { target: 548310, expected: 700000 },
  { target: 1666700, expected: 2000000 },
  { target: 1000000, expected: null },
  { target: 2000000, expected: null },
  { target: 3039650, expected: 3500000 },
  { target: 4412600, expected: 5000000 }
];
const kmongInvRows = kmongInverseCases.map(c => {
  const inv = Calc.kmongInverse(c.target, rates);
  const prevNet = Calc.kmongNetRounded(inv.price - 1, rates);
  const curNet = Calc.kmongNetRounded(inv.price, rates);
  const minimal = curNet >= c.target && prevNet < c.target;
  if (c.expected != null) {
    check(`크몽 역산 목표 ${won(c.target)} → ${won(c.expected)}원`, inv.price === c.expected, `got ${inv.price}`);
  }
  check(`크몽 역산 최소성 (목표 ${won(c.target)} → ${won(inv.price)}원)`, minimal, `net=${curNet}, prev=${prevNet}`);
  return { target: c.target, price: inv.price, netAtPrice: curNet, prevNet, surplus: inv.surplus, minimal };
});

/* ------------------------------------------------------------------ *
 * 2. Gumroad
 * ------------------------------------------------------------------ */
const gumroadCases = [9, 19, 29, 49, 100];
const gumroadRows = [];
for (const price of gumroadCases) {
  for (const mode of ['direct', 'discover']) {
    const g = Calc.gumroadCalc(price, mode, rates);
    gumroadRows.push({
      mode, price,
      platformFee: g.platformFee, platformFixed: g.platformFixed,
      cardFee: g.cardFee, cardFixed: g.cardFixed,
      totalFee: g.totalFee, net: g.net, netRounded: g.netRounded,
      effectiveRate: g.effectiveRate
    });
  }
}
const gBy = Object.fromEntries(gumroadRows.map(r => [`${r.mode}:${r.price}`, r]));

check('Gumroad Direct $19 플랫폼 수수료 = $1.90', near(gBy['direct:19'].platformFee, 1.9), `${gBy['direct:19'].platformFee}`);
check('Gumroad Direct $19 카드 수수료 = $0.551', near(gBy['direct:19'].cardFee, 0.551), `${gBy['direct:19'].cardFee}`);
check('Gumroad Direct $19 총 수수료 = $3.251', near(gBy['direct:19'].totalFee, 3.251), `${gBy['direct:19'].totalFee}`);
check('Gumroad Direct $19 실수령 = $15.75', gBy['direct:19'].netRounded === 15.75, `${gBy['direct:19'].netRounded}`);
check('Gumroad Direct $19 실효율 ≈ 17.11%', near(gBy['direct:19'].effectiveRate, 0.171105, 1e-5), pct(gBy['direct:19'].effectiveRate));
check('Gumroad Discover $19 총 수수료 = $5.70', near(gBy['discover:19'].totalFee, 5.7), `${gBy['discover:19'].totalFee}`);
check('Gumroad Discover $19 실수령 = $13.30', gBy['discover:19'].netRounded === 13.3, `${gBy['discover:19'].netRounded}`);
check('Gumroad Discover $19 실효율 = 30.00%', near(gBy['discover:19'].effectiveRate, 0.3), pct(gBy['discover:19'].effectiveRate));
check('Gumroad Direct $100 실수령 = $86.30 (12.9% + $0.80)', gBy['direct:100'].netRounded === 86.3, `${gBy['direct:100'].netRounded}`);
check('Gumroad Discover $100 실수령 = $70.00', gBy['discover:100'].netRounded === 70, `${gBy['discover:100'].netRounded}`);
check('Gumroad Direct 실질 공식 = 12.9% + $0.80 (전 케이스)', gumroadCases.every(p => near(gBy[`direct:${p}`].totalFee, p * 0.129 + 0.8, 1e-9)));

// Discover 는 결제 처리 포함 → 고정 수수료 0
check('Gumroad Discover 고정 수수료 없음', gumroadRows.filter(r => r.mode === 'discover').every(r => r.platformFixed === 0 && r.cardFee === 0 && r.cardFixed === 0));

const gumroadInverseCases = [
  { mode: 'direct', target: 20, expected: 23.88 },
  { mode: 'discover', target: 20, expected: 28.57 },
  { mode: 'direct', target: 100, expected: 115.73 },
  { mode: 'discover', target: 100, expected: 142.85 }
];
const gumroadInvRows = gumroadInverseCases.map(c => {
  const inv = Calc.gumroadInverse(c.target, c.mode, rates);
  const curCents = Math.round((inv.calc.net + 1e-9) * 100);
  const prevCents = Math.round((Calc.gumroadCalc(inv.price - 0.01, c.mode, rates).net + 1e-9) * 100);
  const targetCents = Math.round(c.target * 100);
  check(`Gumroad ${c.mode} 역산 $${c.target} → $${c.expected}`, inv.price === c.expected, `got ${inv.price}`);
  check(`Gumroad ${c.mode} 역산 최소성 ($${c.target} → $${inv.price})`, curCents >= targetCents && prevCents < targetCents, `cur=${curCents} prev=${prevCents}`);
  return { mode: c.mode, target: c.target, price: inv.price, netAtPrice: inv.calc.net, minimal: curCents >= targetCents && prevCents < targetCents };
});

/* ------------------------------------------------------------------ *
 * 3. 부업 목표 역산기
 * ------------------------------------------------------------------ */
const fx = rates.fx.usdKrw;
const sideCases = [
  { label: '크몽 · 목표 100만 · 단가 39,000원', opts: { targetNet: 1000000, platform: 'kmong', unitPrice: 39000, usdKrw: fx }, expectCount: 33 },
  { label: '직접 판매 · 목표 100만 · 단가 39,000원', opts: { targetNet: 1000000, platform: 'direct', unitPrice: 39000, usdKrw: fx }, expectCount: 26 },
  { label: 'Gumroad Direct · 목표 100만 · 단가 $29.16', opts: { targetNet: 1000000, platform: 'gumroad-direct', unitPrice: 29.16, usdKrw: fx }, expectCount: 31 },
  { label: 'Gumroad Discover · 목표 100만 · 단가 $29.16', opts: { targetNet: 1000000, platform: 'gumroad-discover', unitPrice: 29.16, usdKrw: fx }, expectCount: 37 },
  { label: '크몽 · 목표 50만 · 단가 19,000원', opts: { targetNet: 500000, platform: 'kmong', unitPrice: 19000, usdKrw: fx }, expectCount: 34 },
  { label: '크몽 · 목표 100만 · 단가 350만원', opts: { targetNet: 1000000, platform: 'kmong', unitPrice: 3500000, usdKrw: fx }, expectCount: 1 }
];
const sideRows = sideCases.map(c => {
  const s = Calc.sideIncomeGoal(c.opts, rates);
  check(`부업 역산 — ${c.label} → ${c.expectCount}건`, s.count === c.expectCount, `got ${s.count}`);
  check(`부업 역산 최소성 — ${c.label}`, s.count === 0 || ((s.count - 1) * s.unitNetKrw < s.target && s.count * s.unitNetKrw >= s.target - 1e-9), `count=${s.count}`);
  return {
    label: c.label,
    platform: s.platform,
    targetNet: s.target,
    unitPrice: s.unitPrice,
    unitPriceKrw: s.unitPriceKrw,
    unitFeeKrw: s.unitFeeKrw,
    unitNetKrw: s.unitNetKrw,
    effectiveRate: s.effectiveRate,
    count: s.count,
    monthlyRevenueKrw: s.monthlyRevenueKrw,
    monthlyFeeKrw: s.monthlyFeeKrw,
    monthlyNetKrw: s.monthlyNetKrw,
    surplusKrw: s.surplusKrw,
    perDay: s.perDay
  };
});

// 같은 판매가(39,000원) 비교표
const compareRows = Calc.comparePlatforms(39000, fx, 1000000, rates);
const cmpBy = Object.fromEntries(compareRows.map(r => [r.id, r]));
check('플랫폼 비교 — 크몽 필요 건수 33', cmpBy['kmong'].count === 33, `${cmpBy['kmong'].count}`);
check('플랫폼 비교 — Gumroad Direct 필요 건수 31', cmpBy['gumroad-direct'].count === 31, `${cmpBy['gumroad-direct'].count}`);
check('플랫폼 비교 — Gumroad Discover 필요 건수 37', cmpBy['gumroad-discover'].count === 37, `${cmpBy['gumroad-discover'].count}`);
check('플랫폼 비교 — 직접 판매 필요 건수 26', cmpBy['direct'].count === 26, `${cmpBy['direct'].count}`);

// 단가 0·목표 0 예외 처리
check('단가 0이면 미계산(valid=false)', Calc.sideIncomeGoal({ targetNet: 1000000, platform: 'kmong', unitPrice: 0, usdKrw: fx }, rates).valid === false);
check('크몽 판매가 0원 미계산(valid=false)', Calc.kmongCalc(0, rates).valid === false);

/* ------------------------------------------------------------------ *
 * 출력
 * ------------------------------------------------------------------ */
const lines = [];
lines.push('# 셀러 원장 — 검산 케이스 결과표');
lines.push('');
lines.push(`- 실행일: 2026-12-23 (KST)`);
lines.push(`- 요율 설정: data/rates.json v${rates.meta.version} · 기준일 ${rates.meta.asOf}`);
lines.push(`- 참고 환율: 1 USD = ${fx} KRW (${rates.fx.asOf}, ${rates.fx.sourceLabel})`);
lines.push(`- 테스트: Node ${process.version} · ${assertions.length}개 단언 중 ${assertions.length - failures}개 통과, ${failures}개 실패`);
lines.push('');
lines.push('## 1. 크몽 수수료 — 공식 누진 3구간 + 결제망 3.3% + 부가세 10%');
lines.push('');
lines.push('| 판매가 | 서비스 이용료 A | 결제망 B | 부가세 C | 총 공제 | 실수령액 | 실효 수수료율 | 비고 |');
lines.push('| ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
for (const r of kmongRows) {
  lines.push(`| ${won(r.price)}원 | ${won(r.serviceFee)}원 | ${won(r.networkFee)}원 | ${won(r.vat)}원 | ${won(r.totalFee)}원 | **${won(r.netRounded)}원** | ${pct(r.effectiveRate)} | ${r.note} |`);
}
lines.push('');
lines.push('> 표시 금액은 원 단위 반올림이며, 내부 계산은 반올림 전 수치로 수행합니다.');
lines.push('');
lines.push('### 크몽 구간별 분해 (3,500,000원 · 공식 예시 1)');
lines.push('');
lines.push('| 구간 | 과세 구간 | 금액 | 요율 | 이용료 |');
lines.push('| --- | --- | ---: | ---: | ---: |');
for (const b of byPrice[3500000].brackets) {
  lines.push(`| ${b.label} | ${won(b.from)}~${won(b.to)}원 | ${won(b.taxable)}원 | ${(b.rate * 100).toFixed(1)}% | ${won(b.fee)}원 |`);
}
lines.push('');
lines.push('### 크몽 목표 실수령액 → 필요 판매가 역산');
lines.push('');
lines.push('| 목표 실수령액 | 필요 판매가 | 판매가의 실수령액(반올림) | 직전 판매가 실수령 | 최소 판매가 검증 |');
lines.push('| ---: | ---: | ---: | ---: | --- |');
for (const r of kmongInvRows) {
  lines.push(`| ${won(r.target)}원 | **${won(r.price)}원** | ${won(r.netAtPrice)}원 | ${won(r.prevNet)}원 | ${r.minimal ? '통과' : '실패'} |`);
}
lines.push('');
lines.push('## 2. Gumroad — Direct(10% + $0.50 + 카드 2.9% + $0.30) / Discover(30%)');
lines.push('');
lines.push('| 경로 | 판매가 | 플랫폼 수수료 | 고정 수수료 | 카드 처리 | 카드 고정 | 총 수수료 | 실수령액 | 실효 수수료율 |');
lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const r of gumroadRows) {
  const usd = n => '$' + n.toFixed(2);
  lines.push(`| ${r.mode === 'direct' ? 'Direct' : 'Discover'} | ${usd(r.price)} | ${usd(r.platformFee)} | ${usd(r.platformFixed)} | ${usd(r.cardFee)} | ${usd(r.cardFixed)} | ${usd(r.totalFee)} | **${usd(r.netRounded)}** | ${pct(r.effectiveRate)} |`);
}
lines.push('');
lines.push('### Gumroad 목표 실수령액 → 필요 판매가 역산');
lines.push('');
lines.push('| 경로 | 목표 실수령액 | 필요 판매가 | 판매가의 실수령액 | 최소 판매가 검증 |');
lines.push('| --- | ---: | ---: | ---: | --- |');
for (const r of gumroadInvRows) {
  lines.push(`| ${r.mode === 'direct' ? 'Direct' : 'Discover'} | $${r.target.toFixed(2)} | **$${r.price.toFixed(2)}** | $${r.netAtPrice.toFixed(2)} → 표시 $${Calc.roundUsd(r.netAtPrice).toFixed(2)} | ${r.minimal ? '통과' : '실패'} |`);
}
lines.push('');
lines.push('## 3. 부업 목표 역산기');
lines.push('');
lines.push('| 시나리오 | 건당 판매가 | 건당 수수료 | 건당 순수익(원화) | 실효율 | 필요 건수 | 월 예상 매출 | 월 예상 실수령 | 목표 대비 |');
lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const r of sideRows) {
  const priceStr = r.platform.startsWith('gumroad') ? `$${r.unitPrice.toFixed(2)} (≈${won(r.unitPriceKrw)}원)` : `${won(r.unitPrice)}원`;
  lines.push(`| ${r.label} | ${priceStr} | ${won(r.unitFeeKrw)}원 | ${won(r.unitNetKrw)}원 | ${pct(r.effectiveRate)} | **${r.count}건** | ${won(r.monthlyRevenueKrw)}원 | ${won(r.monthlyNetKrw)}원 | +${won(r.surplusKrw)}원 |`);
}
lines.push('');
lines.push('### 같은 판매가(39,000원 상당, 환율 1,337.60원) 플랫폼 비교 — 월 목표 1,000,000원');
lines.push('');
lines.push('| 플랫폼 | 원화 환산 판매가 | 건당 수수료 | 건당 순수익 | 실효율 | 필요 건수 |');
lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
for (const r of compareRows) {
  lines.push(`| ${r.label} | ${won(r.priceKrw)}원 | ${won(r.feeKrw)}원 | ${won(r.netKrw)}원 | ${pct(r.effectiveRate)} | **${r.count}건** |`);
}
lines.push('');
lines.push('## 4. 단언 목록');
lines.push('');
lines.push('| # | 단언 | 결과 |'); 
lines.push('| ---: | --- | --- |');
assertions.forEach((a, i) => lines.push(`| ${i + 1} | ${a.name} | ${a.ok ? '통과' : '실패'} |`));
lines.push('');
lines.push(`**최종 결과: ${failures === 0 ? '전체 통과 (PASS)' : `실패 ${failures}건 (FAIL)`}**`);
lines.push('');

const md = lines.join('\n');

if (outDir) {
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, 'verify-cases.md'), md, 'utf8');
  writeFileSync(resolve(outDir, 'verify-cases.json'), JSON.stringify({
    ranAt: new Date().toISOString(),
    ratesVersion: rates.meta.version,
    fxUsdKrw: fx,
    total: assertions.length,
    passed: assertions.length - failures,
    failed: failures,
    kmongRows, kmongInverseRows: kmongInvRows,
    gumroadRows, gumroadInverseRows: gumroadInvRows,
    sideIncomeRows: sideRows, compareRows,
    assertions
  }, null, 2), 'utf8');
}

if (args.includes('--json')) {
  console.log(JSON.stringify({ total: assertions.length, failed: failures }, null, 2));
} else {
  console.log(md);
}

if (failures > 0) process.exit(1);
