/*
 * 셀러 원장 · ui.js
 * 세 계산기(크몽 · Gumroad · 부업 목표 역산)의 DOM 바인딩과 렌더링.
 * 모든 계산은 calc-core.js + data/rates.json 만 사용한다.
 */
(function () {
  'use strict';

  var CC = window.CreatorCalc;
  if (!CC) return;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function rootPath() { return document.body.getAttribute('data-root') || './'; }

  /* ---------------------------------------------------------------- *
   * Formatting helpers
   * ---------------------------------------------------------------- */
  function digits(str) { return String(str == null ? '' : str).replace(/[^0-9]/g, ''); }
  function parseKrw(str) {
    var d = digits(str);
    if (!d) return 0;
    var v = parseInt(d, 10);
    return isFinite(v) ? v : 0;
  }
  function parseUsd(str) {
    var s = String(str == null ? '' : str).replace(/[^0-9.]/g, '');
    var parts = s.split('.');
    if (parts.length > 2) s = parts[0] + '.' + parts.slice(1).join('');
    var v = parseFloat(s);
    return isFinite(v) && v > 0 ? v : 0;
  }
  function comma(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function won(n) { return comma(n) + '원'; }
  function negWon(n) { return '−' + comma(Math.abs(n)) + '원'; }
  function usd(n) {
    var neg = n < 0;
    var abs = Math.abs(n);
    var rounded = Math.round((abs + 1e-9) * 100) / 100;
    return (neg ? '−$' : '$') + rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function usdNeg(n) { return '−' + usd(Math.abs(n)); }
  function trimUsd(n) {
    var r = Math.round(n * 100) / 100;
    return String(r);
  }
  function pct(x) { return (Math.round(x * 10000 + 1e-9) / 100).toFixed(2) + '%'; }
  function fxText(v) {
    return (Math.round(v * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  function row(o) {
    var cls = 'ledger__row' + (o.cls ? ' ' + o.cls : '');
    var vcls = 'ledger__v' + (o.vcls ? ' ' + o.vcls : '');
    var sub = o.sub ? '<small>' + o.sub + '</small>' : '';
    return '<div class="' + cls + '"><div class="ledger__k"><span class="ledger__label">' + o.label + '</span>' + sub + '</div><span class="' + vcls + '">' + o.value + '</span></div>';
  }
  function subRow(label, value) {
    return '<div class="ledger__row ledger__row--sub"><span class="ledger__label">' + label + '</span><span class="ledger__v">' + value + '</span></div>';
  }
  function setPressed(container, attr, activeValue) {
    $$('[' + attr + ']', container).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute(attr) === activeValue));
    });
  }

  /* ---------------------------------------------------------------- *
   * 01 · 크몽 수수료 실수령 계산기
   * ---------------------------------------------------------------- */
  function initKmong(rates) {
    var state = { mode: 'net', netPrice: 39000, target: 1000000 };

    var input = $('#kmong-amount');
    var amountLabel = $('#kmong-amount-label');
    var modeBox = $('#kmong-mode');
    var chipsNet = $('#kmong-chips-net');
    var chipsInv = $('#kmong-chips-inverse');
    var resLabel = $('#kmong-result-label');
    var resAmount = $('#kmong-result-amount');
    var resUnit = $('#kmong-result-unit');
    var effEl = $('#kmong-effective');
    var subEl = $('#kmong-result-sub');
    var rowsEl = $('#kmong-rows');

    function fmtInput() {
      input.value = comma(state.mode === 'net' ? state.netPrice : state.target);
    }

    function render() {
      var isNet = state.mode === 'net';
      amountLabel.textContent = isNet ? '판매가' : '목표 실수령액';
      resLabel.textContent = isNet ? '실수령액 (예상)' : '필요 판매가';
      resUnit.textContent = '원';

      var c, hero, eff, sub;
      if (isNet) {
        c = CC.kmongCalc(state.netPrice, rates);
        if (c.valid) {
          hero = comma(c.netRounded);
          eff = '실효 수수료율 ' + pct(c.effectiveRate);
          sub = '판매가 ' + won(c.price) + ' 기준 · 총 공제 ' + won(c.totalFee);
        } else {
          hero = '0'; eff = '실효 수수료율 —'; sub = '판매가를 입력하면 실수령액을 계산합니다.';
        }
      } else {
        var inv = CC.kmongInverse(state.target, rates);
        if (inv.valid) {
          c = inv.calc;
          hero = comma(inv.price);
          eff = '실효 수수료율 ' + pct(c.effectiveRate);
          sub = '목표 ' + won(state.target) + ' 달성 기준 · 예상 실수령 ' + won(c.netRounded) + ' (여유 +' + won(inv.surplus) + ')';
        } else {
          c = CC.kmongCalc(0, rates);
          hero = '—'; eff = '실효 수수료율 —'; sub = '목표 실수령액을 입력하세요.';
        }
      }

      resAmount.textContent = hero;
      effEl.textContent = eff;
      subEl.textContent = sub;

      if (!c.valid) {
        rowsEl.innerHTML = row({ label: '판매가', value: '0원' });
        return;
      }

      var html = '';
      html += row({ label: '판매가', value: won(c.price) });
      html += row({ label: '서비스 이용료 <b>(A)</b>', sub: '누진 3구간 합산', value: negWon(c.serviceFee), vcls: 'is-neg' });
      c.bracketRows.forEach(function (b) {
        html += subRow(b.label + ' · ' + comma(b.taxable) + '원 × ' + (b.rate * 100).toFixed(1) + '%', negWon(b.fee));
      });
      html += row({ label: '결제망 이용료 <b>(B)</b>', sub: '판매가 × ' + (rates.kmong.paymentNetworkRate * 100).toFixed(1) + '%', value: negWon(c.networkFee), vcls: 'is-neg' });
      html += row({ label: '부가가치세 <b>(C)</b>', sub: '(A + B) × ' + (rates.kmong.vatRate * 100) + '%', value: negWon(c.vat), vcls: 'is-neg' });
      html += row({ label: '총 공제 (A + B + C)', value: negWon(c.totalFee), cls: 'ledger__row--subtotal' });
      html += row({ label: '실수령액', value: won(c.netRounded), cls: 'ledger__row--total' });
      rowsEl.innerHTML = html;
    }

    function setMode(mode) {
      if (state.mode === mode) return;
      state.mode = mode;
      setPressed(modeBox, 'data-mode', mode);
      chipsNet.hidden = mode !== 'net';
      chipsInv.hidden = mode !== 'inverse';
      fmtInput();
      render();
    }

    $$('[data-mode]', modeBox).forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });

    input.addEventListener('input', function () {
      var v = parseKrw(input.value);
      if (state.mode === 'net') state.netPrice = v; else state.target = v;
      input.value = v ? comma(v) : '';
      render();
    });
    input.addEventListener('focus', function () { input.select(); });

    function bindChips(group) {
      $$('button[data-set]', group).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var v = parseInt(btn.getAttribute('data-set'), 10) || 0;
          if (state.mode === 'net') state.netPrice = v; else state.target = v;
          fmtInput();
          render();
        });
      });
    }
    bindChips(chipsNet);
    bindChips(chipsInv);

    fmtInput();
    render();
  }

  /* ---------------------------------------------------------------- *
   * 02 · Gumroad 수수료 실수령 계산기
   * ---------------------------------------------------------------- */
  function initGumroad(rates) {
    var defaultFx = rates.fx.usdKrw;
    var state = { mode: 'net', channel: 'direct', netPrice: 19, target: 20, fx: defaultFx };

    var input = $('#gumroad-price');
    var amountLabel = $('#gumroad-price-label');
    var modeBox = $('#gumroad-mode');
    var channelBox = $('#gumroad-channel');
    var chipsNet = $('#gumroad-chips-net');
    var chipsInv = $('#gumroad-chips-inverse');
    var resLabel = $('#gumroad-result-label');
    var resAmount = $('#gumroad-result-amount');
    var effEl = $('#gumroad-effective');
    var subEl = $('#gumroad-result-sub');
    var rowsEl = $('#gumroad-rows');
    var fxInput = $('#gumroad-fx');
    var fxReset = $('#gumroad-fx-reset');
    var fxState = $('#gumroad-fx-state');

    function fmtInput() {
      input.value = state.mode === 'net' ? trimUsd(state.netPrice) : trimUsd(state.target);
    }
    function syncFxUI() {
      var custom = Math.abs(state.fx - defaultFx) > 0.005;
      fxInput.value = fxText(state.fx);
      fxInput.classList.toggle('is-custom', custom);
      if (fxState) fxState.textContent = custom ? '직접 입력 환율' : '기준 참고 환율 (' + rates.fx.asOf + ')';
    }

    function render() {
      var isNet = state.mode === 'net';
      amountLabel.textContent = isNet ? '판매가' : '목표 실수령액';
      resLabel.textContent = isNet ? '실수령액 (예상)' : '필요 판매가';

      var g, hero, eff, sub;
      if (isNet) {
        g = CC.gumroadCalc(state.netPrice, state.channel, rates);
        if (g.valid) {
          hero = usd(g.netRounded);
          eff = '실효 수수료율 ' + pct(g.effectiveRate);
          sub = (g.net < 0 ? '수수료가 판매가보다 큽니다 · ' : '') +
            '원화 참고 ≈ ₩' + (g.net < 0 ? '−' : '') + comma(Math.abs(g.net) * state.fx) +
            ' · 환율 ' + fxText(state.fx) + '원/$';
        } else {
          hero = '$0.00'; eff = '실효 수수료율 —'; sub = '판매가를 입력하면 실수령액을 계산합니다.';
        }
      } else {
        var inv = CC.gumroadInverse(state.target, state.channel, rates);
        if (inv.valid) {
          g = inv.calc;
          hero = usd(inv.price);
          eff = '실효 수수료율 ' + pct(g.effectiveRate);
          sub = '목표 ' + usd(inv.target) + ' 달성 기준 · 예상 실수령 ' + usd(g.netRounded) +
            ' (≈ ₩' + comma(g.net * state.fx) + ' · 여유 +' + usd(inv.surplus) + ')';
        } else {
          g = CC.gumroadCalc(0, state.channel, rates);
          hero = '—'; eff = '실효 수수료율 —'; sub = '목표 실수령액을 입력하세요.';
        }
      }

      resAmount.textContent = hero;
      effEl.textContent = eff;
      subEl.textContent = sub;

      if (!g.valid) {
        rowsEl.innerHTML = row({ label: '판매가', value: '$0.00' });
        return;
      }

      var html = '';
      html += row({ label: '판매가', value: usd(g.price) });
      if (g.mode === 'discover') {
        html += row({ label: 'Discover 마켓 수수료 (30%)', sub: '판매가 × 30% · 결제 처리 포함', value: usdNeg(g.platformFee), vcls: 'is-neg' });
      } else {
        html += row({ label: 'Gumroad 플랫폼 수수료 (10%)', sub: '판매가 × 10%', value: usdNeg(g.platformFee), vcls: 'is-neg' });
        html += row({ label: '판매당 고정 수수료', sub: '$0.50 per sale', value: usdNeg(g.platformFixed), vcls: 'is-neg' });
        html += row({ label: '카드 처리 수수료 (2.9%)', sub: '판매가 × 2.9%', value: usdNeg(g.cardFee), vcls: 'is-neg' });
        html += row({ label: '카드 처리 고정 수수료', sub: '$0.30 per sale', value: usdNeg(g.cardFixed), vcls: 'is-neg' });
      }
      html += row({ label: '총 공제', value: usdNeg(g.totalFee), cls: 'ledger__row--subtotal' });
      html += row({ label: '실수령액', value: usd(g.netRounded), cls: 'ledger__row--total' });
      html += row({
        label: '원화 환산 참고',
        sub: '환율 ' + fxText(state.fx) + '원/$ 적용' + (Math.abs(state.fx - defaultFx) > 0.005 ? ' · 직접 입력 환율' : ' · 기준 참고 환율'),
        value: (g.net < 0 ? '−₩' : '₩') + comma(Math.abs(g.net) * state.fx),
        cls: 'ledger__row--fx'
      });
      rowsEl.innerHTML = html;
    }

    function setMode(mode) {
      if (state.mode === mode) return;
      state.mode = mode;
      setPressed(modeBox, 'data-mode', mode);
      chipsNet.hidden = mode !== 'net';
      chipsInv.hidden = mode !== 'inverse';
      fmtInput();
      render();
    }

    $$('[data-mode]', modeBox).forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });
    $$('[data-channel]', channelBox).forEach(function (b) {
      b.addEventListener('click', function () {
        state.channel = b.getAttribute('data-channel');
        setPressed(channelBox, 'data-channel', state.channel);
        render();
      });
    });

    input.addEventListener('input', function () {
      var v = parseUsd(input.value);
      if (state.mode === 'net') state.netPrice = v; else state.target = v;
      render();
    });
    input.addEventListener('blur', function () { fmtInput(); });
    input.addEventListener('focus', function () { input.select(); });

    function bindChips(group) {
      $$('button[data-set]', group).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var v = parseUsd(btn.getAttribute('data-set'));
          if (state.mode === 'net') state.netPrice = v; else state.target = v;
          fmtInput();
          render();
        });
      });
    }
    bindChips(chipsNet);
    bindChips(chipsInv);

    fxInput.addEventListener('input', function () {
      var v = parseFloat(String(fxInput.value).replace(/[^0-9.]/g, ''));
      state.fx = (isFinite(v) && v > 0) ? v : defaultFx;
      fxInput.classList.toggle('is-custom', Math.abs(state.fx - defaultFx) > 0.005);
      if (fxState) fxState.textContent = Math.abs(state.fx - defaultFx) > 0.005 ? '직접 입력 환율' : '기준 참고 환율 (' + rates.fx.asOf + ')';
      render();
    });
    fxInput.addEventListener('blur', syncFxUI);
    fxReset.addEventListener('click', function () {
      state.fx = defaultFx;
      syncFxUI();
      render();
    });

    fmtInput();
    syncFxUI();
    render();
  }

  /* ---------------------------------------------------------------- *
   * 03 · 부업 목표 역산기
   * ---------------------------------------------------------------- */
  function currencyOf(platform) {
    return platform.indexOf('gumroad') === 0 ? 'USD' : 'KRW';
  }
  function platformLabel(platform) {
    switch (platform) {
      case 'kmong': return '크몽';
      case 'gumroad-direct': return 'Gumroad Direct';
      case 'gumroad-discover': return 'Gumroad Discover';
      case 'direct': return '직접 판매 (수수료 0%)';
      default: return platform;
    }
  }

  function initSideGoal(rates) {
    var defaultFx = rates.fx.usdKrw;
    var state = { goal: 1000000, platform: 'kmong', unitPrice: 39000, fx: defaultFx };

    var goalInput = $('#goal-amount');
    var goalChips = $('#goal-chips');
    var platformBox = $('#goal-platforms');
    var priceInput = $('#goal-price');
    var priceLabel = $('#goal-price-label');
    var pricePrefix = $('#goal-price-prefix');
    var priceUnit = $('#goal-price-unit');
    var priceChipsKrw = $('#goal-price-chips-krw');
    var priceChipsUsd = $('#goal-price-chips-usd');
    var fxRow = $('#goal-fx-row');
    var fxInput = $('#goal-fx');
    var fxReset = $('#goal-fx-reset');
    var fxState = $('#goal-fx-state');
    var resAmount = $('#goal-result-amount');
    var resUnit = $('#goal-result-unit');
    var effEl = $('#goal-effective');
    var subEl = $('#goal-result-sub');
    var rowsEl = $('#goal-rows');
    var compareBody = $('#goal-compare-body');
    var compareCaption = $('#goal-compare-caption');

    function fmtPriceInput() {
      if (currencyOf(state.platform) === 'KRW') priceInput.value = comma(state.unitPrice);
      else priceInput.value = trimUsd(state.unitPrice);
    }
    function syncFxUI() {
      var custom = Math.abs(state.fx - defaultFx) > 0.005;
      fxInput.value = fxText(state.fx);
      fxInput.classList.toggle('is-custom', custom);
      if (fxState) fxState.textContent = custom ? '직접 입력 환율' : '기준 참고 환율 (' + rates.fx.asOf + ')';
    }
    function syncPlatformUI() {
      var isUsd = currencyOf(state.platform) === 'USD';
      pricePrefix.textContent = isUsd ? '$' : '';
      pricePrefix.hidden = !isUsd;
      priceUnit.textContent = isUsd ? 'USD' : '원';
      priceChipsKrw.hidden = isUsd;
      priceChipsUsd.hidden = !isUsd;
      fxRow.hidden = !isUsd;
    }

    function render() {
      var s = CC.sideIncomeGoal({
        targetNet: state.goal,
        platform: state.platform,
        unitPrice: state.unitPrice,
        usdKrw: state.fx
      }, rates);

      resAmount.textContent = s.valid ? String(s.count) : '—';
      resUnit.textContent = '건 / 월';
      effEl.textContent = s.valid ? '실효 수수료율 ' + pct(s.effectiveRate) : '실효 수수료율 —';
      if (s.valid) {
        subEl.textContent = '건당 순수익 ' + won(s.unitNetKrw) + ' · 월 예상 실수령 ' + won(s.monthlyNetKrw) +
          ' (목표 대비 +' + won(s.surplusKrw) + ')';
      } else {
        subEl.textContent = state.goal <= 0 ? '월 목표 실수령액을 입력하세요.' : '건당 판매가를 입력하세요.';
      }

      if (!s.valid) {
        rowsEl.innerHTML = row({ label: '월 목표 실수령액', value: won(state.goal) });
        compareBody.innerHTML = '';
        compareCaption.textContent = '';
        return;
      }

      var cur = s.currency;
      var html = '';
      html += row({ label: '월 목표 실수령액', value: won(s.target) });
      html += row({ label: '판매 플랫폼', value: platformLabel(s.platform) });
      if (cur === 'USD') {
        html += row({ label: '건당 판매가', sub: '≈ ' + won(s.unitPriceKrw) + ' (환율 ' + fxText(s.usdKrw) + '원/$)', value: usd(s.unitPrice) });
        html += row({ label: '건당 수수료', sub: s.platform === 'gumroad-discover' ? 'Discover 30% · 결제 처리 포함' : '10% + $0.50 + 카드 2.9% + $0.30', value: negWon(s.unitFeeKrw), vcls: 'is-neg' });
      } else {
        html += row({ label: '건당 판매가', value: won(s.unitPrice) });
        html += row({
          label: '건당 수수료',
          sub: s.platform === 'direct' ? '수수료 0%' : '크몽 누진 3구간 + 결제망 3.3% + 부가세 10%',
          value: s.unitFeeKrw > 0 ? negWon(s.unitFeeKrw) : '0원',
          vcls: s.unitFeeKrw > 0 ? 'is-neg' : ''
        });
      }
      html += row({ label: '건당 순수익', value: won(s.unitNetKrw) });
      html += row({ label: '필요 판매 건수 (올림)', value: comma(s.count) + '건', cls: 'ledger__row--subtotal' });
      html += row({ label: '월 예상 매출', value: won(s.monthlyRevenueKrw) });
      html += row({ label: '월 총 수수료', value: s.monthlyFeeKrw > 0 ? negWon(s.monthlyFeeKrw) : '0원', vcls: s.monthlyFeeKrw > 0 ? 'is-neg' : '' });
      html += row({ label: '월 예상 실수령', value: won(s.monthlyNetKrw), cls: 'ledger__row--total' });
      html += row({ label: '목표 대비', value: '+' + won(s.surplusKrw), cls: 'ledger__row--fx' });
      html += row({ label: '하루 페이스 (30일 기준)', value: '약 ' + (s.perDay).toFixed(1) + '건', cls: 'ledger__row--soft' });
      rowsEl.innerHTML = html;

      /* 비교표 */
      var baseKrw = cur === 'USD' ? state.unitPrice * state.fx : state.unitPrice;
      var cmp = CC.comparePlatforms(baseKrw, state.fx, state.goal, rates);
      var links = { 'kmong': '../kmong-fee/', 'gumroad-direct': '../gumroad-fee/', 'gumroad-discover': '../gumroad-fee/' };
      var body = '';
      cmp.forEach(function (r) {
        var name = links[r.id] ? '<a href="' + links[r.id] + '">' + r.label + '</a>' : r.label;
        body += '<tr' + (r.id === s.platform ? ' class="is-highlight"' : '') + '>' +
          '<td>' + name + '</td>' +
          '<td>' + (r.feeKrw > 0 ? '−' + comma(r.feeKrw) + '원' : '0원') + '</td>' +
          '<td>' + comma(r.netKrw) + '원</td>' +
          '<td>' + pct(r.effectiveRate) + '</td>' +
          '<td><strong>' + (r.count == null ? '—' : comma(r.count) + '건') + '</strong></td>' +
          '</tr>';
      });
      compareBody.innerHTML = body;
      compareCaption.textContent = '같은 원화 가치 ' + won(baseKrw) + ' 상품 기준 · 환율 ' + fxText(state.fx) + '원/$ 적용 · 월 목표 ' + won(state.goal) + ' · 필요 건수는 올림(⌈⌉)';
    }

    /* 목표액 입력 */
    goalInput.addEventListener('input', function () {
      state.goal = parseKrw(goalInput.value);
      goalInput.value = state.goal ? comma(state.goal) : '';
      render();
    });
    goalInput.addEventListener('focus', function () { goalInput.select(); });
    $$('button[data-set]', goalChips).forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.goal = parseInt(btn.getAttribute('data-set'), 10) || 0;
        goalInput.value = comma(state.goal);
        render();
      });
    });

    /* 플랫폼 선택 */
    $$('input[name="goal-platform"]', platformBox).forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (!radio.checked) return;
        var next = radio.value;
        var oldCur = currencyOf(state.platform);
        var newCur = currencyOf(next);
        if (oldCur !== newCur) {
          if (newCur === 'USD') state.unitPrice = Math.round((state.unitPrice / state.fx) * 100) / 100;
          else state.unitPrice = Math.round(state.unitPrice * state.fx);
        }
        state.platform = next;
        syncPlatformUI();
        fmtPriceInput();
        render();
      });
    });

    /* 건당 판매가 입력 */
    priceInput.addEventListener('input', function () {
      if (currencyOf(state.platform) === 'KRW') {
        state.unitPrice = parseKrw(priceInput.value);
        priceInput.value = state.unitPrice ? comma(state.unitPrice) : '';
      } else {
        state.unitPrice = parseUsd(priceInput.value);
      }
      render();
    });
    priceInput.addEventListener('blur', function () { fmtPriceInput(); });
    priceInput.addEventListener('focus', function () { priceInput.select(); });

    function bindPriceChips(group) {
      $$('button[data-set]', group).forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.unitPrice = currencyOf(state.platform) === 'USD'
            ? parseUsd(btn.getAttribute('data-set'))
            : parseInt(btn.getAttribute('data-set'), 10) || 0;
          fmtPriceInput();
          render();
        });
      });
    }
    bindPriceChips(priceChipsKrw);
    bindPriceChips(priceChipsUsd);

    /* 환율 */
    fxInput.addEventListener('input', function () {
      var v = parseFloat(String(fxInput.value).replace(/[^0-9.]/g, ''));
      state.fx = (isFinite(v) && v > 0) ? v : defaultFx;
      fxInput.classList.toggle('is-custom', Math.abs(state.fx - defaultFx) > 0.005);
      if (fxState) fxState.textContent = Math.abs(state.fx - defaultFx) > 0.005 ? '직접 입력 환율' : '기준 참고 환율 (' + rates.fx.asOf + ')';
      render();
    });
    fxInput.addEventListener('blur', syncFxUI);
    fxReset.addEventListener('click', function () {
      state.fx = defaultFx;
      syncFxUI();
      render();
    });

    /* 초기 상태 */
    syncPlatformUI();
    syncFxUI();
    goalInput.value = comma(state.goal);
    fmtPriceInput();
    render();
  }

  /* ---------------------------------------------------------------- *
   * Boot
   * ---------------------------------------------------------------- */
  document.addEventListener('DOMContentLoaded', function () {
    var page = document.body.getAttribute('data-page');
    if (!page || page === 'hub' || page === 'notfound') {
      document.documentElement.setAttribute('data-calc-ready', '1');
      return;
    }
    fetch(rootPath() + 'data/rates.json', { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('rates.json HTTP ' + res.status);
        return res.json();
      })
      .then(function (rates) {
        if (page === 'kmong') initKmong(rates);
        else if (page === 'gumroad') initGumroad(rates);
        else if (page === 'goal') initSideGoal(rates);
        document.documentElement.setAttribute('data-calc-ready', '1');
      })
      .catch(function (err) {
        if (window.console) console.error('[seller-ledger] rates load failed:', err);
        document.documentElement.setAttribute('data-calc-error', '1');
        var note = document.getElementById('calc-load-error');
        if (note) note.hidden = false;
      });
  });
})();
