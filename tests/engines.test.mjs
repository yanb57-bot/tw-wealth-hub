import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function loadEngines() {
  const code = fs.readFileSync(path.join(repoRoot, 'js', 'engines.js'), 'utf8');
  const win = {};
  new Function('window', code)(win);
  return win.Engines;
}

const E = loadEngines();

// =========================================================================
// 1. Taiwan Tick Size & Price Formatting
// =========================================================================
test('getTwTickSize follows official TWSE/TPEx tick rules for ETFs and stocks', () => {
  assert.equal(E.getTwTickSize(25.5, 'ETF'), 0.01);
  assert.equal(E.getTwTickSize(49.99, 'ETF'), 0.01);
  assert.equal(E.getTwTickSize(50, 'ETF'), 0.05);
  assert.equal(E.getTwTickSize(120, 'ETF'), 0.05);

  assert.equal(E.getTwTickSize(8.5, 'STOCK'), 0.01);
  assert.equal(E.getTwTickSize(25, 'STOCK'), 0.05);
  assert.equal(E.getTwTickSize(75, 'STOCK'), 0.1);
  assert.equal(E.getTwTickSize(220, 'STOCK'), 0.5);
  assert.equal(E.getTwTickSize(650, 'STOCK'), 1);
  assert.equal(E.getTwTickSize(1050, 'STOCK'), 5);
});

test('roundToTwTick and fmtPrice align cleanly to legal tick steps', () => {
  assert.equal(E.roundToTwTick(89.23, 'ETF'), 89.25);
  assert.equal(E.roundToTwTick(26.156, 'ETF'), 26.16);
  assert.equal(E.roundToTwTick(1052.4, 'STOCK'), 1050);
  assert.equal(E.roundToTwTick(1053.0, 'STOCK'), 1055);
  assert.equal(E.fmtPrice(89.2, 'ETF'), '89.20');
  assert.equal(E.fmtPrice(1055, 'STOCK'), '1055');
});

// =========================================================================
// 2. Adjusted High H', Defense Tranches, Re-entry Paths & Signal Priority
// =========================================================================
test('calcAdjustedHigh accounts for forward split ratio and cash dividend', () => {
  // 200 / 2 - 1.5 = 98.5
  const hAdj = E.calcAdjustedHigh({ type: 'ETF', refHigh: 200, splitRatio: 2, div: 1.5, price: 95 });
  assert.equal(hAdj, 98.5);
});

test('getDefenseTranches splits defense shares across 3 batches and flags triggered tranches', () => {
  const stock = {
    code: '0050', name: '元大台灣50', type: 'ETF',
    shares: 10000, avgCost: 80, refHigh: 100, price: 92.5, ma20: 95,
    div: 0, splitRatio: 1, corePct: 50, defPct: 30, gridPct: 20,
    defenseModel: 'standard',
    grid: { upper: 105, lower: 90, count: 6, sharesPerGrid: 200, discount: 0.28, minFee: 1 },
  };
  const tranches = E.getDefenseTranches(stock);
  assert.equal(tranches.length, 3);
  assert.deepEqual(tranches.map(t => t.dropPct), [-4, -7, -10]);
  assert.deepEqual(tranches.map(t => t.triggerPrice), [96, 93, 90]);
  assert.equal(tranches.reduce((s, t) => s + t.shares, 0), 3000);
  assert.deepEqual(tranches.map(t => t.triggered), [true, true, false]);

  const sig = E.getStockSignal(stock);
  assert.equal(sig.level, 'defense');
  assert.match(sig.label, /2\/3/);

  const reentry = E.getReentryPaths(stock);
  assert.equal(reentry.pathC, 98.5); // H' * 98.5% anti-sell-early escape hatch
  assert.deepEqual(reentry.pathA.map(p => p.dropPct), [-12, -16, -20]);
});

test('getDefenseTranches uses highvol thresholds (-6/-10/-15%) for high volatility model', () => {
  const stock = {
    code: '2330', name: '台積電', type: 'STOCK',
    shares: 1000, avgCost: 900, refHigh: 1000, price: 980, ma20: 970,
    div: 0, splitRatio: 1, corePct: 45, defPct: 35, gridPct: 20,
    defenseModel: 'highvol',
    grid: { upper: 1050, lower: 950, count: 6, sharesPerGrid: 100, discount: 0.28, minFee: 1 },
  };
  const tranches = E.getDefenseTranches(stock);
  assert.deepEqual(tranches.map(t => t.dropPct), [-6, -10, -15]);
  assert.equal(tranches[0].triggerPrice, 940);
  assert.equal(E.getStockSignal(stock).level, 'ok');
});

// =========================================================================
// 3. Spiderweb Grid Metrics & Friction Cost
// =========================================================================
test('calcSpiderwebMetrics computes fees, ETF vs STOCK tax, minFee=0, and defense conflict', () => {
  const etfStock = {
    code: '0050', name: '元大台灣50', type: 'ETF',
    shares: 10000, avgCost: 80, refHigh: 100, price: 90, ma20: 90,
    div: 0, splitRatio: 1, corePct: 50, defPct: 30, gridPct: 20,
    defenseModel: 'standard',
    grid: { upper: 100, lower: 90, count: 5, sharesPerGrid: 1000, discount: 0.28, minFee: 0 },
  };
  const m = E.calcSpiderwebMetrics(etfStock);
  assert.equal(m.minFee, 0); // Regression test for minFee=0 falsy bug
  assert.equal(m.effectiveGrids, 5);
  assert.equal(m.isOddLot, false);
  assert.equal(m.rangeConflict, true); // lower 90 < def1Price 96
  // ETF sell tax is 0.1%
  const expectedSellTax = Math.floor((m.avgPrice + m.avgStep) * 1000 * 0.001);
  assert.equal(m.sellTax, expectedSellTax);
  assert.equal(m.netProfit, m.grossProfit - m.totalFriction);

  // Regular stock sell tax is 0.3%
  const regularStock = { ...etfStock, type: 'STOCK' };
  const mStock = E.calcSpiderwebMetrics(regularStock);
  assert.equal(mStock.sellTax, Math.floor((mStock.avgPrice + mStock.avgStep) * 1000 * 0.003));
  assert.ok(mStock.sellTax > m.sellTax);
});

test('smartAllocateStock avoids defense conflict and respects minFee threshold', () => {
  const raw = {
    code: '00878', name: '國泰永續高股息', type: 'ETF', category: '高息防禦',
    shares: 20000, avgCost: 20, refHigh: 23, price: 22, ma20: 21.8,
    div: 0, splitRatio: 1, corePct: 50, defPct: 30, gridPct: 20,
    defenseModel: 'standard',
    grid: { upper: 23, lower: 19, count: 6, sharesPerGrid: 100, discount: 0.28, minFee: 20 },
  };
  const allocated = E.smartAllocateStock(raw);
  const metrics = E.calcSpiderwebMetrics(allocated);
  assert.equal(allocated.corePct, 60);
  assert.equal(metrics.rangeConflict, false);
  assert.equal(metrics.hitMinFee, false);
});

// =========================================================================
// 4. Loan Amortization, Grace Period, Revolving & CBC Rate Adjustments
// =========================================================================
test('pmt and buildAmortizationSchedule fully amortize principal to 0 on final period', () => {
  // NT$10,000,000, 2.4% annual (0.2%/mo), 240 periods, 24-month grace
  const loan = {
    id: 'L1', name: '自住房貸', type: '一般房貸', enabled: true,
    amount: 10000000, origRate: 2.4, rateType: '機動',
    startDate: '2025-01-15', totalPeriods: 240, grace: 24, payDay: 15,
  };
  const snap = E.computeSingleLoanSnapshot(loan, '2026-06-20', 0);
  assert.equal(snap.paid, 17);
  assert.equal(snap.bal, 10000000); // Still in grace period
  assert.equal(snap.monthly, 20000); // 10,000,000 * 0.002
  assert.match(snap.status, /寬限期中/);

  const sched = E.buildAmortizationSchedule(snap);
  assert.equal(sched.isRevolving, false);
  assert.equal(sched.rows.length, 240);
  assert.equal(sched.rows[23].isGrace, true);
  assert.equal(sched.rows[24].isGrace, false);
  assert.equal(sched.rows[239].balance, 0);
});

