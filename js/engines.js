/**
 * Pure Financial Calculation Engines (Unified Stock War Room + Loan x Dividend Master Control)
 * Zero DOM dependencies — 100% testable and bug-fixed.
 */

window.Engines = (function () {
  // =========================================================================
  // PART A: TAIWAN STOCK WAR ROOM ENGINE (stock-v7, all bugs fixed)
  // =========================================================================

  function getTwTickSize(price, type = 'ETF') {
    const p = Math.max(0.01, Number(price) || 0.01);
    if (type === 'ETF') return p < 50 ? 0.01 : 0.05;
    if (p < 10) return 0.01;
    if (p < 50) return 0.05;
    if (p < 100) return 0.1;
    if (p < 500) return 0.5;
    if (p < 1000) return 1;
    return 5;
  }

  function roundToTwTick(price, type = 'ETF') {
    const p = Math.max(0.01, Number(price) || 0.01);
    const tick = getTwTickSize(p, type);
    const rounded = Math.round(p / tick + 1e-9) * tick;
    const dec = tick < 0.1 ? 2 : tick < 1 ? 1 : 0;
    return Number(rounded.toFixed(dec));
  }

  function fmtPrice(p, type = 'ETF') {
    const n = Number(p) || 0;
    const tick = getTwTickSize(n, type);
    const dec = tick < 0.1 ? 2 : tick < 1 ? 1 : 0;
    return n.toFixed(dec);
  }

  function calcAdjustedHigh(stock) {
    const sr = Number(stock.splitRatio) > 0 ? Number(stock.splitRatio) : 1;
    const raw = Math.max(0.01, (Number(stock.refHigh) || Number(stock.price) || 1) / sr - (Number(stock.div) || 0));
    return roundToTwTick(raw, stock.type);
  }

  function calcUnrealized(stock) {
    const mv = (Number(stock.price) || 0) * (Number(stock.shares) || 0);
    const cost = (Number(stock.avgCost) || 0) * (Number(stock.shares) || 0);
    if (cost > 0 && stock.shares > 0) {
      const pnl = mv - cost;
      return { marketValue: mv, costBasis: cost, pnl, roiPct: (pnl / cost) * 100 };
    }
    return { marketValue: mv, costBasis: 0, pnl: 0, roiPct: 0 };
  }

  function getDrawdownPct(stock) {
    const hAdj = calcAdjustedHigh(stock);
    if (!hAdj) return 0;
    return ((stock.price - hAdj) / hAdj) * 100;
  }

  function calcDailyChange(stock) {
    const price = Number(stock?.price) || 0;
    const prev = Number(stock?.prevClose) || 0;
    if (!(price > 0) || !(prev > 0)) {
      return { change: 0, changePct: 0, direction: 'flat', cssClass: '' };
    }
    const change = Number((price - prev).toFixed(4));
    const changePct = (change / prev) * 100;
    if (change > 1e-6) return { change, changePct, direction: 'up', cssClass: 'text-up' };
    if (change < -1e-6) return { change, changePct, direction: 'down', cssClass: 'text-down' };
    return { change: 0, changePct: 0, direction: 'flat', cssClass: '' };
  }

  function calcPremiumDiscount(stock) {
    if (!stock || stock.type !== 'ETF') return null;
    const nav = Number(stock.nav);
    const price = Number(stock.price);
    let pct = null;
    if (Number.isFinite(nav) && nav > 0 && Number.isFinite(price) && price > 0) {
      pct = Number((((price - nav) / nav) * 100).toFixed(2));
    } else if (stock.premiumDiscountPct !== null && stock.premiumDiscountPct !== undefined && Number.isFinite(Number(stock.premiumDiscountPct))) {
      pct = Number(Number(stock.premiumDiscountPct).toFixed(2));
    }
    if (pct === null) return null;
    const isPremium = pct > 0.005;
    const isDiscount = pct < -0.005;
    const label = isPremium ? `溢價 +${pct.toFixed(2)}%` : (isDiscount ? `折價 ${pct.toFixed(2)}%` : '平價 0.00%');
    // High premium >= 1% warns against chasing; discount is favorable (green/ok)
    const badgeClass = pct >= 1.0 ? 'badge-danger' : (isPremium ? 'badge-warn' : (isDiscount ? 'badge-ok' : ''));
    return {
      nav: Number.isFinite(nav) && nav > 0 ? nav : null,
      pct,
      isPremium,
      isDiscount,
      label,
      badgeClass,
      navTime: stock.navTime || '',
    };
  }

  function calcMaPosition(stock) {
    const price = Number(stock?.price) || 0;
    const type = stock?.type || 'ETF';

    const makeLine = (key, label, shortLabel, rawVal) => {
      const val = Number(rawVal);
      if (!(val > 0) || !(price > 0)) {
        return { key, label, shortLabel, value: null, available: false, above: null, biasPct: null, arrow: '—', cssClass: 'text-muted' };
      }
      const biasPct = ((price - val) / val) * 100;
      const above = price >= val;
      return {
        key,
        label,
        shortLabel,
        value: val,
        formatted: fmtPrice(val, type),
        available: true,
        above,
        biasPct: Number(biasPct.toFixed(1)),
        arrow: above ? '▲' : '▼',
        cssClass: above ? 'text-up' : 'text-down',
      };
    };

    const m20 = makeLine('ma20', '月線(20MA)', '月', stock?.ma20);
    const m60 = makeLine('ma60', '季線(60MA)', '季', stock?.ma60);
    const m240 = makeLine('ma240', '年線(240MA)', '年', stock?.ma240);
    const lines = [m20, m60, m240];
    const avail = lines.filter(l => l.available);
    const aboveCount = avail.filter(l => l.above).length;

    let stance = '⏳ 均線資料待同步';
    let badgeClass = '';

    if (avail.length === 0) {
      stance = '⏳ 均線資料待同步';
      badgeClass = '';
    } else if (m20.available && m60.available && m240.available) {
      if (m20.above && m60.above && m240.above) {
        if (m20.value >= m60.value && m60.value >= m240.value) {
          stance = '🔥 多頭排列・三線之上';
        } else {
          stance = '📈 強勢站上月季年線';
        }
        badgeClass = 'badge-up';
      } else if (!m20.above && m60.above && m240.above) {
        stance = '🟡 跌破月線・守季年線';
        badgeClass = 'badge-warn';
      } else if (!m20.above && !m60.above && m240.above) {
        stance = '🟠 破月季線・回測年線';
        badgeClass = 'badge-warn';
      } else if (m20.above && (!m60.above || !m240.above)) {
        stance = '🔄 站回月線・反彈修復';
        badgeClass = 'badge-brand';
      } else {
        stance = '🛡️ 三線之下・長線低檔';
        badgeClass = 'badge-down';
      }
    } else {
      // Partial history (e.g. ETF listed < 1 year)
      if (aboveCount === avail.length) {
        stance = `📈 站上均線 (${aboveCount}/${avail.length})`;
        badgeClass = 'badge-up';
      } else if (aboveCount === 0) {
        stance = `🛡️ 均線下方 (${aboveCount}/${avail.length})`;
        badgeClass = 'badge-down';
      } else if (m20.available && m20.above) {
        stance = '🔄 站回月線・整理修復';
        badgeClass = 'badge-brand';
      } else {
        stance = '🟡 破月線・回測支撐';
        badgeClass = 'badge-warn';
      }
    }

    return { m20, m60, m240, lines, availableCount: avail.length, aboveCount, stance, badgeClass };
  }

  function getTierShares(stock) {
    const total = Math.max(0, Number(stock.shares) || 0);
    const core = Math.round((total * (Number(stock.corePct) || 0)) / 100);
    const def = Math.round((total * (Number(stock.defPct) || 0)) / 100);
    const grid = Math.max(0, total - core - def);
    return { core, def, grid };
  }

  function getDefenseTranches(stock) {
    const hAdj = calcAdjustedHigh(stock);
    const drops = stock.defenseModel === 'highvol' ? [-6, -10, -15] : [-4, -7, -10];
    const { def } = getTierShares(stock);
    const perBatch = Math.floor(def / 3);
    return drops.map((dropPct, i) => {
      const triggerPrice = roundToTwTick(hAdj * (1 + dropPct / 100), stock.type);
      const shares = i < 2 ? perBatch : Math.max(0, def - perBatch * 2);
      const proceeds = Math.round(triggerPrice * shares);
      const pnl = stock.avgCost > 0 ? Math.round((triggerPrice - stock.avgCost) * shares) : 0;
      const triggered = stock.price <= triggerPrice;
      return {
        batch: i + 1,
        dropPct,
        triggerPrice,
        shares,
        proceeds,
        pnl,
        triggered,
      };
    });
  }

  function getReentryPaths(stock) {
    const hAdj = calcAdjustedHigh(stock);
    const dropsA = stock.defenseModel === 'highvol' ? [-18, -24, -30] : [-12, -16, -20];
    const pathA = dropsA.map((d, i) => ({
      step: i + 1,
      dropPct: d,
      price: roundToTwTick(hAdj * (1 + d / 100), stock.type),
    }));
    const pathB = roundToTwTick((stock.ma20 || stock.price) * 1.01, stock.type);
    const pathC = roundToTwTick(hAdj * 0.985, stock.type);
    return { pathA, pathB, pathC };
  }

  function getStockSignal(stock, stockLedger) {
    const stg = getStockStage(stock, stockLedger);
    if (stg.phase === 'reentry') {
      if (stg.reentryPath && stg.reentryPath.startsWith('A')) {
        return { level: 'reentry', label: `🔵 左側接回 (${stg.reentryPath.slice(1)}/3)`, badgeClass: 'badge-brand', priority: 1 };
      }
      if (stg.reentryPath === 'C') {
        return { level: 'reentry', label: '🚪 逃生門接回', badgeClass: 'badge-ok', priority: 1 };
      }
      return { level: 'reentry', label: '🚪 站穩20MA接回', badgeClass: 'badge-ok', priority: 1 };
    }
    const tranches = getDefenseTranches(stock);
    const trigCount = tranches.filter(t => t.triggered).length;
    if (trigCount > 0) {
      return { level: 'defense', label: `🔴 防禦減碼 (${trigCount}/3)`, badgeClass: 'badge-danger', priority: 2 };
    }
    const g = stock.grid || {};
    if (stock.price < g.lower || stock.price > g.upper) {
      return { level: 'grid_break', label: '🟣 蛛網破框', badgeClass: 'badge-brand', priority: 3 };
    }
    if (stock.ma20 > 0 && stock.price < stock.ma20) {
      return { level: 'ma20', label: '🟡 跌破 20MA', badgeClass: 'badge-warn', priority: 4 };
    }
    return { level: 'ok', label: '🟢 穩健續抱', badgeClass: 'badge-ok', priority: 5 };
  }

  function getStockStage(stock, stockLedger) {
    const price = Number(stock?.price) || 0;
    const type = stock?.type || 'ETF';
    const tranches = getDefenseTranches(stock);
    const trigCount = tranches.filter(t => t.triggered).length;
    const reentry = getReentryPaths(stock);
    const m = calcSpiderwebMetrics(stock);

    // Detect if user has net defense-trimmed shares out in stockLedger for this ticker
    let netDefSoldShares = 0;
    (stockLedger || []).forEach(tx => {
      if (tx.code === stock.code && tx.layer === '防禦') {
        const sh = Number(tx.shares) || 0;
        if (tx.side === '賣出') netDefSoldShares += sh;
        else if (tx.side === '買進') netDefSoldShares -= sh;
      }
    });
    const hasDefenseOut = netDefSoldShares > 0;

    // 1. Left-side deep pullback re-entry (Path A: Step 3 -> Step 2 -> Step 1)
    let pathAStep = 0;
    for (let i = reentry.pathA.length - 1; i >= 0; i--) {
      if (price <= reentry.pathA[i].price) {
        pathAStep = i + 1;
        break;
      }
    }
    if (pathAStep > 0) {
      const curA = reentry.pathA[pathAStep - 1];
      const nextA = reentry.pathA[pathAStep];
      const hintParts = [];
      if (nextA) hintParts.push(`下批接回第${nextA.step}批 ${fmtPrice(nextA.price, type)} (${nextA.dropPct}%)`);
      else hintParts.push('已達左側最深接回區，可分批完成回補');
      hintParts.push(`右側路徑B ${fmtPrice(reentry.pathB, type)}`);
      return {
        phase: 'reentry',
        phaseLabel: '🔄 接回階段',
        stageTitle: `🔄 左側深跌接回・第 ${pathAStep}/3 批 (${curA.dropPct}%)`,
        stageShort: `接回 A${pathAStep}/3`,
        actionHint: hintParts.join(' · '),
        badgeClass: 'badge-brand',
        targetSubTab: 'defense',
        defenseBatch: trigCount,
        reentryPath: `A${pathAStep}`,
        gridStep: null,
        hasDefenseOut,
      };
    }

    // 2. Right-side re-entry (Path C Escape Hatch or Path B 20MA+1%) when defense shares were previously trimmed
    if (hasDefenseOut && price >= reentry.pathC) {
      return {
        phase: 'reentry',
        phaseLabel: '🔄 接回階段',
        stageTitle: `🚪 接回・路徑C 防賣飛逃生門 (≥${fmtPrice(reentry.pathC, type)})`,
        stageShort: '接回 逃生門',
        actionHint: `帳本有 ${netDefSoldShares.toLocaleString()} 股防禦減碼待回補 · 逼近前高果斷接回`,
        badgeClass: 'badge-ok',
        targetSubTab: 'defense',
        defenseBatch: trigCount,
        reentryPath: 'C',
        gridStep: null,
        hasDefenseOut,
      };
    }

    if (hasDefenseOut && trigCount === 0 && stock.ma20 > 0 && price >= reentry.pathB) {
      return {
        phase: 'reentry',
        phaseLabel: '🔄 接回階段',
        stageTitle: `🚪 接回・路徑B 站穩20MA+1% (≥${fmtPrice(reentry.pathB, type)})`,
        stageShort: '接回 路徑B',
        actionHint: `帳本有 ${netDefSoldShares.toLocaleString()} 股防禦減碼 · 確認轉強可分批接回 · 逃生門 ${fmtPrice(reentry.pathC, type)}`,
        badgeClass: 'badge-ok',
        targetSubTab: 'defense',
        defenseBatch: 0,
        reentryPath: 'B',
        gridStep: null,
        hasDefenseOut,
      };
    }

    // 3. Defense trimming stage (Tranches 1..3)
    if (trigCount > 0) {
      const curT = tranches[trigCount - 1];
      const nextT = tranches[trigCount];
      const hintParts = [];
      if (nextT) {
        hintParts.push(`下批第${nextT.batch}批減碼 ${fmtPrice(nextT.triggerPrice, type)} (${nextT.dropPct}%)`);
      } else {
        hintParts.push(`左側接回第1批 ${fmtPrice(reentry.pathA[0].price, type)} (${reentry.pathA[0].dropPct}%)`);
      }
      if (stock.ma20 > 0 && price >= reentry.pathB) {
        hintParts.push(`⚡ 已站上路徑B接回價 ${fmtPrice(reentry.pathB, type)}`);
      } else {
        hintParts.push(`路徑B接回 ${fmtPrice(reentry.pathB, type)}`);
      }
      return {
        phase: 'defense',
        phaseLabel: '🛡️ 減碼階段',
        stageTitle: `🛡️ 防禦減碼・第 ${trigCount}/3 批 (${curT.dropPct}%)`,
        stageShort: `減碼 ${trigCount}/3`,
        actionHint: hintParts.join(' · '),
        badgeClass: 'badge-danger',
        targetSubTab: 'defense',
        defenseBatch: trigCount,
        reentryPath: null,
        gridStep: null,
        hasDefenseOut,
      };
    }

    // 4. Spiderweb grid stage (inside range, above upper, or below lower before defense1)
    if (price >= m.lower && price <= m.upper) {
      // m.lines is descending: lines[0] = upper ... lines[last] = lower
      let nextSell = m.lines[0];
      let nextBuy = m.lines[m.lines.length - 1];
      let slotIdx = 1;
      for (let i = 0; i < m.lines.length - 1; i++) {
        if (price <= m.lines[i] + 1e-9 && price >= m.lines[i + 1] - 1e-9) {
          nextSell = m.lines[i];
          nextBuy = m.lines[i + 1];
          // Count from bottom (1 = lowest buy slot, effectiveGrids = highest sell slot)
          slotIdx = m.effectiveGrids - i;
          break;
        }
      }
      const hint = `低買 ${fmtPrice(nextBuy, type)} · 高賣 ${fmtPrice(nextSell, type)} · 第1減碼 ${fmtPrice(tranches[0].triggerPrice, type)}`;
      return {
        phase: 'grid',
        phaseLabel: '🕸️ 蛛網階段',
        stageTitle: `🕸️ 蛛網套利中・第 ${slotIdx}/${m.effectiveGrids} 格`,
        stageShort: `蛛網 ${slotIdx}/${m.effectiveGrids}格`,
        actionHint: hint,
        badgeClass: 'badge-ok',
        targetSubTab: 'spiderweb',
        defenseBatch: 0,
        reentryPath: null,
        gridStep: { index: slotIdx, total: m.effectiveGrids, nextBuy, nextSell },
        hasDefenseOut,
      };
    }

    if (price > m.upper) {
      return {
        phase: 'grid',
        phaseLabel: '🕸️ 蛛網階段',
        stageTitle: `🕸️ 突破蛛網上界 (> ${fmtPrice(m.upper, type)})`,
        stageShort: '蛛網 破上界',
        actionHint: `高檔順勢抱核心艙 · 可上移網格或參考逃生門 ${fmtPrice(reentry.pathC, type)}`,
        badgeClass: 'badge-brand',
        targetSubTab: 'spiderweb',
        defenseBatch: 0,
        reentryPath: null,
        gridStep: { index: m.effectiveGrids, total: m.effectiveGrids, nextBuy: m.upper, nextSell: null },
        hasDefenseOut,
      };
    }

    // price < m.lower but not yet hit defense tranche 1
    return {
      phase: 'grid',
      phaseLabel: '🕸️ 蛛網階段',
      stageTitle: `🕸️ 跌破蛛網下界 (< ${fmtPrice(m.lower, type)})`,
      stageShort: '蛛網 破下界',
      actionHint: `逼近防禦區 · 第1批減碼線 ${fmtPrice(tranches[0].triggerPrice, type)} (${tranches[0].dropPct}%)`,
      badgeClass: 'badge-warn',
      targetSubTab: 'spiderweb',
      defenseBatch: 0,
      reentryPath: null,
      gridStep: { index: 0, total: m.effectiveGrids, nextBuy: null, nextSell: m.lower },
      hasDefenseOut,
    };
  }

  function computeSuggestedGridShares(stock, count, minFee, discount) {
    const tiers = getTierShares(stock);
    const sellSlots = Math.max(1, Math.ceil((count || 8) / 2));
    const rawPerSlot = tiers.grid > 0 ? (tiers.grid / sellSlots) : (Number(stock?.grid?.sharesPerGrid) || 100);
    let suggested;
    if (rawPerSlot >= 1000) {
      suggested = Math.floor(rawPerSlot / 500) * 500;
    } else if (rawPerSlot >= 100) {
      suggested = Math.floor(rawPerSlot / 50) * 50;
    } else if (rawPerSlot >= 10) {
      suggested = Math.floor(rawPerSlot / 10) * 10;
    } else {
      suggested = Math.max(1, Math.floor(rawPerSlot));
    }
    const price = Number(stock?.price) || 0;
    const feeRate = 0.001425 * (discount || 0.28);
    if ((minFee || 1) >= 20 && price > 0) {
      const minAmt = Math.ceil(minFee / feeRate);
      if (price * suggested < minAmt) {
        const needed = Math.ceil(minAmt / price);
        suggested = needed >= 100 ? Math.ceil(needed / 100) * 100 : needed;
      }
    }
    return Math.max(1, suggested);
  }

  function calcSpiderwebMetrics(stock) {
    const g = stock.grid || {};
    const upper = Math.max(0.02, Number(g.upper) || stock.price * 1.08);
    const lower = Math.max(0.01, Math.min(upper - getTwTickSize(upper, stock.type), Number(g.lower) || stock.price * 0.92));
    const count = Math.max(2, Math.min(30, parseInt(g.count, 10) || 8));
    const sharesPerGrid = Math.max(1, parseInt(g.sharesPerGrid, 10) || 100);
    const discount = Math.max(0.05, Math.min(1, Number(g.discount) || 0.28));
    // Fixed NaN bug from stock-v7:
    const minFeeParsed = Number(g.minFee);
    const minFee = Number.isFinite(minFeeParsed) && minFeeParsed >= 0 ? minFeeParsed : 1;
    const spacingMode = g.spacingMode === 'geometric' ? 'geometric' : 'arithmetic';
    const profitMode = g.profitMode === 'keep_shares' ? 'keep_shares' : 'cash';

    const rawStep = (upper - lower) / count;
    const geoRatio = Math.pow(upper / lower, 1 / count);
    const lineSet = new Set();
    for (let i = 0; i <= count; i++) {
      const rawLine = spacingMode === 'geometric'
        ? lower * Math.pow(geoRatio, i)
        : lower + rawStep * i;
      lineSet.add(roundToTwTick(rawLine, stock.type));
    }
    const lines = [...lineSet].sort((a, b) => b - a); // Descending ladder
    const effectiveGrids = Math.max(1, lines.length - 1);
    const avgStep = (lines[0] - lines[lines.length - 1]) / effectiveGrids;
    const avgPrice = (upper + lower) / 2;
    const avgStepPct = spacingMode === 'geometric' && lines[lines.length - 1] > 0
      ? (Math.pow(lines[0] / lines[lines.length - 1], 1 / effectiveGrids) - 1) * 100
      : (avgPrice > 0 ? (avgStep / avgPrice) * 100 : 0);

    const orderAmt = avgPrice * sharesPerGrid;
    const sellPriceRef = avgPrice + avgStep;
    const feeRate = 0.001425 * discount;
    const taxRate = stock.type === 'ETF' ? 0.001 : 0.003;

    const buyFee = Math.max(minFee, Math.floor(orderAmt * feeRate));
    const fullSellAmt = sellPriceRef * sharesPerGrid;
    const fullSellFee = Math.max(minFee, Math.floor(fullSellAmt * feeRate));
    const fullSellTax = Math.floor(fullSellAmt * taxRate);

    const grossProfit = avgStep * sharesPerGrid;
    const totalFriction = buyFee + fullSellFee + fullSellTax;
    const netProfit = grossProfit - totalFriction;
    const netProfitPct = orderAmt > 0 ? (netProfit / orderAmt) * 100 : 0;

    // Keep-shares profit retention calculation: sell only enough shares to recover buy cost + friction
    let sellSharesPerGrid = sharesPerGrid;
    let retainedSharesPerRound = 0;
    let exactRetainedShares = 0;
    let retainedShareValue = 0;
    if (profitMode === 'keep_shares' && sellPriceRef > 0 && netProfit > 0) {
      exactRetainedShares = Number((netProfit / sellPriceRef).toFixed(2));
      const breakEvenShares = Math.ceil((orderAmt + totalFriction) / sellPriceRef);
      sellSharesPerGrid = Math.max(1, Math.min(sharesPerGrid, breakEvenShares));
      retainedSharesPerRound = Math.max(0, sharesPerGrid - sellSharesPerGrid);
      retainedShareValue = Math.round(retainedSharesPerRound * sellPriceRef);
    }

    const hitMinFee = minFee > 1 && orderAmt * feeRate < minFee;
    const suggestedMinAmt = Math.ceil(minFee / feeRate);
    const def1Price = getDefenseTranches(stock)[0].triggerPrice;
    const rangeConflict = lower < def1Price;
    const isOddLot = sharesPerGrid % 1000 !== 0;
    const requiredBuyCash = Math.round(orderAmt * Math.ceil(effectiveGrids / 2));
    const suggestedSharesPerGrid = computeSuggestedGridShares(stock, count, minFee, discount);

    return {
      upper, lower, count, sharesPerGrid, discount, minFee,
      spacingMode, profitMode,
      lines, effectiveGrids, avgStep, avgStepPct, avgPrice,
      orderAmt, buyFee, sellFee: fullSellFee, sellTax: fullSellTax,
      grossProfit, totalFriction, netProfit, netProfitPct,
      sellSharesPerGrid, retainedSharesPerRound, exactRetainedShares, retainedShareValue,
      hitMinFee, suggestedMinAmt, def1Price, rangeConflict,
      isOddLot, requiredBuyCash, suggestedSharesPerGrid,
    };
  }

  function calcSpiderwebEntrySignal(stock, stockLedger) {
    const price = Number(stock?.price) || 0;
    const type = stock?.type || 'ETF';
    const m = calcSpiderwebMetrics(stock);
    const stg = getStockStage(stock, stockLedger);
    const ma = calcMaPosition(stock);
    const pd = calcPremiumDiscount(stock);

    const aboveDefense = stg.phase !== 'defense' && stg.phase !== 'reentry' && price > m.def1Price;
    const inRange = price >= m.lower && price <= m.upper;
    const noConflict = !m.rangeConflict;
    // Trend filter: caution if >=2 MAs are available and price is below ALL of them (full bear breakdown)
    const maBearWarning = ma.availableCount >= 2 && ma.aboveCount === 0;
    const maHealthy = !maBearWarning;
    // ETF premium filter: caution if live ETF premium > +1.0%
    const highPremiumWarning = Boolean(pd && pd.pct > 1.0);
    const premiumOk = !highPremiumWarning;

    const nextBuy = stg.gridStep ? stg.gridStep.nextBuy : null;
    const nextSell = stg.gridStep ? stg.gridStep.nextSell : null;
    const buyDistPct = (nextBuy && price > 0) ? Number((((price - nextBuy) / price) * 100).toFixed(2)) : null;
    const sellDistPct = (nextSell && price > 0) ? Number((((nextSell - price) / price) * 100).toFixed(2)) : null;
    const nearThresholdPct = 1.2;

    const checks = [
      { key: 'defense', label: '防禦線上', ok: aboveDefense && noConflict, note: noConflict ? `高於第1減碼 ${fmtPrice(m.def1Price, type)}` : `下界低於防禦線 ${fmtPrice(m.def1Price, type)}` },
      { key: 'range', label: '箱型區間', ok: inRange, note: `${fmtPrice(m.lower, type)}～${fmtPrice(m.upper, type)}` },
      { key: 'ma', label: '均線環境', ok: maHealthy, note: maBearWarning ? '跌破全均線(空頭警戒)' : ma.stance },
      { key: 'premium', label: '折溢價', ok: premiumOk, note: pd ? pd.label : '正常' },
    ];

    let status = 'ready';
    let compactLabel = `🕸️ 適合介入 ${stg.gridStep ? `${stg.gridStep.index}/${stg.gridStep.total}格` : ''}`.trim();
    let statusTitle = '✅ 適合啟動蛛網震盪套利';
    let badgeClass = 'badge-ok';
    let detailHint = '';

    if (stg.phase === 'defense' || stg.phase === 'reentry') {
      status = 'pause_defense';
      compactLabel = stg.phase === 'defense' ? '⏸ 暫停蛛網(防禦)' : '⏸ 暫停蛛網(接回)';
      statusTitle = stg.phase === 'defense' ? '⏸ 暫停蛛網：已切入防禦減碼階段' : '⏸ 暫停蛛網：優先執行防禦艙接回';
      badgeClass = 'badge-danger';
      detailHint = `停止往下掛網格買單，待站回防禦線 ${fmtPrice(m.def1Price, type)} 上方再重啟。`;
    } else if (!noConflict) {
      status = 'pause_conflict';
      compactLabel = '⚠️ 蛛網衝突先對齊';
      statusTitle = '⚠️ 暫緩開網：下界低於第一防禦線';
      badgeClass = 'badge-warn';
      detailHint = `目前下界 ${fmtPrice(m.lower, type)} < 第1減碼 ${fmtPrice(m.def1Price, type)}，請至蛛網工作台一鍵對齊。`;
    } else if (!inRange) {
      status = 'pause_break';
      compactLabel = price > m.upper ? '⏸ 破上界・暫停賣' : '⏸ 破下界・停低買';
      statusTitle = price > m.upper ? '⏸ 突破上界：停止賣出、抱好核心艙' : '⏸ 跌破下界：逼近防禦線暫停低買';
      badgeClass = 'badge-warn';
      detailHint = price > m.upper
        ? `現價高於上界 ${fmtPrice(m.upper, type)}，可上移區間或僅續抱核心艙。`
        : `現價低於下界 ${fmtPrice(m.lower, type)}，緊盯第1防禦線 ${fmtPrice(m.def1Price, type)}。`;
    } else if (maBearWarning || highPremiumWarning) {
      status = 'caution_filter';
      compactLabel = highPremiumWarning ? '⚠️ 高溢價・暫停低買' : '⚠️ 空頭均線・慎開網';
      statusTitle = highPremiumWarning
        ? `⚠️ 溢價過高 (${pd.label})：建議暫停掛買單、可保留高賣`
        : '⚠️ 跌破全均線（空頭警戒）：防單邊緩跌、暫緩加碼開網';
      badgeClass = 'badge-warn';
      detailHint = highPremiumWarning
        ? 'ETF 溢價超過 +1%，避免買貴；等溢價收斂再掛低買格。'
        : '股價位於月／季／年線之下，建議等站回月線或縮小單格股數再介入。';
    } else if (buyDistPct !== null && buyDistPct >= 0 && buyDistPct <= nearThresholdPct && (sellDistPct === null || buyDistPct <= sellDistPct)) {
      status = 'near_buy';
      compactLabel = `⚡ 逼近低買 ${fmtPrice(nextBuy, type)}`;
      statusTitle = `⚡ 逼近蛛網低買格 ${fmtPrice(nextBuy, type)}（距 -${buyDistPct.toFixed(1)}%）`;
      badgeClass = 'badge-brand';
      detailHint = `可掛買 ${m.sharesPerGrid.toLocaleString()} 股 @ ${fmtPrice(nextBuy, type)}；反彈賣格 ${fmtPrice(nextSell, type)}（淨利約 NT$${Math.round(m.netProfit).toLocaleString()}）。`;
    } else if (sellDistPct !== null && sellDistPct >= 0 && sellDistPct <= nearThresholdPct) {
      status = 'near_sell';
      compactLabel = `⚡ 逼近高賣 ${fmtPrice(nextSell, type)}`;
      statusTitle = `⚡ 逼近蛛網高賣格 ${fmtPrice(nextSell, type)}（距 +${sellDistPct.toFixed(1)}%）`;
      badgeClass = 'badge-up';
      detailHint = m.profitMode === 'keep_shares'
        ? `留股模式：掛賣 ${m.sellSharesPerGrid.toLocaleString()} 股 @ ${fmtPrice(nextSell, type)}，保留 ${m.retainedSharesPerRound > 0 ? `${m.retainedSharesPerRound} 股` : `約 ${m.exactRetainedShares} 股`} 轉核心艙。`
        : `可掛賣 ${m.sharesPerGrid.toLocaleString()} 股 @ ${fmtPrice(nextSell, type)}（預估單格淨利 NT$${Math.round(m.netProfit).toLocaleString()}）。`;
    } else {
      detailHint = `下一低買 ${fmtPrice(nextBuy, type)} (-${buyDistPct ?? 0}%) · 下一高賣 ${fmtPrice(nextSell, type)} (+${sellDistPct ?? 0}%) · 單格淨利約 NT$${Math.round(m.netProfit).toLocaleString()} (${m.netProfitPct.toFixed(2)}%)。`;
    }

    return {
      status,
      compactLabel,
      statusTitle,
      badgeClass,
      detailHint,
      checks,
      canOperate: status === 'ready' || status === 'near_buy' || status === 'near_sell',
      aboveDefense,
      inRange,
      maHealthy,
      premiumOk,
      nextBuy,
      nextSell,
      buyDistPct,
      sellDistPct,
      metrics: m,
    };
  }

  function smartAllocateStock(stock) {
    const isHighVol = stock.type === 'STOCK' || /科技|成長|FANG|NASDAQ|半導體|AI|MAG7/i.test(stock.category + stock.name);
    const isHighDiv = /高息|防禦|低波|債|收益/i.test(stock.category + stock.name);

    const next = { ...stock, grid: { ...stock.grid } };
    if (isHighVol) {
      next.defenseModel = 'highvol';
      next.corePct = 45; next.defPct = 35; next.gridPct = 20;
    } else if (isHighDiv) {
      next.defenseModel = 'standard';
      next.corePct = 60; next.defPct = 20; next.gridPct = 20;
    } else {
      next.defenseModel = 'standard';
      next.corePct = 50; next.defPct = 30; next.gridPct = 20;
    }

    const hAdj = calcAdjustedHigh(next);
    const def1 = getDefenseTranches(next)[0].triggerPrice;
    const tick = getTwTickSize(next.price, next.type);
    const lowFactor = isHighVol ? 0.91 : (isHighDiv ? 0.94 : 0.92);
    const highFactor = isHighVol ? 1.09 : (isHighDiv ? 1.06 : 1.08);

    next.grid.lower = roundToTwTick(Math.max(next.price * lowFactor, def1 + tick), next.type);
    next.grid.upper = roundToTwTick(Math.max(hAdj * 1.03, next.price * highFactor, next.grid.lower + tick * 6), next.type);
    const mv = next.price * next.shares;
    next.grid.count = mv >= 300000 ? 8 : 6;

    // Auto-size sharesPerGrid from 20% spiderweb tier / half-grid slots while respecting minFee guardrail
    next.grid.sharesPerGrid = computeSuggestedGridShares(next, next.grid.count, next.grid.minFee || 1, next.grid.discount || 0.28);
    return next;
  }

  function buildBrokerTexts(stock) {
    const m = calcSpiderwebMetrics(stock);
    const unit = m.isOddLot ? `盤中零股 ${m.sharesPerGrid} 股` : `整股 ${m.sharesPerGrid / 1000} 張 (${m.sharesPerGrid}股)`;
    const pUp = fmtPrice(m.upper, stock.type);
    const pLo = fmtPrice(m.lower, stock.type);
    const stepStr = m.spacingMode === 'geometric' ? `等比約 ${m.avgStepPct.toFixed(2)}%/格` : `等差約 ${m.avgStep.toFixed(2)} 元 (${m.avgStepPct.toFixed(2)}%)`;
    const profitTag = m.profitMode === 'keep_shares' ? `｜留股模式(買${m.sharesPerGrid}股/賣${m.sellSharesPerGrid}股)` : '';
    const head = `標的：${stock.code} ${stock.name}｜區間 ${pLo}～${pUp}｜共 ${m.effectiveGrids} 格 (${stepStr})｜單格 ${unit}${profitTag}`;

    return [
      {
        name: '元大證券', app: '投資先生 App',
        minFeeNote: '盤中零股/整股依專案低消 (常見 1 元 / 20 元)',
        pitfall: '智慧下單「網格交易」預設多為整股張數，若設零股請切至「零股條件單」或分批限價單。',
        text: `【元大投資先生｜蛛網設定】\n${head}\n路徑：交易 → 智慧下單 → 區間網格/長效條件單\n・基準價：${fmtPrice(stock.price, stock.type)}\n・價格上下限：${pLo} ~ ${pUp}\n・格距設定：${stepStr}｜每筆委託：${unit}\n・預估單格淨利：NT$${Math.round(m.netProfit).toLocaleString()} (${m.netProfitPct.toFixed(2)}%)`,
      },
      {
        name: '凱基證券', app: '隨身 e 策略',
        minFeeNote: '電子下單低消依營業員折扣 (零股常見 1 元)',
        pitfall: '「定價定額／智慧單」到期日最長 30 天，跨月記得續約重掛。',
        text: `【凱基隨身 e 策略｜蛛網設定】\n${head}\n路徑：智慧下單 → 雙向觸價 / 區間震盪單\n・買進低吸區：${pLo} ~ ${fmtPrice(stock.price, stock.type)}\n・賣出止盈區：${fmtPrice(stock.price, stock.type)} ~ ${pUp}\n・格距設定：${stepStr}｜數量：${unit}\n・買方備用金估計：NT$${m.requiredBuyCash.toLocaleString()}`,
      },
      {
        name: '富邦證券', app: '富邦 e 點通 / AI PRO',
        minFeeNote: '新戶及盤中零股常見 1 元低消 (請確認折讓方式)',
        pitfall: '富邦長效單需勾選「ROD 限價」並注意除權息日會自動取消原掛單，除息後請依 H\' 重新調整。',
        text: `【富邦 AI PRO｜蛛網設定】\n${head}\n路徑：智慧條件單 → 區間低買高賣\n・監控區間：${pLo} ~ ${pUp} (有效格數 ${m.effectiveGrids})\n・每筆委託：${unit} (限價 ROD)\n・防禦第一減碼線提醒：${fmtPrice(m.def1Price, stock.type)}`,
      },
      {
        name: '永豐金證券', app: '大戶投 App',
        minFeeNote: '盤中零股 1 元低消、電子手續費 2 折起',
        pitfall: '大戶投智慧單若同時掛多筆買單會預先圈存交割額度，請確認備用現金池充足。',
        text: `【永豐大戶投｜蛛網設定】\n${head}\n路徑：智慧單 → 條件單 → 價格觸發買/賣\n・區間設定：${pLo} ~ ${pUp}｜${stepStr}\n・單格股數：${unit}\n・單趟摩擦成本：NT$${m.totalFriction} (買${m.buyFee}+賣${m.sellFee}+稅${m.sellTax})`,
      },
      {
        name: '群益證券', app: '掌中財神 / 贏家 Pro',
        minFeeNote: '電子交易低消 20 元 (零股依專案 1 元)',
        pitfall: '「群益超光速／智慧單」若設定觸價市價單滑價較大，ETF 建議一律改用「觸價限價」。',
        text: `【群益贏家 Pro｜蛛網設定】\n${head}\n路徑：智慧下單 → 雲端移動停利 / 區間網格\n・上下界：${pLo} ~ ${pUp}｜切分 ${m.effectiveGrids} 格\n・委託條件：觸價限價｜單格 ${unit}\n・估計買方現金需求：NT$${m.requiredBuyCash.toLocaleString()}`,
      },
    ];
  }

  function calcStockLedgerSummary(stockLedger, cashReserve) {
    let netCashDelta = 0;
    let defenseCash = 0;
    let gridPnl = 0;
    let dividendCash = 0;
    let totalRealizedPnl = 0;
    let totalFeeTax = 0;

    (stockLedger || []).forEach(tx => {
      const gross = (Number(tx.price) || 0) * (Number(tx.shares) || 0);
      const fee = Number(tx.feeTax) || 0;
      const pnl = Number(tx.realizedPnl) || 0;
      totalFeeTax += fee;
      totalRealizedPnl += pnl;

      if (tx.side === '賣出') {
        const net = gross - fee;
        netCashDelta += net;
        if (tx.layer === '防禦') defenseCash += net;
      } else if (tx.side === '買進') {
        const net = gross + fee;
        netCashDelta -= net;
        if (tx.layer === '防禦') defenseCash -= net;
      } else if (tx.side === '入帳') {
        const net = gross - fee;
        netCashDelta += net;
        dividendCash += net;
      }
      if (tx.layer === '蛛網') gridPnl += pnl;
    });

    return {
      cashReserve: Number(cashReserve) || 0,
      netCashDelta: Math.round(netCashDelta),
      totalCashPool: Math.round((Number(cashReserve) || 0) + netCashDelta),
      defenseCash: Math.round(defenseCash),
      gridPnl: Math.round(gridPnl),
      dividendCash: Math.round(dividendCash),
      totalRealizedPnl: Math.round(totalRealizedPnl),
      totalFeeTax: Math.round(totalFeeTax),
    };
  }

  function calcPortfolioSummary(stocks, stockLedger, cashReserve) {
    const led = calcStockLedgerSummary(stockLedger, cashReserve);
    let totalVal = 0;
    let totalCost = 0;
    let coreVal = 0;
    let defVal = 0;
    let gridVal = 0;
    let reentryAlerts = 0;
    let defenseAlerts = 0;
    let ma20Alerts = 0;
    let gridBreakAlerts = 0;
    const alerts = [];

    (stocks || []).forEach(s => {
      const u = calcUnrealized(s);
      totalVal += u.marketValue;
      totalCost += u.costBasis;
      coreVal += u.marketValue * (s.corePct / 100);
      defVal += u.marketValue * (s.defPct / 100);
      gridVal += u.marketValue * (s.gridPct / 100);

      const sig = getStockSignal(s, stockLedger);
      if (sig.level === 'reentry') {
        reentryAlerts++;
        const stg = getStockStage(s, stockLedger);
        alerts.push({ stockId: s.id, code: s.code, name: s.name, sig, targetSubTab: 'defense', detail: `現價 ${fmtPrice(s.price, s.type)} 進入${stg.stageTitle}` });
      } else if (sig.level === 'defense') {
        defenseAlerts++;
        alerts.push({ stockId: s.id, code: s.code, name: s.name, sig, targetSubTab: 'defense', detail: `現價 ${fmtPrice(s.price, s.type)} 觸發防禦減碼線` });
      } else if (sig.level === 'grid_break') {
        gridBreakAlerts++;
        alerts.push({ stockId: s.id, code: s.code, name: s.name, sig, targetSubTab: 'spiderweb', detail: `現價 ${fmtPrice(s.price, s.type)} 超出蛛網 [${s.grid.lower}~${s.grid.upper}]` });
      } else if (sig.level === 'ma20') {
        ma20Alerts++;
        alerts.push({ stockId: s.id, code: s.code, name: s.name, sig, targetSubTab: 'defense', detail: `現價 ${fmtPrice(s.price, s.type)} 低於 20MA (${fmtPrice(s.ma20, s.type)})` });
      }
    });

    const totalPnl = totalVal - totalCost;
    const totalRoiPct = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0;
    const totalEquity = totalVal + led.totalCashPool;

    return {
      totalVal: Math.round(totalVal),
      totalCost: Math.round(totalCost),
      totalPnl: Math.round(totalPnl),
      totalRoiPct,
      coreVal: Math.round(coreVal),
      defVal: Math.round(defVal),
      gridVal: Math.round(gridVal),
      totalEquity: Math.round(totalEquity),
      reentryAlerts,
      defenseAlerts,
      ma20Alerts,
      gridBreakAlerts,
      alerts,
      ledger: led,
    };
  }

  function getStressScenariosData(portSum) {
    // Fixed small-equity distortion bug (no artificial 100k floor unless equity <= 0)
    const baseEq = portSum.totalEquity > 0 ? portSum.totalEquity : 100000;
    const stockW = portSum.totalVal / baseEq;
    const coreW = portSum.coreVal / baseEq;
    const defW = portSum.defVal / baseEq;
    const gridW = portSum.gridVal / baseEq;
    const cashW = Math.max(0, portSum.ledger.totalCashPool) / baseEq;

    const defs = [
      { name: '1. 單邊大漲', shortName: '單邊大漲', mkt: 0.35, defEff: 0.31, gridEff: 0.16, desc: '主升段強攻，核心艙完整參與，蛛網高拋略少於死抱。' },
      { name: '2. 橫盤震盪', shortName: '橫盤震盪', mkt: 0.02, defEff: 0.02, gridEff: 0.14, desc: '區間來回洗盤，蛛網反覆收割價差，顯著勝出死抱。' },
      { name: '3. 假回檔V轉', shortName: '假回檔V轉', mkt: 0.08, defEff: 0.03, gridEff: 0.11, desc: '急跌後快速反彈，靠防賣飛逃生門 (H\'×98.5%) 及時接回。' },
      { name: '4. 中期修正', shortName: '中期修正', mkt: -0.18, defEff: -0.07, gridEff: -0.10, desc: '波段修正 18%，三批防禦減碼大幅收斂虧損並備妥銀彈。' },
      { name: '5. 升息熊市', shortName: '升息熊市', mkt: -0.28, defEff: -0.08, gridEff: -0.16, desc: '空頭緩跌環境，防禦現金池有效保護總淨值。' },
      { name: '6. 極端股災', shortName: '極端股災', mkt: -0.45, defEff: -0.11, gridEff: -0.28, desc: '系統性崩盤 45%，分艙紀律避免腰斬並保留低檔大買籌碼。' },
    ];

    return defs.map(d => {
      const bhRet = stockW * d.mkt;
      const stratRet = coreW * d.mkt + defW * d.defEff + gridW * d.gridEff + cashW * 0.01;
      return {
        ...d,
        bhRet,
        stratRet,
        excess: stratRet - bhRet,
        bhNav: Math.round(baseEq * (1 + bhRet)),
        stratNav: Math.round(baseEq * (1 + stratRet)),
      };
    });
  }

  // =========================================================================
  // PART B: LOAN x CBC x DIVIDEND CLASH x TAX ENGINE (loan_dashboard)
  // =========================================================================

  function parseYMD(str) {
    const m = String(str || '').match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (!m) return { y: 2026, m: 12, d: 25 };
    return { y: parseInt(m[1], 10), m: parseInt(m[2], 10), d: parseInt(m[3], 10) };
  }

  function daysInMonth(y, m) {
    return new Date(y, m, 0).getDate();
  }

  function pmt(r, nper, pv) {
    if (nper <= 0 || pv <= 0) return 0;
    if (r === 0) return pv / nper;
    const f = Math.pow(1 + r, nper);
    return (pv * (r * f)) / (f - 1);
  }

  function remainingPrincipal(pv, r, nAmort, k) {
    if (k <= 0) return pv;
    if (k >= nAmort) return 0;
    if (r === 0) return Math.max(0, pv * (1 - k / nAmort));
    const fk = Math.pow(1 + r, k);
    const p = pmt(r, nAmort, pv);
    return Math.max(0, pv * fk - (p * (fk - 1)) / r);
  }

  function calcNextPayDate(baseYmd, payDay) {
    const maxCur = daysInMonth(baseYmd.y, baseYmd.m);
    const dCur = Math.min(payDay, maxCur);
    if (baseYmd.d < dCur) {
      return `${baseYmd.y}-${String(baseYmd.m).padStart(2, '0')}-${String(dCur).padStart(2, '0')}`;
    }
    const ny = baseYmd.m === 12 ? baseYmd.y + 1 : baseYmd.y;
    const nm = baseYmd.m === 12 ? 1 : baseYmd.m + 1;
    const dNext = Math.min(payDay, daysInMonth(ny, nm));
    return `${ny}-${String(nm).padStart(2, '0')}-${String(dNext).padStart(2, '0')}`;
  }

  function getRateAdjustments(loanParams, cbcRecords) {
    const effSteps = (cbcRecords || []).reduce((acc, r) => acc + (r.apply === '是' ? (Number(r.steps) || 0) : 0), 0);
    const effRatePct = effSteps * 0.25;
    const stressSteps = Number(loanParams.stressSteps) || 0;
    const stressRatePct = stressSteps * 0.25;
    return {
      effSteps,
      effRatePct,
      stressSteps,
      stressRatePct,
      totalFloatAdjPct: effRatePct + stressRatePct,
    };
  }

  function computeSingleLoanSnapshot(loan, baseDateStr, totalFloatAdjPct) {
    const isFloat = String(loan.rateType || '').includes('機動');
    const effRate = Math.max(0, (Number(loan.origRate) || 0) + (isFloat ? totalFloatAdjPct : 0));
    const rOrig = (Number(loan.origRate) || 0) / 100 / 12;
    const rEff = effRate / 100 / 12;
    const amt = Math.max(0, Number(loan.amount) || 0);
    const totalP = Math.max(1, parseInt(loan.totalPeriods, 10) || 120);
    const grace = Math.max(0, Math.min(totalP - 1, parseInt(loan.grace, 10) || 0));
    const payDay = Math.max(1, Math.min(31, parseInt(loan.payDay, 10) || 15));

    const base = parseYMD(baseDateStr);
    const start = parseYMD(loan.startDate);
    const baseNum = base.y * 10000 + base.m * 100 + base.d;
    const startNum = start.y * 10000 + start.m * 100 + start.d;

    let paid = 0;
    let status = '正常攤還';
    if (baseNum < startNum) {
      paid = 0;
      status = '尚未起息';
    } else {
      const diffM = (base.y - start.y) * 12 + (base.m - start.m) - (base.d < payDay ? 1 : 0);
      paid = Math.max(0, Math.min(totalP, diffM));
    }

    const rem = Math.max(0, totalP - paid);
    const nAmort = Math.max(1, totalP - grace);

    let monthly = 0;
    let bal = 0;
    let postGrace = 0;
    let totalRem = 0;

    if (loan.type === '理財型房貸') {
      monthly = Math.round(amt * rEff);
      bal = amt;
      postGrace = monthly;
      totalRem = Math.round(amt + rem * monthly);
      status = baseNum < startNum ? '尚未起息' : '隨借隨還 (繳息)';
    } else if (rem === 0) {
      monthly = 0;
      bal = 0;
      postGrace = 0;
      totalRem = 0;
      status = '已清償';
    } else if (paid < grace) {
      monthly = Math.round(amt * rEff);
      bal = amt;
      postGrace = Math.round(pmt(rEff, nAmort, amt));
      totalRem = Math.round((grace - paid) * monthly + nAmort * postGrace);
      status = `寬限期中 (餘${grace - paid}月)`;
    } else {
      const kAmort = paid - grace;
      bal = Math.round(remainingPrincipal(amt, rOrig, nAmort, kAmort));
      if (Math.abs(rEff - rOrig) < 1e-10) {
        monthly = Math.round(pmt(rOrig, nAmort, amt));
      } else {
        monthly = Math.round(pmt(rEff, rem, bal));
      }
      postGrace = monthly;
      totalRem = Math.round(rem * monthly);
      status = '本息攤還中';
    }

    const nextPayDate = rem > 0 ? calcNextPayDate(base, payDay) : '—';
    const dailyInterest = Math.round((bal * (effRate / 100)) / 365);

    return {
      ...loan,
      isFloat,
      effRate,
      paid,
      rem,
      nAmort,
      monthly,
      bal,
      postGrace,
      totalRem,
      status,
      nextPayDate,
      dailyInterest,
    };
  }

  function computeLoanPaymentForMonth(loan, targetY, targetM, totalFloatAdjPct) {
    if (!loan.enabled || !(Number(loan.amount) > 0)) {
      return { pay: 0, graceEndedThisMonth: false, status: 'disabled' };
    }
    const start = parseYMD(loan.startDate);
    const diffMonths = (targetY - start.y) * 12 + (targetM - start.m);
    if (diffMonths < 1) return { pay: 0, graceEndedThisMonth: false, status: 'not_started' };

    const isFloat = String(loan.rateType || '').includes('機動');
    const effRate = Math.max(0, (Number(loan.origRate) || 0) + (isFloat ? totalFloatAdjPct : 0));
    const rOrig = (Number(loan.origRate) || 0) / 100 / 12;
    const rEff = effRate / 100 / 12;
    const amt = Number(loan.amount) || 0;
    const totalP = Math.max(1, parseInt(loan.totalPeriods, 10) || 120);
    const grace = Math.max(0, Math.min(totalP - 1, parseInt(loan.grace, 10) || 0));

    if (loan.type === '理財型房貸') {
      return { pay: Math.round(amt * rEff), graceEndedThisMonth: false, status: 'revolving' };
    }

    const periodIdx = diffMonths;
    if (periodIdx > totalP) return { pay: 0, graceEndedThisMonth: false, status: 'done' };
    if (periodIdx <= grace) return { pay: Math.round(amt * rEff), graceEndedThisMonth: false, status: 'grace' };

    const nAmort = Math.max(1, totalP - grace);
    const graceEndedThisMonth = grace > 0 && periodIdx === grace + 1;
    let pay;
    if (Math.abs(rEff - rOrig) < 1e-10) {
      pay = Math.round(pmt(rOrig, nAmort, amt));
    } else {
      const kPrior = periodIdx - 1 - grace;
      const balAtStart = remainingPrincipal(amt, rOrig, nAmort, kPrior);
      const remPeriods = totalP - (periodIdx - 1);
      pay = Math.round(pmt(rEff, remPeriods, balAtStart));
    }
    return { pay, graceEndedThisMonth, status: 'amort' };
  }

  function computeDividendsAndTax(dividendConfig) {
    const cfg = dividendConfig || {};
    const etfs = cfg.etfs || [];
    const postTarget = etfs.find(e => e.code === cfg.postSwapTargetCode) || etfs[0] || { code: '00406A', divPerShare: 0.138, c54Pct: null };
    const postLots = Math.max(0, Number(cfg.postSwapLots406A) || 0);
    const postMonthly = Math.round(postLots * 1000 * (Number(postTarget.divPerShare) || 0));

    const fallbackC54Pct = Math.max(0, Math.min(100, Number(cfg.c54RatioPct) || 50));
    const usePerEtf = (cfg.c54CalcMode || 'perEtf') === 'perEtf';
    const taxRate = Math.max(0, Math.min(0.4, (Number(cfg.taxRatePct) || 5) / 100));

    const getEffC54Pct = etf => {
      if (!usePerEtf) return fallbackC54Pct;
      if (etf && etf.c54Pct !== null && etf.c54Pct !== undefined && Number.isFinite(Number(etf.c54Pct))) {
        return Math.max(0, Math.min(100, Number(etf.c54Pct)));
      }
      return fallbackC54Pct;
    };
    const isUsingFallback = etf => !usePerEtf || !(etf && etf.c54Pct !== null && etf.c54Pct !== undefined && Number.isFinite(Number(etf.c54Pct)));

    // Taiwan 2nd-Gen NHI (2.11%) applies to single-payout domestic dividend (54C) + domestic interest (5A) >= NT$20,000
    const calcSingleNhi = (amt, c54Pct, c5aPct = 0) => {
      const ratio = Math.min(1, (Math.max(0, c54Pct) + Math.max(0, c5aPct)) / 100);
      const base = amt * ratio;
      return base >= 20000 ? Math.round(base * 0.0211) : 0;
    };

    const postC54Pct = getEffC54Pct(postTarget);
    const postC5aPct = usePerEtf ? (Number(postTarget.c5aPct) || 0) : 0;

    // Jan double-bonus from old holdings marked isJanOldBonus (exact per-ETF 54C & NHI!)
    let janOldBonus = 0;
    let janOldBonus54C = 0;
    let janOldBonusNhi = 0;
    const janOldBonusItems = [];
    etfs.forEach(e => {
      if (e.isJanOldBonus && e.lots > 0 && e.divPerShare > 0) {
        const pay = Math.round(e.lots * 1000 * e.divPerShare);
        const pct = getEffC54Pct(e);
        const c5a = usePerEtf ? (Number(e.c5aPct) || 0) : 0;
        const t54 = Math.round(pay * (pct / 100));
        const nhi = calcSingleNhi(pay, pct, c5a);
        janOldBonus += pay;
        janOldBonus54C += t54;
        janOldBonusNhi += nhi;
        janOldBonusItems.push({ code: e.code, amount: pay, c54Pct: pct, taxable54C: t54, nhi });
      }
    });

    const monthlyPost54C = Math.round(postMonthly * (postC54Pct / 100));
    const monthlyPostNhi = calcSingleNhi(postMonthly, postC54Pct, postC5aPct);

    // Per-ETF detailed 54C & NHI threshold breakdown
    const etfTaxDetails = etfs.map(e => {
      const effC54Pct = getEffC54Pct(e);
      const c5aPct = usePerEtf ? (Number(e.c5aPct) || 0) : 0;
      const singlePayout = Math.round((Number(e.lots) || 0) * 1000 * (Number(e.divPerShare) || 0));
      const single54C = Math.round(singlePayout * (effC54Pct / 100));
      const singleNhi = calcSingleNhi(singlePayout, effC54Pct, c5aPct);
      const count = Array.isArray(e.months) ? e.months.length : 0;
      const annualDiv = singlePayout * count;
      const annual54C = single54C * count;
      const annualNhi = singleNhi * count;
      const nhiRatio = Math.min(1, (effC54Pct + c5aPct) / 100);
      const perLotNhiBase = (Number(e.divPerShare) || 0) * 1000 * nhiRatio;
      const maxFreeLots = perLotNhiBase > 0 ? Math.floor(19999 / perLotNhiBase) : null; // null = 無上限免二代健保
      return {
        code: e.code,
        name: e.name,
        lots: e.lots,
        divPerShare: e.divPerShare,
        freqCount: count,
        effC54Pct,
        c54LatestPct: e.c54LatestPct,
        c54AvgPct: e.c54AvgPct,
        c5aPct: Number(e.c5aPct) || 0,
        eqPct: Number(e.eqPct) || 0,
        capPct: Number(e.capPct) || 0,
        c54ExDate: e.c54ExDate || '',
        c54Source: e.c54Source || '尚未揭露(預設)',
        usingFallback: isUsingFallback(e),
        singlePayout,
        single54C,
        singleNhi,
        annualDiv,
        annual54C,
        annualNhi,
        maxFreeLots,
        isJanOldBonus: e.isJanOldBonus,
      };
    });

    // 12-month matrix
    const months = [];
    let preAnnual = 0;
    let preAnnual54C = 0;
    let postNormalAnnual = 0;
    let postActualAnnual = 0;
    let preNhiAnnual = 0;
    let postNormalNhiAnnual = 0;
    let postActualNhiAnnual = 0;

    for (let m = 1; m <= 12; m++) {
      const perEtf = {};
      let preSum = 0;
      let pre54C = 0;
      let preNhi = 0;
      etfs.forEach(e => {
        const pays = Array.isArray(e.months) && e.months.includes(m);
        const amt = pays ? Math.round((Number(e.lots) || 0) * 1000 * (Number(e.divPerShare) || 0)) : 0;
        perEtf[e.code] = amt;
        preSum += amt;
        if (amt > 0) {
          const pct = getEffC54Pct(e);
          const c5a = usePerEtf ? (Number(e.c5aPct) || 0) : 0;
          pre54C += Math.round(amt * (pct / 100));
          preNhi += calcSingleNhi(amt, pct, c5a);
        }
      });

      const postNormal = postMonthly;
      const bonus = m === 1 && cfg.includeJanDoubleBonus ? janOldBonus : 0;
      const bonusNhi = m === 1 && cfg.includeJanDoubleBonus ? janOldBonusNhi : 0;
      const postActual = postNormal + bonus;
      const postActualNhi = monthlyPostNhi + bonusNhi;

      preAnnual += preSum;
      preAnnual54C += pre54C;
      postNormalAnnual += postNormal;
      postActualAnnual += postActual;
      preNhiAnnual += preNhi;
      postNormalNhiAnnual += monthlyPostNhi;
      postActualNhiAnnual += postActualNhi;

      months.push({
        month: m,
        perEtf,
        preSum,
        pre54C,
        preNhi,
        postNormal,
        postNormalNhi: monthlyPostNhi,
        postActual,
        postActualNhi,
        bonus,
        diff: postNormal - preSum,
      });
    }

    const preMin = Math.min(...months.map(x => x.preSum));
    const preMax = Math.max(...months.map(x => x.preSum));

    function makeTaxRow(label, totalDiv, taxable54C, nhi, rateUsed, note) {
      const effC54Pct = totalDiv > 0 ? (taxable54C / totalDiv) * 100 : 0;
      const credit85 = Math.min(80000, Math.round(taxable54C * 0.085));
      const incomeTax = Math.round(taxable54C * rateUsed);
      const netRefund = credit85 - incomeTax - nhi;
      const hitCap = Math.round(taxable54C * 0.085) > 80000;
      return { label, totalDiv, taxable54C, effC54Pct, credit85, incomeTax, nhi, netRefund, hitCap, note };
    }

    const postNormalAnnual54C = monthlyPost54C * 12;
    const combinedDiv = (cfg.includeJanDoubleBonus ? janOldBonus : 0) + postNormalAnnual;
    const combined54C = (cfg.includeJanDoubleBonus ? janOldBonus54C : 0) + postNormalAnnual54C;
    const combinedNhi = (cfg.includeJanDoubleBonus ? janOldBonusNhi : 0) + postNormalNhiAnnual;

    const taxRows = [
      makeTaxRow(
        '① 12月舊倉除息 (2027/01發)',
        cfg.includeJanDoubleBonus ? janOldBonus : 0,
        cfg.includeJanDoubleBonus ? janOldBonus54C : 0,
        cfg.includeJanDoubleBonus ? janOldBonusNhi : 0,
        taxRate,
        cfg.includeJanDoubleBonus
          ? janOldBonusItems.map(x => `${x.code}(${x.c54Pct.toFixed(0)}%)`).join('+')
          : '已關閉雙領舊息'
      ),
      makeTaxRow(
        `② 2027全年 ${postTarget.code} 月配 (常態)`,
        postNormalAnnual,
        postNormalAnnual54C,
        postNormalNhiAnnual,
        taxRate,
        `${postTarget.code} 54C=${postC54Pct.toFixed(1)}%${isUsingFallback(postTarget) ? ' (預設)' : ' (實測)'}｜${monthlyPostNhi > 0 ? '單月54C≥2萬須繳二代健保' : '單月54C未達2萬免健保'}`
      ),
      makeTaxRow(
        '★ 2027 年度報稅合計 (①+②)',
        combinedDiv,
        combined54C,
        combinedNhi,
        taxRate,
        `依 ${Math.round(taxRate * 100)}% 級距與${usePerEtf ? '各標的實測 54C' : `統一 ${fallbackC54Pct}%`} 精算`
      ),
      makeTaxRow(
        '對照：若維持舊倉不換股 (全年)',
        preAnnual,
        preAnnual54C,
        preNhiAnnual,
        taxRate,
        `舊倉加權 54C = ${preAnnual > 0 ? ((preAnnual54C / preAnnual) * 100).toFixed(1) : '0.0'}%`
      ),
      makeTaxRow(
        '對照：若 2027 為 0% 免稅級距',
        combinedDiv,
        combined54C,
        combinedNhi,
        0,
        '全額享受 8.5% 退稅紅利'
      ),
      makeTaxRow(
        '對照：若 2027 升至 12% 稅率',
        combinedDiv,
        combined54C,
        combinedNhi,
        0.12,
        '稅率高於 8.5%，呈現淨補稅'
      ),
    ];

    return {
      postTarget,
      postC54Pct,
      postMonthly,
      janOldBonus,
      janOldBonus54C,
      janOldBonusNhi,
      janOldBonusItems,
      etfTaxDetails,
      months,
      preAnnual,
      preAnnual54C,
      preMonthlyAvg: Math.round(preAnnual / 12),
      preMin,
      preMax,
      postNormalAnnual,
      postNormalMonthlyAvg: postMonthly,
      postActualAnnual,
      postActualMonthlyAvg: Math.round(postActualAnnual / 12),
      preNhiAnnual,
      postNormalNhiAnnual,
      postActualNhiAnnual,
      taxRows,
    };
  }

  function computeLoans(state, divResult) {
    const rateAdj = getRateAdjustments(state.loanParams, state.cbcRecords);
    const items = (state.loans || []).map(l =>
      computeSingleLoanSnapshot(l, state.loanParams.baseDate, rateAdj.totalFloatAdjPct)
    );

    const active = items.filter(x => x.enabled);
    const pausedCount = items.length - active.length;
    const floatCount = active.filter(x => x.isFloat).length;
    const fixedCount = active.length - floatCount;

    const totals = {
      activeCount: active.length,
      pausedCount,
      floatCount,
      fixedCount,
      amount: 0,
      bal: 0,
      totalRem: 0,
      monthly: 0,
      postGrace: 0,
      floatingBal: 0,
      fixedBal: 0,
      weightedRateSum: 0,
    };

    const byTypeMap = {
      '一般房貸': { type: '一般房貸', count: 0, amount: 0, bal: 0, totalRem: 0, monthly: 0, postGrace: 0, wrSum: 0 },
      '理財型房貸': { type: '理財型房貸', count: 0, amount: 0, bal: 0, totalRem: 0, monthly: 0, postGrace: 0, wrSum: 0 },
      '信用貸款': { type: '信用貸款', count: 0, amount: 0, bal: 0, totalRem: 0, monthly: 0, postGrace: 0, wrSum: 0 },
    };

    active.forEach(x => {
      totals.amount += x.amount;
      totals.bal += x.bal;
      totals.totalRem += x.totalRem;
      totals.monthly += x.monthly;
      totals.postGrace += x.postGrace;
      totals.weightedRateSum += x.bal * x.effRate;
      if (x.isFloat) totals.floatingBal += x.bal;
      else totals.fixedBal += x.bal;

      const g = byTypeMap[x.type] || byTypeMap['一般房貸'];
      g.count++;
      g.amount += x.amount;
      g.bal += x.bal;
      g.totalRem += x.totalRem;
      g.monthly += x.monthly;
      g.postGrace += x.postGrace;
      g.wrSum += x.bal * x.effRate;
    });

    totals.weightedRate = totals.bal > 0 ? totals.weightedRateSum / totals.bal : 0;
    totals.repaidPrincipal = Math.max(0, totals.amount - totals.bal);
    totals.remInterest = Math.max(0, totals.totalRem - totals.bal);
    totals.postGraceDiff = totals.postGrace - totals.monthly;

    const byType = Object.values(byTypeMap).map(g => ({
      ...g,
      weightedRate: g.bal > 0 ? g.wrSum / g.bal : 0,
      monthlyShare: totals.monthly > 0 ? (g.monthly / totals.monthly) * 100 : 0,
      balShare: totals.bal > 0 ? (g.bal / totals.bal) * 100 : 0,
    }));

    // Selected monthly dividend for KPI coverage
    let kpiMonthlyDiv = Number(state.loanParams.monthlyDividend) || 0;
    const src = state.loanParams.kpiDivSource;
    if (src === 'postNormal') kpiMonthlyDiv = divResult.postNormalMonthlyAvg;
    else if (src === 'postActual') kpiMonthlyDiv = divResult.postActualMonthlyAvg;
    else if (src === 'preAvg') kpiMonthlyDiv = divResult.preMonthlyAvg;

    const coveragePct = totals.monthly > 0 ? (kpiMonthlyDiv / totals.monthly) * 100 : 0;
    const postGraceCoveragePct = totals.postGrace > 0 ? (kpiMonthlyDiv / totals.postGrace) * 100 : 0;
    const monthlyNetFlow = kpiMonthlyDiv - totals.monthly;

    // 7-Scenario Sensitivity Table (-2碼 .. +2碼)
    const scenarios = [-2, -1, -0.5, 0, 0.5, 1, 2].map(steps => {
      const bpsPct = steps * 0.25;
      const deltaMonthly = Math.round((totals.floatingBal * (bpsPct / 100)) / 12);
      const estMonthly = Math.max(0, totals.monthly + deltaMonthly);
      const cov = estMonthly > 0 ? (kpiMonthlyDiv / estMonthly) * 100 : 0;
      const label = steps === 0 ? '0 碼 (維持現狀)' : `${steps > 0 ? '+' : ''}${steps === 0.5 ? '半' : steps === -0.5 ? '-半' : steps} 碼 (${bpsPct > 0 ? '+' : ''}${(bpsPct * 100).toFixed(1)} bps)`;
      return { steps, bpsPct, label, deltaMonthly, deltaAnnual: deltaMonthly * 12, estMonthly, cov };
    });

    return {
      rateAdj,
      items,
      totals,
      byType,
      kpiMonthlyDiv,
      coveragePct,
      postGraceCoveragePct,
      monthlyNetFlow,
      scenarios,
    };
  }

  function computeCashflowClash(state, divResult, loanResult) {
    const cfg = state.dividendConfig;
    const year = parseInt(cfg.clashYear, 10) || 2027;
    const mode = cfg.clashMode || 'postActual';
    const deductNhi = Boolean(cfg.deductNhiInClash);
    const initialPool = Number(cfg.initialPool) || 0;
    const lv2Threshold = Number(cfg.lv2Threshold) || 550000;
    const totalFloatAdjPct = loanResult.rateAdj.totalFloatAdjPct;

    let runningPool = initialPool;
    let firstLv2Month = initialPool >= lv2Threshold ? 0 : null;

    let annualGrossDiv = 0;
    let annualNhi = 0;
    let annualNetDiv = 0;
    let annualHome = 0;
    let annualRevolve = 0;
    let annualCredit = 0;
    let annualLoan = 0;
    let deficitMonths = 0;
    const graceEndEvents = [];

    const months = [];
    for (let m = 1; m <= 12; m++) {
      const dm = divResult.months[m - 1];
      let grossDiv = dm.postNormal;
      let estNhi = dm.postNormalNhi;
      let hasJanBonus = false;

      if (mode === 'postActual') {
        if (year === 2027 && m === 1 && cfg.includeJanDoubleBonus && dm.bonus > 0) {
          grossDiv = dm.postActual;
          estNhi = dm.postActualNhi;
          hasJanBonus = true;
        }
      } else if (mode === 'preSwap') {
        grossDiv = dm.preSum;
        estNhi = dm.preNhi;
      }

      const netDiv = deductNhi ? Math.max(0, grossDiv - estNhi) : grossDiv;

      let payHome = 0;
      let payRevolve = 0;
      let payCredit = 0;
      const graceEndedLoans = [];

      (state.loans || []).forEach(l => {
        const res = computeLoanPaymentForMonth(l, year, m, totalFloatAdjPct);
        if (l.type === '一般房貸') payHome += res.pay;
        else if (l.type === '理財型房貸') payRevolve += res.pay;
        else payCredit += res.pay;
        if (res.graceEndedThisMonth) {
          graceEndedLoans.push(l.id);
          graceEndEvents.push(`${year}/${String(m).padStart(2, '0')} ${l.id} ${l.name}`);
        }
      });

      const totalLoanPay = payHome + payRevolve + payCredit;
      const netCash = netDiv - totalLoanPay;
      const covPct = totalLoanPay > 0 ? (netDiv / totalLoanPay) * 100 : 0;
      runningPool += netCash;
      if (firstLv2Month === null && runningPool >= lv2Threshold) firstLv2Month = m;
      if (netCash < 0) deficitMonths++;

      annualGrossDiv += grossDiv;
      annualNhi += estNhi;
      annualNetDiv += netDiv;
      annualHome += payHome;
      annualRevolve += payRevolve;
      annualCredit += payCredit;
      annualLoan += totalLoanPay;

      const badges = [];
      if (hasJanBonus) badges.push({ text: '💰 雙領12月舊息', cls: 'badge-brand' });
      if (graceEndedLoans.length) badges.push({ text: `⚠️ ${graceEndedLoans.join(',')}寬限期滿`, cls: 'badge-warn' });
      if (netCash < 0) badges.push({ text: '🔴 當月缺口', cls: 'badge-danger' });
      else if (covPct >= 120) badges.push({ text: '✅ 充裕覆蓋', cls: 'badge-ok' });
      else badges.push({ text: '✓ 正向結餘', cls: 'badge-ok' });

      months.push({
        ym: `${year}/${String(m).padStart(2, '0')}`,
        month: m,
        grossDiv,
        estNhi,
        netDiv,
        payHome,
        payRevolve,
        payCredit,
        totalLoanPay,
        netCash,
        covPct,
        runningPool,
        hasJanBonus,
        graceEndedLoans,
        badges,
      });
    }

    const annualNetCash = annualNetDiv - annualLoan;
    const annualCovPct = annualLoan > 0 ? (annualNetDiv / annualLoan) * 100 : 0;

    return {
      year,
      mode,
      deductNhi,
      initialPool,
      lv2Threshold,
      months,
      annualGrossDiv,
      annualNhi,
      annualNetDiv,
      annualHome,
      annualRevolve,
      annualCredit,
      annualLoan,
      annualNetCash,
      annualCovPct,
      endingPool: runningPool,
      deficitMonths,
      firstLv2Month,
      graceEndEvents,
    };
  }

  function buildAmortizationSchedule(loanSnap) {
    const rows = [];
    const amt = loanSnap.amount;
    const r = loanSnap.effRate / 100 / 12;
    const totalP = loanSnap.totalPeriods;
    const grace = loanSnap.grace;
    const nAmort = Math.max(1, totalP - grace);
    const start = parseYMD(loanSnap.startDate);

    if (loanSnap.type === '理財型房貸') {
      const mInt = Math.round(amt * r);
      return {
        isRevolving: true,
        dailyInterest: loanSnap.dailyInterest,
        monthlyInterest: mInt,
        annualInterest: mInt * 12,
        rows: [],
      };
    }

    const amortPay = pmt(r, nAmort, amt);
    let bal = amt;

    for (let p = 1; p <= totalP; p++) {
      const totalM = start.y * 12 + (start.m - 1) + p;
      const y = Math.floor(totalM / 12);
      const m = (totalM % 12) + 1;
      const d = Math.min(loanSnap.payDay, daysInMonth(y, m));
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

      const interest = bal * r;
      let principal = 0;
      let payment = interest;
      if (p > grace) {
        payment = p === totalP ? bal + interest : amortPay;
        principal = Math.max(0, Math.min(bal, payment - interest));
      }
      bal = Math.max(0, bal - principal);

      rows.push({
        period: p,
        date: dateStr,
        isGrace: p <= grace,
        isPaid: p <= loanSnap.paid,
        isNext: p === loanSnap.paid + 1,
        payment: Math.round(payment),
        principal: Math.round(principal),
        interest: Math.round(interest),
        balance: Math.round(bal),
      });
    }
    return { isRevolving: false, rows };
  }

  function computeRefiComparison(selectedLoans, newLoansDraft, refiCost, baseDate, totalFloatAdjPct) {
    const oldSnaps = selectedLoans.map(l => computeSingleLoanSnapshot(l, baseDate, totalFloatAdjPct));
    const newSnaps = newLoansDraft.map(l => computeSingleLoanSnapshot(l, baseDate, totalFloatAdjPct));

    const sum = arr => ({
      bal: arr.reduce((a, b) => a + b.bal, 0),
      monthly: arr.reduce((a, b) => a + b.monthly, 0),
      postGrace: arr.reduce((a, b) => a + b.postGrace, 0),
      firstInt: arr.reduce((a, b) => a + (b.bal * (b.effRate / 100)) / 12, 0),
      wrSum: arr.reduce((a, b) => a + b.bal * b.effRate, 0),
    });
    const o = sum(oldSnaps);
    const n = sum(newSnaps);
    const oldWRate = o.bal > 0 ? o.wrSum / o.bal : 0;
    const newWRate = n.bal > 0 ? n.wrSum / n.bal : 0;
    const dMonthly = n.monthly - o.monthly;
    const dPostGrace = n.postGrace - o.postGrace;
    const dInt = Math.round(n.firstInt - o.firstInt);
    const dBps = (newWRate - oldWRate) * 100;
    const paybackMonths = refiCost > 0 && dInt < 0 ? Math.ceil(refiCost / Math.abs(dInt)) : null;

    return { o, n, oldWRate, newWRate, dMonthly, dPostGrace, dInt, dBps, paybackMonths };
  }

  // =========================================================================
  // PART C: DATA HEALTH & FRESHNESS DIAGNOSTICS ENGINE
  // =========================================================================

  function parseTaipeiTimestamp(ts) {
    if (!ts) return null;
    if (ts instanceof Date) return Number.isFinite(ts.getTime()) ? ts : null;
    const raw = String(ts).trim();
    if (!raw) return null;
    // Handle ISO strings with timezone directly
    if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
      const d = new Date(raw);
      return Number.isFinite(d.getTime()) ? d : null;
    }
    // Handle display format like "2026/12/26 00:23:50" or "2026/12/26 00:23" (Taipei UTC+8)
    const m = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (!m) return null;
    const iso = `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}T${String(m[4] || '00').padStart(2, '0')}:${String(m[5] || '00').padStart(2, '0')}:${String(m[6] || '00').padStart(2, '0')}+08:00`;
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) ? d : null;
  }

  function toTaipeiDateParts(date) {
    const tpe = new Date(date.getTime() + 8 * 3600 * 1000);
    return {
      y: tpe.getUTCFullYear(),
      m: tpe.getUTCMonth() + 1,
      d: tpe.getUTCDate(),
      dow: tpe.getUTCDay(), // 0 = Sun, 6 = Sat
      hour: tpe.getUTCHours(),
    };
  }

  function countWeekdaysBetween(olderDate, newerDate) {
    if (!olderDate || !newerDate || newerDate <= olderDate) return 0;
    const a = toTaipeiDateParts(olderDate);
    const b = toTaipeiDateParts(newerDate);
    const cur = new Date(Date.UTC(a.y, a.m - 1, a.d));
    const end = new Date(Date.UTC(b.y, b.m - 1, b.d));
    let weekdays = 0;
    while (cur < end) {
      cur.setUTCDate(cur.getUTCDate() + 1);
      const dow = cur.getUTCDay();
      if (dow >= 1 && dow <= 5) weekdays++;
    }
    return weekdays;
  }

  function formatAgeShort(ageHours) {
    if (ageHours === null || !Number.isFinite(ageHours)) return '尚未同步';
    if (ageHours < 1) return `${Math.max(1, Math.round(ageHours * 60))} 分鐘前`;
    if (ageHours < 24) return `${Math.round(ageHours)} 小時前`;
    return `${(ageHours / 24).toFixed(1)} 天前`;
  }

  function computeDataHealth(state, nowInput) {
    const now = parseTaipeiTimestamp(nowInput) || new Date();
    const sc = state?.syncConfig || {};
    const stocks = state?.stocks || [];
    const etfs = state?.dividendConfig?.etfs || [];
    const cbc = state?.cbcOnline || {};

    const items = [];
    const snapDate = parseTaipeiTimestamp(sc.snapshotUpdatedAt) || parseTaipeiTimestamp(sc.lastSyncTime);
    const ageHours = snapDate ? Math.max(0, (now.getTime() - snapDate.getTime()) / 3600000) : null;
    const weekdaysElapsed = snapDate ? countWeekdaysBetween(snapDate, now) : null;
    const nowParts = toTaipeiDateParts(now);

    // 1. Snapshot freshness (trading-day aware: Sat/Sun with Friday snapshot is NOT stale)
    let isStale = false;
    if (!snapDate) {
      isStale = true;
      items.push({
        level: 'warn',
        category: 'snapshot',
        title: '尚未完成即時行情同步',
        detail: '目前顯示的是預設或離線資料，建議點擊「立即更新」拉取最新快照。',
        targetTab: 'settings',
        targetSub: 'sync',
      });
    } else if (weekdaysElapsed > 1 || (weekdaysElapsed === 1 && nowParts.dow >= 1 && nowParts.dow <= 5 && nowParts.hour >= 15) || ageHours > 96) {
      isStale = true;
      items.push({
        level: 'warn',
        category: 'snapshot',
        title: `行情快照已逾 ${weekdaysElapsed >= 2 ? `${weekdaysElapsed} 個交易日` : formatAgeShort(ageHours)}未更新`,
        detail: `最後更新：${sc.lastSyncTime || sc.snapshotUpdatedAt}，建議立即同步或檢查 GitHub Actions 排程。`,
        targetTab: 'settings',
        targetSub: 'sync',
      });
    }

    // 2. Holdings missing price or ex-dividend date
    const missingPriceStocks = stocks.filter(s => !(Number(s.price) > 0)).map(s => s.code);
    if (missingPriceStocks.length > 0) {
      items.push({
        level: 'danger',
        category: 'price',
        title: `${missingPriceStocks.length} 檔持股缺少有效股價`,
        detail: `代號：${missingPriceStocks.join('、')}，市值與防禦線試算可能失準。`,
        targetTab: 'stocks',
        targetSub: 'holdings',
      });
    }

    const missingExDateStocks = stocks
      .filter(s => Number(s.div) > 0 && !String(s.exDate || '').trim())
      .map(s => `${s.code}`);
    if (missingExDateStocks.length > 0) {
      items.push({
        level: 'warn',
        category: 'exDate',
        title: `${missingExDateStocks.length} 檔配息持股尚未填入除息日`,
        detail: `代號：${missingExDateStocks.join('、')}，補齊除息日可更準確追蹤還原高點 H'。`,
        targetTab: 'stocks',
        targetSub: 'holdings',
      });
    }

    // 3. Active dividend ETFs missing real 54C composition (falling back to default estimate)
    const activeEtfs = etfs.filter(e => Number(e.lots) > 0 || e.code === state?.dividendConfig?.postSwapTargetCode);
    const missing54cEtfs = activeEtfs
      .filter(e => e.c54Pct === null || e.c54Pct === undefined || !Number.isFinite(Number(e.c54Pct)))
      .map(e => e.code);
    if (missing54cEtfs.length > 0) {
      items.push({
        level: 'warn',
        category: 'c54',
        title: `${missing54cEtfs.length} 檔配息標的尚無實測 54C 占比`,
        detail: `代號：${missing54cEtfs.join('、')}（目前改用預設 ${state?.dividendConfig?.c54RatioPct ?? 50}% 估算稅務與二代健保）。`,
        targetTab: 'clash',
        targetSub: 'tax',
      });
    }

    const missingEtfExDate = activeEtfs
      .filter(e => Number(e.divPerShare) > 0 && !String(e.lastExDate || '').trim())
      .map(e => e.code);
    if (missingEtfExDate.length > 0) {
      items.push({
        level: 'warn',
        category: 'etfExDate',
        title: `${missingEtfExDate.length} 檔配息標的缺少最近除息日`,
        detail: `代號：${missingEtfExDate.join('、')}，建議重新同步或至配息月曆補填。`,
        targetTab: 'clash',
        targetSub: 'calendar',
      });
    }

    // 4. CBC rates & news availability
    if (!Array.isArray(cbc.history) || cbc.history.length === 0) {
      items.push({
        level: 'warn',
        category: 'cbc',
        title: '央行歷史利率資料為空',
        detail: '請點擊「立即更新」同步中央銀行最新重貼現率。',
        targetTab: 'loans',
        targetSub: 'cbc',
      });
    }

    const dangerCount = items.filter(i => i.level === 'danger').length;
    const warningCount = items.length;
    const status = dangerCount > 0 ? 'danger' : (warningCount > 0 ? 'warn' : 'ok');

    return {
      status,
      warningCount,
      dangerCount,
      isStale,
      ageHours: ageHours === null ? null : Number(ageHours.toFixed(1)),
      weekdaysElapsed,
      snapshotAgeText: formatAgeShort(ageHours),
      lastSyncDisplay: sc.lastSyncTime || sc.snapshotUpdatedAt || '尚未同步',
      missingPriceStocks,
      missingExDateStocks,
      missing54cEtfs,
      missingEtfExDate,
      items,
    };
  }

  // =========================================================================
  // PART D: MOBILE CALENDAR (.ICS / RFC 5545) REMINDER EXPORT ENGINE
  // =========================================================================

  function formatYmdStr(y, m, d) {
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function addDaysToYmd(ymdStr, addDays) {
    const p = parseYMD(ymdStr);
    const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + addDays));
    return formatYmdStr(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  function parseOptionalYmd(str) {
    const m = String(str || '').trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (!m) return null;
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const d = parseInt(m[3], 10);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { y, m: mo, d, iso: formatYmdStr(y, mo, Math.min(d, daysInMonth(y, mo))) };
  }

  function collectCalendarEvents(state, options = {}) {
    const nowParts = options.baseDate
      ? parseYMD(options.baseDate)
      : toTaipeiDateParts(new Date());
    const startIso = formatYmdStr(nowParts.y, nowParts.m, nowParts.d);
    const monthsAhead = Math.max(1, Math.min(24, parseInt(options.monthsAhead, 10) || 6));

    // Inclusive window end = last day of (startMonth + monthsAhead - 1)
    const endTotalM = nowParts.y * 12 + (nowParts.m - 1) + (monthsAhead - 1);
    const endY = Math.floor(endTotalM / 12);
    const endM = (endTotalM % 12) + 1;
    const endIso = formatYmdStr(endY, endM, daysInMonth(endY, endM));

    const includeExDiv = options.includeExDiv !== false;
    const includePayDiv = options.includePayDiv !== false;
    const includeEstimatedDivs = options.includeEstimatedDivs !== false;
    const includeLoanPay = options.includeLoanPay !== false;
    const includeGraceEnd = options.includeGraceEnd !== false;

    const events = [];
    const seenUids = new Set();
    const pushEvent = ev => {
      if (!ev || !ev.date || ev.date < startIso || ev.date > endIso) return;
      if (seenUids.has(ev.uid)) return;
      seenUids.add(ev.uid);
      events.push(ev);
    };

    // 1. Dividend Ex-Dates & Pay-Dates (from ETF dividend calendar + Stock holdings)
    const etfs = state?.dividendConfig?.etfs || [];
    const stocks = state?.stocks || [];
    const stockByCode = new Map();
    stocks.forEach(s => { if (s.code) stockByCode.set(s.code, s); });

    // Track announced months per code to avoid duplicating with estimated dates
    const announcedExYm = new Set();
    const announcedPayYm = new Set();

    etfs.forEach(e => {
      const lots = Number(e.lots) || 0;
      const div = Number(e.divPerShare) || 0;
      const isPostTarget = e.code === state?.dividendConfig?.postSwapTargetCode;
      if (lots <= 0 && !isPostTarget) return;
      const estAmt = Math.round(lots * 1000 * div);
      const amtNote = estAmt > 0 ? `預估配息 NT$${estAmt.toLocaleString()}（${lots} 張 × 每股 ${div} 元）` : `每股預估配息 ${div} 元`;

      const exP = parseOptionalYmd(e.lastExDate);
      if (includeExDiv && exP && exP.iso >= startIso && exP.iso <= endIso) {
        announcedExYm.add(`${e.code}-${exP.y}-${exP.m}`);
        pushEvent({
          uid: `exdiv-${e.code}-${exP.iso.replace(/-/g, '')}@tw-wealth-hub`,
          date: exP.iso,
          category: 'ex_div',
          title: `📅 [除息日] ${e.code} ${e.name}`,
          description: `${amtNote}\n提醒：若要參與本次配息，最遲須於除息日前一個交易日收盤前買進持有；長效條件單／蛛網單除息日會被券商取消，請記得依還原高點 H' 重掛。`,
          amount: estAmt,
          estimated: false,
        });
      }

      const payP = parseOptionalYmd(e.lastPayDate);
      if (includePayDiv && payP && payP.iso >= startIso && payP.iso <= endIso) {
        announcedPayYm.add(`${e.code}-${payP.y}-${payP.m}`);
        pushEvent({
          uid: `paydiv-${e.code}-${payP.iso.replace(/-/g, '')}@tw-wealth-hub`,
          date: payP.iso,
          category: 'pay_div',
          title: `💰 [配息入帳] ${e.code} ${e.name}${estAmt > 0 ? ` 約 NT$${estAmt.toLocaleString()}` : ''}`,
          description: `${amtNote}\n提醒：配息入帳後可至「實戰帳本」記帳，並確認是否覆蓋本月貸款扣款。`,
          amount: estAmt,
          estimated: false,
        });
      }

      // Project recurring upcoming ETF payout / ex-dividend months within window
      if (includeEstimatedDivs && Array.isArray(e.months) && e.months.length > 0 && div > 0) {
        const payDayHint = payP ? payP.d : 15;
        const exDayHint = exP ? exP.d : 16;
        // Typical Taiwan ETF: ex-div happens ~1 month before pay month (unless ex and pay are in same month)
        const exInPrevMonth = exP && payP ? (exP.m !== payP.m) : true;

        for (let i = 0; i < monthsAhead; i++) {
          const tm = nowParts.y * 12 + (nowParts.m - 1) + i;
          const y = Math.floor(tm / 12);
          const m = (tm % 12) + 1;
          if (!e.months.includes(m)) continue;

          if (includePayDiv && !announcedPayYm.has(`${e.code}-${y}-${m}`)) {
            const pDay = Math.min(payDayHint, daysInMonth(y, m));
            const pIso = formatYmdStr(y, m, pDay);
            pushEvent({
              uid: `paydiv-est-${e.code}-${y}${String(m).padStart(2, '0')}@tw-wealth-hub`,
              date: pIso,
              category: 'pay_div',
              title: `💰 [配息入帳·預估] ${e.code} ${e.name}${estAmt > 0 ? ` 約 NT$${estAmt.toLocaleString()}` : ''}`,
              description: `${amtNote}\n（依歷史配息週期預估，實際發放日以投信公告為準）`,
              amount: estAmt,
              estimated: true,
            });
          }

          if (includeExDiv) {
            const exTm = exInPrevMonth ? tm - 1 : tm;
            const exY = Math.floor(exTm / 12);
            const exM = (exTm % 12) + 1;
            if (!announcedExYm.has(`${e.code}-${exY}-${exM}`)) {
              const eDay = Math.min(exDayHint, daysInMonth(exY, exM));
              const eIso = formatYmdStr(exY, exM, eDay);
              pushEvent({
                uid: `exdiv-est-${e.code}-${exY}${String(exM).padStart(2, '0')}@tw-wealth-hub`,
                date: eIso,
                category: 'ex_div',
                title: `📅 [除息日·預估] ${e.code} ${e.name}`,
                description: `${amtNote}\n（依歷史配息月份推估，實際除息日以證交所／投信公告為準）`,
                amount: estAmt,
                estimated: true,
              });
            }
          }
        }
      }
    });

    // Also include Stock War Room holdings with explicit upcoming exDate (if not already covered by ETFs)
    if (includeExDiv) {
      stocks.forEach(s => {
        const exP = parseOptionalYmd(s.exDate);
        if (!exP || exP.iso < startIso || exP.iso > endIso) return;
        if (announcedExYm.has(`${s.code}-${exP.y}-${exP.m}`)) return;
        const estAmt = Math.round((Number(s.shares) || 0) * (Number(s.div) || 0));
        pushEvent({
          uid: `exdiv-stk-${s.code}-${exP.iso.replace(/-/g, '')}@tw-wealth-hub`,
          date: exP.iso,
          category: 'ex_div',
          title: `📅 [除息日] ${s.code} ${s.name}`,
          description: `持股 ${(Number(s.shares) || 0).toLocaleString()} 股｜每股股利 ${Number(s.div) || 0} 元${estAmt > 0 ? `（預估 NT$${estAmt.toLocaleString()}）` : ''}\n除息後請記得依還原高點 H' 檢視防禦線與蛛網掛單。`,
          amount: estAmt,
          estimated: false,
        });
      });
    }

    // 2. Loan Monthly Payment Dates & Grace Period End Alerts
    if (includeLoanPay || includeGraceEnd) {
      const rateAdj = getRateAdjustments(state?.loanParams || {}, state?.cbcRecords || []);
      const loans = (state?.loans || []).filter(l => l.enabled && Number(l.amount) > 0);

      for (let i = 0; i < monthsAhead; i++) {
        const tm = nowParts.y * 12 + (nowParts.m - 1) + i;
        const y = Math.floor(tm / 12);
        const m = (tm % 12) + 1;

        loans.forEach(l => {
          const res = computeLoanPaymentForMonth(l, y, m, rateAdj.totalFloatAdjPct);
          if (!(res.pay > 0)) return;
          const payDay = Math.max(1, Math.min(31, parseInt(l.payDay, 10) || 15));
          const d = Math.min(payDay, daysInMonth(y, m));
          const iso = formatYmdStr(y, m, d);
          const statusZh = res.status === 'grace' ? '寬限期繳息' : (res.status === 'revolving' ? '理財型繳息' : '本息攤還');

          if (includeGraceEnd && res.graceEndedThisMonth) {
            pushEvent({
              uid: `grace-end-${l.id}-${y}${String(m).padStart(2, '0')}@tw-wealth-hub`,
              date: iso,
              category: 'grace_end',
              title: `⚠️ [寬限期滿] ${l.id} ${l.name} 開始本息攤還 NT$${res.pay.toLocaleString()}`,
              description: `本月起 ${l.id} ${l.name} 寬限期結束，正式進入本息攤還，每月扣款金額調整為約 NT$${res.pay.toLocaleString()}，請提前確認帳戶餘額與配息覆蓋率。`,
              amount: res.pay,
              estimated: false,
            });
          }

          if (includeLoanPay) {
            pushEvent({
              uid: `loan-pay-${l.id}-${y}${String(m).padStart(2, '0')}@tw-wealth-hub`,
              date: iso,
              category: 'loan_pay',
              title: `🏦 [貸款扣款] ${l.id} ${l.name} NT$${res.pay.toLocaleString()}`,
              description: `類型：${l.type}（${statusZh}）\n預估扣款金額：NT$${res.pay.toLocaleString()}\n提醒：請確認約定扣款帳戶餘額充足，扣款後可於「實戰帳本」標記已扣款。`,
              amount: res.pay,
              estimated: false,
            });
          }
        });
      }
    }

    const catOrder = { grace_end: 1, loan_pay: 2, ex_div: 3, pay_div: 4 };
    events.sort((a, b) => a.date.localeCompare(b.date) || (catOrder[a.category] || 9) - (catOrder[b.category] || 9) || a.uid.localeCompare(b.uid));
    return events;
  }

  function escapeIcsText(str) {
    return String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  function utf8ByteLength(ch) {
    const code = ch.codePointAt(0);
    if (code <= 0x7f) return 1;
    if (code <= 0x7ff) return 2;
    if (code <= 0xffff) return 3;
    return 4;
  }

  function foldIcsLine(line) {
    // RFC 5545 Section 3.1: fold lines to <= 75 UTF-8 octets without splitting multi-byte chars
    const out = [];
    let cur = '';
    let curBytes = 0;
    const maxFirst = 75;
    const maxCont = 74; // leading space takes 1 octet
    let limit = maxFirst;
    for (const ch of String(line)) {
      const b = utf8ByteLength(ch);
      if (curBytes + b > limit && cur.length > 0) {
        out.push(cur);
        cur = ' ' + ch;
        curBytes = 1 + b;
        limit = maxCont + 1;
      } else {
        cur += ch;
        curBytes += b;
      }
    }
    if (cur.length > 0) out.push(cur);
    return out.join('\r\n');
  }

  function buildAlarmTrigger(remindDaysBefore) {
    const days = parseInt(remindDaysBefore, 10);
    if (!Number.isFinite(days) || days < 0) return null;
    // All-day event starts at 00:00 local time; fire politely at 09:00 AM!
    if (days === 0) return 'PT9H';
    if (days === 1) return '-PT15H';
    return `-P${days - 1}DT15H`;
  }

  function generateIcsCalendar(events, options = {}) {
    const calName = options.calName || '台股戰情 × 貸款配息提醒';
    const trigger = buildAlarmTrigger(options.remindDaysBefore !== undefined ? options.remindDaysBefore : 1);
    const now = options.nowUtc instanceof Date ? options.nowUtc : new Date();
    const dtstamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//TW Wealth Hub//Stock & Loan Reminder//ZH-TW',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${escapeIcsText(calName)}`,
      'X-WR-TIMEZONE:Asia/Taipei',
    ];

    (events || []).forEach(ev => {
      const dtStart = String(ev.date || '').replace(/-/g, '');
      const dtEnd = addDaysToYmd(ev.date, 1).replace(/-/g, '');
      if (!/^\d{8}$/.test(dtStart)) return;

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${ev.uid}`);
      lines.push(`DTSTAMP:${dtstamp}`);
      lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
      lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
      lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
      if (ev.description) {
        lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
      }
      if (trigger) {
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push(`DESCRIPTION:${escapeIcsText(ev.title)}`);
        lines.push(`TRIGGER;RELATED=START:${trigger}`);
        lines.push('END:VALARM');
      }
      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');
    return lines.map(foldIcsLine).join('\r\n') + '\r\n';
  }

  // =========================================================================
  // PART E: SAFE INVESTMENT & RISK-CONTROL STRATEGY ENGINES
  // =========================================================================

  /**
   * Strategy 1: Dynamic Cash Reserve Dual-Line Waterfall & Dual-Shock Stress Test
   * - Lv.1 Survival Line (default 6 months of loan payments)
   * - Lv.2 Safety Line (default 12 months of loan payments)
   * - Dual-shock simulation: dividend haircut (%) + additional CBC rate hikes (steps)
   */
  function computeWaterfallAndStress(state, divResult, loanResult, portSum) {
    const sc = state?.strategyConfig || {};
    const lv1Months = Math.max(1, Math.min(24, parseInt(sc.lv1Months, 10) || 6));
    const lv2Months = Math.max(lv1Months + 1, Math.min(36, parseInt(sc.lv2Months, 10) || 12));
    const divHaircutPct = Math.max(0, Math.min(80, Number(sc.divHaircutPct) || 0));
    const extraHikeSteps = Math.max(0, Math.min(12, Number(sc.extraHikeSteps) || 0));

    const monthlyLoan = Math.max(0, Number(loanResult?.totals?.monthly) || 0);
    const floatingBal = Math.max(0, Number(loanResult?.totals?.floatingBal) || 0);
    const baseMonthlyDiv = Math.max(0, Number(loanResult?.kpiMonthlyDiv) || 0);

    const backupPool = Math.max(0, Number(state?.dividendConfig?.initialPool) || 0);
    const stockCashPool = Math.max(0, Number(portSum?.ledger?.totalCashPool) || 0);
    const totalCashReserve = backupPool + stockCashPool;

    const lv1Amt = Math.round(monthlyLoan * lv1Months);
    const lv2Amt = Math.round(monthlyLoan * lv2Months);
    const reserveMonths = monthlyLoan > 0 ? totalCashReserve / monthlyLoan : 99;

    let zone = 'surplus';
    let zoneLabel = '🟢 充裕安全區（達 Lv.2 水位）';
    let badgeClass = 'badge-ok';
    let split = { toReservePct: 0, toCorePct: 50, toOpportunityPct: 50 };
    let ruleDesc = '水庫已達 12 個月安全水位，超額現金可紀律投入左側接回、核心艙或提前清償高利信貸。';

    if (totalCashReserve < lv1Amt) {
      zone = 'survival';
      zoneLabel = '🔴 生存防線以下（低於 Lv.1）';
      badgeClass = 'badge-danger';
      split = { toReservePct: 100, toCorePct: 0, toOpportunityPct: 0 };
      ruleDesc = `優先防禦！距離 Lv.1 生存線尚差 NT$${Math.round(lv1Amt - totalCashReserve).toLocaleString()}，建議本月配息 100% 鎖入水庫，暫停加碼與蛛網擴倉。`;
    } else if (totalCashReserve < lv2Amt) {
      zone = 'buffer';
      zoneLabel = '🟡 緩衝築底區（Lv.1 ～ Lv.2）';
      badgeClass = 'badge-warn';
      split = { toReservePct: 50, toCorePct: 50, toOpportunityPct: 0 };
      ruleDesc = `基本安全達標，距離 Lv.2 充裕線尚差 NT$${Math.round(lv2Amt - totalCashReserve).toLocaleString()}，建議配息採「50% 補水庫 / 50% 滾核心艙」穩健推進。`;
    }

    const monthlySurplus = Math.max(0, baseMonthlyDiv - monthlyLoan);
    const surplusAboveLv2 = Math.max(0, totalCashReserve - lv2Amt);
    const allocToReserve = Math.round(monthlySurplus * (split.toReservePct / 100));
    const allocToCore = Math.round(monthlySurplus * (split.toCorePct / 100));
    const allocToOpportunity = Math.max(0, monthlySurplus - allocToReserve - allocToCore);

    // Dual-shock stress test: Dividend Haircut + Extra CBC Rate Hike
    const stressedMonthlyDiv = Math.round(baseMonthlyDiv * (1 - divHaircutPct / 100));
    const extraHikePct = extraHikeSteps * 0.25;
    const extraMonthlyLoan = Math.round((floatingBal * (extraHikePct / 100)) / 12);
    const stressedMonthlyLoan = monthlyLoan + extraMonthlyLoan;
    const stressedNetMonthly = stressedMonthlyDiv - stressedMonthlyLoan;
    const stressedCovPct = stressedMonthlyLoan > 0 ? (stressedMonthlyDiv / stressedMonthlyLoan) * 100 : 100;
    const runwayMonths = stressedNetMonthly >= 0
      ? null // null = infinite (self-sustaining)
      : Math.floor(totalCashReserve / Math.abs(stressedNetMonthly));
    const stressSafe = stressedNetMonthly >= 0 || runwayMonths >= lv2Months;

    return {
      lv1Months,
      lv2Months,
      lv1Amt,
      lv2Amt,
      backupPool,
      stockCashPool,
      totalCashReserve,
      reserveMonths: Number(reserveMonths.toFixed(1)),
      lv1ProgressPct: lv1Amt > 0 ? Math.min(100, (totalCashReserve / lv1Amt) * 100) : 100,
      lv2ProgressPct: lv2Amt > 0 ? Math.min(100, (totalCashReserve / lv2Amt) * 100) : 100,
      zone,
      zoneLabel,
      badgeClass,
      split,
      ruleDesc,
      monthlySurplus,
      surplusAboveLv2,
      allocToReserve,
      allocToCore,
      allocToOpportunity,
      stress: {
        divHaircutPct,
        extraHikeSteps,
        extraHikePct,
        extraMonthlyLoan,
        stressedMonthlyDiv,
        stressedMonthlyLoan,
        stressedNetMonthly,
        stressedCovPct,
        runwayMonths,
        stressSafe,
      },
    };
  }

  /**
   * Strategy 2: Carry Spread Guardrail & Idle Cash Decision (Prepay Highest-Rate Loan vs Buy Dividend ETF)
   */
  function computeCarrySpreadDecision(state, divResult, loanResult, portSum) {
    const sc = state?.strategyConfig || {};
    const idleCash = Math.max(10000, Number(sc.idleCashAmount) || 100000);
    const minSafeSpreadPct = Math.max(0, Math.min(10, Number(sc.minSafeSpreadPct) || 2.0));

    const activeLoans = (loanResult?.items || []).filter(l => l.enabled && l.bal > 0);
    const sortedByRate = [...activeLoans].sort((a, b) => b.effRate - a.effRate);
    const highestLoan = sortedByRate[0] || null;
    const weightedLoanRate = Number(loanResult?.totals?.weightedRate) || 0;

    const etfs = state?.dividendConfig?.etfs || [];
    const targetCode = sc.carryTargetEtfCode || state?.dividendConfig?.postSwapTargetCode || etfs[0]?.code || '';
    const targetEtf = etfs.find(e => e.code === targetCode) || etfs[0] || null;

    // Calculate target ETF gross yield & after-tax net yield (including 54C income tax, 8.5% credit, and 2.11% NHI)
    const price = Number(targetEtf?.lastPrice) || 0;
    const freq = Array.isArray(targetEtf?.months) ? targetEtf.months.length : 12;
    const divPerShare = Number(targetEtf?.divPerShare) || 0;
    const grossYieldPct = price > 0 && divPerShare > 0 && freq > 0
      ? ((divPerShare * freq) / price) * 100
      : (Number(targetEtf?.estYieldPct) || 0);

    const taxRatePct = Number(state?.dividendConfig?.taxRatePct ?? 5);
    const fallbackC54 = Number(state?.dividendConfig?.c54RatioPct ?? 50);
    const effC54Pct = (targetEtf && targetEtf.c54Pct !== null && targetEtf.c54Pct !== undefined && Number.isFinite(Number(targetEtf.c54Pct)))
      ? Number(targetEtf.c54Pct)
      : fallbackC54;

    // Tax drag on 54C portion: if taxRatePct > 8.5%, net tax cost = (taxRatePct - 8.5%); if <= 8.5% assume conservative 0% drag (don't over-promise refund when near 80k cap)
    const netIncomeTaxDragRate = Math.max(0, (taxRatePct - 8.5) / 100);
    const annualGrossDivOnCash = Math.round(idleCash * (grossYieldPct / 100));
    const singlePayoutOnCash = freq > 0 ? annualGrossDivOnCash / freq : annualGrossDivOnCash;
    const single54COnCash = singlePayoutOnCash * (effC54Pct / 100);
    // Conservative check: check whether adding this cash pushes or hits single 20k NHI threshold
    const existingDetail = (divResult?.etfTaxDetails || []).find(x => x.code === targetEtf?.code);
    const existingSingle54C = Number(existingDetail?.single54C) || 0;
    const hitsNhi = (existingSingle54C + single54COnCash) >= 20000;
    const marginalNhiAnnual = hitsNhi ? Math.round(annualGrossDivOnCash * (effC54Pct / 100) * 0.0211) : 0;
    const marginalIncomeTaxAnnual = Math.round(annualGrossDivOnCash * (effC54Pct / 100) * netIncomeTaxDragRate);

    const annualNetDivOnCash = Math.max(0, annualGrossDivOnCash - marginalNhiAnnual - marginalIncomeTaxAnnual);
    const afterTaxYieldPct = idleCash > 0 ? (annualNetDivOnCash / idleCash) * 100 : 0;

    const highestRate = highestLoan ? highestLoan.effRate : 0;
    const spreadVsHighestPct = Number((afterTaxYieldPct - highestRate).toFixed(2));
    const spreadVsWeightedPct = Number((afterTaxYieldPct - weightedLoanRate).toFixed(2));

    // Plan A: Prepay highest-rate loan (risk-free, tax-free guaranteed interest savings)
    const prepayAnnualSave = Math.round(idleCash * (highestRate / 100));
    const prepay3YrSave = prepayAnnualSave * 3;

    // Plan B: Buy target ETF
    const estShares = price > 0 ? Math.floor(idleCash / price) : 0;
    const netSpreadAnnualAmt = annualNetDivOnCash - prepayAnnualSave;
    const netSpread3YrAmt = netSpreadAnnualAmt * 3;

    // Check ETF premium/discount from stocks if present
    const matchedStock = (state?.stocks || []).find(s => s.code === targetEtf?.code);
    const etfPremDisc = matchedStock ? calcPremiumDiscount(matchedStock) : null;

    let verdict = 'balanced';
    let verdictLabel = '⚖️ 利差尚可，可採「半還債＋半投入」平衡配置';
    let badgeClass = 'badge-warn';
    if (!highestLoan) {
      verdict = 'invest';
      verdictLabel = '✅ 目前無啟用貸款，閒置資金可依再平衡紀律配置';
      badgeClass = 'badge-ok';
    } else if (spreadVsHighestPct < minSafeSpreadPct) {
      verdict = 'prepay';
      verdictLabel = `🛡️ 建議優先償還 ${highestLoan.id}（安全利差不足 ${minSafeSpreadPct.toFixed(1)}%）`;
      badgeClass = 'badge-danger';
    } else if (highestRate >= 4.0) {
      verdict = 'caution_prepay';
      verdictLabel = `🟡 ${highestLoan.id} 利率已達 ${highestRate.toFixed(2)}%，建議至少撥 50% 優先降高利債`;
      badgeClass = 'badge-warn';
    } else {
      verdict = 'invest';
      verdictLabel = `✅ 稅後利差 +${spreadVsHighestPct.toFixed(2)}% 達安全邊際（≥ ${minSafeSpreadPct.toFixed(1)}%）`;
      badgeClass = 'badge-ok';
    }

    return {
      idleCash,
      minSafeSpreadPct,
      highestLoan,
      weightedLoanRate: Number(weightedLoanRate.toFixed(2)),
      targetEtf: targetEtf ? {
        code: targetEtf.code,
        name: targetEtf.name,
        price,
        freq,
        effC54Pct,
        grossYieldPct: Number(grossYieldPct.toFixed(2)),
        afterTaxYieldPct: Number(afterTaxYieldPct.toFixed(2)),
        premDisc: etfPremDisc,
      } : null,
      spreadVsHighestPct,
      spreadVsWeightedPct,
      planA: {
        label: highestLoan ? `提前償還 ${highestLoan.id} ${highestLoan.name}` : '目前無貸款',
        ratePct: highestRate,
        annualSave: prepayAnnualSave,
        threeYrSave: prepay3YrSave,
      },
      planB: {
        estShares,
        annualGrossDiv: annualGrossDivOnCash,
        marginalNhiAnnual,
        marginalIncomeTaxAnnual,
        annualNetDiv: annualNetDivOnCash,
        netSpreadAnnualAmt,
        netSpread3YrAmt,
      },
      defenseCashHint: Math.max(0, Number(portSum?.ledger?.defenseCash) || 0),
      verdict,
      verdictLabel,
      badgeClass,
    };
  }

  /**
   * Strategy 3: Threshold Rebalancing (±X% Drift) + ETF Real-Time Premium/Discount Safety Filter
   */
  const ASSET_BUCKET_DEFS = [
    { id: 'market', label: '大盤市值', color: 'var(--tier-core)' },
    { id: 'leverage', label: '市值槓桿', color: 'var(--tier-grid)' },
    { id: 'dividend', label: '高息防禦', color: 'var(--ok)' },
    { id: 'growth', label: '科技成長', color: 'var(--tier-def)' },
    { id: 'cashBond', label: '債券現金', color: 'var(--brand-accent)' },
  ];
  const VALID_ASSET_BUCKETS = new Set(ASSET_BUCKET_DEFS.map(d => d.id));

  function classifyAssetBucket(stock) {
    const explicit = String(stock?.assetBucket || '').trim();
    if (VALID_ASSET_BUCKETS.has(explicit)) return explicit;
    const code = String(stock?.code || '').toUpperCase();
    const text = `${stock?.category || ''} ${stock?.name || ''}`;
    if (
      /^(00631L|00663L|00675L|00685L|00670L|00647L|00633L|00637L|00655L|00665L|00706L|00715L|00753L|00852L|QLD|SSO|UPRO|TQQQ|SOXL)$/.test(code) ||
      (/正2|槓桿|2X|3X|加權正|台指正/i.test(text) && !/債/i.test(text))
    ) {
      return 'leverage';
    }
    if (code.endsWith('B') || /債|現金|貨幣/i.test(text)) return 'cashBond';
    if (/高息|防禦|低波|收益|股息|優息|填息/i.test(text)) return 'dividend';
    if (stock?.type === 'STOCK' || /科技|成長|半導體|AI|美股|NASDAQ|FANG|MAG7/i.test(text)) return 'growth';
    return 'market';
  }

  function computeRebalancePlan(state, portSum) {
    const sc = state?.strategyConfig || {};
    const thresholdPct = Math.max(1, Math.min(25, Number(sc.rebalanceThresholdPct) || 5));
    const maxBuyPremiumPct = Math.max(0.1, Math.min(5, Number(sc.maxBuyPremiumPct) || 1.0));
    const rawTargets = sc.rebalanceTargets || { market: 30, leverage: 10, dividend: 25, growth: 20, cashBond: 15 };

    const defs = ASSET_BUCKET_DEFS;

    const targetSum = defs.reduce((acc, d) => acc + Math.max(0, Number(rawTargets[d.id]) || 0), 0) || 100;
    const cashPool = Math.max(0, Number(portSum?.ledger?.totalCashPool) || 0);
    const extraCash = Math.max(0, Number(sc.rebalanceExtraCash) || 0);
    const cashBondCashTotal = cashPool + extraCash;

    const bucketHoldings = { market: [], leverage: [], dividend: [], growth: [], cashBond: [] };
    const bucketVals = { market: 0, leverage: 0, dividend: 0, growth: 0, cashBond: cashBondCashTotal };

    (state?.stocks || []).forEach(s => {
      const mv = (Number(s.price) || 0) * (Number(s.shares) || 0);
      const bId = classifyAssetBucket(s);
      bucketVals[bId] += mv;
      bucketHoldings[bId].push({
        id: s.id,
        code: s.code,
        name: s.name,
        type: s.type,
        price: Number(s.price) || 0,
        shares: Number(s.shares) || 0,
        marketValue: Math.round(mv),
        premDisc: calcPremiumDiscount(s),
      });
    });

    const totalAssets = Object.values(bucketVals).reduce((a, b) => a + b, 0);
    const buckets = [];
    const actions = [];

    defs.forEach(d => {
      const rawT = Math.max(0, Number(rawTargets[d.id]) || 0);
      const targetPct = (rawT / targetSum) * 100;
      const currentVal = Math.round(bucketVals[d.id]);
      const currentPct = totalAssets > 0 ? (currentVal / totalAssets) * 100 : 0;
      const driftPct = currentPct - targetPct;
      const targetVal = Math.round(totalAssets * (targetPct / 100));
      const deltaAmt = targetVal - currentVal;

      let action = 'HOLD';
      let actionLabel = '✅ 門檻內續抱';
      let badgeClass = 'badge-ok';
      if (driftPct >= thresholdPct) {
        action = 'TRIM';
        actionLabel = `🔻 超配 +${driftPct.toFixed(1)}% 建議減碼`;
        badgeClass = 'badge-warn';
      } else if (driftPct <= -thresholdPct) {
        action = 'ADD';
        actionLabel = `🟢 低配 ${driftPct.toFixed(1)}% 建議補齊`;
        badgeClass = 'badge-brand';
      }

      const holdings = bucketHoldings[d.id];
      if (action === 'TRIM' && Math.abs(deltaAmt) >= 1000) {
        // Prioritize trimming holdings with highest premium % (or largest value)
        const ranked = [...holdings].sort((a, b) => ((b.premDisc?.pct ?? -999) - (a.premDisc?.pct ?? -999)) || (b.marketValue - a.marketValue));
        const pick = ranked[0] || null;
        const estShares = pick && pick.price > 0 ? Math.min(pick.shares, Math.round(Math.abs(deltaAmt) / pick.price)) : 0;
        const filterNote = pick?.premDisc
          ? (pick.premDisc.isPremium ? `✨ 目前${pick.premDisc.label}，適合優先減碼鎖利` : `目前${pick.premDisc.label}，可分批溫和調節`)
          : (d.id === 'cashBond' ? '現金／債券比例偏高，可配合低配資產分批投入' : '依目標權重分批減碼鎖利');
        actions.push({
          bucketId: d.id,
          bucketLabel: d.label,
          action: 'TRIM',
          amount: Math.abs(deltaAmt),
          pickCode: pick?.code || '',
          pickName: pick?.name || (d.id === 'cashBond' ? '現金部位' : ''),
          estShares,
          premDisc: pick?.premDisc || null,
          blockedByPremium: false,
          filterNote,
        });
      } else if (action === 'ADD' && Math.abs(deltaAmt) >= 1000) {
        // Prioritize buying holdings with lowest premium / deepest discount!
        const ranked = [...holdings].sort((a, b) => ((a.premDisc?.pct ?? 0) - (b.premDisc?.pct ?? 0)) || (a.marketValue - b.marketValue));
        const safePick = ranked.find(h => !h.premDisc || h.premDisc.pct < maxBuyPremiumPct) || ranked[0] || null;
        const blockedByPremium = Boolean(safePick?.premDisc && safePick.premDisc.pct >= maxBuyPremiumPct);
        const estShares = safePick && safePick.price > 0 ? Math.round(Math.abs(deltaAmt) / safePick.price) : 0;
        let filterNote = '權重低於門檻，可分批補齊';
        if (d.id === 'cashBond' && !safePick) {
          filterNote = '保留配息、減碼資金或增加持有現金／美債防禦部位';
        } else if (blockedByPremium) {
          filterNote = `⚠️ ${safePick.code} 即時${safePick.premDisc.label}（≥ +${maxBuyPremiumPct.toFixed(1)}% 警戒線），建議暫緩追價等收斂再買！`;
        } else if (safePick?.premDisc?.isDiscount) {
          filterNote = `✅ ${safePick.code} 目前${safePick.premDisc.label}，折溢價濾網綠燈適合分批買進`;
        } else if (safePick?.premDisc) {
          filterNote = `✓ ${safePick.code} 目前${safePick.premDisc.label}（在 +${maxBuyPremiumPct.toFixed(1)}% 安全範圍內）`;
        }
        actions.push({
          bucketId: d.id,
          bucketLabel: d.label,
          action: 'ADD',
          amount: Math.abs(deltaAmt),
          pickCode: safePick?.code || '',
          pickName: safePick?.name || (d.id === 'cashBond' ? '持有現金 / 債券 ETF' : ''),
          estShares,
          premDisc: safePick?.premDisc || null,
          blockedByPremium,
          filterNote,
        });
      }

      buckets.push({
        id: d.id,
        label: d.label,
        color: d.color,
        currentVal,
        currentPct: Number(currentPct.toFixed(1)),
        targetPct: Number(targetPct.toFixed(1)),
        rawTarget: rawT,
        driftPct: Number(driftPct.toFixed(1)),
        targetVal,
        deltaAmt,
        action,
        actionLabel,
        badgeClass,
        holdings,
      });
    });

    const highPremiumEtfs = (state?.stocks || [])
      .map(s => ({ code: s.code, name: s.name, pd: calcPremiumDiscount(s) }))
      .filter(x => x.pd && x.pd.pct >= maxBuyPremiumPct);

    const bondHoldingsVal = bucketHoldings.cashBond.reduce((a, b) => a + b.marketValue, 0);

    return {
      totalAssets: Math.round(totalAssets),
      cashPool: Math.round(cashPool),
      extraCash: Math.round(extraCash),
      cashBondCashTotal: Math.round(cashBondCashTotal),
      bondHoldingsVal: Math.round(bondHoldingsVal),
      thresholdPct,
      maxBuyPremiumPct,
      targetSum,
      needsRebalance: actions.length > 0,
      buckets,
      actions,
      highPremiumEtfs,
    };
  }

  // =========================================================================
  // PART F: TOTAL RETURN & FILL-DIVIDEND PROGRESS, BACKUP REMINDER,
  //         AND DAILY ACTION CENTER
  // =========================================================================

  /**
   * Computes real Total Return (Price PnL + Dividends) and recent Ex-Dividend Fill Progress.
   * Works for either a holding from state.stocks (linkedItem = matching ETF)
   * or an ETF from state.dividendConfig.etfs (linkedItem = matching stock).
   */
  function calcTotalReturnAndFill(item, stockLedger = [], linkedItem = null, todayStr = '') {
    const today = todayStr || (() => {
      const p = toTaipeiDateParts(new Date());
      return formatYmdStr(p.y, p.m, p.d);
    })();

    const code = String(item?.code || linkedItem?.code || '').trim().toUpperCase();
    const isHolding = Boolean(item && item.shares !== undefined && item.avgCost !== undefined);
    const stockObj = isHolding ? item : (linkedItem && linkedItem.shares !== undefined ? linkedItem : null);
    const etfObj = !isHolding ? item : (linkedItem && linkedItem.months !== undefined ? linkedItem : null);

    const type = stockObj?.type || 'ETF';
    const price = Number(stockObj?.price) || Number(etfObj?.lastPrice) || Number(item?.price) || Number(item?.lastPrice) || 0;
    const shares = stockObj ? Math.max(0, Number(stockObj.shares) || 0) : Math.max(0, (Number(etfObj?.lots) || 0) * 1000);
    const avgCost = stockObj ? Math.max(0, Number(stockObj.avgCost) || 0) : 0;
    const costBasis = shares > 0 && avgCost > 0 ? shares * avgCost : 0;
    const marketValue = shares > 0 && price > 0 ? shares * price : 0;
    const hasHoldingBasis = costBasis > 0;

    // 1. Real logged dividend payouts from stockLedger
    let ledgerDivCash = 0;
    if (Array.isArray(stockLedger) && code) {
      stockLedger.forEach(t => {
        if (String(t?.code || '').trim().toUpperCase() === code && t?.layer === '配息') {
          const amt = Number(t.amount);
          const fallback = (Number(t.price) || 0) * (Number(t.shares) || 0);
          ledgerDivCash += Math.max(0, Number.isFinite(amt) && amt > 0 ? amt : fallback);
        }
      });
    }

    // 2. Trailing 12-month dividend per share
    let trailingDivPerShare = 0;
    const explicitAnnual = Number(stockObj?.annualDivPerShare) || Number(etfObj?.annualDivPerShare) || 0;
    if (explicitAnnual > 0) {
      trailingDivPerShare = explicitAnnual;
    } else if (Array.isArray(etfObj?.history) && etfObj.history.length > 0) {
      const todayP = parseYMD(today);
      const todayUtc = Date.UTC(todayP.y, todayP.m - 1, todayP.d);
      let sum1y = 0;
      etfObj.history.forEach(h => {
        const dStr = String(h?.exDate || '');
        const amt = Number(h?.div) || 0;
        if (dStr.length === 10 && dStr <= today && amt > 0) {
          const hp = parseYMD(dStr);
          const diffDays = (todayUtc - Date.UTC(hp.y, hp.m - 1, hp.d)) / 86400000;
          if (diffDays >= 0 && diffDays <= 366) sum1y += amt;
        }
      });
      trailingDivPerShare = sum1y;
    }
    if (trailingDivPerShare <= 0) {
      const freq = Array.isArray(etfObj?.months) ? etfObj.months.length : 0;
      const singleDiv = Number(etfObj?.divPerShare) || Number(stockObj?.div) || 0;
      if (singleDiv > 0 && freq > 0) trailingDivPerShare = singleDiv * freq;
      else if (singleDiv > 0) trailingDivPerShare = singleDiv;
    }
    trailingDivPerShare = Number(trailingDivPerShare.toFixed(4));

    let divCash = 0;
    let divSourceLabel = '尚無配息';
    let divSourceType = 'none';
    if (ledgerDivCash > 0) {
      divCash = Math.round(ledgerDivCash);
      divSourceLabel = '含帳本實領息';
      divSourceType = 'ledger';
    } else if (trailingDivPerShare > 0 && shares > 0) {
      divCash = Math.round(trailingDivPerShare * shares);
      divSourceLabel = '含近1年配息';
      divSourceType = 'trailing1y';
    }

    const pricePnl = hasHoldingBasis ? Math.round(marketValue - costBasis) : 0;
    const priceRoiPct = hasHoldingBasis ? ((marketValue - costBasis) / costBasis) * 100 : null;
    const divYieldOnCostPct = hasHoldingBasis ? (divCash / costBasis) * 100 : null;
    const totalReturnAmt = hasHoldingBasis ? Math.round(pricePnl + divCash) : divCash;
    const totalReturnPct = hasHoldingBasis ? ((pricePnl + divCash) / costBasis) * 100 : null;
    const estAnnualYieldPct = price > 0 && trailingDivPerShare > 0
      ? (trailingDivPerShare / price) * 100
      : (Number(etfObj?.estYieldPct) || 0);

    // 3. Ex-dividend fill progress
    const fs = stockObj?.fillStatus || etfObj?.fillStatus || null;
    const exDate = String(fs?.exDate || stockObj?.exDate || etfObj?.lastExDate || '').trim();
    const div = Number(fs?.div) || Number(stockObj?.div) || Number(etfObj?.divPerShare) || 0;
    const preExClose = Number(fs?.preExClose) || Number(stockObj?.preExClose) || Number(etfObj?.preExClose) || null;

    let fill = {
      status: 'none',
      exDate,
      div,
      preExClose,
      exRefPrice: null,
      progressPct: null,
      rawProgressPct: null,
      gapToFill: null,
      fillDays: null,
      fillDate: '',
      shortLabel: '無除息',
      badgeClass: 'badge-muted',
      detailText: '尚無近期除息紀錄',
    };

    if (exDate && div > 0) {
      if (exDate > today) {
        fill = {
          ...fill,
          status: 'upcoming',
          shortLabel: '📅 即將除息',
          badgeClass: 'badge-brand',
          detailText: `預定 ${exDate} 除息 $${div.toFixed(2)}`,
        };
      } else if (!(preExClose > 0)) {
        fill = {
          ...fill,
          status: 'pending_sync',
          shortLabel: '🔄 待同步填息',
          badgeClass: 'badge-muted',
          detailText: `${exDate} 除息 $${div.toFixed(2)}｜點「即時更新」可補齊除息前收盤價與填息進度`,
        };
      } else {
        const exRefPrice = Number(fs?.exRefPrice) || Math.max(0.01, preExClose - div);
        const liveFilled = price >= preExClose - 1e-6;
        const filled = Boolean(fs?.filled) || liveFilled;
        const rawProgressPct = div > 0 ? ((price - exRefPrice) / div) * 100 : (filled ? 100 : 0);
        const progressPct = filled ? 100 : Math.max(0, Math.min(99.9, rawProgressPct));
        const gapToFill = filled ? 0 : Math.max(0, preExClose - price);
        const fillDays = fs?.fillDays || (liveFilled ? 1 : null);
        const fillDate = fs?.fillDate || (liveFilled ? today : '');

        if (filled) {
          fill = {
            status: 'filled',
            exDate,
            div,
            preExClose,
            exRefPrice,
            progressPct: 100,
            rawProgressPct: Number(rawProgressPct.toFixed(1)),
            gapToFill: 0,
            fillDays,
            fillDate,
            shortLabel: fillDays ? `✅ ${fillDays}日填息` : '✅ 已填息',
            badgeClass: 'badge-ok',
            detailText: `${exDate} 除息 $${div.toFixed(2)}（除息前 ${fmtPrice(preExClose, type)}）→ 已完成填息${fillDays ? `（${fillDays} 交易日）` : ''}`,
          };
        } else if (rawProgressPct > 0) {
          fill = {
            status: 'filling',
            exDate,
            div,
            preExClose,
            exRefPrice,
            progressPct: Number(progressPct.toFixed(1)),
            rawProgressPct: Number(rawProgressPct.toFixed(1)),
            gapToFill: Number(gapToFill.toFixed(4)),
            fillDays: null,
            fillDate: '',
            shortLabel: `⏳ 填息 ${Math.round(progressPct)}%`,
            badgeClass: 'badge-warn',
            detailText: `${exDate} 除息 $${div.toFixed(2)}（參考 ${fmtPrice(exRefPrice, type)} → 目標 ${fmtPrice(preExClose, type)}）｜距填息差 ${fmtPrice(gapToFill, type)}`,
          };
        } else {
          fill = {
            status: 'underwater',
            exDate,
            div,
            preExClose,
            exRefPrice,
            progressPct: 0,
            rawProgressPct: Number(rawProgressPct.toFixed(1)),
            gapToFill: Number(gapToFill.toFixed(4)),
            fillDays: null,
            fillDate: '',
            shortLabel: '🔻 貼息中',
            badgeClass: 'badge-danger',
            detailText: `${exDate} 除息 $${div.toFixed(2)}（參考 ${fmtPrice(exRefPrice, type)} → 目標 ${fmtPrice(preExClose, type)}）｜目前貼息，距填息差 ${fmtPrice(gapToFill, type)}`,
          };
        }
      }
    }

    return {
      code,
      price,
      shares,
      totalReturn: {
        hasHoldingBasis,
        pricePnl,
        priceRoiPct: priceRoiPct === null ? null : Number(priceRoiPct.toFixed(2)),
        divCash,
        divSourceLabel,
        divSourceType,
        divYieldOnCostPct: divYieldOnCostPct === null ? null : Number(divYieldOnCostPct.toFixed(2)),
        totalReturnAmt,
        totalReturnPct: totalReturnPct === null ? null : Number(totalReturnPct.toFixed(2)),
        trailingDivPerShare,
        estAnnualYieldPct: Number(estAnnualYieldPct.toFixed(2)),
      },
      fill,
    };
  }

  /**
   * Computes whether the user should be reminded to export a local JSON backup.
   */
  function computeBackupReminder(state, nowMs = Date.now()) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const sc = state?.syncConfig || {};
    const lastBackupAt = String(sc.lastBackupAt || '').trim();
    const lastDataEditAt = String(sc.lastDataEditAt || '').trim();

    const lastBackupMs = lastBackupAt ? Date.parse(lastBackupAt) : NaN;
    const lastEditMs = lastDataEditAt ? Date.parse(lastDataEditAt) : NaN;
    const hasBackup = Number.isFinite(lastBackupMs);
    const hasEdit = Number.isFinite(lastEditMs);
    const daysSinceBackup = hasBackup ? Math.max(0, Math.floor((now - lastBackupMs) / 86400000)) : null;
    const hasNewEdits = hasEdit && (!hasBackup || lastEditMs > lastBackupMs + 1000);

    let needsBackup = false;
    let severity = 'ok';
    let statusLabel = '已妥善備份';
    let reason = '本機資料已備份，建議於重大異動後定期匯出 JSON 留存。';

    if (!hasBackup && hasEdit) {
      needsBackup = true;
      severity = 'warn';
      statusLabel = '尚未備份（有新異動）';
      reason = '偵測到您已修改持股、貸款或帳本資料，建議立即匯出 JSON 備份以防瀏覽器清理資料遺失。';
    } else if (hasBackup && daysSinceBackup >= 14) {
      needsBackup = true;
      severity = 'warn';
      statusLabel = `已 ${daysSinceBackup} 天未備份`;
      reason = `距離上次匯出備份已超過 ${daysSinceBackup} 天，建議立即下載最新 JSON 備份檔。`;
    } else if (hasBackup && hasNewEdits && daysSinceBackup >= 7) {
      needsBackup = true;
      severity = 'info';
      statusLabel = `${daysSinceBackup} 天前備份（有新異動）`;
      reason = `距離上次備份已滿 ${daysSinceBackup} 天且期間有資料異動，建議重新備份一次。`;
    } else if (hasBackup) {
      needsBackup = false;
      severity = 'ok';
      statusLabel = daysSinceBackup === 0 ? '今日已備份' : `${daysSinceBackup} 天前已備份`;
      reason = hasNewEdits ? '上次備份後有新調整，可隨時一鍵下載最新 JSON。' : '本機資料已妥善備份。';
    } else {
      needsBackup = false;
      severity = 'idle';
      statusLabel = '尚未建立備份（初始狀態）';
      reason = '修改持股、貸款或帳本資料後，系統會主動提醒您匯出 JSON 備份。';
    }

    return {
      needsBackup,
      severity,
      daysSinceBackup,
      hasNewEdits,
      lastBackupAt,
      lastDataEditAt,
      statusLabel,
      reason,
    };
  }

  /**
   * Aggregates ALL today's actionable todos & suggested operations across holdings,
   * spiderweb, 7-day calendar, annual clash deficits/grace ends, CBC rate changes,
   * rebalancing drift, backup reminder, and data health, filtering out items the user
   * marked done/deleted today.
   */
  function computeDailyActionCenter(state, computed, nowMs = Date.now()) {
    const allItems = [];
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const nowParts = toTaipeiDateParts(new Date(now));
    const todayIso = formatYmdStr(nowParts.y, nowParts.m, nowParts.d);
    const in7DaysIso = addDaysToYmd(todayIso, 7);
    const handledStockIds = new Set();

    // 1. Urgent Stock Defense / Reentry Triggers (Priority 10)
    (state?.stocks || []).forEach(s => {
      const stage = getStockStage(s, state?.stockLedger || []);
      if (stage.phase === 'defense' || stage.phase === 'reentry') {
        handledStockIds.add(s.id);
        allItems.push({
          id: `stk-${stage.phase}-${s.id}`,
          priority: 10,
          severity: stage.phase === 'defense' ? 'danger' : 'brand',
          badge: stage.stageShort,
          badgeClass: stage.badgeClass,
          title: `${s.code} ${s.name}：${stage.stageTitle}`,
          subtitle: stage.actionHint,
          ctaLabel: stage.phase === 'defense' ? '執行減碼' : '檢視接回',
          jumpStockId: s.id,
          jumpSub: stage.targetSubTab,
        });
        return;
      }

      // 2. Near-buy / Near-sell Spiderweb cues (Priority 20)
      const entry = calcSpiderwebEntrySignal(s, state?.stockLedger || []);
      if (entry.status === 'near_buy' || entry.status === 'near_sell') {
        handledStockIds.add(s.id);
        allItems.push({
          id: `grid-${entry.status}-${s.id}`,
          priority: 20,
          severity: 'warn',
          badge: entry.compactLabel,
          badgeClass: entry.badgeClass,
          title: `${s.code} ${s.name}：${entry.statusTitle}`,
          subtitle: entry.detailHint,
          ctaLabel: '開啟蛛網',
          jumpStockId: s.id,
          jumpSub: 'spiderweb',
        });
        return;
      }

      // 3. Spiderweb conflict / breakout / caution filter (Priority 25)
      if (entry.status === 'pause_conflict' || entry.status === 'pause_break' || entry.status === 'caution_filter') {
        handledStockIds.add(s.id);
        allItems.push({
          id: `grid-${entry.status}-${s.id}`,
          priority: 25,
          severity: 'warn',
          badge: entry.compactLabel,
          badgeClass: entry.badgeClass,
          title: `${s.code} ${s.name}：${entry.statusTitle}`,
          subtitle: entry.detailHint,
          ctaLabel: '檢視蛛網',
          jumpStockId: s.id,
          jumpSub: 'spiderweb',
        });
      }
    });

    // 3B. Remaining portfolio alerts (e.g., MA20 broken / grid break not already listed above)
    (computed?.portSum?.alerts || []).forEach(a => {
      if (handledStockIds.has(a.stockId)) return;
      handledStockIds.add(a.stockId);
      allItems.push({
        id: `stk-alert-${a.stockId}-${a.sig?.type || 'warn'}`,
        priority: 28,
        severity: a.sig?.badgeClass === 'badge-danger' ? 'danger' : 'warn',
        badge: a.sig?.label || '⚠️ 持股提醒',
        badgeClass: a.sig?.badgeClass || 'badge-warn',
        title: `${a.code} ${a.name}`,
        subtitle: a.detail,
        ctaLabel: '前往檢視',
        jumpStockId: a.stockId,
        jumpSub: a.targetSubTab || 'defense',
      });
    });

    // 4. Upcoming 7-Day Ex-Dividend / Dividend Payout / Loan Payment Events (Priority 30-37)
    try {
      const calEvents = collectCalendarEvents(state, { baseDate: todayIso, monthsAhead: 2 });
      const soonEvents = calEvents.filter(ev => ev.date >= todayIso && ev.date <= in7DaysIso);
      soonEvents.forEach((ev, idx) => {
        const isLoan = ev.category === 'loan_pay' || ev.category === 'grace_end';
        const isEx = ev.category === 'ex_div';
        const daysDiff = Math.max(0, Math.round((Date.parse(ev.date + 'T00:00:00Z') - Date.parse(todayIso + 'T00:00:00Z')) / 86400000));
        const dayTag = daysDiff === 0 ? '今天' : (daysDiff === 1 ? '明天' : `${daysDiff}天後`);
        allItems.push({
          id: `cal-${ev.uid || idx}`,
          priority: 30 + daysDiff,
          severity: isLoan ? 'warn' : 'brand',
          badge: `${dayTag} · ${ev.date.slice(5)}`,
          badgeClass: isLoan ? 'badge-warn' : (isEx ? 'badge-brand' : 'badge-ok'),
          title: ev.title,
          subtitle: String(ev.description || '').split('\n')[0],
          ctaLabel: isLoan ? '貸款總控' : '配息月曆',
          jumpTab: isLoan ? 'loans' : 'clash',
          jumpSub: isLoan ? 'loans' : 'calendar',
        });
      });
    } catch (_e) {
      // Calendar collection is best-effort
    }

    // 5. CBC Policy Rate Change (Priority 40)
    const latestCbc = state?.cbcOnline?.history?.[0];
    const baseCbc = Number(state?.loanParams?.cbcBaseRate) || 0;
    if (latestCbc && Math.abs(Number(latestCbc.rate) - baseCbc) > 1e-6) {
      const diff = Number((Number(latestCbc.rate) - baseCbc).toFixed(3));
      allItems.push({
        id: 'cbc-diff',
        priority: 40,
        severity: 'warn',
        badge: '🏛️ 央行異動',
        badgeClass: 'badge-warn',
        title: `央行重貼現率 ${Number(latestCbc.rate).toFixed(3)}%（基準差 ${diff > 0 ? '+' : ''}${diff}%）`,
        subtitle: `公告日 ${latestCbc.date}，建議檢視機動利率貸款月繳試算。`,
        ctaLabel: '檢視利率',
        jumpTab: 'loans',
        jumpSub: 'cbc',
      });
    }

    // 6. Cashflow Clash Deficit Months & Grace Period Ending (Priority 44-46)
    const clashRes = computed?.clashRes;
    if (clashRes && clashRes.deficitMonths > 0) {
      allItems.push({
        id: `clash-deficit-${clashRes.year}`,
        priority: 44,
        severity: 'danger',
        badge: `🔴 ${clashRes.year} 缺口 ${clashRes.deficitMonths} 月`,
        badgeClass: 'badge-danger',
        title: `${clashRes.year} 年度配息對撞出現缺口月`,
        subtitle: `全年覆蓋率 ${Number(clashRes.annualCovPct || 0).toFixed(1)}%，年底水庫預估 NT$${Math.round(clashRes.endingPool || 0).toLocaleString()}，建議檢視水庫配置。`,
        ctaLabel: '檢視對撞',
        jumpTab: 'clash',
        jumpSub: 'clash',
      });
    }
    if (clashRes && Array.isArray(clashRes.graceEndEvents) && clashRes.graceEndEvents.length > 0) {
      allItems.push({
        id: `clash-grace-${clashRes.year}`,
        priority: 46,
        severity: 'warn',
        badge: '⚠️ 寬限期滿',
        badgeClass: 'badge-warn',
        title: `${clashRes.year} 年將有貸款進入本息攤還`,
        subtitle: clashRes.graceEndEvents.slice(0, 3).join('、'),
        ctaLabel: '檢視對撞',
        jumpTab: 'clash',
        jumpSub: 'clash',
      });
    }

    // 7. Rebalance Drift Suggestions — surface ALL drift actions (Priority 50)
    const reb = computed?.rebalancePlan;
    if (reb && reb.needsRebalance && Array.isArray(reb.actions) && reb.actions.length > 0) {
      reb.actions.forEach((act, idx) => {
        allItems.push({
          id: `rebalance-drift-${act.bucketId || idx}`,
          priority: 50 + idx * 0.1,
          severity: 'info',
          badge: `⚖️ 再平衡`,
          badgeClass: 'badge-brand',
          title: `${act.bucketLabel} ${act.action === 'TRIM' ? '超配建議減碼' : '低配建議補齊'} NT$${Math.round(act.amount).toLocaleString()}`,
          subtitle: `${act.filterNote}（門檻 ±${reb.thresholdPct}%）`,
          ctaLabel: '調整配置',
          jumpTab: 'stocks',
          jumpSub: 'rebalance',
        });
      });
    }

    // 8. Backup Reminder (Priority 60)
    const backup = computed?.backupReminder || computeBackupReminder(state, now);
    if (backup.needsBackup) {
      allItems.push({
        id: 'backup-reminder',
        priority: 60,
        severity: 'warn',
        badge: '💾 備份提醒',
        badgeClass: 'badge-warn',
        title: `本機資料${backup.statusLabel}`,
        subtitle: backup.reason,
        ctaLabel: '⬇️ 立即備份',
        action: 'quick-backup-json',
      });
    }

    // 9. Data Health Warnings (Priority 70)
    const dh = computed?.dataHealth;
    if (dh && dh.status !== 'ok' && dh.warningCount > 0) {
      allItems.push({
        id: `data-health-${dh.status}`,
        priority: 70,
        severity: dh.status === 'danger' ? 'danger' : 'warn',
        badge: `🩺 資料待檢 (${dh.warningCount})`,
        badgeClass: dh.status === 'danger' ? 'badge-danger' : 'badge-warn',
        title: `偵測到 ${dh.warningCount} 項行情／配息資料待檢查`,
        subtitle: (dh.items || []).slice(0, 2).map(x => x.title).join(' · '),
        ctaLabel: '查看診斷',
        action: 'open-health',
      });
    }

    allItems.sort((a, b) => a.priority - b.priority);

    // Filter out items marked done/deleted for today
    const dismissedState = state?.ui?.dismissedActions;
    const dismissedSet = (dismissedState && dismissedState.date === todayIso && Array.isArray(dismissedState.ids))
      ? new Set(dismissedState.ids.map(String))
      : new Set();

    const items = allItems.filter(x => !dismissedSet.has(x.id));
    const dismissedCount = allItems.length - items.length;
    const urgentCount = items.filter(x => x.severity === 'danger' || x.severity === 'warn').length;

    return {
      items,
      allItems,
      dismissedCount,
      urgentCount,
      totalCount: items.length,
      allClear: items.length === 0,
      todayIso,
    };
  }

  /**
   * Builds a clean, privacy-safe Traditional Chinese portfolio snapshot for pasting to AI.
   * Deliberately omits personal API tokens, GAS proxy URLs, and raw bank notes.
   */
  function buildAiPortfolioBrief(state, computed) {
    const portSum = computed?.portSum || calcPortfolioSummary(state?.stocks || [], state?.stockLedger || [], state?.cashReserve || 0);
    const divRes = computed?.divRes || computeDividendsAndTax(state?.dividendConfig || {});
    const loanRes = computed?.loanRes || computeLoans(state || {}, divRes);
    const clashRes = computed?.clashRes || computeCashflowClash(state || {}, divRes, loanRes);
    const reb = computed?.rebalancePlan || computeRebalancePlan(state || {}, portSum);

    const fmtNT = n => 'NT$' + Math.round(Number(n) || 0).toLocaleString();
    const fmtWan = n => ((Number(n) || 0) / 10000).toFixed(1) + '萬';
    const nowParts = toTaipeiDateParts(new Date());
    const dateStr = formatYmdStr(nowParts.y, nowParts.m, nowParts.d);
    const sc = state?.syncConfig || {};
    const taiex = sc.marketIndices?.taiex || sc.taiex || null;
    const totalAssets = portSum.totalEquity + (Number(state?.dividendConfig?.initialPool) || 0) + (reb.extraCash || 0);
    const netWorth = totalAssets - (loanRes?.totals?.bal || 0);
    const bucketLabelMap = new Map(ASSET_BUCKET_DEFS.map(d => [d.id, d.label]));

    const lines = [
      `【台股戰情 × 貸款配息｜最新持股摘要（${dateStr}）】`,
      `同步時間：${sc.lastSyncTime || sc.snapshotUpdatedAt || '本機資料'}${taiex?.price ? `｜加權指數 ${Number(taiex.price).toLocaleString()} (${taiex.changePct >= 0 ? '+' : ''}${Number(taiex.changePct || 0).toFixed(2)}%)` : ''}`,
      '',
      '■ 資產與負債總覽',
      `- 淨值：${fmtNT(netWorth)}（總資產 ${fmtNT(totalAssets)} − 負債 ${fmtNT(loanRes?.totals?.bal || 0)}）`,
      `- 台股市值：${fmtNT(portSum.totalVal)}（未實現 ${portSum.totalPnl >= 0 ? '+' : ''}${fmtNT(portSum.totalPnl)} / ${portSum.totalRoiPct >= 0 ? '+' : ''}${portSum.totalRoiPct.toFixed(2)}%）`,
      `- 現金部位：戰情現金池 ${fmtNT(portSum.ledger.totalCashPool)}｜額外持有現金 ${fmtNT(reb.extraCash || 0)}｜配息備援水庫 ${fmtNT(state?.dividendConfig?.initialPool || 0)}`,
      `- 貸款結構：${loanRes?.totals?.activeCount || 0} 筆啟用｜月繳 ${fmtNT(loanRes?.totals?.monthly || 0)}（寬限後 ${fmtNT(loanRes?.totals?.postGrace || 0)}）｜加權利率 ${(loanRes?.totals?.weightedRate || 0).toFixed(2)}%｜月配息覆蓋率 ${(loanRes?.coveragePct || 0).toFixed(1)}%`,
      `- ${clashRes?.year || 2027} 對撞預估：年淨流 ${(clashRes?.annualNetCash || 0) >= 0 ? '+' : ''}${fmtNT(clashRes?.annualNetCash || 0)}｜缺口月 ${clashRes?.deficitMonths || 0} 個｜年底水庫 ${fmtNT(clashRes?.endingPool || 0)}`,
      '',
      `■ 五大資產再平衡配置（門檻 ±${reb.thresholdPct}%｜溢價警戒 +${reb.maxBuyPremiumPct.toFixed(1)}%）`,
    ];

    (reb.buckets || []).forEach(b => {
      lines.push(`- ${b.label}：目前 ${b.currentPct.toFixed(1)}% (${fmtWan(b.currentVal)}) vs 目標 ${b.targetPct.toFixed(1)}%（偏離 ${b.driftPct >= 0 ? '+' : ''}${b.driftPct.toFixed(1)}%｜${b.actionLabel}）`);
    });

    lines.push('', `■ 台股持股明細（共 ${(state?.stocks || []).length} 檔）`);
    (state?.stocks || []).forEach(s => {
      const u = calcUnrealized(s);
      const bId = classifyAssetBucket(s);
      const bLbl = bucketLabelMap.get(bId) || bId;
      const ma = calcMaPosition(s);
      const pd = calcPremiumDiscount(s);
      const stg = getStockStage(s, state?.stockLedger || []);
      const matchedEtf = (state?.dividendConfig?.etfs || []).find(e => e.code === s.code) || null;
      const trf = calcTotalReturnAndFill(s, state?.stockLedger || [], matchedEtf);
      const tr = trf.totalReturn;
      const fl = trf.fill;
      const lotsTxt = (s.shares / 1000).toFixed(s.shares % 1000 === 0 ? 0 : 2);
      const parts = [
        `${s.code} ${s.name}`,
        `[${bLbl}]`,
        `${lotsTxt}張(${s.shares.toLocaleString()}股)`,
        `均${fmtPrice(s.avgCost, s.type)} / 現${fmtPrice(s.price, s.type)}`,
        `市值${fmtWan(u.marketValue)}`,
        `價差${u.roiPct >= 0 ? '+' : ''}${u.roiPct.toFixed(1)}%`,
      ];
      if (tr.hasHoldingBasis && tr.totalReturnPct !== null) {
        parts.push(`含息${tr.totalReturnPct >= 0 ? '+' : ''}${tr.totalReturnPct.toFixed(1)}%`);
      }
      if (fl.status !== 'none') parts.push(fl.shortLabel);
      if (pd) parts.push(pd.label);
      parts.push(ma.stance);
      parts.push(stg.stageShort);
      lines.push(`- ${parts.join('｜')}`);
    });

    const activeEtfs = (state?.dividendConfig?.etfs || []).filter(e => Number(e.lots) > 0);
    if (activeEtfs.length > 0) {
      lines.push('', `■ 配息月曆標的（共 ${activeEtfs.length} 檔｜稅率級距 ${state?.dividendConfig?.taxRatePct ?? 5}%）`);
      activeEtfs.forEach(e => {
        const freq = Array.isArray(e.months) ? (e.months.length === 12 ? '月配' : (e.months.length === 4 ? '季配' : `${e.months.length}次/年`)) : '';
        const c54Str = e.c54Pct != null ? `${Number(e.c54Pct).toFixed(1)}%` : `${state?.dividendConfig?.c54RatioPct ?? 50}%(預設)`;
        lines.push(`- ${e.code} ${e.name}：${e.lots}張 × $${e.divPerShare} (${freq})｜54C ${c54Str}${e.estYieldPct ? `｜殖利率 ${e.estYieldPct}%` : ''}`);
      });
    }

    const loanTypes = (loanRes?.byType || []).filter(t => t.count > 0);
    if (loanTypes.length > 0) {
      lines.push('', '■ 貸款類型彙總');
      loanTypes.forEach(t => {
        lines.push(`- ${t.type}（${t.count}筆）：餘額 ${fmtWan(t.bal)}｜加權利率 ${t.weightedRate.toFixed(2)}%｜月繳 ${fmtNT(t.monthly)}（寬限後 ${fmtNT(t.postGrace)}）`);
      });
    }

    lines.push('', '請依以上最新真實持股與貸款狀態，幫我檢視換股、持股內部互相置換與風險控管建議，並作為後續每日 20:30 巡檢的持股基準。');
    return lines.join('\n');
  }

  /**
   * Groups stocks by the 5 canonical asset buckets (大盤市值 -> 市值槓桿 -> 高息防禦 -> 科技成長 -> 債券現金).
   * Holdings inside each group are sorted by market value descending (then code ascending).
   * Pass `{ includeEmpty: true }` to include all 5 buckets even when a bucket has 0 holdings.
   */
  function groupStocksByAssetBucket(stocks = [], options = {}) {
    const list = Array.isArray(stocks) ? stocks : [];
    const includeEmpty = Boolean(options?.includeEmpty);
    const totalMarketVal = list.reduce((acc, s) => acc + Math.max(0, (Number(s?.price) || 0) * (Number(s?.shares) || 0)), 0);
    const byBucket = new Map(ASSET_BUCKET_DEFS.map(d => [d.id, []]));

    list.forEach(s => {
      const bId = classifyAssetBucket(s);
      if (!byBucket.has(bId)) byBucket.set(bId, []);
      byBucket.get(bId).push(s);
    });

    const groups = [];
    ASSET_BUCKET_DEFS.forEach(d => {
      const items = byBucket.get(d.id) || [];
      if (!items.length && !includeEmpty) return;
      const sorted = [...items].sort((a, b) => {
        const mvA = (Number(a?.price) || 0) * (Number(a?.shares) || 0);
        const mvB = (Number(b?.price) || 0) * (Number(b?.shares) || 0);
        if (mvB !== mvA) return mvB - mvA;
        return String(a?.code || '').localeCompare(String(b?.code || ''));
      });
      const totalVal = Math.round(sorted.reduce((acc, s) => acc + Math.max(0, (Number(s?.price) || 0) * (Number(s?.shares) || 0)), 0));
      const totalCost = Math.round(sorted.reduce((acc, s) => acc + Math.max(0, (Number(s?.avgCost) || 0) * (Number(s?.shares) || 0)), 0));
      const totalPnl = totalCost > 0 ? totalVal - totalCost : 0;
      const roiPct = totalCost > 0 ? Number(((totalPnl / totalCost) * 100).toFixed(1)) : 0;
      const weightPct = totalMarketVal > 0 ? Number(((totalVal / totalMarketVal) * 100).toFixed(1)) : 0;
      groups.push({
        id: d.id,
        label: d.label,
        color: d.color,
        count: sorted.length,
        totalVal,
        totalCost,
        totalPnl,
        roiPct,
        weightPct,
        stocks: sorted,
      });
    });

    return groups;
  }

  /**
   * Builds a clean, token-free state payload for cross-device sync (Sync Code or Cloud Drive).
   * Preserves all holdings, asset buckets, loans, dividend ETFs, ledgers, and strategy configs,
   * while omitting per-device secrets (finmindToken, customGasUrl, cloudSyncKey) and re-fetchable caches.
   */
  function buildSyncPayload(state) {
    const src = state || {};
    const sc = src.syncConfig || {};
    const ui = src.ui || {};
    const divCfg = src.dividendConfig || {};
    return {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      cashReserve: Number(src.cashReserve) || 0,
      stocks: Array.isArray(src.stocks) ? src.stocks.map(s => ({ ...s, grid: s.grid ? { ...s.grid } : undefined })) : [],
      stockLedger: Array.isArray(src.stockLedger) ? src.stockLedger : [],
      loans: Array.isArray(src.loans) ? src.loans : [],
      loanParams: src.loanParams ? { ...src.loanParams } : {},
      loanBaseline: src.loanBaseline || null,
      loanLedger: Array.isArray(src.loanLedger) ? src.loanLedger : [],
      cbcRecords: Array.isArray(src.cbcRecords) ? src.cbcRecords : [],
      strategyConfig: src.strategyConfig ? JSON.parse(JSON.stringify(src.strategyConfig)) : {},
      dividendConfig: {
        ...divCfg,
        etfs: Array.isArray(divCfg.etfs) ? divCfg.etfs.map(e => {
          const { history, c54History, ...rest } = e || {};
          return rest;
        }) : [],
      },
      ui: {
        theme: ui.theme || 'light',
        calendarMode: ui.calendarMode || 'postActual',
        forceMobile: Boolean(ui.forceMobile),
      },
      syncMeta: {
        lastDataEditAt: sc.lastDataEditAt || new Date().toISOString(),
      },
    };
  }

  function bytesToBase64Url(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBytes(str) {
    const norm = str.replace(/-/g, '+').replace(/_/g, '/');
    const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
    const bin = atob(norm + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function encodeSyncCode(state) {
    const payload = buildSyncPayload(state);
    const json = JSON.stringify(payload);
    const rawBytes = new TextEncoder().encode(json);
    if (typeof CompressionStream === 'function') {
      try {
        const cs = new CompressionStream('gzip');
        const writer = cs.writable.getWriter();
        writer.write(rawBytes);
        writer.close();
        const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
        return 'TWH1Z:' + bytesToBase64Url(compressed);
      } catch (_) {
        // Fall through to uncompressed TWH1
      }
    }
    return 'TWH1:' + bytesToBase64Url(rawBytes);
  }

  async function decodeSyncCode(rawInput) {
    let token = String(rawInput || '').trim();
    if (!token) throw new Error('請先貼上跨裝置同步碼或同步連結');
    // Support pasting full URL containing #sync=TWH1... or ?sync=TWH1...
    const urlMatch = token.match(/[#?&]sync=([A-Za-z0-9:_-]+)/);
    if (urlMatch) {
      try { token = decodeURIComponent(urlMatch[1]); } catch (_) { token = urlMatch[1]; }
    }
    const codeMatch = token.match(/TWH1Z?:[A-Za-z0-9_-]+/);
    if (!codeMatch) throw new Error('同步碼格式不正確（應為 TWH1Z:... 或 TWH1:...）');
    const clean = codeMatch[0];

    let jsonStr = '';
    if (clean.startsWith('TWH1Z:')) {
      if (typeof DecompressionStream !== 'function') {
        throw new Error('此瀏覽器版本不支援壓縮同步碼，請改用 JSON 備份檔匯入');
      }
      const bytes = base64UrlToBytes(clean.slice(6));
      const ds = new DecompressionStream('gzip');
      const writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const plain = new Uint8Array(await new Response(ds.readable).arrayBuffer());
      jsonStr = new TextDecoder().decode(plain);
    } else {
      const bytes = base64UrlToBytes(clean.slice(5));
      jsonStr = new TextDecoder().decode(bytes);
    }

    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.stocks)) {
      throw new Error('同步碼內容損毀或缺少持股資料');
    }
    return parsed;
  }

  return {
    // Stock
    getTwTickSize,
    roundToTwTick,
    fmtPrice,
    calcAdjustedHigh,
    calcUnrealized,
    getDrawdownPct,
    calcDailyChange,
    calcPremiumDiscount,
    calcMaPosition,
    getTierShares,
    getDefenseTranches,
    getReentryPaths,
    getStockSignal,
    getStockStage,
    computeSuggestedGridShares,
    calcSpiderwebMetrics,
    calcSpiderwebEntrySignal,
    smartAllocateStock,
    buildBrokerTexts,
    calcStockLedgerSummary,
    calcPortfolioSummary,
    getStressScenariosData,
    // Loan & Clash
    parseYMD,
    pmt,
    remainingPrincipal,
    getRateAdjustments,
    computeSingleLoanSnapshot,
    computeLoanPaymentForMonth,
    computeDividendsAndTax,
    computeLoans,
    computeCashflowClash,
    buildAmortizationSchedule,
    computeRefiComparison,
    // Data Health
    computeDataHealth,
    // Mobile Calendar (.ics)
    collectCalendarEvents,
    generateIcsCalendar,
    // Safe Investment & Risk-Control Strategies
    ASSET_BUCKET_DEFS,
    computeWaterfallAndStress,
    computeCarrySpreadDecision,
    classifyAssetBucket,
    groupStocksByAssetBucket,
    computeRebalancePlan,
    // Total Return & Fill Progress, Backup Reminder, Daily Action Center & AI Brief
    calcTotalReturnAndFill,
    computeBackupReminder,
    computeDailyActionCenter,
    buildAiPortfolioBrief,
    // Cross-Device Sync Code
    buildSyncPayload,
    encodeSyncCode,
    decodeSyncCode,
  };
})();
