/**
 * Tab 5: Unified Ledger (實戰帳本)
 * Consolidates BOTH ledgers cleanly with a 2-segment toggle:
 *  1. stocks — Stock War Room Combat Ledger & Cash Pool (with optional holding share sync)
 *  2. loans  — Monthly Actual Loan Payment Ledger (linked to Clash Engine budgets)
 */

window.ViewsLedger = (function () {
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
    return `<div class="subtabs-wrap">
      <div class="subtabs">
        <button class="subtab-btn ${active === 'stocks' ? 'active' : ''}" data-subtab-group="ledger" data-subtab="stocks">📊 台股交易與現金池</button>
        <button class="subtab-btn ${active === 'loans' ? 'active' : ''}" data-subtab-group="ledger" data-subtab="loans">🏦 貸款實繳帳本</button>
      </div>
      <div class="btn-row">
        ${active === 'stocks'
          ? `<button class="btn btn-sm btn-primary" data-action="open-stock-ledger-modal">✍️ 新增交易紀錄</button>`
          : `<button class="btn btn-sm btn-primary" data-action="add-loan-ledger-month">＋ 新增下個月</button>`
        }
      </div>
    </div>`;
  }

  function fmtWan(n) {
    const v = Number(n) || 0;
    const abs = Math.abs(v);
    if (abs >= 10000) return `${v < 0 ? '-' : ''}${(abs / 10000).toFixed(1)}萬`;
    return Math.round(v).toLocaleString();
  }

  function renderStockLedger(state, computed, extra = {}) {
    const led = computed.portSum.ledger;
    const allRows = [...(state.stockLedger || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const activeFilter = state.ui.stockLedgerFilter || 'all';
    const rows = activeFilter === 'all' ? allRows : allRows.filter(tx => tx.layer === activeFilter);
    const expSet = extra.expandedStockTxIds instanceof Set ? extra.expandedStockTxIds : new Set();
    const allExpanded = rows.length > 0 && rows.every(tx => expSet.has(tx.id));
    const isCfgCollapsed = state.ui.accordions.stockLedgerCfg !== false;

    const layers = ['防禦', '蛛網', '配息', '核心'];
    const countByLayer = l => allRows.filter(tx => tx.layer === l).length;

    return `
      <!-- LAYER 1: Compact 2x2 Cash Pool & Realized PnL Summary -->
      <section class="card">
        <div class="clash-kpi-2x2" style="margin-bottom:0;">
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">戰情現金池總額</div>
            <div class="cal-kpi-cell-val tnum">${fmtNT(led.totalCashPool)}</div>
            <div class="cal-kpi-cell-sub tnum">含初始備用金 ${fmtWan(state.cashReserve)}</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">防禦減碼回收現金</div>
            <div class="cal-kpi-cell-val tnum text-ok">${fmtNT(led.defenseCash)}</div>
            <div class="cal-kpi-cell-sub">波段減碼保留銀彈</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">蛛網已實現損益</div>
            <div class="cal-kpi-cell-val tnum ${led.gridPnl >= 0 ? 'text-up' : 'text-down'}">${fmtSign(led.gridPnl)}</div>
            <div class="cal-kpi-cell-sub tnum">累計配息 ${fmtNT(led.dividendCash)}</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">累計已實現總損益</div>
            <div class="cal-kpi-cell-val tnum ${led.totalRealizedPnl >= 0 ? 'text-up' : 'text-down'}">${fmtSign(led.totalRealizedPnl)}</div>
            <div class="cal-kpi-cell-sub tnum">累計稅費 ${fmtNT(led.totalFeeTax)}</div>
          </div>
        </div>
      </section>

      <!-- LAYER 2: Layer Filter Pills + Default-Collapsed Expandable Transaction List -->
      <section class="card">
        <div class="card-head" style="margin-bottom:8px;">
          <div>
            <h2 class="card-title">📒 台股實戰交易明細（${rows.length}/${allRows.length} 筆）</h2>
            <div class="card-sub">手機端預設精簡顯示，點擊任一筆展開價格、股數、稅費與備註</div>
          </div>
          <button type="button" class="btn btn-sm btn-primary" data-action="open-stock-ledger-modal">✍️ 新增一筆</button>
        </div>

        <div class="filter-pill-row" role="tablist" aria-label="艙層篩選">
          <button type="button" class="filter-pill-btn ${activeFilter === 'all' ? 'active' : ''}" data-stock-ledger-filter="all">全部 (${allRows.length})</button>
          ${layers.map(l => `<button type="button" class="filter-pill-btn ${activeFilter === l ? 'active' : ''}" data-stock-ledger-filter="${l}">${l} (${countByLayer(l)})</button>`).join('')}
        </div>

        <div class="desktop-only table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>日期</th>
                <th>代號</th>
                <th>艙層</th>
                <th>方向</th>
                <th class="r">成交價</th>
                <th class="r">股數</th>
                <th class="r">稅費</th>
                <th class="r">已實現損益</th>
                <th>備註</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows.map(tx => `<tr>
                <td>${esc(tx.date)}</td>
                <td style="font-weight:800;">${esc(tx.code)}</td>
                <td><span class="badge">${esc(tx.layer)}</span></td>
                <td><span class="badge ${tx.side === '賣出' ? 'badge-up' : (tx.side === '買進' ? 'badge-down' : 'badge-brand')}">${esc(tx.side)}</span></td>
                <td class="r">${Number(tx.price).toFixed(2)}</td>
                <td class="r">${Number(tx.shares).toLocaleString()}</td>
                <td class="r">${Number(tx.feeTax).toLocaleString()}</td>
                <td class="r ${tx.realizedPnl >= 0 ? 'text-up' : 'text-down'}" style="font-weight:800;">${fmtSign(tx.realizedPnl)}</td>
                <td style="color:var(--text-2);">${esc(tx.note)}</td>
                <td><button type="button" class="btn btn-sm btn-danger" data-action="delete-stock-tx" data-tx-id="${esc(tx.id)}">🗑️</button></td>
              </tr>`).join('') : `<tr><td colspan="10" class="text-muted" style="text-align:center;padding:18px;">此艙層尚無交易紀錄</td></tr>`}
            </tbody>
          </table>
        </div>

        <div class="mobile-only m-list">
          ${rows.length ? `
            <div class="m-cards-toolbar">
              <span>點擊單筆交易展開明細</span>
              <button type="button" class="btn btn-sm" data-toggle-all-stock-txs="${allExpanded ? 'collapse' : 'expand'}">${allExpanded ? '▴ 全部收合' : '▾ 展開全部'}</button>
            </div>
            ${rows.map(tx => {
              const isExp = expSet.has(tx.id);
              const tradeAmt = Math.round((Number(tx.price) || 0) * (Number(tx.shares) || 0));
              const hasPnl = Number(tx.realizedPnl) !== 0;
              return `<div class="m-card collapsible ${isExp ? 'expanded' : ''}" style="box-shadow:none;background:var(--surface-2);">
                <button type="button" class="m-card-toggle" data-toggle-stock-tx="${esc(tx.id)}" aria-expanded="${isExp ? 'true' : 'false'}">
                  <div class="m-card-head" style="margin-bottom:0;align-items:center;">
                    <div style="min-width:0;">
                      <div class="m-card-title">
                        <span>${esc(tx.code)}</span>
                        <span class="badge">${esc(tx.layer)}</span>
                        <span class="badge ${tx.side === '賣出' ? 'badge-up' : (tx.side === '買進' ? 'badge-down' : 'badge-brand')}">${esc(tx.side)}</span>
                      </div>
                      <div class="m-card-sub tnum">${esc(tx.date)} · ${Number(tx.shares).toLocaleString()}股 @ ${Number(tx.price).toFixed(2)}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                      <span class="tnum ${hasPnl ? (tx.realizedPnl >= 0 ? 'text-up' : 'text-down') : 'text-muted'}" style="font-size:0.84rem;font-weight:800;">${hasPnl ? fmtSign(tx.realizedPnl) : fmtNT(tradeAmt)}</span>
                      <span class="m-card-chevron" aria-hidden="true">▾</span>
                    </div>
                  </div>
                </button>

                ${isExp ? `
                  <div class="m-card-detail" style="padding-top:10px;border-top:1px dashed var(--border);">
                    <div class="m-kv-grid cols-4" style="margin-bottom:8px;background:var(--surface);">
                      <div><div class="m-kv-lbl">成交價</div><div class="m-kv-val">${Number(tx.price).toFixed(2)}</div></div>
                      <div><div class="m-kv-lbl">股數</div><div class="m-kv-val">${Number(tx.shares).toLocaleString()}</div></div>
                      <div><div class="m-kv-lbl">稅費</div><div class="m-kv-val">${Number(tx.feeTax).toLocaleString()}</div></div>
                      <div><div class="m-kv-lbl">損益</div><div class="m-kv-val ${tx.realizedPnl >= 0 ? 'text-up' : 'text-down'}">${fmtSign(tx.realizedPnl)}</div></div>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                      <span style="font-size:0.76rem;color:var(--text-2);">備註：${esc(tx.note || '—')}</span>
                      <button type="button" class="btn btn-sm btn-danger" data-action="delete-stock-tx" data-tx-id="${esc(tx.id)}">🗑️ 刪除</button>
                    </div>
                  </div>
                ` : ''}
              </div>`;
            }).join('')}
          ` : `<div class="callout" style="margin-bottom:0;"><span class="text-muted">此篩選條件下尚無交易紀錄。</span></div>`}
        </div>
      </section>

      <!-- LAYER 3: Bottom Collapsible Initial Reserve Setting -->
      <section class="card">
        <button class="accordion-btn" data-toggle-acc="stockLedgerCfg" type="button" aria-expanded="${isCfgCollapsed ? 'false' : 'true'}">
          <div class="accordion-head-main">
            <div class="accordion-head-title">⚙️ 戰情現金池初始備用金設定</div>
            <div class="accordion-head-sub tnum">目前初始備用金 ${fmtNT(state.cashReserve)}｜合計現金池 ${fmtNT(led.totalCashPool)}</div>
          </div>
          <span class="accordion-toggle-pill">${isCfgCollapsed ? '▼ 展開' : '▲ 收合'}</span>
        </button>
        <div class="accordion-body ${isCfgCollapsed ? 'collapsed' : ''}">
          <div class="field" style="max-width:260px;">
            <label>初始備用金 (NT$)</label>
            <input type="number" step="10000" class="editable" value="${state.cashReserve}" data-bind="cashReserve" />
          </div>
        </div>
      </section>
    `;
  }

  function renderLoanLedger(state, computed, extra = {}) {
    const E = window.Engines;
    const { divRes, loanRes } = computed;
    const totalFloatAdjPct = loanRes.rateAdj.totalFloatAdjPct;
    const cfg = state.dividendConfig;

    const enriched = (state.loanLedger || []).map((row, idx) => {
      const mParts = String(row.ym || '').split('/');
      const y = parseInt(mParts[0], 10) || 2027;
      const m = parseInt(mParts[1], 10) || 1;
      let bHome = 0, bRev = 0, bCred = 0;
      (state.loans || []).forEach(l => {
        const res = E.computeLoanPaymentForMonth(l, y, m, totalFloatAdjPct);
        if (l.type === '一般房貸') bHome += res.pay;
        else if (l.type === '理財型房貸') bRev += res.pay;
        else bCred += res.pay;
      });
      const budgetTotal = bHome + bRev + bCred;
      const dm = divRes.months[Math.max(0, Math.min(11, m - 1))];
      let estDiv = dm ? dm.postNormal : 0;
      if (cfg.clashMode === 'postActual' && y === 2027 && m === 1 && cfg.includeJanDoubleBonus) estDiv = dm.postActual;
      else if (cfg.clashMode === 'preSwap') estDiv = dm.preSum;

      const aHome = row.actualHome === '' ? null : Number(row.actualHome);
      const aRev = row.actualRevolve === '' ? null : Number(row.actualRevolve);
      const aCred = row.actualCredit === '' ? null : Number(row.actualCredit);
      const hasActual = aHome !== null || aRev !== null || aCred !== null;
      const actualTotal = hasActual ? (aHome || 0) + (aRev || 0) + (aCred || 0) : null;
      const variance = actualTotal !== null ? actualTotal - budgetTotal : null;

      return { ...row, idx, bHome, bRev, bCred, budgetTotal, estDiv, actualTotal, variance };
    });

    const sumBudget = enriched.reduce((a, b) => a + b.budgetTotal, 0);
    const sumActual = enriched.reduce((a, b) => a + (b.actualTotal || 0), 0);
    const paidItems = enriched.filter(x => x.status === '已扣款' || x.status === '提前還款');
    const pendingItems = enriched.filter(x => x.status !== '已扣款' && x.status !== '提前還款');
    const loggedItems = enriched.filter(x => x.variance !== null);
    const sumVariance = loggedItems.reduce((a, b) => a + b.variance, 0);

    const activeFilter = state.ui.loanLedgerFilter || 'all';
    const visible = activeFilter === 'pending'
      ? pendingItems
      : (activeFilter === 'paid' ? paidItems : enriched);

    const expSet = extra.expandedLoanLedgerYms instanceof Set ? extra.expandedLoanLedgerYms : new Set();
    const allExpanded = visible.length > 0 && visible.every(r => expSet.has(r.ym));

    return `
      <!-- LAYER 1: Compact 3-Col Summary Strip + Status Filter Pills -->
      <section class="card">
        <div class="cal-kpi-strip" style="margin-bottom:0;">
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">期間預算應繳</div>
            <div class="cal-kpi-cell-val tnum">${fmtWan(sumBudget)}</div>
            <div class="cal-kpi-cell-sub tnum">共 ${enriched.length} 個月份</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">已登錄實繳</div>
            <div class="cal-kpi-cell-val tnum text-ok">${sumActual > 0 ? fmtWan(sumActual) : 'NT$0'}</div>
            <div class="cal-kpi-cell-sub tnum">完成 ${paidItems.length}/${enriched.length} 月</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">已對帳差額</div>
            <div class="cal-kpi-cell-val tnum ${loggedItems.length ? (sumVariance > 0 ? 'text-danger' : 'text-ok') : 'text-muted'}">${loggedItems.length ? fmtSign(sumVariance) : '尚無實繳'}</div>
            <div class="cal-kpi-cell-sub">${loggedItems.length ? `已登錄 ${loggedItems.length} 個月` : '點月份即可一鍵登錄'}</div>
          </div>
        </div>
      </section>

      <!-- LAYER 2: Status Filter + Default-Collapsed Expandable Monthly Reconciliation List -->
      <section class="card">
        <div class="card-head" style="margin-bottom:8px;">
          <div>
            <h2 class="card-title">🏦 每月貸款實繳對帳本（${visible.length}/${enriched.length} 月）</h2>
            <div class="card-sub">手機端預設收合呈現，點擊月份展開三類明細、一鍵帶入預算或開啟詳細編輯</div>
          </div>
          <button type="button" class="btn btn-sm btn-primary" data-action="add-loan-ledger-month">＋ 新增下個月</button>
        </div>

        <div class="filter-pill-row" role="tablist" aria-label="扣款狀態篩選">
          <button type="button" class="filter-pill-btn ${activeFilter === 'all' ? 'active' : ''}" data-loan-ledger-filter="all">全部 (${enriched.length})</button>
          <button type="button" class="filter-pill-btn ${activeFilter === 'pending' ? 'active' : ''}" data-loan-ledger-filter="pending">待扣款/未登錄 (${pendingItems.length})</button>
          <button type="button" class="filter-pill-btn ${activeFilter === 'paid' ? 'active' : ''}" data-loan-ledger-filter="paid">已扣款/提前還 (${paidItems.length})</button>
        </div>

        <div class="desktop-only table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>月份</th>
                <th class="r">預估配息</th>
                <th class="r">預算應繳</th>
                <th class="r">一般房貸實繳</th>
                <th class="r">理財房貸實繳</th>
                <th class="r">信貸實繳</th>
                <th class="r">實繳合計 / 差額</th>
                <th>狀態</th>
                <th>備註</th>
                <th>快捷</th>
              </tr>
            </thead>
            <tbody>
              ${visible.length ? visible.map(r => `<tr>
                <td style="font-weight:800;">${esc(r.ym)}</td>
                <td class="r text-ok">${r.estDiv.toLocaleString()}</td>
                <td class="r" style="font-weight:700;">${r.budgetTotal.toLocaleString()}</td>
                <td class="r" style="width:96px;"><input type="number" class="editable cell-input" placeholder="${r.bHome}" value="${r.actualHome}" data-ll-idx="${r.idx}" data-ll-field="actualHome" /></td>
                <td class="r" style="width:96px;"><input type="number" class="editable cell-input" placeholder="${r.bRev}" value="${r.actualRevolve}" data-ll-idx="${r.idx}" data-ll-field="actualRevolve" /></td>
                <td class="r" style="width:96px;"><input type="number" class="editable cell-input" placeholder="${r.bCred}" value="${r.actualCredit}" data-ll-idx="${r.idx}" data-ll-field="actualCredit" /></td>
                <td class="r">
                  ${r.actualTotal !== null ? `<strong>${r.actualTotal.toLocaleString()}</strong><div class="tnum ${r.variance > 0 ? 'text-danger' : 'text-ok'}" style="font-size:0.72rem;">${fmtSign(r.variance)}</div>` : '<span class="text-muted">—</span>'}
                </td>
                <td style="width:108px;">
                  <select class="editable" style="min-height:30px;padding:2px 6px;font-size:0.78rem;" data-ll-idx="${r.idx}" data-ll-field="status">
                    ${['', '待扣款', '已扣款', '提前還款', '異常/補繳'].map(st => `<option value="${st}" ${r.status === st ? 'selected' : ''}>${st || '—'}</option>`).join('')}
                  </select>
                </td>
                <td style="width:130px;"><input type="text" class="editable cell-input" style="text-align:left;" value="${esc(r.note)}" data-ll-idx="${r.idx}" data-ll-field="note" /></td>
                <td><button type="button" class="btn btn-sm btn-ok" title="一鍵填入預算並標記已扣款" data-action="quick-fill-loan-ledger" data-ll-idx="${r.idx}">✓ 帶入</button></td>
              </tr>`).join('') : `<tr><td colspan="10" class="text-muted" style="text-align:center;padding:18px;">此狀態下尚無月份紀錄</td></tr>`}
            </tbody>
          </table>
        </div>

        <div class="mobile-only m-list">
          ${visible.length ? `
            <div class="m-cards-toolbar">
              <span>點擊月份展開對帳與快速登錄</span>
              <button type="button" class="btn btn-sm" data-toggle-all-loan-ledgers="${allExpanded ? 'collapse' : 'expand'}">${allExpanded ? '▴ 全部收合' : '▾ 展開全部'}</button>
            </div>
            ${visible.map(r => {
              const isExp = expSet.has(r.ym);
              const stCls = (r.status === '已扣款' || r.status === '提前還款') ? 'badge-ok' : (r.status === '待扣款' ? 'badge-warn' : (r.status === '異常/補繳' ? 'badge-danger' : ''));
              return `<div class="m-card collapsible ${isExp ? 'expanded' : ''}" style="box-shadow:none;background:var(--surface-2);">
                <button type="button" class="m-card-toggle" data-toggle-loan-ledger="${esc(r.ym)}" aria-expanded="${isExp ? 'true' : 'false'}">
                  <div class="m-card-head" style="margin-bottom:0;align-items:center;">
                    <div style="min-width:0;">
                      <div class="m-card-title">
                        <span>${esc(r.ym)}</span>
                        <span class="badge ${stCls}">${esc(r.status || '未登錄')}</span>
                      </div>
                      <div class="m-card-sub tnum">配息 ${fmtWan(r.estDiv)} · 預算 ${fmtNT(r.budgetTotal)}${r.variance !== null ? ` · 差額 <strong class="${r.variance > 0 ? 'text-danger' : 'text-ok'}">${fmtSign(r.variance)}</strong>` : ''}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                      <span class="tnum ${r.actualTotal !== null ? 'text-ok' : 'text-muted'}" style="font-size:0.84rem;font-weight:800;">${r.actualTotal !== null ? fmtNT(r.actualTotal) : '待登錄'}</span>
                      <span class="m-card-chevron" aria-hidden="true">▾</span>
                    </div>
                  </div>
                </button>

                ${isExp ? `
                  <div class="m-card-detail" style="padding-top:10px;border-top:1px dashed var(--border);">
                    <div class="m-kv-grid cols-3" style="margin-bottom:8px;background:var(--surface);">
                      <div><div class="m-kv-lbl">預估配息</div><div class="m-kv-val text-ok">${r.estDiv.toLocaleString()}</div></div>
                      <div><div class="m-kv-lbl">預算應繳</div><div class="m-kv-val">${r.budgetTotal.toLocaleString()}</div></div>
                      <div><div class="m-kv-lbl">實繳合計</div><div class="m-kv-val">${r.actualTotal !== null ? r.actualTotal.toLocaleString() : '—'}</div></div>
                    </div>
                    <div class="text-muted tnum" style="font-size:0.73rem;margin-bottom:8px;">
                      預算結構：一般房貸 ${r.bHome.toLocaleString()} · 理財 ${r.bRev.toLocaleString()} · 信貸 ${r.bCred.toLocaleString()}${r.note ? `<br>備註：${esc(r.note)}` : ''}
                    </div>
                    <div class="m-actions">
                      <button type="button" class="btn btn-sm btn-ok" data-action="quick-fill-loan-ledger" data-ll-idx="${r.idx}">✓ 一鍵依預算登錄</button>
                      <button type="button" class="btn btn-sm btn-soft" data-action="open-loan-ledger-modal" data-ll-idx="${r.idx}">✏️ 詳細編輯</button>
                    </div>
                  </div>
                ` : ''}
              </div>`;
            }).join('')}
          ` : `<div class="callout" style="margin-bottom:0;"><span class="text-muted">此篩選條件下尚無月份紀錄。</span></div>`}
        </div>
      </section>
    `;
  }

  function render(state, computed, extra) {
    const sub = state.ui.subTabs.ledger || 'stocks';
    return renderSubTabs(sub) + (sub === 'stocks' ? renderStockLedger(state, computed, extra) : renderLoanLedger(state, computed, extra));
  }

  return { render };
})();