test('computeLoanPaymentForMonth flags graceEndedThisMonth and reacts to CBC float rate hikes', () => {
  const floatLoan = {
    id: 'L1', name: '機動房貸', type: '一般房貸', enabled: true,
    amount: 6000000, origRate: 2.0, rateType: '機動',
    startDate: '2026-01-15', totalPeriods: 240, grace: 12, payDay: 15,
  };
  const fixedLoan = { ...floatLoan, id: 'L2', rateType: '固定' };

  // Month 12 (2027-01): last grace month
  const m12 = E.computeLoanPaymentForMonth(floatLoan, 2027, 1, 0);
  assert.equal(m12.status, 'grace');
  assert.equal(m12.graceEndedThisMonth, false);
  assert.equal(m12.pay, 10000);

  // Month 13 (2027-02): first amortization month
  const m13Base = E.computeLoanPaymentForMonth(floatLoan, 2027, 2, 0);
  assert.equal(m13Base.status, 'amort');
  assert.equal(m13Base.graceEndedThisMonth, true);

  // +0.5% hike increases floating loan payment, leaves fixed loan unchanged
  const m13HikeFloat = E.computeLoanPaymentForMonth(floatLoan, 2027, 2, 0.5);
  const m13HikeFixed = E.computeLoanPaymentForMonth(fixedLoan, 2027, 2, 0.5);
  assert.ok(m13HikeFloat.pay > m13Base.pay);
  assert.equal(m13HikeFixed.pay, m13Base.pay);
});

test('revolving mortgage pays interest only and keeps full principal balance', () => {
  const rev = {
    id: 'L3', name: '理財型房貸', type: '理財型房貸', enabled: true,
    amount: 3000000, origRate: 2.4, rateType: '機動',
    startDate: '2025-01-10', totalPeriods: 120, grace: 0, payDay: 10,
  };
  const snap = E.computeSingleLoanSnapshot(rev, '2026-12-25', 0);
  assert.equal(snap.bal, 3000000);
  assert.equal(snap.monthly, 6000);
  const sched = E.buildAmortizationSchedule(snap);
  assert.equal(sched.isRevolving, true);
  assert.equal(sched.monthlyInterest, 6000);
});

// =========================================================================
// 5. Dividend Tax (54C), 8.5% Credit Cap (NT$80,000) & 2nd-Gen NHI (2.11%)
// =========================================================================
test('computeDividendsAndTax enforces NT$20,000 2nd-Gen NHI threshold and NT$80,000 credit cap', () => {
  const cfg = {
    postSwapTargetCode: '00919',
    postSwapLots406A: 200, // 200 lots * 1000 * 0.5 = NT$100,000/mo -> 1.2M/yr
    c54CalcMode: 'perEtf',
    c54RatioPct: 50,
    taxRatePct: 5,
    includeJanDoubleBonus: false,
    etfs: [
      // 100% 54C: monthly 54C = 100,000 >= 20,000 -> NHI = 2,110/mo, annual 54C = 1,200,000 -> 8.5% credit = 102,000 capped at 80,000
      { code: '00919', name: '群益台灣精選高息', lots: 200, divPerShare: 0.5, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], c54Pct: 100, c5aPct: 0, isJanOldBonus: false },
      // 0% 54C (overseas bond ETF): exempt from 2nd-Gen NHI regardless of payout size
      { code: '00687B', name: '國泰20年美債', lots: 100, divPerShare: 0.35, months: [1, 4, 7, 10], c54Pct: 0, c5aPct: 0, isJanOldBonus: false },
      // 50% 54C with single payout 30,000 -> 54C = 15,000 < 20,000 -> NHI = 0
      { code: '00878', name: '國泰永續高股息', lots: 60, divPerShare: 0.5, months: [2, 5, 8, 11], c54Pct: 50, c5aPct: 0, isJanOldBonus: false },
    ],
  };

  const res = E.computeDividendsAndTax(cfg);
  assert.equal(res.postMonthly, 100000);
  assert.equal(res.postNormalNhiAnnual, Math.round(100000 * 0.0211) * 12);

  const bondDetail = res.etfTaxDetails.find(x => x.code === '00687B');
  assert.equal(bondDetail.singleNhi, 0);
  assert.equal(bondDetail.maxFreeLots, null); // Overseas exempt = unlimited lots

  const etf878 = res.etfTaxDetails.find(x => x.code === '00878');
  assert.equal(etf878.singlePayout, 30000);
  assert.equal(etf878.single54C, 15000);
  assert.equal(etf878.singleNhi, 0); // Below 20,000 threshold

  const combinedTaxRow = res.taxRows[2];
  assert.equal(combinedTaxRow.taxable54C, 1200000);
  assert.equal(combinedTaxRow.credit85, 80000); // Capped at NT$80,000
  assert.equal(combinedTaxRow.hitCap, true);
  assert.equal(combinedTaxRow.incomeTax, 60000); // 1,200,000 * 5%
});

// =========================================================================
// 6. Cashflow Clash & Lv.2 Reserve Milestone
// =========================================================================
test('computeCashflowClash tracks monthly net cash, Jan double bonus, and Lv.2 reserve month', () => {
  const state = {
    loanParams: { baseDate: '2026-12-25', stressSteps: 0, monthlyDividend: 0, kpiDivSource: 'postNormal' },
    cbcRecords: [],
    loans: [
      { id: 'L1', name: '房貸', type: '一般房貸', enabled: true, amount: 3000000, origRate: 2.0, rateType: '固定', startDate: '2026-01-15', totalPeriods: 240, grace: 24, payDay: 15 },
    ],
    dividendConfig: {
      clashYear: 2027,
      clashMode: 'postActual',
      deductNhiInClash: true,
      initialPool: 500000,
      lv2Threshold: 550000,
      postSwapTargetCode: '00406A',
      postSwapLots406A: 200, // 200 * 1000 * 0.1 = 20,000/mo
      c54CalcMode: 'perEtf',
      c54RatioPct: 50,
      taxRatePct: 5,
      includeJanDoubleBonus: true,
      etfs: [
        { code: '00406A', name: '月配測試', lots: 200, divPerShare: 0.1, months: [1,2,3,4,5,6,7,8,9,10,11,12], c54Pct: 50, isJanOldBonus: false },
        { code: '00919', name: '舊倉加碼', lots: 50, divPerShare: 0.6, months: [1,4,7,10], c54Pct: 40, isJanOldBonus: true },
      ],
    },
  };
  const divRes = E.computeDividendsAndTax(state.dividendConfig);
  const loanRes = E.computeLoans(state, divRes);
  const clash = E.computeCashflowClash(state, divRes, loanRes);

  assert.equal(clash.months.length, 12);
  assert.equal(clash.months[0].hasJanBonus, true);
  assert.equal(clash.months[0].grossDiv, 20000 + 30000); // 20k normal + 30k Jan bonus
  assert.equal(clash.months[0].totalLoanPay, 5000); // 3,000,000 * 2% / 12
  assert.equal(clash.firstLv2Month, 2); // Month 1 ends at 545,000; Month 2 reaches 560,000 >= 550,000
  assert.equal(clash.deficitMonths, 0);
});

