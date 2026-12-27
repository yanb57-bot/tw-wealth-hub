/**
 * Unified Default State, Schema Normalizer & Legacy Importer
 * Preserves all holdings from stock-v7 and all loans/ETFs/CBC/ledger from loan_dashboard,
 * updated with accurate Taiwan market names & live Dec 2026 baseline.
 */

window.Defaults = (function () {
  const STORAGE_KEY = 'tw_wealth_hub_v1_state';

  function todayTaipei() {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Taipei',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date());
      const y = parts.find(p => p.type === 'year')?.value;
      const m = parts.find(p => p.type === 'month')?.value;
      const d = parts.find(p => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch (_) {}
    const now = new Date(Date.now() + 8 * 3600 * 1000);
    return now.toISOString().slice(0, 10);
  }

  function nowTaipeiDisplay() {
    try {
      return new Intl.DateTimeFormat('zh-TW', {
        timeZone: 'Asia/Taipei',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(new Date());
    } catch (_) {
      return new Date().toLocaleString();
    }
  }

  // Offline quick-reference DB (superseded automatically by data/tw-all-quotes.json & live-snapshot.json)
  const TW_STOCK_DB = {
    '0050': { name: '元大台灣50', type: 'ETF', market: '上市', category: '大盤市值', price: 89.25, ma20: 91.44, high3m: 116.6, div: 0.60, exDate: '2026-07-21' },
    '006208': { name: '富邦台50', type: 'ETF', market: '上市', category: '大盤市值', price: 200.95, ma20: 205.80, high3m: 266.65, div: 3.88, exDate: '2026-11-17' },
    '0052': { name: '富邦科技', type: 'ETF', market: '上市', category: '科技權值', price: 52.20, ma20: 53.09, high3m: 68.15, div: 1.199, exDate: '2026-04-21' },
    '00981A': { name: '主動統一台股增長', type: 'ETF', market: '上市', category: '主動成長', price: 19.50, ma20: 21.24, high3m: 32.88, div: 0.16, exDate: '2026-10-19' },
    '009815': { name: '大華美國MAG7+', type: 'ETF', market: '上櫃', category: '美股科技', price: 11.05, ma20: 10.66, high3m: 12.35, div: 0, exDate: '' },
    '009816': { name: '凱基台灣TOP50', type: 'ETF', market: '上市', category: '不配息市值', price: 13.05, ma20: 13.44, high3m: 17.09, div: 0, exDate: '' },
    '00662': { name: '富邦NASDAQ', type: 'ETF', market: '上市', category: '美股科技', price: 23.68, ma20: 22.78, high3m: 25.54, div: 0, exDate: '' },
    '00757': { name: '統一FANG+', type: 'ETF', market: '上市', category: '美股科技', price: 138.85, ma20: 130.61, high3m: 148.55, div: 0, exDate: '' },
    '00878': { name: '國泰永續高股息', type: 'ETF', market: '上市', category: '高息防禦', price: 27.71, ma20: 28.41, high3m: 35.75, div: 1.25, exDate: '2026-11-18' },
    '0056': { name: '元大高股息', type: 'ETF', market: '上市', category: '高息防禦', price: 44.76, ma20: 46.23, high3m: 59.70, div: 1.72, exDate: '2026-10-22' },
    '00919': { name: '群益台灣精選高息', type: 'ETF', market: '上市', category: '高息防禦', price: 26.16, ma20: 27.15, high3m: 33.10, div: 1.25, exDate: '2026-12-16' },
    '00918': { name: '大華優利高填息30', type: 'ETF', market: '上市', category: '高息防禦', price: 27.71, ma20: 29.17, high3m: 35.13, div: 1.55, exDate: '2026-12-18' },
    '00929': { name: '復華台灣科技優息', type: 'ETF', market: '上市', category: '月配高息', price: 23.08, ma20: 22.91, high3m: 30.25, div: 0.38, exDate: '2026-12-17' },
    '00406A': { name: '主動中信台灣收益', type: 'ETF', market: '上市', category: '月配收益', price: 6.02, ma20: 6.49, high3m: 10.38, div: 0.138, exDate: '2026-12-02' },
    '00927': { name: '群益半導體收益', type: 'ETF', market: '上市', category: '科技息收', price: 28.50, ma20: 28.58, high3m: 41.36, div: 2.00, exDate: '2026-10-19' },
    '00923': { name: '群益台ESG低碳50', type: 'ETF', market: '上市', category: '市值息收', price: 31.99, ma20: 32.94, high3m: 43.22, div: 3.05, exDate: '2026-08-18' },
    '00713': { name: '元大台灣高息低波', type: 'ETF', market: '上市', category: '高息低波', price: 57.80, ma20: 59.15, high3m: 66.65, div: 1.25, exDate: '2026-12-18' },
    '00915': { name: '凱基優選高股息30', type: 'ETF', market: '上市', category: '高息防禦', price: 27.90, ma20: 28.40, high3m: 34.06, div: 0.60, exDate: '2026-12-17' },
    '00940': { name: '元大台灣價值高息', type: 'ETF', market: '上市', category: '月配高息', price: 11.40, ma20: 11.24, high3m: 13.62, div: 0.06, exDate: '2026-12-10' },
    '00687B': { name: '國泰20年美債', type: 'ETF', market: '上櫃', category: '債券防禦', price: 27.27, ma20: 27.64, high3m: 28.33, div: 0.331, exDate: '2026-12-17' },
    '00937B': { name: '群益ESG投等債20+', type: 'ETF', market: '上櫃', category: '月配債券', price: 14.27, ma20: 14.29, high3m: 14.57, div: 0.072, exDate: '2026-12-16' },
    '2330': { name: '台積電', type: 'STOCK', market: '上市', category: '半導體權值', price: 2120.0, ma20: 2147.25, high3m: 2590.0, div: 7.00, exDate: '2026-12-17' },
    '2317': { name: '鴻海', type: 'STOCK', market: '上市', category: 'AI伺服器', price: 225.0, ma20: 218.85, high3m: 266.5, div: 7.17, exDate: '2026-07-02' },
    '2454': { name: '聯發科', type: 'STOCK', market: '上市', category: 'IC設計', price: 3515.0, ma20: 3706.5, high3m: 5165.0, div: 24.50, exDate: '2026-12-22' },
    '2308': { name: '台達電', type: 'STOCK', market: '上市', category: '電源AI', price: 1035.0, ma20: 1066.0, high3m: 2115.0, div: 11.60, exDate: '2026-06-25' },
    '2881': { name: '富邦金', type: 'STOCK', market: '上市', category: '金融權值', price: 124.5, ma20: 128.43, high3m: 164.5, div: 4.25, exDate: '2026-07-19' },
    '2882': { name: '國泰金', type: 'STOCK', market: '上市', category: '金融權值', price: 95.5, ma20: 96.34, high3m: 118.0, div: 3.50, exDate: '2026-07-01' },
  };

  function createDefaultState() {
    const today = todayTaipei();
    return {
      schemaVersion: 2,
      ui: {
        theme: 'light',
        activeTab: 'overview',
        subTabs: {
          stocks: 'holdings',
          clash: 'clash',
          loans: 'loans',
          ledger: 'stocks',
        },
        selectedStockId: 'stk_0050',
        calendarMode: 'postActual',
        stockLedgerFilter: 'all',
        loanLedgerFilter: 'all',
        forceMobile: false,
        accordions: {
          overviewActionCenter: true,
          params: false,
          loansMaster: false,
          carrySpread: true,
          divEtfList: true,
          divTargetCfg: true,
          divMatrix: false,
          clashChart: true,
          clashWaterfall: true,
          clashSettings: true,
          clashTable: false,
          taxEtfList: true,
          taxQueryBox: true,
          taxSettings: true,
          stockLedgerCfg: true,
          clashCfg: false,
          divCfg: false,
          taxCfg: false,
          cbcHistory: false,
        },
        dismissedActions: {
          date: '',
          ids: [],
        },
      },

      // Unified Sync Config (auto-updates immediately on app open!)
      syncConfig: {
        autoSyncOnOpen: true,
        autoRefreshSec: 0, // 0, 60, 300, 900
        autoRaiseHigh: true,
        syncDividend: true,
        syncSplit: true,
        finmindToken: '',
        customGasUrl: '',
        lastSyncTime: '',
        lastSyncSource: '',
        snapshotUpdatedAt: '',
        snapshotTradeDate: '',
        marketStatus: '',
        taiex: null,
        marketIndices: null,
        lastBackupAt: '',
        lastDataEditAt: '',
        cloudSyncKey: '',
        cloudAutoSync: true,
        lastCloudSyncAt: '',
        lastCloudDirection: '',
      },

      // Safe Investment & Risk-Control Strategy Config
      strategyConfig: {
        lv1Months: 6,
        lv2Months: 12,
        divHaircutPct: 20,
        extraHikeSteps: 2,
        idleCashAmount: 100000,
        minSafeSpreadPct: 2.0,
        carryTargetEtfCode: '',
        rebalanceThresholdPct: 5,
        maxBuyPremiumPct: 1.0,
        rebalanceExtraCash: 0,
        rebalanceTargets: {
          market: 30,
          leverage: 10,
          dividend: 25,
          growth: 20,
          cashBond: 15,
        },
      },

      // === Stock War Room (stock-v7) ===
      cashReserve: 260000,
      stocks: [
        {
          id: 'stk_0050', code: '0050', name: '元大台灣50', type: 'ETF', market: '上市', category: '大盤市值',
          shares: 12000, avgCost: 72.5, refHigh: 98.5, price: 89.25, prevClose: 87.05, ma20: 91.45,
          div: 0.60, exDate: '2026-07-21', splitRatio: 1, splitDate: '',
          corePct: 50, defPct: 30, gridPct: 20, defenseModel: 'standard',
          grid: { upper: 96, lower: 84, count: 8, sharesPerGrid: 200, discount: 0.28, minFee: 1 },
          priceSource: 'LIVE',
        },
        {
          id: 'stk_0052', code: '0052', name: '富邦科技', type: 'ETF', market: '上市', category: '科技權值',
          shares: 8000, avgCost: 46.2, refHigh: 58.0, price: 52.20, prevClose: 50.90, ma20: 53.10,
          div: 1.199, exDate: '2026-04-21', splitRatio: 1, splitDate: '',
          corePct: 45, defPct: 35, gridPct: 20, defenseModel: 'highvol',
          grid: { upper: 56.5, lower: 48.5, count: 8, sharesPerGrid: 300, discount: 0.28, minFee: 1 },
          priceSource: 'LIVE',
        },
        {
          id: 'stk_00981A', code: '00981A', name: '主動統一台股增長', type: 'ETF', market: '上市', category: '主動成長',
          shares: 20000, avgCost: 16.8, refHigh: 23.2, price: 19.50, prevClose: 18.65, ma20: 21.24,
          div: 0.16, exDate: '2026-10-19', splitRatio: 1, splitDate: '',
          corePct: 45, defPct: 30, gridPct: 25, defenseModel: 'highvol',
          grid: { upper: 22.5, lower: 18.0, count: 10, sharesPerGrid: 1000, discount: 0.28, minFee: 20 },
          priceSource: 'LIVE',
        },
        {
          id: 'stk_009815', code: '009815', name: '大華美國MAG7+', type: 'ETF', market: '上櫃', category: '美股科技',
          shares: 15000, avgCost: 10.4, refHigh: 12.35, price: 11.05, prevClose: 10.88, ma20: 10.66,
          div: 0, exDate: '', splitRatio: 1, splitDate: '',
          corePct: 50, defPct: 30, gridPct: 20, defenseModel: 'standard',
          grid: { upper: 12.2, lower: 10.4, count: 9, sharesPerGrid: 1000, discount: 0.28, minFee: 20 },
          priceSource: 'LIVE',
        },
        {
          id: 'stk_00662', code: '00662', name: '富邦NASDAQ', type: 'ETF', market: '上市', category: '美股科技',
          shares: 20000, avgCost: 21.2, refHigh: 25.54, price: 23.68, prevClose: 23.29, ma20: 22.78,
          div: 0, exDate: '', splitRatio: 1, splitDate: '2026-11-17',
          corePct: 55, defPct: 25, gridPct: 20, defenseModel: 'standard',
          grid: { upper: 25.6, lower: 22.0, count: 8, sharesPerGrid: 500, discount: 0.28, minFee: 1 },
          priceSource: 'LIVE',
        },
        {
          id: 'stk_2330', code: '2330', name: '台積電', type: 'STOCK', market: '上市', category: '半導體權值',
          shares: 1000, avgCost: 1680.0, refHigh: 2350.0, price: 2120.0, prevClose: 2065.0, ma20: 2147.0,
          div: 7.0, exDate: '2026-12-17', splitRatio: 1, splitDate: '',
          corePct: 50, defPct: 30, gridPct: 20, defenseModel: 'highvol',
          grid: { upper: 2280, lower: 1980, count: 6, sharesPerGrid: 20, discount: 0.28, minFee: 1 },
          priceSource: 'LIVE',
        },
        {
          id: 'stk_00878', code: '00878', name: '國泰永續高股息', type: 'ETF', market: '上市', category: '高息防禦',
          shares: 12000, avgCost: 24.5, refHigh: 30.5, price: 27.71, prevClose: 27.30, ma20: 28.41,
          div: 1.25, exDate: '2026-11-18', splitRatio: 1, splitDate: '',
          corePct: 60, defPct: 20, gridPct: 20, defenseModel: 'standard',
          grid: { upper: 29.8, lower: 26.2, count: 8, sharesPerGrid: 1000, discount: 0.28, minFee: 1 },
          priceSource: 'LIVE',
        },
      ],
      stockLedger: [
        { id: 'tx_1', date: '2026-11-08', code: '0052', layer: '防禦', side: '賣出', price: 54.8, shares: 800, feeTax: 61, realizedPnl: 6820, note: '觸發防禦第1批減碼' },
        { id: 'tx_2', date: '2026-11-14', code: '0050', layer: '蛛網', side: '買進', price: 88.2, shares: 200, feeTax: 7, realizedPnl: 0, note: '蛛網低吸掛單成交' },
        { id: 'tx_3', date: '2026-11-22', code: '0050', layer: '蛛網', side: '賣出', price: 91.5, shares: 200, feeTax: 25, realizedPnl: 628, note: '蛛網高拋止盈' },
        { id: 'tx_4', date: '2026-12-05', code: '00878', layer: '配息', side: '入帳', price: 1.25, shares: 12000, feeTax: 10, realizedPnl: 14990, note: '季配息入帳' },
        { id: 'tx_5', date: '2026-12-15', code: '00981A', layer: '防禦', side: '賣出', price: 20.6, shares: 1500, feeTax: 43, realizedPnl: 5657, note: '防禦減碼回收現金' },
      ],

      // === Loan x Dividend Master Control (loan_dashboard) ===
      loanParams: {
        baseDate: today,
        cbcBaseRate: 2.000,
        stressSteps: 0.0,
        kpiDivSource: 'postNormal', // postNormal | postActual | preAvg | manual
        monthlyDividend: 94467,
      },
      showPausedLoans: true,
      loanBaseline: null,
      loans: [
        { id: 'L01', enabled: true, name: '一般房貸 (富邦銀行)', type: '一般房貸', rateType: '機動利率(隨央行連動)', amount: 1470000, years: 30, totalPeriods: 360, grace: 72, startDate: '2023-10-23', payDay: 23, origRate: 2.170, refiTag: '' },
        { id: 'L02', enabled: true, name: '一般轉增貸房貸 (富邦銀行)', type: '一般房貸', rateType: '機動利率(隨央行連動)', amount: 3730000, years: 30, totalPeriods: 360, grace: 72, startDate: '2023-10-23', payDay: 23, origRate: 2.270, refiTag: '' },
        { id: 'L03', enabled: true, name: '額外增貸房貸 (富邦銀行)', type: '一般房貸', rateType: '機動利率(隨央行連動)', amount: 2200000, years: 30, totalPeriods: 360, grace: 36, startDate: '2026-05-18', payDay: 18, origRate: 2.650, refiTag: '' },
        { id: 'L04', enabled: true, name: '理財型房貸 (富邦銀行)', type: '理財型房貸', rateType: '固定利率', amount: 4000000, years: 7, totalPeriods: 84, grace: 0, startDate: '2023-10-23', payDay: 20, origRate: 2.620, refiTag: '' },
        { id: 'L05', enabled: true, name: '元大一般信貸（元大銀行）', type: '信用貸款', rateType: '機動利率(隨央行連動)', amount: 1800000, years: 10, totalPeriods: 120, grace: 0, startDate: '2026-06-15', payDay: 15, origRate: 3.350, refiTag: '' },
        { id: 'L06', enabled: true, name: '元氣馬上貸（元大銀行）', type: '信用貸款', rateType: '機動利率(隨央行連動)', amount: 3000000, years: 10, totalPeriods: 120, grace: 0, startDate: '2026-10-16', payDay: 16, origRate: 4.000, refiTag: '' },
      ],

      dividendConfig: {
        clashYear: 2027,
        clashMode: 'postActual', // postActual | postNormal | preSwap
        deductNhiInClash: false,
        initialPool: 500000,
        lv2Threshold: 550000,
        postSwapTargetCode: '00406A',
        postSwapLots406A: 684.54,
        includeJanDoubleBonus: true,
        taxRatePct: 5,
        c54RatioPct: 50,
        c54CalcMode: 'perEtf', // perEtf | uniform
        c54SyncBasis: 'avg',   // avg (近一年平均) | latest (最新單期)
        divSyncMode: 'latest', // latest | avg
        divAutoUpdateMonths: true,
        divLastSyncedAt: '',
        c54LastSyncedAt: '',
        etfs: [
          { code: '00406A', label: '00406A (原倉)', name: '主動中信台灣收益', lots: 401, divPerShare: 0.138, avgDiv: 0.136, months: [1,2,3,4,5,6,7,8,9,10,11,12], isJanOldBonus: false, lastExDate: '2026-12-02', lastPayDate: '2026-12-29', lastPrice: 6.02, estYieldPct: 27.51, source: 'LIVE', history: [], c54Pct: null, c54LatestPct: null, c54AvgPct: null, c5aPct: 0, eqPct: 0, capPct: 0, c54ExDate: '', c54Source: '尚未揭露(預設)', c54Auto: true, c54History: [] },
          { code: '00929', label: '00929', name: '復華台灣科技優息', lots: 20, divPerShare: 0.38, avgDiv: 0.246, months: [1,2,3,4,5,6,7,8,9,10,11,12], isJanOldBonus: true, lastExDate: '2026-12-17', lastPayDate: '2027-01-14', lastPrice: 23.08, estYieldPct: 19.76, source: 'LIVE', history: [], c54Pct: 34.43, c54LatestPct: 0, c54AvgPct: 34.43, c5aPct: 0, eqPct: 0, capPct: 65.57, c54ExDate: '2026-12-17', c54Source: 'TWSE官方公告', c54Auto: true, c54History: [] },
          { code: '00919', label: '00919', name: '群益台灣精選高息', lots: 30, divPerShare: 1.25, avgDiv: 0.934, months: [1,4,7,10], isJanOldBonus: true, lastExDate: '2026-12-16', lastPayDate: '2027-01-13', lastPrice: 26.16, estYieldPct: 19.11, source: 'LIVE', history: [], c54Pct: 0, c54LatestPct: 0, c54AvgPct: 0, c5aPct: 0, eqPct: 0, capPct: 100, c54ExDate: '2026-12-16', c54Source: 'TWSE官方公告', c54Auto: true, c54History: [] },
          { code: '00918', label: '00918', name: '大華優利高填息30', lots: 10, divPerShare: 1.55, avgDiv: 1.149, months: [1,4,7,10], isJanOldBonus: true, lastExDate: '2026-12-18', lastPayDate: '2027-01-13', lastPrice: 27.71, estYieldPct: 22.37, source: 'LIVE', history: [], c54Pct: 0, c54LatestPct: 0, c54AvgPct: 0, c5aPct: 0, eqPct: 0, capPct: 100, c54ExDate: '2026-12-18', c54Source: 'TWSE官方公告', c54Auto: true, c54History: [] },
          { code: '00927', label: '00927', name: '群益半導體收益', lots: 10, divPerShare: 2.00, avgDiv: 1.19, months: [2,5,8,11], isJanOldBonus: false, lastExDate: '2026-10-19', lastPayDate: '2026-11-13', lastPrice: 28.50, estYieldPct: 28.07, source: 'LIVE', history: [], c54Pct: 0, c54LatestPct: 0, c54AvgPct: 0, c5aPct: 0, eqPct: 0, capPct: 100, c54ExDate: '2026-10-19', c54Source: 'TWSE官方公告', c54Auto: true, c54History: [] },
          { code: '0050', label: '0050', name: '元大台灣50', lots: 2, divPerShare: 0.60, avgDiv: 0.653, months: [2,8], isJanOldBonus: false, lastExDate: '2026-07-21', lastPayDate: '2026-08-10', lastPrice: 89.25, estYieldPct: 1.34, source: 'LIVE', history: [], c54Pct: 29.0, c54LatestPct: 26.0, c54AvgPct: 29.0, c5aPct: 0, eqPct: 0, capPct: 71.0, c54ExDate: '2026-07-21', c54Source: 'TWSE官方公告', c54Auto: true, c54History: [] },
          { code: '006208', label: '006208', name: '富邦台50', lots: 1, divPerShare: 3.88, avgDiv: 4.026, months: [8,12], isJanOldBonus: false, lastExDate: '2026-11-17', lastPayDate: '2026-12-10', lastPrice: 200.95, estYieldPct: 3.86, source: 'LIVE', history: [], c54Pct: 0, c54LatestPct: 0, c54AvgPct: 0, c5aPct: 0, eqPct: 0, capPct: 100, c54ExDate: '2026-11-17', c54Source: 'TWSE官方公告', c54Auto: true, c54History: [] },
          { code: '00923', label: '00923', name: '群益台ESG低碳50', lots: 11, divPerShare: 3.05, avgDiv: 1.894, months: [3,9], isJanOldBonus: false, lastExDate: '2026-08-18', lastPayDate: '2026-09-11', lastPrice: 31.99, estYieldPct: 19.07, source: 'LIVE', history: [], c54Pct: 22.5, c54LatestPct: 0, c54AvgPct: 22.5, c5aPct: 0, eqPct: 0, capPct: 77.5, c54ExDate: '2026-08-18', c54Source: 'TWSE官方公告', c54Auto: true, c54History: [] },
          { code: '0052', label: '0052', name: '富邦科技', lots: 20, divPerShare: 1.199, avgDiv: 1.199, months: [5], isJanOldBonus: false, lastExDate: '2026-04-21', lastPayDate: '2026-05-15', lastPrice: 52.20, estYieldPct: 2.30, source: 'LIVE', history: [], c54Pct: 19.85, c54LatestPct: 19.85, c54AvgPct: 19.85, c5aPct: 0, eqPct: 0, capPct: 80.15, c54ExDate: '2026-04-20', c54Source: 'TWSE官方公告', c54Auto: true, c54History: [] },
        ],
      },

      cbcOnline: {
        lastSyncedAt: '',
        sourceName: '中央銀行官網',
        history: [
          { date: '2026-12-18', rate: 2.125, collateralRate: 2.500, shortTermRate: 4.375, deltaPct: 0.125, steps: 0.5, note: '升息 0.5 碼' },
          { date: '2024-03-22', rate: 2.000, collateralRate: 2.375, shortTermRate: 4.250, deltaPct: 0.125, steps: 0.5, note: '升息 0.5 碼' },
          { date: '2023-03-24', rate: 1.875, collateralRate: 2.250, shortTermRate: 4.125, deltaPct: 0.125, steps: 0.5, note: '升息 0.5 碼' },
        ],
        latestNews: [],
      },

      cbcRecords: [
        { date: '2024-03-22', desc: '2024 Q1 央行升息半碼 (重貼現率至2.00%)', steps: 0.5, apply: '否', note: '已反映於2024年後簽約利率' },
        { date: '2026-12-18', desc: '2026 Q4 央行升息半碼 (重貼現率至2.125%)', steps: 0.5, apply: '否', note: '可改為「是」套用至機動貸款' },
      ],

      loanLedger: [
        { ym: '2026/12', actualHome: '', actualRevolve: '', actualCredit: '', status: '待扣款', note: '' },
        { ym: '2027/01', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/02', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/03', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/04', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/05', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/06', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/07', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/08', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/09', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/10', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/11', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
        { ym: '2027/12', actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' },
      ],
    };
  }

  function normalizeStock(s) {
    const type = s.type === 'STOCK' ? 'STOCK' : 'ETF';
    let corePct = Math.max(0, Math.min(100, Number(s.corePct) || 50));
    let defPct = Math.max(0, Math.min(100 - corePct, Number(s.defPct) || 30));
    const gridPct = Math.max(0, 100 - corePct - defPct);
    const g = s.grid || {};
    const price = Number(s.price) || 0;
    const minFeeNum = Number(g.minFee);
    return {
      id: s.id || ('stk_' + (s.code || Date.now())),
      code: String(s.code || '').trim().toUpperCase(),
      name: String(s.name || s.code || '').trim(),
      type,
      market: s.market === '上櫃' ? '上櫃' : '上市',
      category: String(s.category || (type === 'ETF' ? 'ETF' : '個股')),
      assetBucket: ['market', 'leverage', 'dividend', 'growth', 'cashBond'].includes(s.assetBucket) ? s.assetBucket : '',
      shares: Math.max(0, Number(s.shares) || 0),
      avgCost: Math.max(0, Number(s.avgCost) || 0),
      refHigh: Math.max(0.01, Number(s.refHigh) || price || 10),
      price: Math.max(0.01, price || 10),
      prevClose: Math.max(0, Number(s.prevClose) || price || 0),
      ma20: Math.max(0, Number(s.ma20) || price || 0),
      ma60: s.ma60 !== null && s.ma60 !== undefined && Number.isFinite(Number(s.ma60)) && Number(s.ma60) > 0 ? Number(s.ma60) : null,
      ma240: s.ma240 !== null && s.ma240 !== undefined && Number.isFinite(Number(s.ma240)) && Number(s.ma240) > 0 ? Number(s.ma240) : null,
      high3m: Math.max(0, Number(s.high3m) || 0),
      nav: s.nav !== null && s.nav !== undefined && Number.isFinite(Number(s.nav)) && Number(s.nav) > 0 ? Number(s.nav) : null,
      premiumDiscountPct: s.premiumDiscountPct !== null && s.premiumDiscountPct !== undefined && Number.isFinite(Number(s.premiumDiscountPct)) ? Number(s.premiumDiscountPct) : null,
      navTime: String(s.navTime || ''),
      div: Math.max(0, Number(s.div) || 0),
      exDate: String(s.exDate || ''),
      preExClose: s.preExClose !== null && s.preExClose !== undefined && Number.isFinite(Number(s.preExClose)) && Number(s.preExClose) > 0 ? Number(s.preExClose) : null,
      annualDivPerShare: s.annualDivPerShare !== null && s.annualDivPerShare !== undefined && Number.isFinite(Number(s.annualDivPerShare)) && Number(s.annualDivPerShare) >= 0 ? Number(s.annualDivPerShare) : null,
      fillStatus: s.fillStatus && typeof s.fillStatus === 'object' ? { ...s.fillStatus } : null,
      splitRatio: Number(s.splitRatio) > 0 ? Number(s.splitRatio) : 1,
      splitDate: String(s.splitDate || ''),
      corePct,
      defPct,
      gridPct,
      defenseModel: s.defenseModel === 'highvol' ? 'highvol' : 'standard',
      grid: {
        upper: Number(g.upper) || Number((price * 1.08).toFixed(2)),
        lower: Number(g.lower) || Number((price * 0.92).toFixed(2)),
        count: Math.max(2, Math.min(30, parseInt(g.count, 10) || 8)),
        sharesPerGrid: Math.max(1, parseInt(g.sharesPerGrid, 10) || 100),
        discount: Math.max(0.05, Math.min(1, Number(g.discount) || 0.28)),
        minFee: Number.isFinite(minFeeNum) && minFeeNum >= 0 ? minFeeNum : 1,
        spacingMode: g.spacingMode === 'geometric' ? 'geometric' : 'arithmetic',
        profitMode: g.profitMode === 'keep_shares' ? 'keep_shares' : 'cash',
      },
      priceSource: s.priceSource || 'REF',
    };
  }

  function normalizeLoan(l, idx) {
    const years = Math.max(0, Number(l.years) || 0);
    const totalPeriods = Math.max(1, parseInt(l.totalPeriods, 10) || Math.round(years * 12) || 120);
    return {
      id: l.id || `L${String(idx + 1).padStart(2, '0')}`,
      enabled: l.enabled !== false,
      name: String(l.name || '').trim(),
      type: ['一般房貸', '理財型房貸', '信用貸款'].includes(l.type) ? l.type : '一般房貸',
      rateType: String(l.rateType || '').includes('固定') ? '固定利率' : '機動利率(隨央行連動)',
      amount: Math.max(0, Number(l.amount) || 0),
      years: years || Math.round(totalPeriods / 12),
      totalPeriods,
      grace: Math.max(0, parseInt(l.grace, 10) || 0),
      startDate: String(l.startDate || todayTaipei()),
      payDay: Math.max(1, Math.min(31, parseInt(l.payDay, 10) || 15)),
      origRate: Math.max(0, Number(l.origRate) || 0),
      refiTag: String(l.refiTag || ''),
    };
  }

  function normalizeEtf(e) {
    const months = Array.isArray(e.months)
      ? [...new Set(e.months.map(m => parseInt(m, 10)).filter(m => m >= 1 && m <= 12))].sort((a, b) => a - b)
      : [1, 4, 7, 10];
    const parseOptPct = v => (v === null || v === undefined || v === '') ? null : Math.max(0, Math.min(100, Number(v)));
    const c54Pct = parseOptPct(e.c54Pct);
    return {
      code: String(e.code || '').trim().toUpperCase(),
      label: String(e.label || e.code || '').trim(),
      name: String(e.name || e.label || e.code || '').trim(),
      lots: Math.max(0, Number(e.lots) || 0),
      divPerShare: Math.max(0, Number(e.divPerShare) || 0),
      avgDiv: Math.max(0, Number(e.avgDiv) || Number(e.divPerShare) || 0),
      months,
      isJanOldBonus: Boolean(e.isJanOldBonus),
      lastExDate: String(e.lastExDate || ''),
      lastPayDate: String(e.lastPayDate || ''),
      lastPrice: Number(e.lastPrice) || 0,
      estYieldPct: Number(e.estYieldPct) || 0,
      preExClose: e.preExClose !== null && e.preExClose !== undefined && Number.isFinite(Number(e.preExClose)) && Number(e.preExClose) > 0 ? Number(e.preExClose) : null,
      annualDivPerShare: e.annualDivPerShare !== null && e.annualDivPerShare !== undefined && Number.isFinite(Number(e.annualDivPerShare)) && Number(e.annualDivPerShare) >= 0 ? Number(e.annualDivPerShare) : null,
      fillStatus: e.fillStatus && typeof e.fillStatus === 'object' ? { ...e.fillStatus } : null,
      source: String(e.source || '預設'),
      history: Array.isArray(e.history) ? e.history.slice(0, 8) : [],
      c54Pct: Number.isFinite(c54Pct) ? c54Pct : null,
      c54LatestPct: Number.isFinite(parseOptPct(e.c54LatestPct)) ? parseOptPct(e.c54LatestPct) : null,
      c54AvgPct: Number.isFinite(parseOptPct(e.c54AvgPct)) ? parseOptPct(e.c54AvgPct) : null,
      c5aPct: Math.max(0, Math.min(100, Number(e.c5aPct) || 0)),
      eqPct: Math.max(0, Math.min(100, Number(e.eqPct) || 0)),
      capPct: Math.max(0, Math.min(100, Number(e.capPct) || 0)),
      c54ExDate: String(e.c54ExDate || ''),
      c54Source: String(e.c54Source || (c54Pct !== null ? '手動設定' : '尚未揭露(預設)')),
      c54Auto: e.c54Auto !== false,
      c54History: Array.isArray(e.c54History) ? e.c54History.slice(0, 12) : [],
    };
  }

  function normalizeState(raw) {
    const def = createDefaultState();
    if (!raw || typeof raw !== 'object') return def;

    const rawRebTargets = raw.strategyConfig && raw.strategyConfig.rebalanceTargets;
    const hasLegacy4Buckets = rawRebTargets && rawRebTargets.leverage === undefined && (
      rawRebTargets.market !== undefined || rawRebTargets.dividend !== undefined ||
      rawRebTargets.growth !== undefined || rawRebTargets.cashBond !== undefined
    );

    const merged = {
      ...def,
      ...raw,
      ui: {
        ...def.ui,
        ...(raw.ui || {}),
        subTabs: { ...def.ui.subTabs, ...((raw.ui && raw.ui.subTabs) || {}) },
        accordions: { ...def.ui.accordions, ...((raw.ui && raw.ui.accordions) || {}) },
        dismissedActions: {
          date: String(raw.ui?.dismissedActions?.date || ''),
          ids: Array.isArray(raw.ui?.dismissedActions?.ids) ? [...new Set(raw.ui.dismissedActions.ids.map(String))] : [],
        },
      },
      syncConfig: { ...def.syncConfig, ...(raw.syncConfig || {}) },
      strategyConfig: {
        ...def.strategyConfig,
        ...(raw.strategyConfig || {}),
        rebalanceExtraCash: Math.max(0, Number(raw.strategyConfig?.rebalanceExtraCash) || 0),
        rebalanceTargets: {
          ...def.strategyConfig.rebalanceTargets,
          ...(rawRebTargets || {}),
          ...(hasLegacy4Buckets ? { leverage: 0 } : {}),
        },
      },
      loanParams: { ...def.loanParams, ...(raw.loanParams || {}) },
      dividendConfig: {
        ...def.dividendConfig,
        ...(raw.dividendConfig || {}),
        etfs: Array.isArray(raw.dividendConfig?.etfs) && raw.dividendConfig.etfs.length
          ? raw.dividendConfig.etfs.map(normalizeEtf)
          : def.dividendConfig.etfs,
      },
      cbcOnline: {
        ...def.cbcOnline,
        ...(raw.cbcOnline || {}),
        history: Array.isArray(raw.cbcOnline?.history) && raw.cbcOnline.history.length
          ? raw.cbcOnline.history
          : def.cbcOnline.history,
        latestNews: Array.isArray(raw.cbcOnline?.latestNews) ? raw.cbcOnline.latestNews : [],
      },
      stocks: Array.isArray(raw.stocks) && raw.stocks.length
        ? raw.stocks.map(normalizeStock)
        : def.stocks,
      stockLedger: Array.isArray(raw.stockLedger) ? raw.stockLedger : def.stockLedger,
      loans: Array.isArray(raw.loans)
        ? raw.loans.filter(l => l && (l.name || Number(l.amount) > 0)).map(normalizeLoan)
        : def.loans,
      cbcRecords: Array.isArray(raw.cbcRecords) ? raw.cbcRecords : def.cbcRecords,
      loanLedger: Array.isArray(raw.loanLedger) && raw.loanLedger.length ? raw.loanLedger : def.loanLedger,
    };

    if (!merged.stocks.some(s => s.id === merged.ui.selectedStockId)) {
      merged.ui.selectedStockId = merged.stocks[0]?.id || '';
    }
    return merged;
  }

  /**
   * Smartly imports EITHER unified backup JSON, legacy stock-v7 JSON, OR legacy loan_dashboard JSON!
   */
  function importAnyBackup(currentState, parsed) {
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('JSON 格式無效');
    }
    // 1. Unified format
    if (parsed.schemaVersion >= 2 || (Array.isArray(parsed.stocks) && Array.isArray(parsed.loans))) {
      return { state: normalizeState(parsed), kind: '整合版完整備份' };
    }
    // 2. Legacy stock-v7 backup
    if (Array.isArray(parsed.stocks)) {
      const next = structuredClone ? structuredClone(currentState) : JSON.parse(JSON.stringify(currentState));
      next.stocks = parsed.stocks.map(normalizeStock);
      if (Number.isFinite(Number(parsed.cashReserve))) next.cashReserve = Number(parsed.cashReserve);
      if (Array.isArray(parsed.ledger)) next.stockLedger = parsed.ledger;
      if (parsed.syncConfig) {
        next.syncConfig = { ...next.syncConfig, ...parsed.syncConfig };
      }
      return { state: normalizeState(next), kind: '舊版「台股戰情 v7」備份' };
    }
    // 3. Legacy loan_dashboard backup
    if (Array.isArray(parsed.loans) && parsed.params) {
      const next = structuredClone ? structuredClone(currentState) : JSON.parse(JSON.stringify(currentState));
      next.loans = parsed.loans.filter(l => l && (l.name || Number(l.amount) > 0)).map(normalizeLoan);
      next.loanParams = { ...next.loanParams, ...parsed.params };
      if (parsed.dividendConfig) {
        next.dividendConfig = {
          ...next.dividendConfig,
          ...parsed.dividendConfig,
          etfs: Array.isArray(parsed.dividendConfig.etfs)
            ? parsed.dividendConfig.etfs.map(normalizeEtf)
            : next.dividendConfig.etfs,
        };
      }
      if (Array.isArray(parsed.cbcRecords)) {
        next.cbcRecords = parsed.cbcRecords.filter(r => r && (r.date || r.desc));
      }
      if (Array.isArray(parsed.ledger)) next.loanLedger = parsed.ledger;
      if (parsed.loanBaseline) next.loanBaseline = parsed.loanBaseline;
      return { state: normalizeState(next), kind: '舊版「貸款×配息總控」備份' };
    }
    throw new Error('無法辨識的備份檔格式（需為整合版、台股戰情v7或貸款×配息總控 JSON）');
  }

  return {
    STORAGE_KEY,
    TW_STOCK_DB,
    todayTaipei,
    nowTaipeiDisplay,
    createDefaultState,
    normalizeStock,
    normalizeLoan,
    normalizeEtf,
    normalizeState,
    importAnyBackup,
  };
})();
