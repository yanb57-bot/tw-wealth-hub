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

  function renderStockLedger(state, computed) {
    const led = computed.portSum.ledger;
    const rows = [...(state.stockLedger || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));

    return `
      <div class="kpi-grid cols-4">
        <div class="kpi-card">
          <div class="kpi-lbl">戰情現金池總額</div>
          <div class="kpi-val tnum">${fmtNT(led.totalCashPool)}</div>
          <div class="kpi-sub" style="display:flex;align-items:center;gap:6px;margin-top:6px;">
            <span>初始備用金:</span>
            <input type="number" step="10000" class="editable cell-input" style="width:104px;" value="${state.cashReserve}" data-bind="cashReserve" />
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">防禦減碼回收現金</div>
          <div class="kpi-val tnum text-ok">${fmtNT(led.defenseCash)}</div>
          <div class="kpi-sub">波段減碼所保留銀彈</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">蛛網已實現損益</div>
          <div class="kpi-val tnum ${led.gridPnl >= 0 ? 'text-up' : 'text-down'}">${fmtSign(led.gridPnl)}</div>
          <div class="kpi-sub tnum">累計配息入帳 ${fmtNT(led.dividendCash)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">累計已實現總損益</div>
          <div class="kpi-val tnum ${led.totalRealizedPnl >= 0 ? 'text-up' : 'text-down'}">${fmtSign(led.totalRealizedPnl)}</div>
          <div class="kpi-sub tnum">累計稅費支出 ${fmtNT(led.totalFeeTax)}</div>
        </div>
      </div>

      <section class="card">
        <div class="card-head">
          <h2 class="card-title">📒 台股實戰交易明細 (${rows.length} 筆)</h2>
          <button class="btn btn-sm btn-primary" data-action="open-stock-ledger-modal">✍️ 新增一筆</button>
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
              ${rows.map(tx => `<tr>
                <td>${esc(tx.date)}</td>
                <td style="font-weight:800;">${esc(tx.code)}</td>
                <td><span class="badge">${esc(tx.layer)}</span></td>
                <td><span class="badge ${tx.side === '賣出' ? 'badge-up' : (tx.side === '買進' ? 'badge-down' : 'badge-brand')}">${esc(tx.side)}</span></td>
                <td class="r">${Number(tx.price).toFixed(2)}</td>
                <td class="r">${Number(tx.shares).toLocaleString()}</td>
                <td class="r">${Number(tx.feeTax).toLocaleString()}</td>
                <td class="r ${tx.realizedPnl >= 0 ? 'text-up' : 'text-down'}" style="font-weight:800;">${fmtSign(tx.realizedPnl)}</td>
                <td style="color:var(--text-2);">${esc(tx.note)}</td>
                <td><button class="btn btn-sm btn-danger" data-action="delete-stock-tx" data-tx-id="${esc(tx.id)}">🗑️</button></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <div class="mobile-only m-list">
          ${rows.map(tx => `
            <div class="m-card" style="box-shadow:none;background:var(--surface-2);">
              <div class="m-card-head" style="margin-bottom:6px;">
                <div class="m-card-title">
                  <span>${esc(tx.code)}</span>
                  <span class="badge">${esc(tx.layer)}</span>
                  <span class="badge ${tx.side === '賣出' ? 'badge-up' : (tx.side === '買進' ? 'badge-down' : 'badge-brand')}">${esc(tx.side)}</span>
                </div>
                <span class="text-muted" style="font-size:0.75rem;">${esc(tx.date)}</span>
              </div>
              <div class="m-kv-grid cols-4" style="margin-bottom:6px;background:var(--surface);">
                <div><div class="m-kv-lbl">價格</div><div class="m-kv-val">${Number(tx.price).toFixed(2)}</div></div>
                <div><div class="m-kv-lbl">股數</div><div class="m-kv-val">${Number(tx.shares).toLocaleString()}</div></div>
                <div><div class="m-kv-lbl">稅費</div><div class="m-kv-val">${Number(tx.feeTax).toLocaleString()}</div></div>
                <div><div class="m-kv-lbl">損益</div><div class="m-kv-val ${tx.realizedPnl >= 0 ? 'text-up' : 'text-down'}">${fmtSign(tx.realizedPnl)}</div></div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span style="font-size:0.76rem;color:var(--text-2);">${esc(tx.note || '—')}</span>
                <button class="btn btn-sm btn-danger" data-action="delete-stock-tx" data-tx-id="${esc(tx.id)}">刪除</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  function renderLoanLedger(state, computed) {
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
    const paidMonths = enriched.filter(x => x.status === '已扣款' || x.status === '提前還款').length;

    return `
      <div class="kpi-grid cols-3">
        <div class="kpi-card">
          <div class="kpi-lbl">帳本期間預算應繳合計</div>
          <div class="kpi-val tnum">${fmtNT(sumBudget)}</div>
          <div class="kpi-sub">共 ${enriched.length} 個月份</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">已登錄實繳合計</div>
          <div class="kpi-val tnum text-ok">${fmtNT(sumActual)}</div>
          <div class="kpi-sub">已完成扣款 ${paidMonths} 個月</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">快捷操作</div>
          <div class="btn-row" style="margin-top:8px;">
            <button class="btn btn-sm btn-primary" data-action="add-loan-ledger-month">＋ 新增下個月</button>
          </div>
        </div>
      </div>

      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">🏦 每月貸款實繳對帳本</h2>
            <div class="card-sub">點擊「✓ 帶入」即可一鍵依當月預算填入實繳並標記已扣款</div>
          </div>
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
              ${enriched.map(r => `<tr>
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
                <td><button class="btn btn-sm btn-ok" title="一鍵填入預算並標記已扣款" data-action="quick-fill-loan-ledger" data-ll-idx="${r.idx}">✓ 帶入</button></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <div class="mobile-only m-list">
          ${enriched.map(r => `
            <div class="m-card" style="box-shadow:none;background:var(--surface-2);">
              <div class="m-card-head" style="margin-bottom:6px;">
                <strong>${esc(r.ym)}</strong>
                <span class="badge ${r.status === '已扣款' ? 'badge-ok' : (r.status === '待扣款' ? 'badge-warn' : '')}">${esc(r.status || '未登錄')}</span>
              </div>
              <div class="m-kv-grid cols-3" style="margin-bottom:8px;background:var(--surface);">
                <div><div class="m-kv-lbl">預估配息</div><div class="m-kv-val text-ok">${r.estDiv.toLocaleString()}</div></div>
                <div><div class="m-kv-lbl">預算應繳</div><div class="m-kv-val">${r.budgetTotal.toLocaleString()}</div></div>
                <div><div class="m-kv-lbl">實繳合計</div><div class="m-kv-val">${r.actualTotal !== null ? r.actualTotal.toLocaleString() : '—'}</div></div>
              </div>
              <div class="m-actions">
                <button class="btn btn-sm btn-ok" data-action="quick-fill-loan-ledger" data-ll-idx="${r.idx}">✓ 一鍵依預算登錄</button>
                <button class="btn btn-sm" data-action="open-loan-ledger-modal" data-ll-idx="${r.idx}">✏️ 詳細編輯</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  function render(state, computed) {
    const sub = state.ui.subTabs.ledger || 'stocks';
    return renderSubTabs(sub) + (sub === 'stocks' ? renderStockLedger(state, computed) : renderLoanLedger(state, computed));
  }

  return { render };
})();