// =========================================================================
// 7. Data Health Diagnostics Engine (computeDataHealth)
// =========================================================================
test('computeDataHealth reports healthy green status on weekend with Friday snapshot', () => {
  const state = {
    syncConfig: {
      snapshotUpdatedAt: '2026-12-25T18:30:00+08:00', // Friday evening
      lastSyncTime: '2026/12/25 18:30',
    },
    stocks: [
      { code: '0050', price: 89.25, div: 0.6, exDate: '2026-07-21' },
    ],
    dividendConfig: {
      postSwapTargetCode: '00919',
      c54RatioPct: 50,
      etfs: [
        { code: '00919', lots: 10, divPerShare: 0.54, c54Pct: 35, lastExDate: '2026-12-16' },
      ],
    },
    cbcOnline: { history: [{ date: '2026-12-18', rate: 2.125 }] },
  };

  // Sunday afternoon -> 0 trading days elapsed -> NOT stale!
  const health = E.computeDataHealth(state, '2026-12-27T15:00:00+08:00');
  assert.equal(health.status, 'ok');
  assert.equal(health.isStale, false);
  assert.equal(health.warningCount, 0);
});

test('computeDataHealth flags stale snapshots, missing 54C, missing ex-dates, and zero prices', () => {
  const state = {
    syncConfig: {
      snapshotUpdatedAt: '2026-12-21T14:15:00+08:00', // Monday
      lastSyncTime: '2026/12/21 14:15',
    },
    stocks: [
      { code: '2308', price: 0, div: 11.6, exDate: '' },
    ],
    dividendConfig: {
      postSwapTargetCode: '00406A',
      c54RatioPct: 50,
      etfs: [
        { code: '00406A', lots: 10, divPerShare: 0.138, c54Pct: null, lastExDate: '' },
      ],
    },
    cbcOnline: { history: [] },
  };

  // Thursday -> 3 trading days elapsed -> stale!
  const health = E.computeDataHealth(state, '2026-12-24T16:00:00+08:00');
  assert.equal(health.status, 'danger'); // Because price == 0 is danger
  assert.equal(health.isStale, true);
  assert.deepEqual(health.missingPriceStocks, ['2308']);
  assert.deepEqual(health.missingExDateStocks, ['2308']);
  assert.deepEqual(health.missing54cEtfs, ['00406A']);
  assert.deepEqual(health.missingEtfExDate, ['00406A']);
  assert.ok(health.items.some(i => i.category === 'cbc'));
});

// =========================================================================
// 8. Mobile Calendar (.ics / RFC 5545) Reminder Export Engine
// =========================================================================
test('collectCalendarEvents collects announced/estimated dividends, loan paydays, and grace-end alerts', () => {
  const state = {
    loanParams: { baseDate: '2026-12-26', stressSteps: 0 },
    cbcRecords: [],
    stocks: [
      { code: '2330', name: '台積電', shares: 1000, div: 7.0, exDate: '2027-03-18' },
    ],
    loans: [
      // Month 13 = 2027-02 -> grace ends in Feb 2027, payDay 31 clamps to 2027-02-28
      { id: 'L01', name: '自住房貸', type: '一般房貸', enabled: true, amount: 6000000, origRate: 2.0, rateType: '固定', startDate: '2026-01-15', totalPeriods: 240, grace: 12, payDay: 31 },
      { id: 'L99', name: '已停用貸款', type: '信用貸款', enabled: false, amount: 500000, origRate: 3.0, rateType: '固定', startDate: '2026-01-15', totalPeriods: 60, grace: 0, payDay: 10 },
    ],
    dividendConfig: {
      postSwapTargetCode: '00919',
      etfs: [
        { code: '00919', name: '群益台灣精選高息', lots: 30, divPerShare: 1.25, months: [1, 4, 7, 10], lastExDate: '2026-12-16', lastPayDate: '2027-01-13' },
      ],
    },
  };

  const events = E.collectCalendarEvents(state, {
    baseDate: '2026-12-26',
    monthsAhead: 4, // Dec 2026 .. Mar 2027
    includeExDiv: true,
    includePayDiv: true,
    includeEstimatedDivs: true,
    includeLoanPay: true,
    includeGraceEnd: true,
  });

  // Announced Jan 2027 payout for 00919 should appear once (not duplicated by estimated)
  const janPays = events.filter(e => e.category === 'pay_div' && e.date.startsWith('2027-01'));
  assert.equal(janPays.length, 1);
  assert.equal(janPays[0].date, '2027-01-13');
  assert.equal(janPays[0].estimated, false);

  // Stock 2330 explicit future exDate in Mar 2027 included
  assert.ok(events.some(e => e.category === 'ex_div' && e.date === '2027-03-18' && e.title.includes('2330')));

  // Disabled loan L99 excluded; active loan L01 Feb 2027 clamps day 31 -> Feb 28 & flags grace_end
  assert.equal(events.some(e => e.uid.includes('L99')), false);
  const febGrace = events.find(e => e.category === 'grace_end' && e.date === '2027-02-28');
  assert.ok(febGrace, 'Expected grace_end reminder on 2027-02-28');
  const febLoan = events.find(e => e.category === 'loan_pay' && e.date === '2027-02-28');
  assert.ok(febLoan, 'Expected loan_pay reminder on 2027-02-28');
});

test('generateIcsCalendar emits valid RFC 5545 CRLF output, alarms, escaping, and <=75-octet UTF-8 folding', () => {
  const events = [
    {
      uid: 'loan-pay-L01-20270131@tw-wealth-hub',
      date: '2027-01-31',
      category: 'loan_pay',
      title: '🏦 [貸款扣款] L01 一般房貸, 富邦銀行; NT$25,000',
      description: '第一行提醒\n第二行：請確認帳戶餘額充足，避免扣款失敗影響信用評分與配息對撞現金流。',
    },
  ];

  const ics = E.generateIcsCalendar(events, {
    remindDaysBefore: 3,
    nowUtc: new Date('2026-12-26T02:00:00Z'),
  });

  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270131\r\n'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20270201\r\n')); // Month rollover!
  assert.ok(ics.includes('TRIGGER;RELATED=START:-P2DT15H\r\n')); // 3 days before at 09:00 AM
  assert.ok(ics.includes('\\,') && ics.includes('\\;') && ics.includes('\\n'));

  // Every physical CRLF line must be <= 75 UTF-8 bytes
  const rawLines = ics.split('\r\n');
  for (const line of rawLines) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `Line exceeded 75 UTF-8 octets: ${line}`);
  }

  // Disabled alarm option (-1) omits VALARM block
  const icsNoAlarm = E.generateIcsCalendar(events, { remindDaysBefore: -1 });
  assert.equal(icsNoAlarm.includes('BEGIN:VALARM'), false);
});

// =========================================================================
// 9. Daily Price Change (Red Up / Green Down) & ETF Premium/Discount
// =========================================================================
test('calcDailyChange classifies up (text-up red), down (text-down green), and flat accurately', () => {
  const up = E.calcDailyChange({ price: 89.25, prevClose: 87.05 });
  assert.equal(up.direction, 'up');
  assert.equal(up.cssClass, 'text-up');
  assert.equal(up.change, 2.2);
  assert.ok(Math.abs(up.changePct - (2.2 / 87.05) * 100) < 1e-6);

  const down = E.calcDailyChange({ price: 25.8, prevClose: 26.2 });
  assert.equal(down.direction, 'down');
  assert.equal(down.cssClass, 'text-down');
  assert.equal(down.change, -0.4);

  const flat = E.calcDailyChange({ price: 50, prevClose: 50 });
  assert.equal(flat.direction, 'flat');
  assert.equal(flat.cssClass, '');
});

