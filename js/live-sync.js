/**
 * Unified 4-Layer Real-Time Data Sync Engine
 * Layer 1: Same-origin auto-updated ./data/live-snapshot.json & ./data/tw-all-quotes.json (Zero CORS, GitHub Actions powered)
 * Layer 2: Direct Browser CORS FinMind v4 API (works directly on any mobile browser for any Taiwan stock/ETF)
 * Layer 3: Optional User Unified Google Apps Script (TWSE MIS intraday + Yahoo + CBC)
 * Layer 4: Smart Offline Paste Parsers (Prices / Dividends / CBC) + Channel Diagnostics + 10-Point Self-Check
 */

window.LiveSync = (function () {
  let _allQuotesCache = null;
  let _etf54cCache = null;
  let _finmindInfoCache = null;
  let _lastSnapshot = null;

  function fetchWithTimeout(url, opts = {}, timeoutMs = 8000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    return fetch(url, { ...opts, signal: ctrl.signal }).finally(() => clearTimeout(timer));
  }

  function formatTaipeiDate(daysAgo = 0) {
    const d = new Date(Date.now() + 8 * 3600 * 1000 - daysAgo * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }

  function rocToIso(str) {
    if (!str) return '';
    const s = String(str).trim().replace(/\./g, '/').replace(/-/g, '/');
    const m = s.match(/(\d{2,4})[/年](\d{1,2})[/月](\d{1,2})/);
    if (!m) return '';
    let y = parseInt(m[1], 10);
    if (y < 1911) y += 1911;
    return `${y}-${String(parseInt(m[2], 10)).padStart(2, '0')}-${String(parseInt(m[3], 10)).padStart(2, '0')}`;
  }

  function inferPayoutMonths(divHistory) {
    if (!divHistory || !divHistory.length) return { months: [], latestDiv: 0, avgDiv: 0 };
    const sorted = [...divHistory].sort((a, b) => String(b.exDate).localeCompare(String(a.exDate)));
    const latestMs = Date.parse(sorted[0].exDate) || Date.now();
    const cutoff = latestMs - 370 * 86400 * 1000;
    const recent = sorted.filter(r => (Date.parse(r.exDate) || 0) >= cutoff);
    const list = recent.length ? recent : sorted.slice(0, 1);

    const latestDiv = Number(list[0].div) || 0;
    const avgDiv = Number((list.reduce((a, b) => a + (Number(b.div) || 0), 0) / list.length).toFixed(4));

    const gaps = [];
    for (let i = 0; i < list.length - 1; i++) {
      const g = Math.abs((Date.parse(list[i].exDate) - Date.parse(list[i + 1].exDate)) / 86400000);
      if (g > 5) gaps.push(g);
    }
    gaps.sort((a, b) => a - b);
    const medianGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 999;

    const mSet = new Set();
    list.forEach(r => {
      const ds = r.payDate || r.exDate || '';
      const mm = parseInt(ds.slice(5, 7), 10);
      if (mm >= 1 && mm <= 12) mSet.add(mm);
    });

    let months = [...mSet].sort((a, b) => a - b);
    if (list.length >= 9 || (list.length >= 3 && medianGap <= 40)) {
      months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    } else if (list.length >= 3 && list.length <= 5 && months.length === 3) {
      const rems = new Set(months.map(m => m % 3));
      if (rems.size === 1) {
        const rem = [...rems][0];
        const base = rem === 0 ? 3 : rem;
        months = [base, base + 3, base + 6, base + 9];
      }
    }
    return { months, latestDiv, avgDiv };
  }

  // =========================================================================
  // LAYER 1: Same-Origin Live Snapshot, All-Quotes & TWSE Official 54C Directory
  // =========================================================================
  async function fetchLiveSnapshot() {
    try {
      const res = await fetchWithTimeout(`./data/live-snapshot.json?t=${Date.now()}`, { cache: 'no-store' }, 6000);
      if (!res.ok) return null;
      const data = await res.json();
      _lastSnapshot = data;
      return data;
    } catch (_) {
      return null;
    }
  }

  async function loadAllQuotesDirectory() {
    if (_allQuotesCache) return _allQuotesCache;
    try {
      const res = await fetchWithTimeout(`./data/tw-all-quotes.json?t=${Date.now()}`, { cache: 'no-store' }, 7000);
      if (!res.ok) return null;
      const data = await res.json();
      _allQuotesCache = data.quotes || {};
      return _allQuotesCache;
    } catch (_) {
      return null;
    }
  }

  async function loadEtf54cDirectory(forceReload = false) {
    if (_etf54cCache && !forceReload) return _etf54cCache;
    try {
      const res = await fetchWithTimeout(`./data/tw-etf-54c.json?t=${Date.now()}`, { cache: 'no-store' }, 7000);
      if (!res.ok) return null;
      const data = await res.json();
      _etf54cCache = data;
      return _etf54cCache;
    } catch (_) {
      return null;
    }
  }

  // =========================================================================
  // LAYER 2: Direct Browser CORS — FinMind v4
  // =========================================================================
  async function fetchFinMindDataset(dataset, dataId, startDate, token = '') {
    const params = new URLSearchParams({ dataset });
    if (dataId) params.set('data_id', dataId);
    if (startDate) params.set('start_date', startDate);
    if (token) params.set('token', token);
    const url = `https://api.finmindtrade.com/api/v4/data?${params.toString()}`;
    const res = await fetchWithTimeout(url, { mode: 'cors' }, 8000);
    if (!res.ok) throw new Error(`FinMind HTTP ${res.status}`);
    const json = await res.json();
    if (json.status !== 200 && !Array.isArray(json.data)) {
      throw new Error(json.msg || 'FinMind error');
    }
    return json.data || [];
  }

  async function fetchFinMindSymbol(code, token = '', includeDividends = true) {
    const c = String(code || '').trim().toUpperCase();
    const startPrice = formatTaipeiDate(380);
    const startDiv = formatTaipeiDate(740);
    const tasks = [fetchFinMindDataset('TaiwanStockPrice', c, startPrice, token)];
    if (includeDividends) tasks.push(fetchFinMindDataset('TaiwanStockDividend', c, startDiv, token));
    if (!_finmindInfoCache) tasks.push(fetchFinMindDataset('TaiwanStockInfo', c, '', token));

    const results = await Promise.allSettled(tasks);
    const priceRows = results[0].status === 'fulfilled' ? results[0].value : [];
    const divRows = includeDividends && results[1]?.status === 'fulfilled' ? results[1].value : [];
    const infoIdx = includeDividends ? 2 : 1;
    const infoRows = !_finmindInfoCache && results[infoIdx]?.status === 'fulfilled' ? results[infoIdx].value : [];

    if (!priceRows.length && !divRows.length) return null;

    const validPrices = priceRows.filter(r => Number(r.close) > 0);
    const latest = validPrices[validPrices.length - 1];
    const prev = validPrices[validPrices.length - 2];
    const last20 = validPrices.slice(-20);
    const last60 = validPrices.slice(-60);
    const last240 = validPrices.slice(-240);
    const ma20 = last20.length ? Number((last20.reduce((a, b) => a + Number(b.close), 0) / last20.length).toFixed(4)) : null;
    const ma60 = last60.length >= 40 ? Number((last60.reduce((a, b) => a + Number(b.close), 0) / last60.length).toFixed(4)) : null;
    const ma240 = last240.length >= 180 ? Number((last240.reduce((a, b) => a + Number(b.close), 0) / last240.length).toFixed(4)) : null;
    const high3m = last60.length ? Math.max(...last60.map(r => Number(r.max) || Number(r.close))) : null;

    const divs = divRows
      .map(r => {
        const earn = Number(r.CashEarningsDistribution) || 0;
        const surp = Number(r.CashStatutorySurplus) || 0;
        const amt = earn + surp > 0 ? (earn + surp) : (Number(r.CashDividend) || 0);
        const effEarn = earn + surp > 0 ? earn : amt;
        const earnPct = amt > 0 ? Number(((effEarn / amt) * 100).toFixed(2)) : 100;
        const exDate = String(r.CashExDividendTradingDate || r.date || '').slice(0, 10);
        let payDate = String(r.CashDividendPaymentDate || '').slice(0, 10);
        if (exDate && !/^\d{4}-\d{2}-\d{2}$/.test(payDate)) {
          const dt = new Date(Date.parse(exDate) + 26 * 86400 * 1000);
          if (!Number.isNaN(dt.getTime())) payDate = dt.toISOString().slice(0, 10);
        }
        return { exDate, payDate, div: Number(amt.toFixed(4)), earnPct, source: 'FinMind' };
      })
      .filter(d => d.div > 0 && /^\d{4}-\d{2}-\d{2}$/.test(d.exDate))
      .sort((a, b) => b.exDate.localeCompare(a.exDate));

    const { months, latestDiv, avgDiv } = inferPayoutMonths(divs);
    const info = infoRows.find(r => r.stock_id === c);

    // Individual stock 54C composition from FinMind earnings ratio
    let c54Stock = null;
    if (!/^00/.test(c) && divs.length) {
      const rec = divs.slice(0, 4);
      const latestPct = rec[0].earnPct;
      const avgPct = Number((rec.reduce((a, b) => a + b.earnPct, 0) / rec.length).toFixed(2));
      c54Stock = {
        code: c,
        name: info?.stock_name || c,
        c54LatestPct: latestPct,
        c54AvgPct: avgPct,
        c5aLatestPct: 0,
        c5aAvgPct: 0,
        eqLatestPct: 0,
        eqAvgPct: 0,
        capLatestPct: Number((100 - latestPct).toFixed(2)),
        capAvgPct: Number((100 - avgPct).toFixed(2)),
        otherLatestPct: 0,
        otherAvgPct: 0,
        latestExDate: rec[0].exDate,
        count1y: rec.length,
        source: 'FinMind盈餘配息占比',
        history: rec.map(r => ({
          exDate: r.exDate, payDate: r.payDate, amt: r.div,
          c54: r.earnPct, c5a: 0, eq: 0, cap: Number((100 - r.earnPct).toFixed(2)), other: 0,
        })),
      };
    }

    return {
      code: c,
      name: info?.stock_name || '',
      market: info?.type === 'tpex' ? '上櫃' : (info?.type === 'twse' ? '上市' : ''),
      price: latest ? Number(latest.close) : null,
      prevClose: prev ? Number(prev.close) : (latest ? Number(latest.close) : null),
      tradeDate: latest?.date || '',
      ma20,
      ma60,
      ma240,
      high3m,
      latestDiv,
      avgDiv,
      lastExDate: divs[0]?.exDate || '',
      lastPayDate: divs[0]?.payDate || '',
      payoutMonths: months,
      divHistory: divs.slice(0, 8),
      c54: c54Stock,
      source: 'FinMind即時',
    };
  }

  function inferOverseas54c(code, name) {
    const c = String(code || '').toUpperCase();
    if (/^00/.test(c) && (c.endsWith('B') || /(美債|公司債|投等債|非投等債|美股|NASDAQ|FANG|MAG7|S&P|美國|日本|全球)/.test(name || ''))) {
      return {
        code: c,
        name: name || c,
        c54LatestPct: 0,
        c54AvgPct: 0,
        c5aLatestPct: 0,
        c5aAvgPct: 0,
        eqLatestPct: 0,
        eqAvgPct: 0,
        capLatestPct: 0,
        capAvgPct: 0,
        otherLatestPct: 100,
        otherAvgPct: 100,
        latestExDate: '',
        count1y: 0,
        source: '海外所得(免54C/免二代健保)',
        history: [],
      };
    }
    return null;
  }

  async function lookup54c(rawCode, state) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) throw new Error('請輸入股票或 ETF 代號');

    const [c54Dir, snap, dir] = await Promise.all([
      loadEtf54cDirectory(true),
      _lastSnapshot ? Promise.resolve(_lastSnapshot) : fetchLiveSnapshot(),
      loadAllQuotesDirectory(),
    ]);
    const knownName = dir?.[code]?.[0] || snap?.symbols?.[code]?.name || window.Defaults.TW_STOCK_DB[code]?.name || code;

    // 1. Official TWSE 113+ ETF 54C directory
    if (c54Dir?.etfs?.[code]) {
      return { ...c54Dir.etfs[code], name: c54Dir.etfs[code].name || knownName, updatedAtDisplay: c54Dir.updatedAtDisplay || '' };
    }
    // 2. Live snapshot symbol c54
    if (snap?.symbols?.[code]?.c54) {
      return { ...snap.symbols[code].c54, name: snap.symbols[code].name || knownName, updatedAtDisplay: snap.updatedAtDisplay || '' };
    }
    // 3. Overseas bond / global equity ETF rule
    const overseas = inferOverseas54c(code, knownName);
    if (overseas) return overseas;

    // 4. Individual Taiwan stock via direct Browser CORS FinMind
    if (!/^00/.test(code)) {
      const fm = await fetchFinMindSymbol(code, state?.syncConfig?.finmindToken || '', true);
      if (fm?.c54) return { ...fm.c54, name: fm.name || knownName };
    }

    // 5. Optional custom GAS endpoint
    const gasUrl = (state?.syncConfig?.customGasUrl || '').trim();
    if (gasUrl) {
      try {
        const g = await callGasEndpoint(gasUrl, `mode=54c&symbols=${encodeURIComponent(code)}`);
        if (g?.etf54c?.[code]) return g.etf54c[code];
      } catch (_) {}
    }

    return {
      code,
      name: knownName,
      c54LatestPct: null,
      c54AvgPct: null,
      c5aLatestPct: 0,
      c5aAvgPct: 0,
      eqLatestPct: 0,
      eqAvgPct: 0,
      capLatestPct: 0,
      capAvgPct: 0,
      otherLatestPct: 0,
      otherAvgPct: 0,
      latestExDate: '',
      count1y: 0,
      source: 'TWSE尚未揭露配息組成',
      history: [],
    };
  }

  // =========================================================================
  // LAYER 3: Optional User Unified Google Apps Script (GAS)
  // =========================================================================
  async function callGasEndpoint(baseUrl, queryParams = '') {
    if (!baseUrl) return null;
    const sep = baseUrl.includes('?') ? '&' : '?';
    const url = queryParams ? `${baseUrl}${sep}${queryParams}` : baseUrl;
    const res = await fetchWithTimeout(url, { method: 'GET', redirect: 'follow' }, 9500);
    if (!res.ok) throw new Error(`GAS HTTP ${res.status}`);
    return await res.json();
  }

  // =========================================================================
  // UNIFIED SINGLE-SYMBOL LOOKUP (For Add Stock / Add ETF modals)
  // =========================================================================
  async function lookupSymbol(rawCode, state) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) throw new Error('請輸入股票或 ETF 代號');

    const result = {
      code,
      name: '',
      type: /^00/.test(code) ? 'ETF' : 'STOCK',
      market: '上市',
      price: null,
      prevClose: null,
      ma20: null,
      high3m: null,
      latestDiv: 0,
      avgDiv: 0,
      lastExDate: '',
      lastPayDate: '',
      payoutMonths: [],
      divHistory: [],
      source: '',
    };

    // 1. Check snapshot
    const snap = _lastSnapshot || (await fetchLiveSnapshot());
    if (snap && snap.symbols && snap.symbols[code]) {
      const s = snap.symbols[code];
      Object.assign(result, {
        name: s.name || result.name,
        market: s.market || result.market,
        price: s.price,
        prevClose: s.prevClose,
        ma20: s.ma20,
        high3m: s.high3m,
        latestDiv: s.latestDiv || 0,
        avgDiv: s.avgDiv || 0,
        lastExDate: s.lastExDate || '',
        lastPayDate: s.lastPayDate || '',
        payoutMonths: s.payoutMonths || [],
        divHistory: s.divHistory || [],
        source: s.source || '即時快照',
      });
    }

    // 2. Check all-Taiwan 5,600+ directory
    const dir = await loadAllQuotesDirectory();
    if (dir && dir[code]) {
      const [dName, dMkt, dClose, dPrev] = dir[code];
      if (!result.name) result.name = dName;
      if (dMkt) result.market = dMkt;
      if (!result.price) {
        result.price = dClose;
        result.prevClose = dPrev;
        result.source = 'TWSE/TPEx全市場';
      }
    }

    // 3. Direct CORS FinMind live enrichment (especially for custom tickers not in snapshot!)
    try {
      const fm = await fetchFinMindSymbol(code, state?.syncConfig?.finmindToken || '', true);
      if (fm) {
        if (!result.name && fm.name) result.name = fm.name;
        if (!result.market && fm.market) result.market = fm.market;
        if (!result.price && fm.price) result.price = fm.price;
        if (!result.ma20 && fm.ma20) result.ma20 = fm.ma20;
        if (!result.high3m && fm.high3m) result.high3m = fm.high3m;
        if (fm.divHistory?.length && (!result.divHistory.length || fm.lastExDate > result.lastExDate)) {
          result.latestDiv = fm.latestDiv;
          result.avgDiv = fm.avgDiv;
          result.lastExDate = fm.lastExDate;
          result.lastPayDate = fm.lastPayDate;
          result.payoutMonths = fm.payoutMonths;
          result.divHistory = fm.divHistory;
        }
        if (!result.source) result.source = fm.source;
      }
    } catch (_) {}

    // 4. Fallback built-in DB
    if (!result.price && window.Defaults.TW_STOCK_DB[code]) {
      const ref = window.Defaults.TW_STOCK_DB[code];
      result.name = result.name || ref.name;
      result.type = ref.type || result.type;
      result.market = ref.market || result.market;
      result.price = ref.price;
      result.ma20 = ref.ma20;
      result.high3m = ref.high3m;
      result.latestDiv = result.latestDiv || ref.div || 0;
      result.lastExDate = result.lastExDate || ref.exDate || '';
      result.source = '離線參考庫';
    }

    // Attach live 54C composition automatically
    try {
      const c54 = await lookup54c(code, state);
      if (c54) result.c54 = c54;
    } catch (_) {}

    if (!result.price) {
      throw new Error(`查無代號 ${code} 的報價資料，請確認代號是否正確`);
    }
    if (!result.ma20) result.ma20 = result.price;
    if (!result.high3m) result.high3m = result.price;
    if (!result.name) result.name = code;
    return result;
  }

  function apply54cToEtf(etf, c54Info, basis = 'avg', forceOverwrite = false) {
    if (!etf || !c54Info) return false;
    const hasNum = c54Info.c54LatestPct !== null && c54Info.c54LatestPct !== undefined && Number.isFinite(Number(c54Info.c54LatestPct));
    if (!hasNum) {
      if (etf.c54Pct === null || forceOverwrite) {
        etf.c54Source = c54Info.source || 'TWSE尚未揭露(沿用預設)';
      }
      return false;
    }
    etf.c54LatestPct = Number(c54Info.c54LatestPct);
    etf.c54AvgPct = c54Info.c54AvgPct !== null && c54Info.c54AvgPct !== undefined ? Number(c54Info.c54AvgPct) : etf.c54LatestPct;
    etf.c5aPct = Number(basis === 'latest' ? (c54Info.c5aLatestPct ?? 0) : (c54Info.c5aAvgPct ?? c54Info.c5aLatestPct ?? 0));
    etf.eqPct = Number(basis === 'latest' ? (c54Info.eqLatestPct ?? 0) : (c54Info.eqAvgPct ?? c54Info.eqLatestPct ?? 0));
    etf.capPct = Number(basis === 'latest' ? (c54Info.capLatestPct ?? 0) : (c54Info.capAvgPct ?? c54Info.capLatestPct ?? 0));
    if (c54Info.latestExDate) etf.c54ExDate = c54Info.latestExDate;
    if (Array.isArray(c54Info.history) && c54Info.history.length) etf.c54History = c54Info.history.slice(0, 12);

    if (etf.c54Auto !== false || forceOverwrite || etf.c54Pct === null) {
      etf.c54Pct = basis === 'latest' ? etf.c54LatestPct : etf.c54AvgPct;
      etf.c54Source = c54Info.source || 'TWSE官方公告';
      if (forceOverwrite) etf.c54Auto = true;
    }
    return true;
  }

  // =========================================================================
  // MASTER AUTO-SYNC ALL (Runs automatically on App Open + Manual Button)
  // =========================================================================
  async function syncAllLive(state, opts = {}) {
    const deepFinMind = Boolean(opts.deepFinMind);
    const force54c = Boolean(opts.force54c);
    const updated = { stocks: 0, etfs: 0, c54Count: 0, cbc: false, source: '', taiex: null, marketStatus: '' };
    const [snap, dir, c54Dir] = await Promise.all([
      fetchLiveSnapshot(),
      loadAllQuotesDirectory(),
      loadEtf54cDirectory(true),
    ]);
    let gasData = null;

    // Optional Layer 3: User Custom GAS
    const gasUrl = (state.syncConfig?.customGasUrl || '').trim();
    if (gasUrl) {
      try {
        const allCodes = [...new Set([
          ...(state.stocks || []).map(s => s.code),
          ...(state.dividendConfig?.etfs || []).map(e => e.code),
        ])];
        gasData = await callGasEndpoint(gasUrl, `mode=all&symbols=${encodeURIComponent(allCodes.join(','))}`);
      } catch (e) {
        console.warn('[GAS sync failed, using Snapshot + FinMind]', e.message);
      }
    }

    // Merge source helper for any ticker
    const missingForFinMind = new Set();
    const allTrackedCodes = [...new Set([
      ...(state.stocks || []).map(s => s.code),
      ...(state.dividendConfig?.etfs || []).map(e => e.code),
    ])];

    const symbolDataMap = {};
    allTrackedCodes.forEach(code => {
      const fromGas = gasData?.symbols?.[code];
      const fromSnap = snap?.symbols?.[code];
      const fromDir = dir?.[code];
      const fromNav = snap?.etfNavs?.[code]; // [nav, premPct, navTime]
      const navExtra = Array.isArray(fromNav) && fromNav[0] > 0
        ? { nav: Number(fromNav[0]), premiumDiscountPct: Number(fromNav[1]), navTime: fromNav[2] || '' }
        : {};

      if (fromGas && fromGas.price) {
        symbolDataMap[code] = { ...navExtra, ...fromSnap, ...fromGas, source: 'GAS即時' };
      } else if (fromSnap && fromSnap.price) {
        symbolDataMap[code] = { ...navExtra, ...fromSnap };
      } else if (fromDir) {
        symbolDataMap[code] = {
          ...navExtra,
          code, name: fromDir[0], market: fromDir[1], price: fromDir[2], prevClose: fromDir[3], source: 'TWSE/TPEx',
        };
        missingForFinMind.add(code);
      } else {
        if (Object.keys(navExtra).length) symbolDataMap[code] = { code, ...navExtra };
        missingForFinMind.add(code);
      }
      if (deepFinMind && !fromGas) {
        missingForFinMind.add(code);
      }
    });

    // Layer 2: Direct Browser CORS FinMind for any custom/missing tickers (or manual deep refresh)
    const fmQueue = [...missingForFinMind].slice(0, 12); // rate-limit safe
    for (let i = 0; i < fmQueue.length; i += 3) {
      const chunk = fmQueue.slice(i, i + 3);
      const resArr = await Promise.allSettled(
        chunk.map(c => fetchFinMindSymbol(c, state.syncConfig?.finmindToken || '', true))
      );
      resArr.forEach((r, idx) => {
        if (r.status === 'fulfilled' && r.value) {
          const c = chunk[idx];
          const fm = r.value;
          const prev = symbolDataMap[c] || {};
          const useFmPrice = !prev.price || (fm.tradeDate && snap?.tradeDate && fm.tradeDate > snap.tradeDate);
          symbolDataMap[c] = {
            ...prev,
            name: prev.name || fm.name || c,
            market: prev.market || fm.market || '上市',
            price: useFmPrice ? (fm.price || prev.price) : prev.price,
            prevClose: useFmPrice ? (fm.prevClose || prev.prevClose) : prev.prevClose,
            ma20: fm.ma20 || prev.ma20,
            ma60: fm.ma60 || prev.ma60 || null,
            ma240: fm.ma240 || prev.ma240 || null,
            high3m: fm.high3m || prev.high3m,
            latestDiv: (fm.lastExDate && (!prev.lastExDate || fm.lastExDate >= prev.lastExDate)) ? fm.latestDiv : (prev.latestDiv ?? fm.latestDiv),
            avgDiv: fm.avgDiv || prev.avgDiv || 0,
            lastExDate: (fm.lastExDate && (!prev.lastExDate || fm.lastExDate >= prev.lastExDate)) ? fm.lastExDate : (prev.lastExDate || ''),
            lastPayDate: fm.lastPayDate || prev.lastPayDate || '',
            payoutMonths: fm.payoutMonths?.length ? fm.payoutMonths : (prev.payoutMonths || []),
            divHistory: fm.divHistory?.length ? fm.divHistory : (prev.divHistory || []),
            c54: prev.c54 || fm.c54 || null,
            source: useFmPrice ? 'FinMind即時' : (prev.source || 'FinMind即時'),
          };
        }
      });
    }

    // Apply to Stock War Room Holdings
    (state.stocks || []).forEach(s => {
      const d = symbolDataMap[s.code];
      if (!d || !(d.price > 0)) return;
      s.price = window.Engines.roundToTwTick(d.price, s.type);
      if (d.prevClose > 0) s.prevClose = d.prevClose;
      if (d.name && d.name !== s.code) s.name = d.name;
      if (d.market) s.market = d.market;
      if (d.ma20 > 0) s.ma20 = Number(d.ma20.toFixed(2));
      if (d.ma60 > 0) s.ma60 = Number(d.ma60.toFixed(2));
      if (d.ma240 > 0) s.ma240 = Number(d.ma240.toFixed(2));
      if (d.high3m > 0) s.high3m = window.Engines.roundToTwTick(d.high3m, s.type);
      if (d.nav > 0) {
        s.nav = Number(d.nav);
        s.premiumDiscountPct = d.premiumDiscountPct !== undefined && d.premiumDiscountPct !== null
          ? Number(d.premiumDiscountPct)
          : Number((((s.price - s.nav) / s.nav) * 100).toFixed(2));
        if (d.navTime) s.navTime = d.navTime;
      }
      s.priceSource = d.source || 'LIVE';

      const detSplit = Number(d.splitRatio) || 1;
      if (state.syncConfig.syncSplit && detSplit > 1.2 && s.splitRatio === 1 && s.refHigh > 0 && (s.refHigh / s.price) >= detSplit * 0.65) {
        s.splitRatio = detSplit;
        s.splitDate = d.splitDate || '';
      }

      // Live refHigh & H' update: track BOTH current price AND rolling 3-month high (high3m)
      const sr = Number(s.splitRatio) > 0 ? Number(s.splitRatio) : 1;
      const liveHigh = Math.max(s.price, Number(d.high3m) || 0);
      if (state.syncConfig.autoRaiseHigh && liveHigh > 0) {
        if (!(s.refHigh > 0) || liveHigh > s.refHigh / sr) {
          s.refHigh = window.Engines.roundToTwTick(liveHigh * sr, s.type);
        }
      }

      if (state.syncConfig.syncDividend && d.latestDiv !== undefined && d.latestDiv !== null) {
        const exCloseEnough = d.lastExDate && s.exDate && Math.abs(new Date(d.lastExDate) - new Date(s.exDate)) <= 4 * 86400000;
        if (d.latestDiv > 0 && (!s.exDate || !d.lastExDate || d.lastExDate >= s.exDate || exCloseEnough)) {
          s.div = Number(d.latestDiv);
          if (d.lastExDate) s.exDate = d.lastExDate;
        }
      }
      if (d.preExClose > 0) s.preExClose = Number(d.preExClose);
      if (d.annualDivPerShare !== undefined && d.annualDivPerShare !== null) s.annualDivPerShare = Number(d.annualDivPerShare);
      if (d.fillStatus && typeof d.fillStatus === 'object') s.fillStatus = d.fillStatus;
      updated.stocks++;
    });

    // Apply to Dividend Calendar ETFs (including real-time 54C composition!)
    const divMode = state.dividendConfig?.divSyncMode || 'latest';
    const c54Basis = state.dividendConfig?.c54SyncBasis || 'avg';
    const autoMonths = Boolean(state.dividendConfig?.divAutoUpdateMonths);
    (state.dividendConfig?.etfs || []).forEach(e => {
      const d = symbolDataMap[e.code];
      if (d) {
        if (d.name && d.name !== e.code) e.name = d.name;
        if (d.price > 0) e.lastPrice = Number(d.price);
        if (d.latestDiv > 0) {
          e.avgDiv = d.avgDiv > 0 ? Number(d.avgDiv) : Number(d.latestDiv);
          e.divPerShare = divMode === 'avg' && e.avgDiv > 0 ? e.avgDiv : Number(d.latestDiv);
          if (d.lastExDate) e.lastExDate = d.lastExDate;
          if (d.lastPayDate) e.lastPayDate = d.lastPayDate;
        }
        if (autoMonths && Array.isArray(d.payoutMonths) && d.payoutMonths.length > 0) {
          if (!(e.months.length === 12 && d.payoutMonths.length < 12)) {
            e.months = d.payoutMonths;
          }
        }
        if (Array.isArray(d.divHistory) && d.divHistory.length) {
          e.history = d.divHistory.slice(0, 8);
        }
        if (d.preExClose > 0) e.preExClose = Number(d.preExClose);
        if (d.annualDivPerShare !== undefined && d.annualDivPerShare !== null) e.annualDivPerShare = Number(d.annualDivPerShare);
        if (d.fillStatus && typeof d.fillStatus === 'object') e.fillStatus = d.fillStatus;
        if (e.lastPrice > 0 && e.divPerShare > 0 && e.months.length > 0) {
          e.estYieldPct = Number(((e.divPerShare * e.months.length / e.lastPrice) * 100).toFixed(2));
        }
        e.source = d.source || '即時快照';
        updated.etfs++;
      }

      // Live 54C composition merge: GAS -> TWSE 113+ ETF 54C directory -> Snapshot -> FinMind stock -> Overseas rule
      const c54Info =
        gasData?.etf54c?.[e.code] ||
        c54Dir?.etfs?.[e.code] ||
        d?.c54 ||
        inferOverseas54c(e.code, e.name);
      if (apply54cToEtf(e, c54Info, c54Basis, force54c)) {
        updated.c54Count++;
      }
    });
    if (updated.etfs > 0) {
      state.dividendConfig.divLastSyncedAt = window.Defaults.nowTaipeiDisplay();
    }
    if (updated.c54Count > 0 || c54Dir) {
      state.dividendConfig.c54LastSyncedAt = c54Dir?.updatedAtDisplay || window.Defaults.nowTaipeiDisplay();
    }

    // Apply CBC Policy Rates & Press Releases
    const cbcSrc = (gasData?.cbc?.history?.length ? gasData.cbc : null) || (snap?.cbc?.history?.length ? snap.cbc : null);
    if (cbcSrc) {
      state.cbcOnline.history = cbcSrc.history;
      if (Array.isArray(cbcSrc.latestNews) && cbcSrc.latestNews.length) {
        state.cbcOnline.latestNews = cbcSrc.latestNews;
      }
      state.cbcOnline.sourceName = cbcSrc.sourceName || '中央銀行官網';
      state.cbcOnline.lastSyncedAt = snap?.updatedAtDisplay || window.Defaults.nowTaipeiDisplay();
      updated.cbc = true;
    }

    // TAIEX, TXF & US 4 Major Indices Metadata
    const taiex = gasData?.taiex || snap?.marketIndices?.taiex || snap?.taiex || null;
    if (taiex) {
      state.syncConfig.taiex = taiex;
      updated.taiex = taiex;
    }
    if (snap?.marketIndices) {
      state.syncConfig.marketIndices = {
        ...snap.marketIndices,
        taiex: taiex || snap.marketIndices.taiex,
      };
    }
    state.syncConfig.marketStatus = snap?.marketStatus || '已同步';
    state.syncConfig.lastSyncTime = window.Defaults.nowTaipeiDisplay();
    if (snap?.updatedAt) state.syncConfig.snapshotUpdatedAt = snap.updatedAt;
    else state.syncConfig.snapshotUpdatedAt = new Date().toISOString();
    if (snap?.tradeDate) state.syncConfig.snapshotTradeDate = snap.tradeDate;
    updated.source = gasData ? 'GAS 即時 + 快照' : (snap ? `即時行情 (${snap.updatedAtDisplay || '最新'})` : 'FinMind 直連');
    state.syncConfig.lastSyncSource = updated.source;

    return updated;
  }

  // =========================================================================
  // LAYER 4: Smart Paste Parsers (Prices, Dividends, CBC)
  // =========================================================================
  function parseBatchPrices(text, state) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let count = 0;
    lines.forEach(line => {
      const m = line.match(/^([A-Za-z0-9]{4,7})[\s,:\t]+(\d+(?:\.\d+)?)/);
      if (!m) return;
      const code = m[1].toUpperCase();
      const price = Number(m[2]);
      if (!(price > 0)) return;
      state.stocks.forEach(s => {
        if (s.code === code) {
          s.price = window.Engines.roundToTwTick(price, s.type);
          s.priceSource = '手動批次';
          const sr = Number(s.splitRatio) > 0 ? Number(s.splitRatio) : 1;
          if (state.syncConfig.autoRaiseHigh && s.price > s.refHigh / sr) {
            s.refHigh = window.Engines.roundToTwTick(s.price * sr, s.type);
          }
          count++;
        }
      });
      state.dividendConfig.etfs.forEach(e => {
        if (e.code === code) {
          e.lastPrice = price;
          if (e.divPerShare > 0 && e.months.length > 0) {
            e.estYieldPct = Number(((e.divPerShare * e.months.length / price) * 100).toFixed(2));
          }
        }
      });
    });
    return count;
  }

  function parsePastedDividendText(text, state) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let updated = 0;
    lines.forEach(line => {
      const codeM = line.match(/\b(00\d{2,4}[A-Z]?|\d{4})\b/i);
      if (!codeM) return;
      const code = codeM[1].toUpperCase();
      const rest = line.replace(codeM[0], '');
      const nums = (rest.match(/\b\d+\.\d{1,4}\b/g) || []).map(Number).filter(n => n > 0 && n < 100);
      const pctM = rest.match(/(\d+(?:\.\d+)?)\s*%/);
      const dates = (rest.match(/\d{2,4}[/-]\d{1,2}[/-]\d{1,2}/g) || []).map(rocToIso).filter(Boolean);
      if (!nums.length && !pctM) return;
      let etf = state.dividendConfig.etfs.find(e => e.code === code);
      if (!etf) {
        etf = window.Defaults.normalizeEtf({ code, label: code, name: code, lots: 1, divPerShare: nums[0] || 0, months: [1, 4, 7, 10] });
        state.dividendConfig.etfs.push(etf);
      }
      if (nums.length) etf.divPerShare = nums[0];
      if (pctM) {
        etf.c54Pct = Math.max(0, Math.min(100, Number(pctM[1])));
        etf.c54Source = '貼上解析';
        etf.c54Auto = false;
      }
      if (dates[0]) etf.lastExDate = dates[0];
      if (dates[1]) etf.lastPayDate = dates[1];
      etf.source = '貼上解析';
      updated++;
    });
    return updated;
  }

  function parsePastedCbcText(text, state) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const parsed = [];
    lines.forEach(line => {
      const dm = line.match(/(\d{2,4})[/年.-](\d{1,2})[/月.-](\d{1,2})/);
      const nums = (line.match(/\b\d+(?:\.\d{1,3})?\b/g) || []).map(Number).filter(v => v >= 0.25 && v <= 15);
      if (dm && nums.length) {
        const date = rocToIso(dm[0]);
        if (date) {
          parsed.push({
            date,
            rate: Number(nums[0].toFixed(3)),
            collateralRate: nums[1] ? Number(nums[1].toFixed(3)) : null,
            shortTermRate: nums[2] ? Number(nums[2].toFixed(3)) : null,
          });
        }
      }
    });
    if (!parsed.length) {
      const rm = String(text || '').match(/重貼現率[^0-9]{0,12}(\d+(?:\.\d+)?)\s*%/);
      if (rm) {
        parsed.push({ date: window.Defaults.todayTaipei(), rate: Number(rm[1]), collateralRate: null, shortTermRate: null });
      }
    }
    if (!parsed.length) return 0;

    const byDate = new Map();
    [...(state.cbcOnline.history || []), ...parsed].forEach(r => byDate.set(r.date, r));
    const merged = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
    for (let i = 0; i < merged.length; i++) {
      if (i + 1 < merged.length) {
        const diff = Number((merged[i].rate - merged[i + 1].rate).toFixed(4));
        const steps = Number((diff / 0.25).toFixed(3));
        merged[i].deltaPct = diff;
        merged[i].steps = steps;
        merged[i].note = diff > 0 ? `升息 ${Math.abs(steps)} 碼` : (diff < 0 ? `降息 ${Math.abs(steps)} 碼` : '維持不變');
      } else {
        merged[i].deltaPct = 0; merged[i].steps = 0; merged[i].note = '歷史基準';
      }
    }
    state.cbcOnline.history = merged;
    state.cbcOnline.sourceName = '手動貼上解析';
    state.cbcOnline.lastSyncedAt = window.Defaults.nowTaipeiDisplay();
    return parsed.length;
  }

  // =========================================================================
  // DIAGNOSTICS & 10-POINT SYSTEM SELF-CHECK
  // =========================================================================
  async function runChannelDiagnostics(state) {
    const checks = [];
    const t0 = performance.now();
    try {
      const snap = await fetchLiveSnapshot();
      checks.push({
        name: '1. 即時行情快照 (data/live-snapshot.json)',
        ok: Boolean(snap && snap.symbols && Object.keys(snap.symbols).length),
        ms: Math.round(performance.now() - t0),
        detail: snap ? `成功｜${Object.keys(snap.symbols).length} 檔核心標的・央行 ${snap.cbc?.history?.[0]?.rate ?? '?'}%・更新 ${snap.updatedAtDisplay}` : '找不到快照檔',
      });
    } catch (e) {
      checks.push({ name: '1. 即時行情快照', ok: false, ms: Math.round(performance.now() - t0), detail: e.message });
    }

    const t1 = performance.now();
    try {
      const c54 = await loadEtf54cDirectory(true);
      const cnt = c54?.count || 0;
      checks.push({
        name: '2. TWSE 官方 ETF 54C 組成資料庫 (tw-etf-54c.json)',
        ok: cnt > 50,
        ms: Math.round(performance.now() - t1),
        detail: cnt > 0 ? `成功｜收錄 ${cnt} 檔台股 ETF 官方 54C/平準金/資本利得占比 (${c54.updatedAtDisplay || ''})` : '未載入',
      });
    } catch (e) {
      checks.push({ name: '2. TWSE 官方 54C 資料庫', ok: false, ms: Math.round(performance.now() - t1), detail: e.message });
    }

    const t2 = performance.now();
    try {
      const dir = await loadAllQuotesDirectory();
      const cnt = dir ? Object.keys(dir).length : 0;
      checks.push({
        name: '3. 全台股 5,600+ 報價目錄 (tw-all-quotes.json)',
        ok: cnt > 1000,
        ms: Math.round(performance.now() - t2),
        detail: cnt > 0 ? `成功｜收錄 ${cnt.toLocaleString()} 檔上市＋上櫃股票與 ETF` : '未載入',
      });
    } catch (e) {
      checks.push({ name: '3. 全台股報價目錄', ok: false, ms: Math.round(performance.now() - t2), detail: e.message });
    }

    const t3 = performance.now();
    try {
      const fm = await fetchFinMindSymbol('0050', state.syncConfig?.finmindToken || '', false);
      checks.push({
        name: '4. FinMind v4 瀏覽器直連 CORS (0050)',
        ok: Boolean(fm && fm.price > 0),
        ms: Math.round(performance.now() - t3),
        detail: fm ? `成功｜0050 收盤 ${fm.price}・20MA ${fm.ma20} (${fm.tradeDate})` : '無回傳資料',
      });
    } catch (e) {
      checks.push({ name: '4. FinMind v4 直連 CORS', ok: false, ms: Math.round(performance.now() - t3), detail: e.message });
    }

    if (state.syncConfig?.customGasUrl) {
      const t4 = performance.now();
      try {
        const g = await callGasEndpoint(state.syncConfig.customGasUrl, 'mode=all&symbols=0050');
        checks.push({
          name: '5. 自訂 Google Apps Script 專屬代理',
          ok: Boolean(g && (g.symbols || g.cbc)),
          ms: Math.round(performance.now() - t4),
          detail: g ? '成功｜GAS 回傳 JSON 格式正確' : '回傳格式不符',
        });
      } catch (e) {
        checks.push({ name: '5. 自訂 GAS 代理', ok: false, ms: Math.round(performance.now() - t4), detail: e.message });
      }
    }
    return checks;
  }

  function runSystemSelfCheck(state) {
    const E = window.Engines;
    const tests = [];
    const check = (name, cond, detail) => tests.push({ name, ok: Boolean(cond), detail });

    check('1. 台股官方檔位精度 (ETF/STOCK)', E.getTwTickSize(89.25, 'ETF') === 0.05 && E.getTwTickSize(2120, 'STOCK') === 5, 'ETF≥50為0.05、個股≥1000為5');
    check('2. 分割還原高點 H\' 計算', E.calcAdjustedHigh({ refHigh: 100, splitRatio: 2, div: 1, type: 'ETF' }) === 49, '100÷2-1 = 49');
    check('3. 蛛網 minFee 無 NaN 防呆', Number.isFinite(E.calcSpiderwebMetrics({ ...state.stocks[0], grid: { ...state.stocks[0].grid, minFee: undefined } }).netProfit), 'undefined minFee 自動回落 1 元');
    check('4. 防禦減碼三批股數守恆', (() => { const s = state.stocks[0]; const sum = E.getDefenseTranches(s).reduce((a, b) => a + b.shares, 0); return sum === E.getTierShares(s).def; })(), '三批合計等於防禦艙股數');
    check('5. 本息均攤 PMT 公式精度', Math.abs(Math.round(E.pmt(0.024 / 12, 360, 1000000)) - 3899) <= 2, '100萬 30年 2.4% 月繳 ≈ 3,899');
    check('6. 理財型房貸只繳息本金不減', (() => { const snap = E.computeSingleLoanSnapshot({ amount: 4000000, type: '理財型房貸', rateType: '固定利率', origRate: 2.62, totalPeriods: 84, grace: 0, startDate: '2023-10-23', payDay: 20 }, '2026-12-25', 0); return snap.bal === 4000000 && snap.monthly === 8733; })(), '400萬 2.62% 月息 8,733');
    check('7. 逐檔 54C 占比與二代健保門檻精算', (() => { const d = E.computeDividendsAndTax(state.dividendConfig); return d.taxRows.length >= 5 && d.etfTaxDetails.length === state.dividendConfig.etfs.length && d.taxRows[2].credit85 <= 80000; })(), '逐檔實測 54C、8.5% 抵減上限 8 萬 & 單筆≥2萬健保');
    check('8. 12個月對撞滾動水庫連續性', (() => { const d = E.computeDividendsAndTax(state.dividendConfig); const l = E.computeLoans(state, d); const c = E.computeCashflowClash(state, d, l); return c.months.length === 12 && c.endingPool === c.initialPool + c.annualNetCash; })(), '期末水庫 = 期初 + 全年淨現金流');
    check('9. 台北時區日期正確性', /^\d{4}-\d{2}-\d{2}$/.test(window.Defaults.todayTaipei()), `Asia/Taipei = ${window.Defaults.todayTaipei()}`);
    check('10. 舊版備份相容匯入引擎', (() => { const r = window.Defaults.importAnyBackup(state, { stocks: state.stocks, cashReserve: 123456 }); return r.state.cashReserve === 123456; })(), '支援整合版/台股v7/貸款總控 JSON');
    return tests;
  }

  // =========================================================================
  // CROSS-DEVICE CLOUD SYNC (Personal Google Drive via User's GAS Web App)
  // =========================================================================
  async function cloudPushState(state) {
    const sc = state?.syncConfig || {};
    const gasUrl = String(sc.customGasUrl || '').trim();
    const key = String(sc.cloudSyncKey || '').trim();
    if (!gasUrl) throw new Error('請先設定 Google Apps Script 網址');
    if (key.length < 4) throw new Error('請設定至少 4 字元的同步金鑰');

    const payload = window.Engines.buildSyncPayload(state);
    const updatedAt = sc.lastDataEditAt || payload.exportedAt;
    // Use text/plain to stay a CORS simple request (no OPTIONS preflight required by GAS)
    const res = await fetchWithTimeout(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'cloud_push', key, updatedAt, state: payload }),
    }, 15000);
    if (!res.ok) throw new Error(`雲端上傳失敗 (HTTP ${res.status})`);
    const data = await res.json();
    if (!data || data.ok !== true) {
      throw new Error(data?.error || '雲端上傳失敗（請確認已更新為最新統一版 GAS 程式碼並授權 Drive）');
    }
    return data;
  }

  async function cloudPullState(state) {
    const sc = state?.syncConfig || {};
    const gasUrl = String(sc.customGasUrl || '').trim();
    const key = String(sc.cloudSyncKey || '').trim();
    if (!gasUrl) throw new Error('請先設定 Google Apps Script 網址');
    if (key.length < 4) throw new Error('請設定至少 4 字元的同步金鑰');

    const sep = gasUrl.includes('?') ? '&' : '?';
    const url = `${gasUrl}${sep}mode=cloud_pull&key=${encodeURIComponent(key)}&t=${Date.now()}`;
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, 15000);
    if (!res.ok) throw new Error(`雲端讀取失敗 (HTTP ${res.status})`);
    const data = await res.json();
    if (!data || data.ok !== true) {
      throw new Error(data?.error || '雲端讀取失敗（請確認已更新為最新統一版 GAS 程式碼）');
    }
    return data;
  }

  const UNIFIED_GAS_SCRIPT = `// =====================================================================
// 台股戰情 × 貸款配息總控 — 統一版 Google Apps Script (零 CORS 即時代理 + 跨裝置雲端同步)
// 支援：1. TWSE MIS 盤中即時 + 央行貼放利率 + TWSE 官方 ETF 54C 組成
//       2. 跨裝置私人雲端同步（存於您自己的 Google 雲端硬碟私有檔）
// =====================================================================
var CLOUD_FILE_NAME = 'tw-wealth-hub-cloud-sync.json';

function _jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function _verifySyncKey(key, allowInit) {
  key = String(key || '').trim();
  if (key.length < 4) return { ok: false, error: '同步金鑰至少需 4 個字元' };
  var props = PropertiesService.getScriptProperties();
  var saved = props.getProperty('TWH_SYNC_KEY');
  if (!saved) {
    if (!allowInit) return { ok: false, error: '雲端尚未初始化，請先從有最新資料的裝置按「上傳至雲端」' };
    props.setProperty('TWH_SYNC_KEY', key);
    return { ok: true };
  }
  if (saved !== key) return { ok: false, error: '同步金鑰不正確，請確認手機與電腦填寫同一組密碼' };
  return { ok: true };
}

function _getCloudFile(createIfMissing) {
  var it = DriveApp.getFilesByName(CLOUD_FILE_NAME);
  if (it.hasNext()) return it.next();
  if (!createIfMissing) return null;
  return DriveApp.createFile(CLOUD_FILE_NAME, '{}', MimeType.PLAIN_TEXT);
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action !== 'cloud_push') return _jsonOut({ ok: false, error: '不支援的操作' });
    var auth = _verifySyncKey(body.key, true);
    if (!auth.ok) return _jsonOut(auth);
    if (!body.state || typeof body.state !== 'object') return _jsonOut({ ok: false, error: '缺少同步資料內容' });
    var updatedAt = String(body.updatedAt || new Date().toISOString());
    var record = { updatedAt: updatedAt, state: body.state };
    var file = _getCloudFile(true);
    file.setContent(JSON.stringify(record));
    return _jsonOut({
      ok: true,
      updatedAt: updatedAt,
      stocksCount: Array.isArray(body.state.stocks) ? body.state.stocks.length : 0,
      loansCount: Array.isArray(body.state.loans) ? body.state.loans.length : 0
    });
  } catch (err) {
    return _jsonOut({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {};

  // 0. Cross-Device Cloud Pull (from user's own Google Drive)
  if (p.mode === 'cloud_pull') {
    try {
      var auth = _verifySyncKey(p.key, false);
      if (!auth.ok) return _jsonOut(auth);
      var file = _getCloudFile(false);
      if (!file) return _jsonOut({ ok: true, empty: true });
      var parsed = JSON.parse(file.getBlob().getDataAsString('UTF-8') || '{}');
      if (!parsed || !parsed.state) return _jsonOut({ ok: true, empty: true });
      return _jsonOut({ ok: true, empty: false, updatedAt: parsed.updatedAt || '', state: parsed.state });
    } catch (err) {
      return _jsonOut({ ok: false, error: String(err) });
    }
  }

  var symbols = (p.symbols || p.symbol || '0050').split(',').map(function(s){return s.trim().toUpperCase();}).filter(Boolean).slice(0, 30);
  var out = { updatedAt: new Date().toISOString(), symbols: {}, etf54c: {}, taiex: null, cbc: { history: [], latestNews: [], sourceName: 'GAS直連中央銀行' } };

  // 1. TWSE MIS Intraday Batch
  if (p.mode !== '54c') {
    try {
      var ch = ['tse_t00.tw'];
      symbols.forEach(function(c){ ch.push('tse_' + c + '.tw'); ch.push('otc_' + c + '.tw'); });
      for (var i = 0; i < ch.length; i += 24) {
        var u = 'https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=' + encodeURIComponent(ch.slice(i, i + 24).join('|')) + '&json=1&delay=0';
        var res = JSON.parse(UrlFetchApp.fetch(u, { muteHttpExceptions: true }).getContentText());
        (res.msgArray || []).forEach(function(r) {
          var code = (r.c || '').trim(); if (!code) return;
          var z = parseFloat(r.z), y = parseFloat(r.y), b = parseFloat((r.b || '').split('_')[0]);
          var price = (z > 0) ? z : ((b > 0) ? b : y);
          if (!(price > 0)) return;
          if (code === 't00') {
            out.taiex = { price: price, prevClose: y || price, change: Number((price - (y || price)).toFixed(2)), changePct: y ? Number((((price - y) / y) * 100).toFixed(2)) : 0, time: r.t || '' };
          } else {
            out.symbols[code] = { code: code, name: r.n || code, market: r.ex === 'otc' ? '上櫃' : '上市', price: price, prevClose: y || price, source: (z > 0) ? 'TWSE即時' : 'TWSE收盤' };
          }
        });
      }
    } catch (err) { out.misError = String(err); }
  }

  // 2. TWSE Official ETF 54C Composition (ETFortune/dividendList)
  try {
    var html54 = UrlFetchApp.fetch('https://www.twse.com.tw/zh/ETFortune/dividendList', { muteHttpExceptions: true }).getContentText();
    var trs = html54.match(/<tr[\\s\\S]*?<\\/tr>/gi) || [];
    var symSet = {}; symbols.forEach(function(c){ symSet[c] = true; });
    trs.forEach(function(tr) {
      var tds = tr.match(/<td[^>]*>[\\s\\S]*?<\\/td>/gi) || [];
      if (tds.length < 7) return;
      var code = tds[0].replace(/<[^>]+>/g, '').trim().toUpperCase();
      if (!symSet[code]) return;
      var txt = tds[6].replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ');
      var mDiv = txt.match(/股利所得占比\\s*([\\d.]+)\\s*%/);
      if (!mDiv) return;
      var mInt = txt.match(/利息所得占比\\s*([\\d.]+)\\s*%/);
      var mEq = txt.match(/收益平準金占比\\s*([\\d.]+)\\s*%/);
      var mCap = txt.match(/已實現資本利得占比\\s*([\\d.]+)\\s*%/);
      if (!out.etf54c[code]) {
        out.etf54c[code] = { code: code, name: tds[1].replace(/<[^>]+>/g, '').trim(), c54LatestPct: parseFloat(mDiv[1]), c54AvgPct: parseFloat(mDiv[1]), c5aLatestPct: mInt ? parseFloat(mInt[1]) : 0, eqLatestPct: mEq ? parseFloat(mEq[1]) : 0, capLatestPct: mCap ? parseFloat(mCap[1]) : 0, source: 'GAS直連TWSE官方', history: [] };
      }
      out.etf54c[code].history.push({ exDate: tds[2].replace(/<[^>]+>/g, '').trim(), amt: parseFloat(tds[5].replace(/<[^>]+>/g, '')) || null, c54: parseFloat(mDiv[1]), c5a: mInt ? parseFloat(mInt[1]) : 0, eq: mEq ? parseFloat(mEq[1]) : 0, cap: mCap ? parseFloat(mCap[1]) : 0 });
    });
    Object.keys(out.etf54c).forEach(function(k) {
      var h = out.etf54c[k].history;
      if (h.length) out.etf54c[k].c54AvgPct = Number((h.reduce(function(a,b){return a+b.c54;}, 0) / h.length).toFixed(2));
    });
  } catch (err) { out.c54Error = String(err); }

  // 3. CBC Official Policy Rate Table (lp-640-1-1-20.html)
  if (p.mode !== '54c') {
    try {
      var html = UrlFetchApp.fetch('https://www.cbc.gov.tw/tw/lp-640-1-1-20.html', { muteHttpExceptions: true }).getContentText();
      var rows = html.match(/<tr[\\s\\S]*?<\\/tr>/gi) || [];
      rows.forEach(function(tr) {
        var tds = (tr.match(/<t[dh][^>]*>[\\s\\S]*?<\\/t[dh]>/gi) || []).map(function(c){ return c.replace(/<[^>]+>/g, '').trim(); });
        if (tds.length >= 2 && /\\d{4}\\/\\d{1,2}\\/\\d{1,2}/.test(tds[0])) {
          var parts = tds[0].split('/');
          var iso = parts[0] + '-' + ('0' + parts[1]).slice(-2) + '-' + ('0' + parts[2]).slice(-2);
          var rate = parseFloat(tds[1]);
          if (rate > 0) out.cbc.history.push({ date: iso, rate: rate, collateralRate: parseFloat(tds[2]) || null, shortTermRate: parseFloat(tds[3]) || null });
        }
      });
      for (var j = 0; j < out.cbc.history.length; j++) {
        var cur = out.cbc.history[j], prev = out.cbc.history[j + 1];
        cur.deltaPct = prev ? Number((cur.rate - prev.rate).toFixed(4)) : 0;
        cur.steps = Number((cur.deltaPct / 0.25).toFixed(3));
        cur.note = cur.deltaPct > 0 ? ('升息 ' + Math.abs(cur.steps) + ' 碼') : (cur.deltaPct < 0 ? ('降息 ' + Math.abs(cur.steps) + ' 碼') : '歷史基準');
      }
    } catch (err) { out.cbcError = String(err); }
  }

  return _jsonOut(out);
}`;

  return {
    fetchLiveSnapshot,
    loadAllQuotesDirectory,
    loadEtf54cDirectory,
    lookupSymbol,
    lookup54c,
    apply54cToEtf,
    syncAllLive,
    parseBatchPrices,
    parsePastedDividendText,
    parsePastedCbcText,
    runChannelDiagnostics,
    runSystemSelfCheck,
    cloudPushState,
    cloudPullState,
    UNIFIED_GAS_SCRIPT,
  };
})();
