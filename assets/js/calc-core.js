/*
 * 셀러 원장 · calc-core.js
 * 순수 계산 코어 — 모든 요율·세율은 data/rates.json 에서만 읽는다.
 * 브라우저: window.CreatorCalc / Node: require('./calc-core.js')
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CreatorCalc = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function roundWon(n) { return Math.round(n); }
  function roundUsd(n) { return Math.round((n + 1e-9) * 100) / 100; }

  /* ------------------------------------------------------------------ *
   * 크몽 (Kmong)
   *  A. 서비스 이용료 — 누진: 1~700,000원 16.4% / 700,001~2,000,000원 9.4% / 2,000,001원~ 4.4%
   *     (판매액을 구간별로 쪼개 각 구간 요율을 곱한 뒤 합산)
   *  B. 결제망 이용료 — 판매가 × 3.3%
   *  C. 부가세 — (A + B) × 10%
   *  실수령액 — 판매가 − (A + B + C)
   * ------------------------------------------------------------------ */

  function kmongBracketRows(price, rates) {
    var brackets = rates.kmong.serviceFeeBrackets || [];
    var rows = [];
    var lower = 0;
    for (var i = 0; i < brackets.length; i++) {
      var b = brackets[i];
      var upper = (b.max === null || b.max === undefined) ? Infinity : b.max;
      if (price > lower) {
        var top = Math.min(price, upper);
        var taxable = top - lower;
        rows.push({
          id: b.id,
          label: b.label,
          rate: b.rate,
          from: lower + 1,
          to: top,
          taxable: taxable,
          fee: taxable * b.rate
        });
      }
      lower = upper;
      if (price <= upper) break;
    }
    return rows;
  }

  function kmongCalc(price, rates) {
    var p = Number(price) || 0;
    if (p <= 0) {
      return {
        valid: false, price: p, bracketRows: [], serviceFee: 0, networkFee: 0,
        vat: 0, totalFee: 0, net: 0, netRounded: 0, effectiveRate: 0
      };
    }
    var r = rates.kmong;
    var bracketRows = kmongBracketRows(p, rates);
    var serviceFee = 0;
    for (var i = 0; i < bracketRows.length; i++) serviceFee += bracketRows[i].fee;
    var networkFee = p * r.paymentNetworkRate;
    var vat = (serviceFee + networkFee) * r.vatRate;
    var totalFee = serviceFee + networkFee + vat;
    var net = p - totalFee;
    return {
      valid: true,
      price: p,
      bracketRows: bracketRows,
      serviceFee: serviceFee,
      networkFee: networkFee,
      vat: vat,
      totalFee: totalFee,
      net: net,
      netRounded: roundWon(net),
      effectiveRate: totalFee / p
    };
  }

  function kmongNetRounded(price, rates) {
    return roundWon(kmongCalc(price, rates).net);
  }

  /* 목표 실수령액(원 단위 표시 기준)을 만족하는 가장 낮은 판매가를 탐색 */
  function kmongInverse(targetNet, rates) {
    var target = Math.max(0, Number(targetNet) || 0);
    if (target <= 0) {
      return { valid: false, target: target, price: 0, calc: kmongCalc(0, rates), surplus: 0 };
    }
    var hi = Math.max(2, Math.ceil(target * 1.5) + 1000);
    var guard = 0;
    while (kmongNetRounded(hi, rates) < target) {
      hi *= 2;
      if (++guard > 60) return { valid: false, target: target, price: null, calc: null, surplus: 0 };
    }
    var lo = 1;
    while (lo < hi) {
      var mid = Math.floor((lo + hi) / 2);
      if (kmongNetRounded(mid, rates) >= target) hi = mid;
      else lo = mid + 1;
    }
    var calc = kmongCalc(lo, rates);
    return {
      valid: true,
      target: target,
      price: lo,
      calc: calc,
      surplus: calc.netRounded - target
    };
  }

  /* ------------------------------------------------------------------ *
   * Gumroad
   *  Direct   — 플랫폼 10% + $0.50, 카드 처리 2.9% + $0.30  (실질 12.9% + $0.80)
   *  Discover — 판매가의 30% 일괄 (결제 처리 포함)
   * ------------------------------------------------------------------ */

  function normalizeGumroadMode(mode) {
    return mode === 'discover' ? 'discover' : 'direct';
  }

  function gumroadCalc(priceUsd, mode, rates) {
    var p = Number(priceUsd) || 0;
    var key = normalizeGumroadMode(mode);
    var g = rates.gumroad;
    if (p <= 0) {
      return {
        valid: false, mode: key, price: p, platformFee: 0, platformFixed: 0,
        cardFee: 0, cardFixed: 0, totalFee: 0, net: 0, netRounded: 0, effectiveRate: 0
      };
    }
    var platformFee, platformFixed = 0, cardFee = 0, cardFixed = 0;
    if (key === 'discover') {
      platformFee = p * g.discover.flatRate;
    } else {
      platformFee = p * g.direct.platformRate;
      platformFixed = g.direct.platformFixedUsd;
      cardFee = p * g.direct.cardRate;
      cardFixed = g.direct.cardFixedUsd;
    }
    var totalFee = platformFee + platformFixed + cardFee + cardFixed;
    var net = p - totalFee;
    return {
      valid: true,
      mode: key,
      price: p,
      platformFee: platformFee,
      platformFixed: platformFixed,
      cardFee: cardFee,
      cardFixed: cardFixed,
      totalFee: totalFee,
      net: net,
      netRounded: roundUsd(net),
      effectiveRate: totalFee / p
    };
  }

  /* 목표 실수령액($, 센트 단위 표시 기준)을 만족하는 가장 낮은 판매가($) */
  function gumroadInverse(targetNetUsd, mode, rates) {
    var key = normalizeGumroadMode(mode);
    var target = Math.max(0, Number(targetNetUsd) || 0);
    if (target <= 0) {
      return { valid: false, mode: key, target: target, price: 0, calc: null, surplus: 0 };
    }
    var targetCents = Math.round(target * 100);
    function netCentsAt(cents) {
      return Math.round((gumroadCalc(cents / 100, key, rates).net + 1e-9) * 100);
    }
    var hi = Math.max(100, Math.ceil(target * 150) + 200);
    var guard = 0;
    while (netCentsAt(hi) < targetCents) {
      hi *= 2;
      if (++guard > 60) return { valid: false, mode: key, target: target, price: null, calc: null, surplus: 0 };
    }
    var lo = 1;
    while (lo < hi) {
      var mid = Math.floor((lo + hi) / 2);
      if (netCentsAt(mid) >= targetCents) hi = mid;
      else lo = mid + 1;
    }
    var calc = gumroadCalc(lo / 100, key, rates);
    return {
      valid: true,
      mode: key,
      target: target,
      price: lo / 100,
      calc: calc,
      surplus: roundUsd(calc.net - target)
    };
  }

  /* ------------------------------------------------------------------ *
   * 부업 목표 역산기
   * ------------------------------------------------------------------ */

  function platformSpec(platform) {
    switch (platform) {
      case 'kmong': return { id: 'kmong', label: '크몽', currency: 'KRW' };
      case 'gumroad-direct': return { id: 'gumroad-direct', label: 'Gumroad Direct', currency: 'USD' };
      case 'gumroad-discover': return { id: 'gumroad-discover', label: 'Gumroad Discover', currency: 'USD' };
      case 'direct': return { id: 'direct', label: '직접 판매', currency: 'KRW' };
      default: throw new Error('알 수 없는 플랫폼: ' + platform);
    }
  }

  /* 건당 판매가 하나에 대한 수수료·순수익 (원화 환산 포함) */
  function unitEconomics(platform, unitPrice, usdKrw, rates) {
    var spec = platformSpec(platform);
    var p = Number(unitPrice) || 0;
    var fx = Number(usdKrw) > 0 ? Number(usdKrw) : rates.fx.usdKrw;
    if (p <= 0) {
      return {
        id: spec.id, label: spec.label, currency: spec.currency,
        price: 0, fee: 0, net: 0, effectiveRate: 0,
        priceKrw: 0, feeKrw: 0, netKrw: 0
      };
    }
    if (platform === 'kmong') {
      var k = kmongCalc(p, rates);
      return {
        id: spec.id, label: spec.label, currency: spec.currency,
        price: p, fee: k.totalFee, net: k.net, effectiveRate: k.effectiveRate,
        priceKrw: p, feeKrw: k.totalFee, netKrw: k.net
      };
    }
    if (platform === 'direct') {
      return {
        id: spec.id, label: spec.label, currency: spec.currency,
        price: p, fee: 0, net: p, effectiveRate: 0,
        priceKrw: p, feeKrw: 0, netKrw: p
      };
    }
    var g = gumroadCalc(p, platform === 'gumroad-discover' ? 'discover' : 'direct', rates);
    return {
      id: spec.id, label: spec.label, currency: spec.currency,
      price: p, fee: g.totalFee, net: g.net, effectiveRate: g.effectiveRate,
      priceKrw: p * fx, feeKrw: g.totalFee * fx, netKrw: g.net * fx
    };
  }

  function sideIncomeGoal(opts, rates) {
    var target = Math.max(0, Number(opts.targetNet) || 0);
    var fx = Number(opts.usdKrw) > 0 ? Number(opts.usdKrw) : rates.fx.usdKrw;
    var u = unitEconomics(opts.platform, opts.unitPrice, fx, rates);
    var valid = target > 0 && u.netKrw > 0;
    var count = valid ? Math.ceil(target / u.netKrw) : 0;
    return {
      valid: valid,
      target: target,
      platform: u.id,
      currency: u.currency,
      usdKrw: fx,
      unitPrice: u.price,
      unitFee: u.fee,
      unitNet: u.net,
      effectiveRate: u.effectiveRate,
      unitPriceKrw: u.priceKrw,
      unitFeeKrw: u.feeKrw,
      unitNetKrw: u.netKrw,
      count: count,
      monthlyRevenueKrw: count * u.priceKrw,
      monthlyFeeKrw: count * u.feeKrw,
      monthlyNetKrw: count * u.netKrw,
      surplusKrw: count * u.netKrw - target,
      perDay: count / 30
    };
  }

  /* 같은 원화 가치의 판매가 기준으로 4개 플랫폼을 나란히 비교 */
  function comparePlatforms(priceKrwBase, usdKrw, targetNet, rates) {
    var fx = Number(usdKrw) > 0 ? Number(usdKrw) : rates.fx.usdKrw;
    var base = Number(priceKrwBase) || 0;
    var list = ['kmong', 'gumroad-direct', 'gumroad-discover', 'direct'];
    var rows = [];
    for (var i = 0; i < list.length; i++) {
      var spec = platformSpec(list[i]);
      var price = spec.currency === 'USD' ? base / fx : base;
      var u = unitEconomics(list[i], price, fx, rates);
      rows.push({
        id: spec.id,
        label: spec.label,
        currency: spec.currency,
        price: u.price,
        priceKrw: u.priceKrw,
        feeKrw: u.feeKrw,
        netKrw: u.netKrw,
        effectiveRate: u.effectiveRate,
        count: (targetNet > 0 && u.netKrw > 0) ? Math.ceil(targetNet / u.netKrw) : null
      });
    }
    return rows;
  }

  return {
    roundWon: roundWon,
    roundUsd: roundUsd,
    kmongBracketRows: kmongBracketRows,
    kmongCalc: kmongCalc,
    kmongNetRounded: kmongNetRounded,
    kmongInverse: kmongInverse,
    gumroadCalc: gumroadCalc,
    gumroadInverse: gumroadInverse,
    platformSpec: platformSpec,
    unitEconomics: unitEconomics,
    sideIncomeGoal: sideIncomeGoal,
    comparePlatforms: comparePlatforms
  };
});