test('calcPremiumDiscount calculates live ETF premium/discount and warns on high premium', () => {
  const prem = E.calcPremiumDiscount({ type: 'ETF', price: 89.25, nav: 89.07 });
  assert.equal(prem.isPremium, true);
  assert.equal(prem.pct, 0.2);
  assert.equal(prem.label, '溢價 +0.20%');
  assert.equal(prem.badgeClass, 'badge-warn');

  const highPrem = E.calcPremiumDiscount({ type: 'ETF', price: 102, nav: 100 });
  assert.equal(highPrem.badgeClass, 'badge-danger');

  const disc = E.calcPremiumDiscount({ type: 'ETF', price: 26.16, nav: 26.27 });
  assert.equal(disc.isDiscount, true);
  assert.equal(disc.label, '折價 -0.42%');
  assert.equal(disc.badgeClass, 'badge-ok');

  // Regular individual stock has no ETF premium/discount
  assert.equal(E.calcPremiumDiscount({ type: 'STOCK', price: 2120, nav: 2000 }), null);
});

// =========================================================================
// 10. Operational Stage Indicator (Grid / Defense Trim / Re-entry Paths)
// =========================================================================
test('getStockStage identifies grid slot, defense batches, Path A deep reentry, and Path B/C right-side reentry', () => {
  const baseStock = {
    code: '0050', name: '元大台灣50', type: 'ETF',
    shares: 10000, avgCost: 85, refHigh: 100, price: 98, ma20: 96,
    div: 0, splitRatio: 1, corePct: 50, defPct: 30, gridPct: 20,
    defenseModel: 'standard', // defense: 96, 93, 90; pathA: 88, 84, 80; pathC: 98.5
    grid: { upper: 102, lower: 96, count: 6, sharesPerGrid: 200, discount: 0.28, minFee: 1 },
  };

  // 1. Inside spiderweb grid (98 is between 96 and 102, above defense1=96)
  const stGrid = E.getStockStage(baseStock, []);
  assert.equal(stGrid.phase, 'grid');
  assert.ok(stGrid.stageTitle.includes('蛛網套利中'));
  assert.equal(stGrid.gridStep.total, 6);
  assert.equal(stGrid.targetSubTab, 'spiderweb');

  // 2. Defense trimming batch 2 (price 92.5 <= 93, > 90)
  const stDef2 = E.getStockStage({ ...baseStock, price: 92.5 }, []);
  assert.equal(stDef2.phase, 'defense');
  assert.equal(stDef2.defenseBatch, 2);
  assert.ok(stDef2.stageTitle.includes('第 2/3 批'));

  // 3. Left-side deep pullback reentry Path A step 2 (price 83.5 <= 84, > 80)
  const stPathA2 = E.getStockStage({ ...baseStock, price: 83.5 }, []);
  assert.equal(stPathA2.phase, 'reentry');
  assert.equal(stPathA2.reentryPath, 'A2');
  assert.ok(stPathA2.stageTitle.includes('左側深跌接回'));
  const sigPathA2 = E.getStockSignal({ ...baseStock, price: 83.5 }, []);
  assert.equal(sigPathA2.level, 'reentry');
  assert.equal(sigPathA2.label, '🔵 左側接回 (2/3)');

  // 4. Right-side reentry Path C escape hatch when ledger has prior defense trim
  const ledgerWithDefTrim = [{ code: '0050', layer: '防禦', side: '賣出', shares: 1000 }];
  const stPathC = E.getStockStage({ ...baseStock, price: 99 }, ledgerWithDefTrim);
  assert.equal(stPathC.phase, 'reentry');
  assert.equal(stPathC.reentryPath, 'C');
  assert.equal(stPathC.hasDefenseOut, true);
  assert.ok(stPathC.stageTitle.includes('逃生門'));
  assert.equal(E.getStockSignal({ ...baseStock, price: 99 }, ledgerWithDefTrim).label, '🚪 逃生門接回');

  // 5. Right-side reentry Path B (above 20MA+1% = 96.96, below pathC 98.5) when ledger has defense trim
  const stPathB = E.getStockStage({ ...baseStock, price: 97.5 }, ledgerWithDefTrim);
  assert.equal(stPathB.phase, 'reentry');
  assert.equal(stPathB.reentryPath, 'B');
  assert.ok(stPathB.stageTitle.includes('路徑B'));
  assert.equal(E.getStockSignal({ ...baseStock, price: 97.5 }, ledgerWithDefTrim).label, '🚪 站穩20MA接回');
});

// =========================================================================
// 11. Three Safe Investment & Risk-Control Strategy Engines
// =========================================================================
test('computeWaterfallAndStress determines Lv.1/Lv.2 zone and calculates dual-shock runway', () => {
  const loanRes = {
    totals: { monthly: 50000, floatingBal: 12000000 },
    kpiMonthlyDiv: 60000,
  };
  const portSum = { ledger: { totalCashPool: 100000 } };

  // Survival zone: total reserve = 200k < Lv.1 (6 * 50k = 300k) -> 100% to reserve
  const survState = {
    dividendConfig: { initialPool: 100000 },
    strategyConfig: { lv1Months: 6, lv2Months: 12, divHaircutPct: 30, extraHikeSteps: 2 },
  };
  const rSurv = E.computeWaterfallAndStress(survState, {}, loanRes, portSum);
  assert.equal(rSurv.zone, 'survival');
  assert.equal(rSurv.split.toReservePct, 100);
  assert.equal(rSurv.lv1Amt, 300000);
  assert.equal(rSurv.lv2Amt, 600000);
  // Stressed div = 60,000 * 0.7 = 42,000; extra loan = 12M * 0.5% / 12 = 5,000 -> 55,000; net = -13,000
  assert.equal(rSurv.stress.stressedMonthlyDiv, 42000);
  assert.equal(rSurv.stress.stressedMonthlyLoan, 55000);
  assert.equal(rSurv.stress.stressedNetMonthly, -13000);
  assert.equal(rSurv.stress.runwayMonths, Math.floor(200000 / 13000));

  // Buffer zone: total reserve = 450k (between 300k and 600k) -> 50% reserve / 50% core
  const bufState = { ...survState, dividendConfig: { initialPool: 350000 } };
  const rBuf = E.computeWaterfallAndStress(bufState, {}, loanRes, portSum);
  assert.equal(rBuf.zone, 'buffer');
  assert.equal(rBuf.split.toReservePct, 50);
  assert.equal(rBuf.split.toCorePct, 50);

  // Surplus zone: total reserve = 750k >= 600k -> surplusAboveLv2 = 150k
  const surpState = { ...survState, dividendConfig: { initialPool: 650000 } };
  const rSurp = E.computeWaterfallAndStress(surpState, {}, loanRes, portSum);
  assert.equal(rSurp.zone, 'surplus');
  assert.equal(rSurp.surplusAboveLv2, 150000);
});

test('computeCarrySpreadDecision recommends prepaying high-rate loan when after-tax spread is below guardrail', () => {
  const state = {
    strategyConfig: { idleCashAmount: 200000, minSafeSpreadPct: 2.0, carryTargetEtfCode: '0050' },
    dividendConfig: {
      taxRatePct: 12,
      c54RatioPct: 50,
      postSwapTargetCode: '0050',
      etfs: [
        { code: '0050', name: '元大台灣50', lastPrice: 100, divPerShare: 2.0, months: [1, 7], c54Pct: 100 }, // 4% gross
      ],
    },
    stocks: [],
  };
  const loanRes = {
    totals: { weightedRate: 3.0 },
    items: [
      { id: 'L01', name: '房貸', enabled: true, bal: 5000000, effRate: 2.2 },
      { id: 'L06', name: '高利信貸', enabled: true, bal: 1000000, effRate: 4.0 },
    ],
  };
  const res = E.computeCarrySpreadDecision(state, { etfTaxDetails: [] }, loanRes, { ledger: { defenseCash: 50000 } });
  assert.equal(res.highestLoan.id, 'L06');
  assert.equal(res.planA.annualSave, 8000); // 200k * 4%
  assert.equal(res.verdict, 'prepay'); // After-tax yield (~3.86%) - 4.0% < 2.0% guardrail
  assert.ok(res.spreadVsHighestPct < 2.0);
});

