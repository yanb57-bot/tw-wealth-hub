/**
 * Tab 2: Stock War Room (台股戰情)
 * 4 clean sub-tabs preserving 100% of stock-v7:
 *  1. holdings  — Multi-stock inline table (PC) & zero-scroll cards (Mobile), smart alloc, simulate tick
 *  2. defense   — Single-stock swing defense (standard/highvol 3-tranche + 3-path re-entry discipline)
 *  3. spiderweb — Grid strategy workbench (tick ladder, friction, guardrails, 1-click fixes)
 *  4. brokers   — Five Brokers Order Translator + Six-Scenario Stress Test
 */

window.ViewsStocks = (function () {
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmtNT(n) {
    return 'NT$' + Math.round(Number(n) || 0).toLocaleString();
  }
  function fmtSign(n) {
    const v = Math.round(Number(n) || 0);
    return (v >= 0 ? '+' : '-') + Math.abs(v).toLocaleString();
  }

  function renderSubTabs(active) {
    const tabs = [
      { id: 'holdings', label: '📊 持股總控' },
      { id: 'defense', label: '🛡️ 防禦減碼' },
      { id: 'spiderweb', label: '🕸️ 蛛網策略' },
      { id: 'rebalance', label: '⚖️ 再平衡' },
      { id: 'brokers', label: '🏦 券商與壓測' },
    ];
    return `<div class="subtabs-wrap">
      <div class="subtabs">
        ${tabs.map(t => `<button class="subtab-btn ${active === t.id ? 'active' : ''}" data-subtab-group="stocks" data-subtab="${t.id}">${t.label}</button>`).join('')}
      </div>
      <div class="btn-row">
        <button class="btn btn-sm btn-primary" data-action="open-stock-modal" data-stock-id="">＋ 新增持股 / 查價</button>
        <button class="btn btn-sm" data-action="simulate-tick">⚡ 模擬盤中</button>
      </div>
    </div>`;
  }

  function renderStockSelector(state, selected) {
    return `<div class="selector-bar">
      <select data-bind="select-stock" aria-label="選擇持股標的">
        ${state.stocks.map(s => `<option value="${esc(s.id)}" ${s.id === selected.id ? 'selected' : ''}>${esc(s.code)} ${esc(s.name)}（現價 ${window.Engines.fmtPrice(s.price, s.type)}）</option>`).join('')}
      </select>
      <button class="btn btn-sm btn-soft" data-action="smart-alloc" data-stock-id="${esc(selected.id)}">✨ 一鍵智慧配置</button>
      <button class="btn btn-sm" data-action="open-stock-modal" data-stock-id="${esc(selected.id)}">✏️ 編輯</button>
    </div>`;
  }

  // =========================================================================
  // SUB-TAB 1: HOLDINGS
  // =========================================================================
  function renderHoldings(state, portSum, viewOpts) {
    const E = window.Engines;
    const totalPct = v => (portSum.totalVal > 0 ? ((v / portSum.totalVal) * 100).toFixed(1) : '0.0');
    const expSet = viewOpts instanceof Set ? viewOpts : (viewOpts?.expandedStockIds instanceof Set ? viewOpts.expandedStockIds : new Set());
    const expGroups = viewOpts?.expandedAssetGroups instanceof Set ? viewOpts.expandedAssetGroups : new Set();

    const kpis = `<div class="kpi-grid cols-5">
      <div class="kpi-card">
        <div class="kpi-lbl">總淨值 (持股+現金池)</div>
        <div class="kpi-val tnum">${fmtNT(portSum.totalEquity)}</div>
        <div class="kpi-sub tnum ${portSum.totalPnl >= 0 ? 'text-up' : 'text-down'}">未實現 ${fmtSign(portSum.totalPnl)} (${portSum.totalRoiPct >= 0 ? '+' : ''}${portSum.totalRoiPct.toFixed(2)}%)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">核心艙 (Core)</div>
        <div class="kpi-val tnum" style="color:var(--tier-core)">${fmtNT(portSum.coreVal)}</div>
        <div class="kpi-sub">佔持股 ${totalPct(portSum.coreVal)}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">防禦艙 (Defense)</div>
        <div class="kpi-val tnum" style="color:var(--tier-def)">${fmtNT(portSum.defVal)}</div>
        <div class="kpi-sub">佔持股 ${totalPct(portSum.defVal)}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">蛛網艙 (Grid)</div>
        <div class="kpi-val tnum" style="color:var(--tier-grid)">${fmtNT(portSum.gridVal)}</div>
        <div class="kpi-sub">佔持股 ${totalPct(portSum.gridVal)}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">戰術訊號燈 (${state.stocks.length}/25)</div>
        <div class="kpi-val tnum" style="font-size:1.08rem;">🔵${portSum.reentryAlerts || 0} 🔴${portSum.defenseAlerts} 🟡${portSum.ma20Alerts} 🟣${portSum.gridBreakAlerts}</div>
        <div class="kpi-sub">現金池 ${fmtNT(portSum.ledger.totalCashPool)}</div>
      </div>
    </div>`;

    const assetGroups = E.groupStocksByAssetBucket(state.stocks, { includeEmpty: true });
    const nonEmptyGroups = assetGroups.filter(g => g.count > 0);
    const allGroupsExpanded = nonEmptyGroups.length > 0
      ? nonEmptyGroups.every(g => expGroups.has(g.id))
      : assetGroups.every(g => expGroups.has(g.id));
    const visibleStocks = assetGroups.filter(g => expGroups.has(g.id)).flatMap(g => g.stocks);
    const allVisibleCardsExpanded = visibleStocks.length > 0 && visibleStocks.every(s => expSet.has(s.id));
    const extraCash = Math.max(0, Number(state.strategyConfig?.rebalanceExtraCash) || 0);
    const fmtWan = n => ((Number(n) || 0) / 10000).toFixed(1) + ' 萬';

    const getGroupAlerts = grp => {
      let defCnt = 0;
      let reCnt = 0;
      grp.stocks.forEach(s => {
        const k = E.getStockSignal(s, state.stockLedger).key;
        if (k === 'defense') defCnt++;
        else if (k === 'reentry') reCnt++;
      });
      return { defCnt, reCnt };
    };

    const desktopTable = `<div class="card desktop-only">
      <div class="card-head">
        <div>
          <h2 class="card-title">📊 多檔持股戰情總表（五大資產分類・點擊展開／收合）</h2>
          <div class="card-sub">預設收合五大分類（大盤市值／市值槓桿／高息防禦／科技成長／債券現金），點擊分類列展開檢視各檔持股</div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-sm" data-toggle-all-asset-groups="${allGroupsExpanded ? 'collapse' : 'expand'}">${allGroupsExpanded ? '▴ 收合全部分類' : '▾ 展開全部分類'}</button>
          <span class="badge">${esc(state.syncConfig.lastSyncSource || '已載入')}</span>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>標的 / 市值</th>
              <th class="r">股數</th>
              <th class="r">現價</th>
              <th class="r">均價 / 損益</th>
              <th class="r">高點 H / 分割</th>
              <th class="r">配息 D</th>
              <th class="r">還原 H' / 回檔</th>
              <th>三層%</th>
              <th>戰術階段 / 訊號</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${assetGroups.map(grp => {
              const isGrpOpen = expGroups.has(grp.id);
              const { defCnt, reCnt } = getGroupAlerts(grp);
              const pnlCls = grp.totalCost > 0 ? (grp.totalPnl >= 0 ? 'text-up' : 'text-down') : 'text-muted';
              const extraNote = grp.id === 'cashBond' && extraCash > 0 ? ` · 含額外現金 ${fmtNT(extraCash)}` : '';
              return `
              <tr class="asset-group-row ${isGrpOpen ? 'expanded' : ''}" data-asset-group="${esc(grp.id)}" data-toggle-asset-group="${esc(grp.id)}" aria-expanded="${isGrpOpen ? 'true' : 'false'}">
                <td colspan="10" style="border-left:4px solid ${grp.color};">
                  <div class="asset-group-row-inner tnum">
                    <span style="display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap;">
                      <span class="asset-group-dot" style="background:${grp.color};"></span>
                      <strong>${esc(grp.label)}</strong>
                      <span class="badge">${grp.count} 檔</span>
                      ${defCnt > 0 ? `<span class="badge badge-danger">🔴 防禦 ${defCnt}</span>` : ''}
                      ${reCnt > 0 ? `<span class="badge badge-brand">🔵 接回 ${reCnt}</span>` : ''}
                    </span>
                    <span style="display:inline-flex;align-items:center;gap:10px;">
                      <span class="text-muted">小計 <strong>${fmtNT(grp.totalVal)}</strong>（佔持股 ${grp.weightPct.toFixed(1)}%${extraNote}）</span>
                      ${grp.totalCost > 0 ? `<span class="${pnlCls}" style="font-weight:800;">${grp.roiPct >= 0 ? '+' : ''}${grp.roiPct.toFixed(1)}%</span>` : ''}
                      <span class="asset-group-chevron" aria-hidden="true">▾</span>
                    </span>
                  </div>
                </td>
              </tr>
              ${!isGrpOpen ? '' : (grp.stocks.length === 0 ? `
                <tr>
                  <td colspan="10" style="text-align:center;color:var(--text-3);font-size:0.78rem;padding:12px;">
                    此分類目前無持股${grp.id === 'cashBond' && extraCash > 0 ? `（另計入再平衡額外現金 ${fmtNT(extraCash)}）` : ''}；可點「＋ 新增持股」或修改其他標的資產類型移入
                  </td>
                </tr>
              ` : grp.stocks.map(s => {
              const u = E.calcUnrealized(s);
              const hAdj = E.calcAdjustedHigh(s);
              const dd = E.getDrawdownPct(s);
              const sig = E.getStockSignal(s, state.stockLedger);
              const stg = E.getStockStage(s, state.stockLedger);
              const dc = E.calcDailyChange(s);
              const pd = E.calcPremiumDiscount(s);
              const ma = E.calcMaPosition(s);
              const entry = E.calcSpiderwebEntrySignal(s, state.stockLedger);
              const matchedEtf = (state.dividendConfig?.etfs || []).find(e => e.code === s.code) || null;
              const trf = E.calcTotalReturnAndFill(s, state.stockLedger, matchedEtf);
              const tr = trf.totalReturn;
              const fl = trf.fill;
              const bucketDefs = E.ASSET_BUCKET_DEFS || [];
              const bucketId = E.classifyAssetBucket(s);
              const priceCls = dc.cssClass;
              const chgArrow = dc.direction === 'up' ? '▲' : (dc.direction === 'down' ? '▼' : '—');
              const chgSign = dc.change > 0 ? '+' : '';
              const chgText = s.prevClose > 0 ? `${chgArrow} ${chgSign}${dc.change.toFixed(s.price >= 100 ? 1 : 2)} (${chgSign}${dc.changePct.toFixed(2)}%)` : '';
              return `<tr>
                <td>
                  <div style="cursor:pointer" data-jump-stock="${esc(s.id)}" data-jump-sub="${esc(stg.targetSubTab)}">
                    <strong>${esc(s.code)}</strong> ${esc(s.name)}
                    <span class="badge">${esc(s.type)}</span>
                    ${s.splitRatio !== 1 ? `<span class="badge badge-warn">÷${s.splitRatio}</span>` : ''}
                    ${pd ? `<span class="badge ${pd.badgeClass}" title="即時預估淨值 ${pd.nav ? pd.nav.toFixed(2) : '—'}${pd.navTime ? ` (${pd.navTime})` : ''}">${esc(pd.label)}</span>` : ''}
                  </div>
                  <div class="text-muted tnum" style="font-size:0.74rem;">${fmtNT(u.marketValue)} · ${esc(s.market)}${pd && pd.nav ? ` · 淨值 ${pd.nav.toFixed(2)}` : ''}</div>
                  <div class="ma-inline-row tnum" title="${esc(ma.stance)}">
                    ${ma.lines.map(l => l.available
                      ? `<span class="ma-mini ${l.above ? 'above' : 'below'}" title="${esc(l.label)} ${esc(l.formatted)} (${l.biasPct >= 0 ? '+' : ''}${l.biasPct}%)">${esc(l.shortLabel)}${l.arrow} ${esc(l.formatted)}</span>`
                      : `<span class="ma-mini" title="${esc(l.label)} 上市未滿期無資料">${esc(l.shortLabel)}—</span>`
                    ).join('')}
                  </div>
                  <div style="margin-top:4px;display:flex;align-items:center;gap:4px;">
                    <span class="text-muted" style="font-size:0.68rem;">⚖️</span>
                    <select class="editable" style="min-height:24px;padding:1px 6px;font-size:0.71rem;width:auto;" data-stock-bucket="${esc(s.id)}" title="設定此持股在再平衡中的資產類型">
                      ${bucketDefs.map(b => `<option value="${esc(b.id)}" ${b.id === bucketId ? 'selected' : ''}>${esc(b.label)}</option>`).join('')}
                    </select>
                  </div>
                </td>
                <td class="r tnum">${s.shares.toLocaleString()}</td>
                <td class="r" style="min-width:104px;">
                  <input type="number" step="0.05" class="editable cell-input ${priceCls}" style="font-weight:800;" value="${s.price}" data-stock-inline="${esc(s.id)}" data-field="price" />
                  ${chgText ? `<div class="tnum ${priceCls || 'text-muted'}" style="font-size:0.7rem;font-weight:700;margin-top:2px;">${chgText}</div>` : ''}
                </td>
                <td class="r" style="min-width:132px;">
                  <input type="number" step="0.05" class="editable cell-input" value="${s.avgCost}" data-stock-inline="${esc(s.id)}" data-field="avgCost" />
                  <div class="tnum ${u.pnl >= 0 ? 'text-up' : 'text-down'}" style="font-size:0.71rem;font-weight:700;">價差 ${fmtSign(u.pnl)} (${u.roiPct >= 0 ? '+' : ''}${u.roiPct.toFixed(1)}%)</div>
                  ${tr.hasHoldingBasis && tr.divCash > 0 ? `<div class="tnum ${tr.totalReturnAmt >= 0 ? 'text-up' : 'text-down'}" style="font-size:0.69rem;font-weight:800;" title="${esc(tr.divSourceLabel)} ${fmtNT(tr.divCash)}">含息 ${tr.totalReturnPct >= 0 ? '+' : ''}${tr.totalReturnPct.toFixed(1)}%</div>` : ''}
                  ${fl.status !== 'none' ? `<div style="margin-top:2px;"><span class="badge ${fl.badgeClass}" title="${esc(fl.detailText)}">${esc(fl.shortLabel)}</span></div>` : ''}
                </td>
                <td class="r" style="min-width:148px;">
                  <div style="display:flex;gap:4px;">
                    <input type="number" step="0.05" class="editable cell-input" style="min-width:80px;" value="${s.refHigh}" title="區間高點 H" data-stock-inline="${esc(s.id)}" data-field="refHigh" />
                    <input type="number" step="0.5" class="editable cell-input" style="width:54px;flex-shrink:0;" value="${s.splitRatio}" title="分割倍數" data-stock-inline="${esc(s.id)}" data-field="splitRatio" />
                  </div>
                  ${s.high3m > 0 ? `<div class="text-muted tnum" style="font-size:0.69rem;margin-top:2px;">3M高 ${E.fmtPrice(s.high3m, s.type)}</div>` : ''}
                </td>
                <td class="r" style="width:82px;">
                  <input type="number" step="0.001" class="editable cell-input" value="${s.div}" data-stock-inline="${esc(s.id)}" data-field="div" />
                </td>
                <td class="r tnum">
                  <div style="font-weight:800;">${E.fmtPrice(hAdj, s.type)}</div>
                  <div class="${dd < 0 ? 'text-down' : 'text-up'}" style="font-size:0.74rem;font-weight:700;">${dd >= 0 ? '+' : ''}${dd.toFixed(1)}%</div>
                </td>
                <td class="r tnum" style="white-space:nowrap;">${s.corePct}/${s.defPct}/${s.gridPct}</td>
                <td style="min-width:185px;">
                  <div style="cursor:pointer;" data-jump-stock="${esc(s.id)}" data-jump-sub="${esc(stg.targetSubTab)}">
                    <span class="badge ${sig.badgeClass}">${esc(sig.label)}</span>
                    <span class="badge ${entry.badgeClass}" style="margin-left:2px;" title="${esc(entry.statusTitle)}">${esc(entry.compactLabel)}</span>
                    <div class="text-muted tnum" style="font-size:0.69rem;margin-top:3px;line-height:1.3;">${esc(stg.actionHint)}</div>
                  </div>
                </td>
                <td>
                  <div class="btn-row" style="flex-wrap:nowrap;gap:4px;">
                    <button class="btn btn-sm" title="一鍵智慧配置" data-action="smart-alloc" data-stock-id="${esc(s.id)}">✨</button>
                    <button class="btn btn-sm" title="蛛網工作台" data-jump-stock="${esc(s.id)}" data-jump-sub="spiderweb">🕸️</button>
                    <button class="btn btn-sm" title="編輯持股" data-action="open-stock-modal" data-stock-id="${esc(s.id)}">✏️</button>
                  </div>
                </td>
              </tr>`;
            }).join(''))}`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>`;

    const mobileCards = `<div class="mobile-only m-list">
      <div class="m-cards-toolbar">
        <span>📱 資產分類（5 大項・${state.stocks.length} 檔）</span>
        <div class="btn-row" style="gap:5px;">
          ${visibleStocks.length > 0 ? `<button type="button" class="btn btn-sm" data-toggle-all-stock-cards="${allVisibleCardsExpanded ? 'collapse' : 'expand'}">${allVisibleCardsExpanded ? '▴ 收合明細' : '▾ 展開明細'}</button>` : ''}
          <button type="button" class="btn btn-sm" data-toggle-all-asset-groups="${allGroupsExpanded ? 'collapse' : 'expand'}">${allGroupsExpanded ? '▴ 收合分類' : '▾ 展開分類'}</button>
        </div>
      </div>
      ${assetGroups.map(grp => {
        const isGrpOpen = expGroups.has(grp.id);
        const { defCnt, reCnt } = getGroupAlerts(grp);
        const pnlCls = grp.totalCost > 0 ? (grp.totalPnl >= 0 ? 'text-up' : 'text-down') : 'text-muted';
        const cardsHtml = !isGrpOpen ? '' : `<div class="asset-group-body">
          ${grp.stocks.length === 0 ? `<div class="asset-group-empty">此分類目前無持股${grp.id === 'cashBond' && extraCash > 0 ? `（另計入再平衡額外現金 ${fmtNT(extraCash)}）` : ''}</div>` : grp.stocks.map(s => {
        const u = E.calcUnrealized(s);
        const hAdj = E.calcAdjustedHigh(s);
        const dd = E.getDrawdownPct(s);
        const sig = E.getStockSignal(s, state.stockLedger);
        const stg = E.getStockStage(s, state.stockLedger);
        const dc = E.calcDailyChange(s);
        const pd = E.calcPremiumDiscount(s);
        const ma = E.calcMaPosition(s);
        const entry = E.calcSpiderwebEntrySignal(s, state.stockLedger);
        const em = entry.metrics;
        const matchedEtf = (state.dividendConfig?.etfs || []).find(e => e.code === s.code) || null;
        const trf = E.calcTotalReturnAndFill(s, state.stockLedger, matchedEtf);
        const tr = trf.totalReturn;
        const fl = trf.fill;
        const bucketDefs = E.ASSET_BUCKET_DEFS || [];
        const bucketId = E.classifyAssetBucket(s);
        const bucketDef = bucketDefs.find(b => b.id === bucketId) || { id: bucketId, label: bucketId };
        const entryBoxCls = entry.status === 'ready' ? 'status-ok' : ((entry.status === 'near_buy' || entry.status === 'near_sell') ? 'status-near' : (entry.status === 'pause_defense' ? 'status-pause' : 'status-warn'));
        const isExpanded = expSet.has(s.id);
        const priceCls = dc.cssClass;
        const chgArrow = dc.direction === 'up' ? '▲' : (dc.direction === 'down' ? '▼' : '—');
        const chgSign = dc.change > 0 ? '+' : '';
        const chgShort = s.prevClose > 0 ? `${chgArrow}${chgSign}${dc.changePct.toFixed(2)}%` : '';
        const fillBarPct = fl.progressPct !== null ? Math.max(fl.status === 'underwater' ? 6 : 0, Math.min(100, Math.round(fl.progressPct))) : 0;
        return `<div class="m-card collapsible ${isExpanded ? 'expanded' : ''}">
          <button type="button" class="m-card-toggle" data-toggle-stock-card="${esc(s.id)}" aria-expanded="${isExpanded ? 'true' : 'false'}">
            <div class="m-card-head" style="margin-bottom:0;align-items:center;">
              <div style="min-width:0;">
                <div class="m-card-title">
                  <span>${esc(s.code)} ${esc(s.name)}</span>
                  <span class="badge">${esc(bucketDef.label)}</span>
                  ${s.splitRatio !== 1 ? `<span class="badge badge-warn">÷${s.splitRatio}</span>` : ''}
                  ${pd ? `<span class="badge ${pd.badgeClass}">${esc(pd.label)}</span>` : ''}
                </div>
                ${isExpanded ? `<div class="m-card-sub tnum">${esc(s.market)} · ${s.shares.toLocaleString()}股 · 市值 ${fmtNT(u.marketValue)} · 分艙 ${s.corePct}/${s.defPct}/${s.gridPct}%</div>` : ''}
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <span class="badge ${sig.badgeClass}">${esc(sig.label)}</span>
                <span class="m-card-chevron" aria-hidden="true">▾</span>
              </div>
            </div>

            ${!isExpanded ? `
              <div class="m-compact-row">
                <div class="m-compact-price tnum">
                  <span class="m-compact-val ${priceCls}">${E.fmtPrice(s.price, s.type)}</span>
                  ${chgShort ? `<span class="m-compact-chg ${priceCls || 'text-muted'}">${chgShort}</span>` : ''}
                </div>
                <div class="m-compact-meta tnum">
                  <span class="${u.pnl >= 0 ? 'text-up' : 'text-down'}" style="font-weight:800;">${u.roiPct >= 0 ? '+' : ''}${u.roiPct.toFixed(1)}%</span>
                  <span class="text-muted">回檔 ${dd >= 0 ? '+' : ''}${dd.toFixed(1)}%</span>
                  <span class="ma-inline-row" style="margin-top:0;">
                    ${ma.lines.map(l => l.available
                      ? `<span class="ma-mini ${l.above ? 'above' : 'below'}">${esc(l.shortLabel)}${l.arrow}</span>`
                      : `<span class="ma-mini">${esc(l.shortLabel)}—</span>`
                    ).join('')}
                  </span>
                </div>
              </div>
              <div class="tr-compact-strip tnum">
                <span>${tr.hasHoldingBasis ? `含息 <strong class="${tr.totalReturnAmt >= 0 ? 'text-up' : 'text-down'}">${tr.totalReturnPct >= 0 ? '+' : ''}${tr.totalReturnPct.toFixed(1)}%</strong>${tr.divCash > 0 ? ` <span class="text-muted">(${esc(tr.divSourceLabel)})</span>` : ''}` : '<span class="text-muted">含息待輸入均價</span>'}</span>
                ${fl.status !== 'none' ? `<span class="badge ${fl.badgeClass}">${esc(fl.shortLabel)}</span>` : '<span class="text-muted">無除息</span>'}
              </div>
              <div class="grid-entry-strip tnum">
                <span class="badge ${entry.badgeClass}">${esc(entry.compactLabel)}</span>
                <span class="text-muted">${entry.canOperate && entry.nextBuy && entry.nextSell ? `買 ${E.fmtPrice(entry.nextBuy, s.type)} · 賣 ${E.fmtPrice(entry.nextSell, s.type)} · ${em.avgStepPct.toFixed(1)}%/格` : `第1防禦 ${E.fmtPrice(em.def1Price, s.type)}`}</span>
              </div>
            ` : ''}
          </button>

          ${isExpanded ? `
            <div class="m-card-detail">
              <div class="m-kv-grid cols-4">
                <div>
                  <div class="m-kv-lbl">即時現價</div>
                  <div class="m-kv-val ${priceCls}">${E.fmtPrice(s.price, s.type)}</div>
                  ${chgShort ? `<div class="tnum ${priceCls || 'text-muted'}" style="font-size:0.68rem;font-weight:700;">${chgShort}</div>` : ''}
                </div>
                <div><div class="m-kv-lbl">均價</div><div class="m-kv-val">${E.fmtPrice(s.avgCost, s.type)}</div></div>
                <div>
                  <div class="m-kv-lbl">還原 H'</div>
                  <div class="m-kv-val">${E.fmtPrice(hAdj, s.type)}</div>
                  <div class="text-muted tnum" style="font-size:0.66rem;">高 ${E.fmtPrice(s.refHigh, s.type)}</div>
                </div>
                <div><div class="m-kv-lbl">回檔%</div><div class="m-kv-val ${dd < 0 ? 'text-down' : 'text-up'}">${dd >= 0 ? '+' : ''}${dd.toFixed(1)}%</div></div>
              </div>

              <div class="tr-fill-box" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;">
                <label style="font-size:0.76rem;font-weight:700;color:var(--text-2);white-space:nowrap;">⚖️ 再平衡資產類型</label>
                <select class="editable" style="min-height:32px;padding:3px 8px;font-size:0.8rem;max-width:170px;" data-stock-bucket="${esc(s.id)}">
                  ${bucketDefs.map(b => `<option value="${esc(b.id)}" ${b.id === bucketId ? 'selected' : ''}>${esc(b.label)}</option>`).join('')}
                </select>
              </div>

              <div class="tr-fill-box">
                <div class="tr-fill-head">
                  <strong style="font-size:0.78rem;">🔄 實質含息總報酬 & 填息進度</strong>
                  <span class="badge ${fl.badgeClass}">${esc(fl.shortLabel)}</span>
                </div>
                ${tr.hasHoldingBasis ? `
                  <div class="tr-fill-metrics tnum">
                    <span>價差 <strong class="${tr.pricePnl >= 0 ? 'text-up' : 'text-down'}">${tr.priceRoiPct >= 0 ? '+' : ''}${tr.priceRoiPct.toFixed(1)}%</strong> ＋ 息 <strong class="text-ok">+${tr.divYieldOnCostPct.toFixed(1)}%</strong></span>
                    <span class="${tr.totalReturnAmt >= 0 ? 'text-up' : 'text-down'}" style="font-weight:800;">含息 ${tr.totalReturnPct >= 0 ? '+' : ''}${tr.totalReturnPct.toFixed(1)}% (${fmtSign(tr.totalReturnAmt)})</span>
                  </div>
                  <div class="tr-fill-note tnum" style="margin-bottom:${fl.progressPct !== null ? '6px' : '2px'};">
                    ${esc(tr.divSourceLabel)} ${fmtNT(tr.divCash)}${tr.trailingDivPerShare > 0 ? ` · 近1年每股 $${tr.trailingDivPerShare.toFixed(2)}（殖利率 ${tr.estAnnualYieldPct.toFixed(1)}%）` : ''}
                  </div>
                ` : `<div class="tr-fill-note">請設定均價以計算實質含息總報酬</div>`}
                ${fl.progressPct !== null ? `
                  <div class="tr-fill-bar-wrap">
                    <div class="tr-fill-bar"><div class="tr-fill-bar-fill ${esc(fl.status)}" style="width:${fillBarPct}%;"></div></div>
                    <div class="tr-fill-note tnum">${esc(fl.detailText)}</div>
                  </div>
                ` : `<div class="tr-fill-note tnum">${esc(fl.detailText)}</div>`}
              </div>

              <div class="ma-box">
                <div class="ma-head">
                  <span>📐 均線位階（月／季／年線）</span>
                  <span class="badge ${ma.badgeClass}">${esc(ma.stance)}</span>
                </div>
                <div class="ma-grid">
                  ${ma.lines.map(l => l.available ? `
                    <div class="ma-chip ${l.above ? 'above' : 'below'}">
                      <div class="ma-chip-lbl">${esc(l.shortLabel)}線 ${l.above ? '站上' : '跌破'}</div>
                      <div class="ma-chip-val tnum ${l.cssClass}">${l.arrow} ${esc(l.formatted)}</div>
                      <div class="ma-chip-bias tnum ${l.cssClass}">${l.biasPct >= 0 ? '+' : ''}${l.biasPct.toFixed(1)}%</div>
                    </div>
                  ` : `
                    <div class="ma-chip">
                      <div class="ma-chip-lbl">${esc(l.shortLabel)}線</div>
                      <div class="ma-chip-val tnum text-muted">—</div>
                      <div class="ma-chip-bias text-muted">未滿期</div>
                    </div>
                  `).join('')}
                </div>
              </div>

              <div class="stage-box phase-${stg.phase}" data-jump-stock="${esc(s.id)}" data-jump-sub="${esc(stg.targetSubTab)}" title="點擊進入該標的戰術工作台">
                <div class="stage-pills">
                  <span class="stage-pill ${stg.phase === 'grid' ? 'active grid' : ''}">🕸️ 蛛網</span>
                  <span class="stage-pill ${stg.phase === 'defense' ? 'active defense' : ''}">🛡️ 減碼</span>
                  <span class="stage-pill ${stg.phase === 'reentry' ? 'active reentry' : ''}">🔄 接回</span>
                </div>
                <div class="stage-title">${esc(stg.stageTitle)}</div>
                <div class="stage-hint tnum">${esc(stg.actionHint)}</div>
              </div>

              <div class="grid-entry-box ${entryBoxCls}" data-jump-stock="${esc(s.id)}" data-jump-sub="spiderweb" title="點擊進入蛛網工作台調整參數">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                  <strong style="font-size:0.78rem;">🕸️ 蛛網介入時機</strong>
                  <span class="badge ${entry.badgeClass}">${esc(entry.compactLabel)}</span>
                </div>
                <div class="grid-check-row">
                  ${entry.checks.map(c => `<span class="grid-check-chip ${c.ok ? 'ok' : 'warn'}" title="${esc(c.note)}">${c.ok ? '✓' : '⚠'} ${esc(c.label)}</span>`).join('')}
                </div>
                <div style="font-size:0.74rem;color:var(--text-2);line-height:1.4;" class="tnum">${esc(entry.detailHint)}</div>
                <div style="font-size:0.7rem;color:var(--text-3);margin-top:4px;" class="tnum">
                  設定：${em.spacingMode === 'geometric' ? '等比' : '等差'} ${em.avgStepPct.toFixed(1)}%/格 · 單格 ${em.sharesPerGrid}股（建議 ${em.suggestedSharesPerGrid}股）${em.profitMode === 'keep_shares' ? ` · 留股(賣${em.sellSharesPerGrid}股)` : ''}
                </div>
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;font-size:0.76rem;margin-bottom:10px;padding:0 2px;">
                <span class="text-muted tnum">配息 ${s.div}${pd && pd.nav ? ` · 淨值 ${pd.nav.toFixed(2)}` : ''}</span>
                <span class="tnum ${u.pnl >= 0 ? 'text-up' : 'text-down'}" style="font-weight:800;">價差 ${fmtSign(u.pnl)} (${u.roiPct >= 0 ? '+' : ''}${u.roiPct.toFixed(1)}%)</span>
              </div>
              <div class="m-actions">
                <button class="btn btn-sm" data-jump-stock="${esc(s.id)}" data-jump-sub="defense">🛡️ 防禦</button>
                <button class="btn btn-sm" data-jump-stock="${esc(s.id)}" data-jump-sub="spiderweb">🕸️ 蛛網</button>
                <button class="btn btn-sm btn-soft" data-action="smart-alloc" data-stock-id="${esc(s.id)}">✨ 智慧</button>
                <button class="btn btn-sm" data-action="open-stock-modal" data-stock-id="${esc(s.id)}">✏️ 設定</button>
              </div>
            </div>
          ` : ''}
        </div>`;
      }).join('')}
        </div>`;
        return `<div class="asset-group-block" data-asset-group-block="${esc(grp.id)}">
          <button type="button" class="asset-group-head tnum ${isGrpOpen ? 'expanded' : ''} ${grp.count === 0 ? 'empty' : ''}" style="border-left-color:${grp.color};" data-asset-group="${esc(grp.id)}" data-toggle-asset-group="${esc(grp.id)}" aria-expanded="${isGrpOpen ? 'true' : 'false'}">
            <span class="asset-group-title">
              <span class="asset-group-dot" style="background:${grp.color};"></span>
              <span>${esc(grp.label)}</span>
              <span class="badge">${grp.count} 檔</span>
              ${defCnt > 0 ? `<span class="badge badge-danger">🔴${defCnt}</span>` : ''}
              ${reCnt > 0 ? `<span class="badge badge-brand">🔵${reCnt}</span>` : ''}
            </span>
            <span class="asset-group-right">
              <span class="asset-group-meta">
                <span>${grp.count > 0 ? `${fmtWan(grp.totalVal)} (${grp.weightPct.toFixed(1)}%)` : (grp.id === 'cashBond' && extraCash > 0 ? `現金 ${fmtWan(extraCash)}` : '0 檔')}</span>
                ${grp.totalCost > 0 ? `<span class="${pnlCls}">${grp.roiPct >= 0 ? '+' : ''}${grp.roiPct.toFixed(1)}%</span>` : ''}
              </span>
              <span class="asset-group-chevron" aria-hidden="true">▾</span>
            </span>
          </button>
          ${cardsHtml}
        </div>`;
      }).join('')}
    </div>`;

    return kpis + desktopTable + mobileCards;
  }

  // =========================================================================
  // SUB-TAB 2: SWING DEFENSE
  // =========================================================================
  function renderDefense(state, stock) {
    const E = window.Engines;
    const hAdj = E.calcAdjustedHigh(stock);
    const dd = E.getDrawdownPct(stock);
    const u = E.calcUnrealized(stock);
    const tiers = E.getTierShares(stock);
    const tranches = E.getDefenseTranches(stock);
    const reentry = E.getReentryPaths(stock);
    const sig = E.getStockSignal(stock, state.stockLedger);
    const tick = E.getTwTickSize(stock.price, stock.type);

    return `
      ${renderStockSelector(state, stock)}
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">${esc(stock.code)} ${esc(stock.name)} <span class="badge ${sig.badgeClass}">${esc(sig.label)}</span></h2>
            <div class="card-sub tnum">H' = ${stock.refHigh} ÷ ${stock.splitRatio} − ${stock.div} = <strong>${E.fmtPrice(hAdj, stock.type)}</strong>（跳動檔位 ${tick}｜回檔 ${dd.toFixed(2)}%）</div>
          </div>
          <div class="subtabs" style="box-shadow:none;">
            <button class="subtab-btn ${stock.defenseModel === 'standard' ? 'active' : ''}" data-action="set-def-model" data-stock-id="${esc(stock.id)}" data-model="standard">標準 (-4/-7/-10%)</button>
            <button class="subtab-btn ${stock.defenseModel === 'highvol' ? 'active' : ''}" data-action="set-def-model" data-stock-id="${esc(stock.id)}" data-model="highvol">高波動 (-6/-10/-15%)</button>
          </div>
        </div>

        <div class="m-kv-grid cols-4" style="margin-bottom:12px;">
          <div><div class="m-kv-lbl">現價 / 20MA</div><div class="m-kv-val ${stock.price >= stock.ma20 ? 'text-up' : 'text-down'}">${E.fmtPrice(stock.price, stock.type)} / ${E.fmtPrice(stock.ma20, stock.type)}</div></div>
          <div><div class="m-kv-lbl">平均成本</div><div class="m-kv-val">${E.fmtPrice(stock.avgCost, stock.type)}</div></div>
          <div><div class="m-kv-lbl">持有市值</div><div class="m-kv-val">${fmtNT(u.marketValue)}</div></div>
          <div><div class="m-kv-lbl">未實現損益</div><div class="m-kv-val ${u.pnl >= 0 ? 'text-up' : 'text-down'}">${fmtSign(u.pnl)} (${u.roiPct >= 0 ? '+' : ''}${u.roiPct.toFixed(1)}%)</div></div>
        </div>

        <div class="grid-3">
          <div class="kpi-card">
            <div class="kpi-lbl">核心長抱艙 (${stock.corePct}%)</div>
            <div class="kpi-val tnum" style="color:var(--tier-core)">${tiers.core.toLocaleString()} 股</div>
            <div class="kpi-sub">${fmtNT(tiers.core * stock.price)}｜不動如山參與長線複利</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">波段防禦艙 (${stock.defPct}%)</div>
            <div class="kpi-val tnum" style="color:var(--tier-def)">${tiers.def.toLocaleString()} 股</div>
            <div class="kpi-sub">${fmtNT(tiers.def * stock.price)}｜分三批紀律減碼轉現金</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">蛛網套利艙 (${stock.gridPct}%)</div>
            <div class="kpi-val tnum" style="color:var(--tier-grid)">${tiers.grid.toLocaleString()} 股</div>
            <div class="kpi-sub">${fmtNT(tiers.grid * stock.price)}｜區間震盪低買高賣</div>
          </div>
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <h2 class="card-title">🛡️ 三批防禦減碼觸發價</h2>
            <span class="badge">${stock.defenseModel === 'highvol' ? '高波動模型' : '標準模型'}</span>
          </div>
          <div class="m-list">
            ${tranches.map(t => `
              <div class="callout ${t.triggered ? 'danger' : ''}" style="margin-bottom:0;">
                <div>
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">
                    <span class="badge ${t.triggered ? 'badge-danger' : 'badge-ok'}">${t.triggered ? '🔴 已觸發' : '⏳ 待命'}</span>
                    <strong>第 ${t.batch} 批（回檔 ${t.dropPct}%）</strong>
                  </div>
                  <div class="tnum" style="font-size:0.8rem;color:var(--text-2);">
                    減碼 ${t.shares.toLocaleString()} 股 · 回收 ${fmtNT(t.proceeds)} · 預估損益 <span class="${t.pnl >= 0 ? 'text-up' : 'text-down'}">${fmtSign(t.pnl)}</span>
                  </div>
                </div>
                <div style="text-align:right;">
                  <div class="text-muted" style="font-size:0.7rem;">觸發價</div>
                  <div class="tnum" style="font-size:1.15rem;font-weight:800;">${E.fmtPrice(t.triggerPrice, stock.type)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <h2 class="card-title">🚪 三路徑接回紀律（防賣飛逃生門）</h2>
          </div>
          <div class="m-list">
            <div class="callout brand" style="margin-bottom:0;">
              <div style="width:100%;">
                <div style="font-weight:800;margin-bottom:6px;">路徑 A｜左側深跌三批接回</div>
                <div class="m-kv-grid cols-3" style="margin-bottom:0;">
                  ${reentry.pathA.map(p => `
                    <div>
                      <div class="m-kv-lbl">第${p.step}批 (${p.dropPct}%)</div>
                      <div class="m-kv-val text-down">${E.fmtPrice(p.price, stock.type)}</div>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
            <div class="callout ok" style="margin-bottom:0;">
              <div>
                <div style="font-weight:800;">路徑 B｜右側站穩 20MA 確認轉強</div>
                <div style="font-size:0.78rem;color:var(--text-2);">收盤連續站上 20MA + 1% 時分批回補防禦艙</div>
              </div>
              <div class="tnum" style="font-size:1.15rem;font-weight:800;">${E.fmtPrice(reentry.pathB, stock.type)}</div>
            </div>
            <div class="callout warn" style="margin-bottom:0;">
              <div>
                <div style="font-weight:800;">路徑 C｜防賣飛逃生門 (H' × 98.5%)</div>
                <div style="font-size:0.78rem;color:var(--text-2);">假回檔 V 轉逼近前高時果斷買回，絕不踏空主升段</div>
              </div>
              <div class="tnum" style="font-size:1.15rem;font-weight:800;">${E.fmtPrice(reentry.pathC, stock.type)}</div>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  // =========================================================================
  // SUB-TAB 3: SPIDERWEB STRATEGY WORKBENCH
  // =========================================================================
  function renderSpiderweb(state, stock) {
    const E = window.Engines;
    const entry = E.calcSpiderwebEntrySignal(stock, state.stockLedger);
    const m = entry.metrics;
    const g = stock.grid;
    const tiers = E.getTierShares(stock);
    const entryBoxCls = entry.status === 'ready' ? 'status-ok' : ((entry.status === 'near_buy' || entry.status === 'near_sell') ? 'status-near' : (entry.status === 'pause_defense' ? 'status-pause' : 'status-warn'));

    return `
      ${renderStockSelector(state, stock)}

      <!-- Spiderweb Entry Timing 4-Filter Diagnosis Card -->
      <section class="card" style="padding:12px 14px;">
        <div class="grid-entry-box ${entryBoxCls}" style="margin-bottom:0;cursor:default;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:0.88rem;">${esc(entry.statusTitle)}</strong>
              <div class="text-muted tnum" style="font-size:0.74rem;margin-top:2px;">蛛網艙 (${stock.gridPct}%) 共 ${tiers.grid.toLocaleString()} 股｜建議單格 <strong>${m.suggestedSharesPerGrid.toLocaleString()} 股</strong>（${m.suggestedSharesPerGrid >= 1000 && m.suggestedSharesPerGrid % 1000 === 0 ? `${m.suggestedSharesPerGrid / 1000}張` : '零股'}）</div>
            </div>
            <div class="btn-row">
              <span class="badge ${entry.badgeClass}">${esc(entry.compactLabel)}</span>
              <button type="button" class="btn btn-sm btn-primary" data-action="smart-alloc" data-stock-id="${esc(stock.id)}">✨ 套用智慧建議</button>
            </div>
          </div>
          <div class="grid-check-row" style="margin:8px 0 6px;">
            ${entry.checks.map(c => `<span class="grid-check-chip ${c.ok ? 'ok' : 'warn'}">${c.ok ? '✓' : '⚠'} ${esc(c.label)}：${esc(c.note)}</span>`).join('')}
          </div>
          <div style="font-size:0.77rem;color:var(--text-2);" class="tnum">${esc(entry.detailHint)}</div>
        </div>
      </section>

      ${m.hitMinFee ? `
        <div class="callout danger">
          <div><strong>⚠️ 低消摩擦警示：</strong>單格委託金額 ${fmtNT(m.orderAmt)} 低於 ${m.minFee} 元低消門檻（建議 ≥ ${fmtNT(m.suggestedMinAmt)}），手續費將侵蝕價差！</div>
          <button class="btn btn-sm btn-danger" data-action="fix-min-fee" data-stock-id="${esc(stock.id)}">改為 1 元低消</button>
        </div>
      ` : ''}

      ${m.rangeConflict ? `
        <div class="callout warn">
          <div><strong>⚠️ 區間衝突警示：</strong>蛛網下界 (${E.fmtPrice(m.lower, stock.type)}) 低於第一防禦減碼線 (${E.fmtPrice(m.def1Price, stock.type)})，恐出現「邊減碼邊接刀」衝突！</div>
          <button class="btn btn-sm btn-primary" data-action="fix-grid-conflict" data-stock-id="${esc(stock.id)}">一鍵對齊防禦線</button>
        </div>
      ` : ''}

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <h2 class="card-title">🕸️ 蛛網參數與摩擦精算</h2>
            <span class="badge">${m.spacingMode === 'geometric' ? '等比(%)' : '等差(元)'} · ${m.isOddLot ? '盤中零股' : '整股交易'}</span>
          </div>
          <div class="field-grid">
            <div class="field">
              <label>區間上界 (Upper)</label>
              <input type="number" step="0.05" class="editable" value="${g.upper}" data-grid-input="${esc(stock.id)}" data-field="upper" />
            </div>
            <div class="field">
              <label>區間下界 (Lower)</label>
              <input type="number" step="0.05" class="editable" value="${g.lower}" data-grid-input="${esc(stock.id)}" data-field="lower" />
            </div>
            <div class="field">
              <label>切分格數 (2~30)</label>
              <input type="number" min="2" max="30" step="1" class="editable" value="${g.count}" data-grid-input="${esc(stock.id)}" data-field="count" />
            </div>
            <div class="field">
              <label>單格股數（建議 ${m.suggestedSharesPerGrid}股）</label>
              <input type="number" min="1" step="50" class="editable" value="${g.sharesPerGrid}" data-grid-input="${esc(stock.id)}" data-field="sharesPerGrid" />
            </div>
            <div class="field">
              <label>網格間距模式</label>
              <select class="editable" data-grid-input="${esc(stock.id)}" data-field="spacingMode">
                <option value="arithmetic" ${m.spacingMode === 'arithmetic' ? 'selected' : ''}>等差網格（固定元數）</option>
                <option value="geometric" ${m.spacingMode === 'geometric' ? 'selected' : ''}>等比網格（固定百分比 %）</option>
              </select>
            </div>
            <div class="field">
              <label>獲利處理模式</label>
              <select class="editable" data-grid-input="${esc(stock.id)}" data-field="profitMode">
                <option value="cash" ${m.profitMode === 'cash' ? 'selected' : ''}>留錢（買賣同股數落袋）</option>
                <option value="keep_shares" ${m.profitMode === 'keep_shares' ? 'selected' : ''}>留股不留錢（利潤轉核心股）</option>
              </select>
            </div>
            <div class="field">
              <label>手續費折數 (如 0.28)</label>
              <input type="number" min="0.05" max="1" step="0.02" class="editable" value="${g.discount}" data-grid-input="${esc(stock.id)}" data-field="discount" />
            </div>
            <div class="field">
              <label>單筆低消門檻</label>
              <select class="editable" data-grid-input="${esc(stock.id)}" data-field="minFee">
                <option value="1" ${m.minFee === 1 ? 'selected' : ''}>1 元低消 (零股/專案)</option>
                <option value="20" ${m.minFee === 20 ? 'selected' : ''}>20 元低消 (一般整股)</option>
              </select>
            </div>
          </div>

          <div class="m-kv-grid" style="margin-top:14px;">
            <div><div class="m-kv-lbl">有效格數 / 均距</div><div class="m-kv-val">${m.effectiveGrids} 格 / ${m.avgStep.toFixed(2)} (${m.avgStepPct.toFixed(2)}%)</div></div>
            <div><div class="m-kv-lbl">單格委託金額</div><div class="m-kv-val">${fmtNT(m.orderAmt)}</div></div>
            <div><div class="m-kv-lbl">單趟摩擦成本</div><div class="m-kv-val text-warn">NT$${m.totalFriction} (買${m.buyFee}+賣${m.sellFee}+稅${m.sellTax})</div></div>
            <div><div class="m-kv-lbl">單格預估淨利</div><div class="m-kv-val ${m.netProfit > 0 ? 'text-up' : 'text-danger'}">${fmtNT(m.netProfit)} (${m.netProfitPct.toFixed(2)}%)</div></div>
            ${m.profitMode === 'keep_shares' ? `
              <div style="grid-column:1/-1;background:var(--brand-soft);border-radius:8px;padding:7px 9px;">
                <div class="m-kv-lbl" style="color:var(--brand-text);">🌱 留股不留錢模式試算（防大牛市賣飛）</div>
                <div class="m-kv-val tnum" style="font-size:0.84rem;">
                  買入 ${m.sharesPerGrid.toLocaleString()} 股 → 賣出 ${m.sellSharesPerGrid.toLocaleString()} 股｜每趟留存 <strong class="text-ok">${m.retainedSharesPerRound > 0 ? `${m.retainedSharesPerRound} 股（約 ${fmtNT(m.retainedShareValue)}）` : `約 ${m.exactRetainedShares} 股（每 ${m.exactRetainedShares > 0 ? Math.ceil(1 / m.exactRetainedShares) : '—'} 趟多賺 1 免費股）`}</strong> 滾入核心長抱艙
                </div>
              </div>
            ` : ''}
            <div style="grid-column:1/-1;"><div class="m-kv-lbl">估計買方預備現金需求</div><div class="m-kv-val">${fmtNT(m.requiredBuyCash)}</div></div>
          </div>

          <div class="btn-row" style="margin-top:10px;">
            <button class="btn btn-primary" style="flex:1;" data-subtab-group="stocks" data-subtab="brokers">🏦 查看五大券商設定轉譯 →</button>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <h2 class="card-title">📐 官方檔位掛單價梯 (${m.lines.length} 條線)</h2>
            <span class="badge badge-brand">現價 ${E.fmtPrice(stock.price, stock.type)}</span>
          </div>
          <div class="ladder-list">
            ${m.lines.map((lp, idx) => {
              const dist = ((lp - stock.price) / stock.price) * 100;
              const isSpot = Math.abs(lp - stock.price) <= E.getTwTickSize(stock.price, stock.type);
              const isSell = !isSpot && lp > stock.price;
              const cls = isSpot ? 'spot' : (isSell ? 'sell' : 'buy');
              const tag = isSpot ? '現價基準' : (isSell ? '掛賣止盈' : '掛買低吸');
              const qty = (isSell && m.profitMode === 'keep_shares') ? m.sellSharesPerGrid : m.sharesPerGrid;
              return `<div class="ladder-row ${cls}">
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="badge">#${m.lines.length - idx}</span>
                  <strong>${tag}</strong>
                </div>
                <div class="tnum" style="font-weight:800;font-size:0.95rem;">${E.fmtPrice(lp, stock.type)}</div>
                <div class="tnum text-muted" style="font-size:0.78rem;">${qty}股 (${dist >= 0 ? '+' : ''}${dist.toFixed(1)}%)</div>
              </div>`;
            }).join('')}
          </div>
        </section>
      </div>
    `;
  }

  // =========================================================================
  // SUB-TAB 4: FIVE BROKERS TRANSLATOR + SIX-SCENARIO STRESS TEST
  // =========================================================================
  function renderBrokersAndStress(state, stock, portSum) {
    const E = window.Engines;
    const brokers = E.buildBrokerTexts(stock);
    const scenarios = E.getStressScenariosData(portSum);
    const isCompact = window.innerWidth < 900 || state.ui.forceMobile;

    return `
      ${renderStockSelector(state, stock)}

      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">🏦 五大券商智慧單參數轉譯表</h2>
            <div class="card-sub">針對 ${esc(stock.code)} ${esc(stock.name)} 的蛛網參數自動生成，點擊即可複製貼上備忘</div>
          </div>
        </div>
        <div class="grid-2">
          ${brokers.map((b, idx) => `
            <div class="m-card" style="box-shadow:none;background:var(--surface-2);">
              <div class="m-card-head" style="margin-bottom:6px;">
                <div>
                  <div class="m-card-title">${esc(b.name)} <span class="badge badge-brand">${esc(b.app)}</span></div>
                  <div class="m-card-sub">${esc(b.minFeeNote)}</div>
                </div>
                <button class="btn btn-sm btn-primary" data-action="copy-broker" data-broker-idx="${idx}">📋 複製</button>
              </div>
              <textarea readonly rows="5" style="font-size:0.78rem;line-height:1.45;background:var(--surface);" id="broker-txt-${idx}">${esc(b.text)}</textarea>
              <div style="font-size:0.74rem;color:var(--warn);margin-top:6px;">⚠️ 實戰避坑：${esc(b.pitfall)}</div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">📉 六大情境壓力測試（單純死抱 vs 三層蛛網策略）</h2>
            <div class="card-sub tnum">以目前台股總淨值 ${fmtNT(portSum.totalEquity)} 與實際三層權重即時推算</div>
          </div>
        </div>
        ${window.Charts.renderStressBarSvg(scenarios, isCompact)}
        <div class="grid-3" style="margin-top:14px;">
          ${scenarios.map(sc => `
            <div class="m-card" style="box-shadow:none;background:var(--surface-2);">
              <div class="m-card-head" style="margin-bottom:6px;">
                <strong style="font-size:0.9rem;">${esc(sc.name)}</strong>
                <span class="badge ${sc.excess >= 0 ? 'badge-up' : 'badge-down'}">超額 ${sc.excess >= 0 ? '+' : ''}${(sc.excess * 100).toFixed(1)}%</span>
              </div>
              <div style="font-size:0.76rem;color:var(--text-2);margin-bottom:8px;">${esc(sc.desc)}</div>
              <div class="m-kv-grid" style="margin-bottom:0;background:var(--surface);">
                <div>
                  <div class="m-kv-lbl">單純死抱</div>
                  <div class="m-kv-val ${sc.bhRet >= 0 ? 'text-up' : 'text-down'}">${sc.bhRet >= 0 ? '+' : ''}${(sc.bhRet * 100).toFixed(1)}%</div>
                  <div style="font-size:0.72rem;color:var(--text-3);">${fmtNT(sc.bhNav)}</div>
                </div>
                <div>
                  <div class="m-kv-lbl">三層蛛網策略</div>
                  <div class="m-kv-val ${sc.stratRet >= 0 ? 'text-up' : 'text-down'}">${sc.stratRet >= 0 ? '+' : ''}${(sc.stratRet * 100).toFixed(1)}%</div>
                  <div style="font-size:0.72rem;color:var(--text-3);">${fmtNT(sc.stratNav)}</div>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  // =========================================================================
  // SUB-TAB 4: THRESHOLD REBALANCING + ETF PREMIUM/DISCOUNT SAFETY FILTER
  // =========================================================================
  function renderRebalance(state, computed) {
    const plan = computed.rebalancePlan;
    if (!plan) return '';

    return `
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">⚖️ 門檻再平衡設定 ＋ ETF 折溢價安全濾網</h2>
            <div class="card-sub">設定五大資產目標權重（含市值槓桿與持有現金），偏離超過 ±${plan.thresholdPct}% 時自動提醒「賣高補低」，買進前先過折溢價濾網防追高</div>
          </div>
          <span class="badge ${plan.needsRebalance ? 'badge-warn' : 'badge-ok'}">${plan.needsRebalance ? `⚡ 有 ${plan.actions.length} 項偏離需調整` : '✅ 全數在安全門檻內'}</span>
        </div>

        <div class="field-grid" style="margin-bottom:10px;">
          ${plan.buckets.map(b => `
            <div class="field">
              <label>${esc(b.label)} 目標權重 (%)</label>
              <input type="number" min="0" max="100" step="5" class="editable" value="${b.rawTarget}" data-rebalance-target="${esc(b.id)}" />
            </div>
          `).join('')}
          <div class="field">
            <label>💵 債券現金・持有現金金額 (NT$)</label>
            <input type="number" min="0" step="10000" class="editable" value="${plan.extraCash}" data-strategy-input="rebalanceExtraCash" placeholder="填入額外現金併入配置" />
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:10px;">
          <div>
            <div style="font-size:0.74rem;color:var(--text-3);font-weight:700;margin-bottom:5px;">觸發再平衡偏離門檻（目前 ±${plan.thresholdPct}%）</div>
            <div class="btn-row">
              ${[3, 5, 8, 10].map(t => `<button type="button" class="btn btn-sm ${plan.thresholdPct === t ? 'btn-primary' : ''}" data-set-strategy="rebalanceThresholdPct" data-val="${t}">±${t}%</button>`).join('')}
            </div>
          </div>
          <div>
            <div style="font-size:0.74rem;color:var(--text-3);font-weight:700;margin-bottom:5px;">ETF 買進溢價警戒線（超過即提醒暫緩追價：+${plan.maxBuyPremiumPct.toFixed(1)}%）</div>
            <div class="btn-row">
              ${[0.5, 1.0, 1.5, 2.0].map(p => `<button type="button" class="btn btn-sm ${plan.maxBuyPremiumPct === p ? 'btn-primary' : ''}" data-set-strategy="maxBuyPremiumPct" data-val="${p}">+${p.toFixed(1)}%</button>`).join('')}
            </div>
          </div>
        </div>
        ${plan.targetSum !== 100 ? `<div class="callout warn" style="margin-bottom:0;"><span>⚠️ 目前五項目標權重加總為 <strong>${plan.targetSum}%</strong>（系統已自動等比例正規化為 100%，建議手動調成加總 100% 更直覺）。</span></div>` : ''}
      </section>

      ${plan.highPremiumEtfs.length ? `
        <div class="callout danger">
          <div>
            <strong>🚨 ETF 高溢價警戒（≥ +${plan.maxBuyPremiumPct.toFixed(1)}%）</strong>：
            ${plan.highPremiumEtfs.map(x => `<strong>${esc(x.code)} ${esc(x.name)}</strong> (${esc(x.pd.label)})`).join('、')}
            —— 建議暫緩買進或改買折價標的，若需減碼則可優先獲利了結！
          </div>
        </div>
      ` : ''}

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">📊 五大資產即時權重 vs. 目標權重</h2>
              <div class="card-sub tnum">總配置資產 ${fmtNT(plan.totalAssets)}（戰情現金池 ${fmtNT(plan.cashPool)}${plan.extraCash > 0 ? ` ＋ 持有現金 ${fmtNT(plan.extraCash)}` : ''}）</div>
            </div>
          </div>
          <div class="m-list">
            ${plan.buckets.map(b => `
              <div class="m-card" style="box-shadow:none;background:var(--surface-2);">
                <div class="m-card-head" style="margin-bottom:6px;">
                  <div>
                    <strong>${esc(b.label)}</strong>
                    <div class="text-muted tnum" style="font-size:0.73rem;">目前 ${fmtNT(b.currentVal)}（目標 ${fmtNT(b.targetVal)}）</div>
                  </div>
                  <span class="badge ${b.badgeClass}">${esc(b.actionLabel)}</span>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:0.75rem;margin-bottom:4px;" class="tnum">
                  <span>目前 <strong>${b.currentPct.toFixed(1)}%</strong></span>
                  <span>目標 ${b.targetPct.toFixed(1)}%（偏離 ${b.driftPct >= 0 ? '+' : ''}${b.driftPct.toFixed(1)}%）</span>
                </div>
                <div class="progress-track" style="margin-bottom:6px;">
                  <div class="progress-fill" style="width:${Math.min(100, b.currentPct).toFixed(1)}%;background:${b.color};"></div>
                </div>
                ${b.id === 'cashBond' ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;padding:6px 8px;border-radius:8px;background:var(--surface);border:1px solid var(--border);">
                    <label style="font-size:0.73rem;font-weight:700;color:var(--text-2);white-space:nowrap;">💵 併入持有現金 (NT$)</label>
                    <input type="number" min="0" step="10000" class="editable cell-input" style="max-width:140px;" value="${plan.extraCash}" data-strategy-input="rebalanceExtraCash" />
                  </div>
                  <div class="text-muted tnum" style="font-size:0.72rem;">
                    組成：${b.holdings.length ? `${b.holdings.map(h => `${esc(h.code)}${h.premDisc ? `(${esc(h.premDisc.label)})` : ''}`).join('、')} (${fmtNT(plan.bondHoldingsVal)}) ＋ ` : ''}戰情現金池 ${fmtNT(plan.cashPool)}${plan.extraCash > 0 ? ` ＋ 持有現金 ${fmtNT(plan.extraCash)}` : ''}
                  </div>
                ` : `
                  <div class="text-muted" style="font-size:0.72rem;">
                    包含：${b.holdings.length ? b.holdings.map(h => `${esc(h.code)}${h.premDisc ? `(${esc(h.premDisc.label)})` : ''}`).join('、') : '尚無對應持股（可於「持股卡片」指定此類型）'}
                  </div>
                `}
              </div>
            `).join('')}
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">🎯 建議執行清單（含折溢價濾網）</h2>
              <div class="card-sub">超配優先賣高溢價鎖利；低配優先買折價、避開高溢價追高</div>
            </div>
          </div>
          ${plan.actions.length ? `
            <div class="m-list">
              ${plan.actions.map(act => `
                <div class="callout ${act.blockedByPremium ? 'danger' : (act.action === 'TRIM' ? 'warn' : 'ok')}" style="margin-bottom:0;">
                  <div style="min-width:0;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                      <span class="badge ${act.action === 'TRIM' ? 'badge-warn' : (act.blockedByPremium ? 'badge-danger' : 'badge-ok')}">${act.action === 'TRIM' ? '🔻 建議減碼' : (act.blockedByPremium ? '⛔ 暫緩追價' : '🟢 建議補齊')}</span>
                      <strong>${esc(act.bucketLabel)} ${fmtNT(act.amount)}</strong>
                      ${act.pickCode ? `<span class="badge">${esc(act.pickCode)} ${esc(act.pickName)}${act.estShares > 0 ? ` 約 ${act.estShares.toLocaleString()} 股` : ''}</span>` : ''}
                    </div>
                    <div style="font-size:0.78rem;color:var(--text-2);">${esc(act.filterNote)}</div>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="callout ok" style="margin-bottom:0;">
              <span>✅ 所有資產類別都在 ±${plan.thresholdPct}% 安全門檻內，目前不需要手動再平衡，繼續紀律續抱與領息即可！</span>
            </div>
          `}
        </section>
      </div>
    `;
  }

  function render(state, computed, expandedIds) {
    const sub = state.ui.subTabs.stocks || 'holdings';
    const selected = state.stocks.find(s => s.id === state.ui.selectedStockId) || state.stocks[0];
    let body = '';
    if (sub === 'holdings') body = renderHoldings(state, computed.portSum, expandedIds);
    else if (sub === 'defense' && selected) body = renderDefense(state, selected);
    else if (sub === 'spiderweb' && selected) body = renderSpiderweb(state, selected);
    else if (sub === 'rebalance') body = renderRebalance(state, computed);
    else if (selected) body = renderBrokersAndStress(state, selected, computed.portSum);
    return renderSubTabs(sub) + body;
  }

  return { render };
})();