test('computeRebalancePlan detects drift beyond threshold and blocks buying high-premium ETFs', () => {
  const state = {
    strategyConfig: {
      rebalanceThresholdPct: 5,
      maxBuyPremiumPct: 1.0,
      rebalanceTargets: { market: 40, dividend: 30, growth: 20, cashBond: 10 },
    },
    stocks: [
      // Growth heavily overweight (70% of 1M = 700k vs 20% target)
      { id: 's1', code: '2330', name: '台積電', type: 'STOCK', category: '半導體權值', price: 1000, shares: 700 },
      // Market underweight (10% vs 40% target), AND has high +1.5% premium -> should be flagged!
      { id: 's2', code: '0050', name: '元大台灣50', type: 'ETF', category: '大盤市值', price: 101.5, nav: 100, shares: 1000 },
      // Dividend underweight (10% vs 30% target), at discount -0.5% -> green-lit!
      { id: 's3', code: '00878', name: '國泰永續高股息', type: 'ETF', category: '高息防禦', price: 24.875, nav: 25, shares: 4000 },
    ],
  };
  const portSum = { ledger: { totalCashPool: 100000 } }; // cashBond = 10% (on target!)
  const plan = E.computeRebalancePlan(state, portSum);
  assert.equal(plan.needsRebalance, true);

  const growthAct = plan.actions.find(a => a.bucketId === 'growth');
  assert.equal(growthAct.action, 'TRIM');

  const marketAct = plan.actions.find(a => a.bucketId === 'market');
  assert.equal(marketAct.action, 'ADD');
  assert.equal(marketAct.blockedByPremium, true); // 0050 premium +1.5% >= 1.0%!

  const divAct = plan.actions.find(a => a.bucketId === 'dividend');
  assert.equal(divAct.action, 'ADD');
  assert.equal(divAct.blockedByPremium, false); // 00878 discount -0.5%!
  assert.equal(plan.highPremiumEtfs.length, 1);
  assert.equal(plan.highPremiumEtfs[0].code, '0050');
});

// =========================================================================
// 12. Moving Average Position (20MA Monthly / 60MA Quarterly / 240MA Yearly)
// =========================================================================
test('calcMaPosition classifies bull alignment, partial pullbacks, bear zone, and newly listed ETFs', () => {
  // 1. Bullish alignment above all 3 MAs
  const bull = E.calcMaPosition({ type: 'ETF', price: 100, ma20: 96, ma60: 92, ma240: 80 });
  assert.equal(bull.aboveCount, 3);
  assert.equal(bull.m20.above, true);
  assert.equal(bull.m60.above, true);
  assert.equal(bull.m240.above, true);
  assert.ok(bull.stance.includes('多頭排列'));

  // 2. Below 20MA & 60MA, holding 240MA yearly line
  const holdYear = E.calcMaPosition({ type: 'STOCK', price: 2120, ma20: 2150, ma60: 2200, ma240: 1850 });
  assert.equal(holdYear.aboveCount, 1);
  assert.equal(holdYear.m20.above, false);
  assert.equal(holdYear.m60.above, false);
  assert.equal(holdYear.m240.above, true);
  assert.ok(holdYear.stance.includes('回測年線'));

  // 3. Below all 3 MAs
  const bear = E.calcMaPosition({ type: 'ETF', price: 20, ma20: 22, ma60: 24, ma240: 25 });
  assert.equal(bear.aboveCount, 0);
  assert.ok(bear.stance.includes('三線之下'));

  // 4. Newly listed ETF without 240MA yet
  const partial = E.calcMaPosition({ type: 'ETF', price: 11.05, ma20: 10.66, ma60: 10.50, ma240: null });
  assert.equal(partial.availableCount, 2);
  assert.equal(partial.aboveCount, 2);
  assert.equal(partial.m240.available, false);
  assert.ok(partial.stance.includes('站上均線'));
});

// =========================================================================
// 13. Spiderweb Entry Timing Signals, Geometric Spacing & Keep-Shares Mode
// =========================================================================
test('calcSpiderwebMetrics supports geometric spacing, keep_shares profit retention, and 20% tier auto-sizing', () => {
  const base = {
    code: '0050', name: '元大台灣50', type: 'ETF', category: '大盤市值',
    shares: 20000, price: 100, refHigh: 102, div: 0, splitRatio: 1,
    corePct: 50, defPct: 30, gridPct: 20, defenseModel: 'standard',
    grid: { upper: 120, lower: 99, count: 6, sharesPerGrid: 1000, discount: 0.28, minFee: 1, spacingMode: 'geometric', profitMode: 'keep_shares' },
  };
  const m = E.calcSpiderwebMetrics(base);
  assert.equal(m.spacingMode, 'geometric');
  assert.equal(m.profitMode, 'keep_shares');
  assert.ok(m.avgStepPct > 3.0 && m.avgStepPct < 3.6, `expected ~3.26% geometric step, got ${m.avgStepPct}`);
  // Keep shares: buying 1000 shares, selling fewer shares to retain net profit as free shares
  assert.ok(m.sellSharesPerGrid < m.sharesPerGrid, 'keep_shares should sell fewer shares than bought');
  assert.ok(m.retainedSharesPerRound > 0, 'keep_shares should retain positive free shares per round');
  assert.equal(m.sellSharesPerGrid + m.retainedSharesPerRound, m.sharesPerGrid);
  // Suggested shares: 20% of 20,000 = 4,000 grid shares / ceil(6/2)=3 slots = 1333 -> snapped cleanly to 1000
  assert.equal(m.suggestedSharesPerGrid, 1000);
});

test('calcSpiderwebEntrySignal applies 4-filter guardrails (defense, range, MA bear, ETF premium) and detects near buy/sell', () => {
  // 1. Healthy box near buy level (nextBuy = 98, price = 98.5 -> 0.51% above nextBuy)
  const nearBuyStk = {
    code: '0050', name: '元大台灣50', type: 'ETF',
    shares: 10000, price: 98.5, refHigh: 101, ma20: 97, ma60: 95, ma240: 88, nav: 98.4,
    div: 0, splitRatio: 1, corePct: 50, defPct: 30, gridPct: 20, defenseModel: 'standard',
    grid: { upper: 106, lower: 98, count: 4, sharesPerGrid: 500, discount: 0.28, minFee: 1 },
  };
  const sigBuy = E.calcSpiderwebEntrySignal(nearBuyStk, []);
  assert.equal(sigBuy.status, 'near_buy');
  assert.equal(sigBuy.canOperate, true);
  assert.ok(sigBuy.compactLabel.includes('逼近低買'));

  // 2. High ETF premium (+2.0%) -> caution_filter even inside healthy range
  const highPremStk = { ...nearBuyStk, price: 101, nav: 99 };
  const sigPrem = E.calcSpiderwebEntrySignal(highPremStk, []);
  assert.equal(sigPrem.status, 'caution_filter');
  assert.equal(sigPrem.premiumOk, false);
  assert.ok(sigPrem.compactLabel.includes('高溢價'));

  // 3. Full bear breakdown below all 3 MAs -> caution_filter
  const bearStk = { ...nearBuyStk, price: 99, ma20: 102, ma60: 105, ma240: 110, nav: 99 };
  const sigBear = E.calcSpiderwebEntrySignal(bearStk, []);
  assert.equal(sigBear.status, 'caution_filter');
  assert.equal(sigBear.maHealthy, false);
  assert.ok(sigBear.compactLabel.includes('空頭'));

  // 4. Dropped into defense zone (-5% from refHigh=101 -> <= 96.95) -> pause_defense
  const defStk = { ...nearBuyStk, price: 95, nav: 95 };
  const sigDef = E.calcSpiderwebEntrySignal(defStk, []);
  assert.equal(sigDef.status, 'pause_defense');
  assert.equal(sigDef.canOperate, false);
});

// =========================================================================
// 14. Total Return & Fill-Dividend Progress, Backup Reminder & Action Center
// =========================================================================
test('calcTotalReturnAndFill calculates ledger vs trailing total return and all fill-dividend states', () => {
  const today = '2026-12-26';

  // 1. Filled via fillStatus + real ledger dividends prioritized over trailing 1y
  const stkFilled = {
    code: '00919', name: '群益台灣精選高息', type: 'ETF',
    shares: 10000, avgCost: 25, price: 24.8, div: 0.72, exDate: '2026-12-16',
    annualDivPerShare: 2.88,
    fillStatus: { exDate: '2026-12-16', div: 0.72, preExClose: 25.0, exRefPrice: 24.28, filled: true, fillDate: '2026-12-22', fillDays: 4 },
  };
  const ledger = [{ code: '00919', layer: '配息', amount: 15000 }];
  const r1 = E.calcTotalReturnAndFill(stkFilled, ledger, null, today);
  assert.equal(r1.totalReturn.divSourceType, 'ledger');
  assert.equal(r1.totalReturn.divCash, 15000);
  // Price PnL = (24.8 - 25) * 10000 = -2000 (-0.8%); Div = +15000 (+6.0%); Total = +13000 (+5.2%)
  assert.equal(r1.totalReturn.pricePnl, -2000);
  assert.equal(r1.totalReturn.totalReturnAmt, 13000);
  assert.equal(r1.totalReturn.totalReturnPct, 5.2);
  assert.equal(r1.fill.status, 'filled');
  assert.equal(r1.fill.progressPct, 100);
  assert.ok(r1.fill.shortLabel.includes('4日填息'));

  // 2. Partial filling (50% progress) with trailing 1y fallback
  const stkFilling = {
    code: '00878', name: '國泰永續高股息', type: 'ETF',
    shares: 10000, avgCost: 20, price: 20.5, div: 1.0, exDate: '2026-12-15',
    annualDivPerShare: 2.0, preExClose: 21.0,
    fillStatus: { exDate: '2026-12-15', div: 1.0, preExClose: 21.0, exRefPrice: 20.0, filled: false },
  };
  const r2 = E.calcTotalReturnAndFill(stkFilling, [], null, today);
  assert.equal(r2.totalReturn.divSourceType, 'trailing1y');
  assert.equal(r2.totalReturn.divCash, 20000);
  assert.equal(r2.fill.status, 'filling');
  assert.equal(r2.fill.progressPct, 50);
  assert.equal(r2.fill.gapToFill, 0.5);

  // 3. Underwater (貼息中)
  const stkUnderwater = { ...stkFilling, price: 19.6 };
  const r3 = E.calcTotalReturnAndFill(stkUnderwater, [], null, today);
  assert.equal(r3.fill.status, 'underwater');
  assert.equal(r3.fill.progressPct, 0);
  assert.ok(r3.fill.shortLabel.includes('貼息'));

  // 4. Past exDate missing preExClose -> pending_sync (never fabricated)
  const etfPending = { code: '00929', name: '復華台灣科技優息', lots: 10, divPerShare: 0.15, months: [1,2,3,4,5,6,7,8,9,10,11,12], lastExDate: '2026-12-18', lastPrice: 18 };
  const r4 = E.calcTotalReturnAndFill(etfPending, [], null, today);
  assert.equal(r4.fill.status, 'pending_sync');
  assert.equal(r4.fill.progressPct, null);
  assert.equal(r4.totalReturn.hasHoldingBasis, false);
  assert.equal(r4.totalReturn.trailingDivPerShare, 1.8);
});

test('computeBackupReminder enforces edit-without-backup, 7-day-with-edits, and 14-day thresholds', () => {
  const now = Date.parse('2026-12-26T12:00:00Z');
  const dayMs = 86400000;

  // Fresh unedited state -> no nag
  const idle = E.computeBackupReminder({ syncConfig: { lastBackupAt: '', lastDataEditAt: '' } }, now);
  assert.equal(idle.needsBackup, false);
  assert.equal(idle.severity, 'idle');

  // Edited with no backup -> warn
  const noBak = E.computeBackupReminder({ syncConfig: { lastBackupAt: '', lastDataEditAt: new Date(now - 3600000).toISOString() } }, now);
  assert.equal(noBak.needsBackup, true);
  assert.equal(noBak.severity, 'warn');

  // Backed up 3 days ago with new edits -> still ok (< 7 days)
  const recent = E.computeBackupReminder({
    syncConfig: {
      lastBackupAt: new Date(now - 3 * dayMs).toISOString(),
      lastDataEditAt: new Date(now - 1 * dayMs).toISOString(),
    },
  }, now);
  assert.equal(recent.needsBackup, false);
  assert.equal(recent.severity, 'ok');

  // Backed up 8 days ago with newer edits -> reminder triggered
  const staleEdited = E.computeBackupReminder({
    syncConfig: {
      lastBackupAt: new Date(now - 8 * dayMs).toISOString(),
      lastDataEditAt: new Date(now - 2 * dayMs).toISOString(),
    },
  }, now);
  assert.equal(staleEdited.needsBackup, true);
  assert.equal(staleEdited.daysSinceBackup, 8);

  // Backed up 15 days ago even without edits -> reminder triggered
  const veryOld = E.computeBackupReminder({
    syncConfig: {
      lastBackupAt: new Date(now - 15 * dayMs).toISOString(),
      lastDataEditAt: new Date(now - 20 * dayMs).toISOString(),
    },
  }, now);
  assert.equal(veryOld.needsBackup, true);
  assert.equal(veryOld.severity, 'warn');
});

test('computeDailyActionCenter aggregates prioritized actions and returns allClear when calm', () => {
  const now = Date.parse('2026-12-26T04:00:00Z'); // 2026-12-26 12:00 TPE
  const calmState = {
    stocks: [
      {
        id: 's1', code: '0050', name: '元大台灣50', type: 'ETF',
        shares: 10000, avgCost: 90, price: 103.5, refHigh: 103, ma20: 100, ma60: 96, ma240: 88, nav: 103.5,
        div: 0, splitRatio: 1, corePct: 50, defPct: 30, gridPct: 20, defenseModel: 'standard',
        grid: { upper: 111, lower: 99, count: 4, sharesPerGrid: 500, discount: 0.28, minFee: 1 },
      },
    ],
    stockLedger: [],
    loans: [],
    loanParams: { cbcBaseRate: 2.0 },
    cbcOnline: { history: [{ date: '2026/03/21', rate: 2.0 }] },
    dividendConfig: { etfs: [] },
    syncConfig: { lastBackupAt: new Date(now - 86400000).toISOString(), lastDataEditAt: '' },
  };
  const calmRes = E.computeDailyActionCenter(calmState, { rebalancePlan: { needsRebalance: false, actions: [] } }, now);
  assert.equal(calmRes.allClear, true);
  assert.equal(calmRes.totalCount, 0);

  // Busy state: defense stock + CBC diff + clash deficit + rebalance drift + overdue backup + data health
  const busyState = {
    ...calmState,
    stocks: [
      { ...calmState.stocks[0], price: 94 }, // -8.7% from refHigh=103 -> defense triggered
    ],
    cbcOnline: { history: [{ date: '2026/12/20', rate: 2.25 }] },
    syncConfig: { lastBackupAt: '', lastDataEditAt: new Date(now - 3600000).toISOString() },
  };
  const busyComputed = {
    clashRes: { year: 2027, deficitMonths: 2, annualCovPct: 92.5, endingPool: 180000, graceEndEvents: ['L01 房貸'] },
    dataHealth: { status: 'warn', warningCount: 1, items: [{ title: '缺少 54C 占比' }] },
    rebalancePlan: {
      needsRebalance: true,
      thresholdPct: 5,
      actions: [
        { bucketId: 'growth', bucketLabel: '科技成長', action: 'TRIM', amount: 50000, filterNote: '超配減碼' },
        { bucketId: 'dividend', bucketLabel: '高息防禦', action: 'ADD', amount: 50000, filterNote: '低配補齊' },
      ],
    },
  };
  const busyRes = E.computeDailyActionCenter(busyState, busyComputed, now);
  assert.equal(busyRes.allClear, false);
  assert.ok(busyRes.totalCount >= 8);
  assert.equal(busyRes.items[0].jumpStockId, 's1'); // Defense is highest priority
  assert.ok(busyRes.items.some(x => x.id === 'cbc-diff'));
  assert.ok(busyRes.items.some(x => x.id === 'clash-deficit-2027'));
  assert.ok(busyRes.items.some(x => x.id === 'clash-grace-2027'));
  assert.ok(busyRes.items.some(x => x.id === 'rebalance-drift-growth'));
  assert.ok(busyRes.items.some(x => x.id === 'rebalance-drift-dividend'));
  assert.ok(busyRes.items.some(x => x.action === 'quick-backup-json'));
  assert.ok(busyRes.items.some(x => x.action === 'open-health'));

  // Dismissing items for today hides them immediately; next day resets cleanly
  const dismissedState = {
    ...busyState,
    ui: { dismissedActions: { date: busyRes.todayIso, ids: ['cbc-diff', 'clash-deficit-2027'] } },
  };
  const afterDismiss = E.computeDailyActionCenter(dismissedState, busyComputed, now);
  assert.equal(afterDismiss.dismissedCount, 2);
  assert.equal(afterDismiss.totalCount, busyRes.totalCount - 2);
  assert.equal(afterDismiss.items.some(x => x.id === 'cbc-diff'), false);

  const nextDayRes = E.computeDailyActionCenter(dismissedState, busyComputed, now + 86400000);
  assert.equal(nextDayRes.dismissedCount, 0);
  assert.equal(nextDayRes.items.some(x => x.id === 'cbc-diff'), true);
});

test('computeRebalancePlan supports 5 asset buckets (leverage), manual assetBucket override, and extra cash in cashBond', () => {
  // 1. Auto-detect leveraged ETF (00631L) and manual override on 0050
  assert.equal(E.classifyAssetBucket({ code: '00631L', name: '元大台灣50正2', type: 'ETF', category: 'ETF' }), 'leverage');
  assert.equal(E.classifyAssetBucket({ code: '0050', name: '元大台灣50', type: 'ETF', category: '大盤市值', assetBucket: 'leverage' }), 'leverage');
  assert.equal(E.classifyAssetBucket({ code: '2330', name: '台積電', type: 'STOCK', category: '半導體', assetBucket: 'market' }), 'market');

  // 2. Include rebalanceExtraCash into cashBond bucket alongside cashPool and bond ETF
  const state = {
    strategyConfig: {
      rebalanceThresholdPct: 5,
      maxBuyPremiumPct: 1.0,
      rebalanceExtraCash: 200000,
      rebalanceTargets: { market: 30, leverage: 10, dividend: 25, growth: 15, cashBond: 20 },
    },
    stocks: [
      { id: 's1', code: '0050', name: '元大台灣50', type: 'ETF', category: '大盤市值', price: 100, shares: 3000 }, // 300k -> market (30%)
      { id: 's2', code: '00631L', name: '元大台灣50正2', type: 'ETF', category: '槓桿', price: 200, shares: 500 }, // 100k -> leverage (10%)
      { id: 's3', code: '00878', name: '國泰永續高股息', type: 'ETF', category: '高息防禦', price: 25, shares: 10000 }, // 250k -> dividend (25%)
      { id: 's4', code: '2330', name: '台積電', type: 'STOCK', category: '科技', price: 1500, shares: 100 }, // 150k -> growth (15%)
    ],
  };
  // cashPool = 0 + extraCash = 200k -> totalAssets = 1,000,000 -> all 5 buckets match targets exactly!
  const plan = E.computeRebalancePlan(state, { ledger: { totalCashPool: 0 } });
  assert.equal(plan.buckets.length, 5);
  assert.equal(plan.totalAssets, 1000000);
  assert.equal(plan.extraCash, 200000);
  const lev = plan.buckets.find(b => b.id === 'leverage');
  const cb = plan.buckets.find(b => b.id === 'cashBond');
  assert.equal(lev.label, '市值槓桿');
  assert.equal(lev.currentVal, 100000);
  assert.equal(lev.currentPct, 10);
  assert.equal(cb.currentVal, 200000);
  assert.equal(cb.currentPct, 20);
  assert.equal(plan.needsRebalance, false);
});

test('buildAiPortfolioBrief outputs complete 5-bucket & holding summary while strictly omitting personal tokens', () => {
  const state = {
    cashReserve: 100000,
    syncConfig: {
      lastSyncTime: '2026/12/26 21:45:00',
      finmindToken: 'SECRET_FINMIND_TOKEN_12345',
      customGasUrl: 'https://script.google.com/macros/s/SECRET_GAS_ID/exec',
      taiex: { price: 23150.5, changePct: 0.85 },
    },
    strategyConfig: {
      rebalanceThresholdPct: 5,
      maxBuyPremiumPct: 1.0,
      rebalanceExtraCash: 250000,
      rebalanceTargets: { market: 30, leverage: 10, dividend: 25, growth: 20, cashBond: 15 },
    },
    stocks: [
      {
        id: 's1', code: '0050', name: '元大台灣50', type: 'ETF', market: '上市', category: '大盤市值',
        assetBucket: 'market', shares: 10000, avgCost: 80, price: 90, refHigh: 95, ma20: 88, ma60: 86, ma240: 80,
        div: 1.0, exDate: '2026-07-21', splitRatio: 1, corePct: 50, defPct: 30, gridPct: 20,
        grid: { upper: 96, lower: 84, count: 6, sharesPerGrid: 200, discount: 0.28, minFee: 1 },
      },
    ],
    stockLedger: [],
    dividendConfig: {
      taxRatePct: 5,
      c54RatioPct: 50,
      initialPool: 50000,
      postSwapTargetCode: '00929',
      postSwapLots406A: 10,
      clashYear: 2027,
      etfs: [
        { code: '00929', name: '復華台灣科技優息', lots: 10, divPerShare: 0.3, months: [1,2,3,4,5,6,7,8,9,10,11,12], c54Pct: 34.4, estYieldPct: 15.0 },
      ],
    },
    loans: [
      { id: 'L01', enabled: true, name: '私密銀行房貸', type: '一般房貸', rateType: '機動利率(隨央行連動)', amount: 5000000, years: 30, totalPeriods: 360, grace: 0, startDate: '2025-01-01', payDay: 15, origRate: 2.2 },
    ],
    loanParams: { baseDate: '2026-12-26', cbcBaseRate: 2.0, stressSteps: 0 },
    cbcRecords: [],
    cbcOnline: { history: [{ date: '2026/03/21', rate: 2.0 }] },
  };
  const brief = E.buildAiPortfolioBrief(state);
  assert.ok(brief.includes('【台股戰情 × 貸款配息｜最新持股摘要'));
  assert.ok(brief.includes('五大資產再平衡配置'));
  assert.ok(brief.includes('市值槓桿'));
  assert.ok(brief.includes('額外持有現金 NT$250,000'));
  assert.ok(brief.includes('0050 元大台灣50'));
  assert.ok(brief.includes('00929 復華台灣科技優息'));
  assert.ok(brief.includes('一般房貸（1筆）'));
  // Privacy guard: MUST NOT leak tokens, GAS URL, or bank name
  assert.equal(brief.includes('SECRET_FINMIND_TOKEN_12345'), false);
  assert.equal(brief.includes('SECRET_GAS_ID'), false);
  assert.equal(brief.includes('私密銀行房貸'), false);
});

test('groupStocksByAssetBucket groups holdings in canonical 5-bucket order, computes PnL/ROI, and supports includeEmpty', () => {
  const stocks = [
    { id: 'g1', code: '0052', name: '富邦科技', type: 'ETF', category: '科技', price: 50, avgCost: 40, shares: 2000 }, // 100k val, 80k cost -> growth
    { id: 'c1', code: '00687B', name: '國泰20年美債', type: 'ETF', category: '美債', price: 30, avgCost: 30, shares: 1000 }, // 30k -> cashBond
    { id: 'g2', code: '2330', name: '台積電', type: 'STOCK', category: '半導體', price: 1000, avgCost: 800, shares: 500 }, // 500k val, 400k cost -> growth
    { id: 'd1', code: '00878', name: '國泰永續高股息', type: 'ETF', category: '高息防禦', price: 25, avgCost: 25, shares: 4000 }, // 100k -> dividend
    { id: 'l1', code: '00631L', name: '元大台灣50正2', type: 'ETF', category: '槓桿', price: 200, avgCost: 160, shares: 1000 }, // 200k -> leverage
    { id: 'm1', code: '0050', name: '元大台灣50', type: 'ETF', category: '大盤市值', price: 100, avgCost: 80, shares: 700 }, // 70k -> market
  ];
  const groups = E.groupStocksByAssetBucket(stocks);
  assert.deepEqual(groups.map(g => g.id), ['market', 'leverage', 'dividend', 'growth', 'cashBond']);
  const growthGrp = groups.find(g => g.id === 'growth');
  assert.equal(growthGrp.count, 2);
  assert.deepEqual(growthGrp.stocks.map(s => s.code), ['2330', '0052']); // 500k before 100k
  assert.equal(growthGrp.totalVal, 600000);
  assert.equal(growthGrp.totalCost, 480000);
  assert.equal(growthGrp.totalPnl, 120000);
  assert.equal(growthGrp.roiPct, 25);
  assert.equal(growthGrp.weightPct, 60);

  // includeEmpty: true always returns all 5 canonical asset groups even when some have 0 stocks
  const partial = E.groupStocksByAssetBucket([stocks[5]], { includeEmpty: true });
  assert.equal(partial.length, 5);
  assert.deepEqual(partial.map(g => g.id), ['market', 'leverage', 'dividend', 'growth', 'cashBond']);
  assert.equal(partial.find(g => g.id === 'market').count, 1);
  assert.equal(partial.find(g => g.id === 'leverage').count, 0);
  assert.equal(partial.find(g => g.id === 'cashBond').totalVal, 0);
});

test('buildSyncPayload, encodeSyncCode, and decodeSyncCode round-trip full state via code & #sync= URL while stripping device secrets', async () => {
  const sampleState = {
    cashReserve: 188000,
    syncConfig: {
      finmindToken: 'SECRET_FM_TOKEN_999',
      customGasUrl: 'https://script.google.com/macros/s/SECRET_GAS/exec',
      cloudSyncKey: 'my_super_secret_key',
      lastDataEditAt: '2026-12-27T12:34:56.000Z',
    },
    strategyConfig: {
      rebalanceThresholdPct: 5,
      rebalanceExtraCash: 320000,
      rebalanceTargets: { market: 30, leverage: 15, dividend: 25, growth: 15, cashBond: 15 },
    },
    stocks: [
      {
        id: 'stk_custom_1', code: '00631L', name: '元大台灣50正2', type: 'ETF', market: '上市',
        assetBucket: 'leverage', shares: 2000, avgCost: 185.5, price: 210, refHigh: 215,
        grid: { upper: 225, lower: 195, count: 6, sharesPerGrid: 200, discount: 0.28, minFee: 1 },
      },
    ],
    stockLedger: [{ id: 'tx1', date: '2026-12-20', code: '00631L', layer: '核心買進', shares: 2000, price: 185.5, amount: -371000 }],
    loans: [{ id: 'L01', enabled: true, name: '自住房屋貸款', type: '一般房貸', amount: 6500000, origRate: 2.185 }],
    loanParams: { baseDate: '2026-12-27', cbcBaseRate: 2.0, stressSteps: 0 },
    loanLedger: [{ ym: '2027/01', actualHome: 25000, status: '已扣款' }],
    cbcRecords: [],
    dividendConfig: {
      taxRatePct: 5,
      initialPool: 90000,
      etfs: [
        { code: '00919', name: '群益台灣精選高息', lots: 12, divPerShare: 0.72, months: [1, 4, 7, 10], history: [{ exDate: '2026-12-16', div: 0.72 }] },
      ],
    },
    ui: { theme: 'dark', calendarMode: 'postActual', forceMobile: true },
  };

  // 1. Payload strips device secrets & heavy re-fetchable history arrays
  const payload = E.buildSyncPayload(sampleState);
  const payloadJson = JSON.stringify(payload);
  assert.equal(payloadJson.includes('SECRET_FM_TOKEN_999'), false);
  assert.equal(payloadJson.includes('SECRET_GAS'), false);
  assert.equal(payloadJson.includes('my_super_secret_key'), false);
  assert.equal(payload.dividendConfig.etfs[0].history, undefined);
  assert.equal(payload.syncMeta.lastDataEditAt, '2026-12-27T12:34:56.000Z');

  // 2. Encode compressed TWH1Z sync code & round-trip decode
  const code = await E.encodeSyncCode(sampleState);
  assert.ok(code.startsWith('TWH1Z:'), `expected gzip sync code TWH1Z:, got ${code.slice(0, 12)}`);
  const decoded = await E.decodeSyncCode(code);
  assert.equal(decoded.cashReserve, 188000);
  assert.equal(decoded.stocks.length, 1);
  assert.equal(decoded.stocks[0].code, '00631L');
  assert.equal(decoded.stocks[0].assetBucket, 'leverage');
  assert.equal(decoded.strategyConfig.rebalanceExtraCash, 320000);
  assert.equal(decoded.loans[0].amount, 6500000);
  assert.equal(decoded.dividendConfig.etfs[0].lots, 12);
  assert.equal(decoded.ui.theme, 'dark');

  // 3. Parse full #sync= URL directly
  const fullUrl = `https://yanb57-bot.github.io/tw-wealth-hub/#sync=${code}`;
  const fromUrl = await E.decodeSyncCode(fullUrl);
  assert.equal(fromUrl.stocks[0].shares, 2000);

  // 4. Reject invalid sync codes cleanly
  await assert.rejects(() => E.decodeSyncCode('INVALID_CODE_123'), /同步碼格式不正確/);
  await assert.rejects(() => E.decodeSyncCode('   '), /請先貼上/);
});
