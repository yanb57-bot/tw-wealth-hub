/**
 * Tab 4: Loans & Central Bank Monitor (貸款央行)
 * 3 clean sub-tabs preserving 100% of loan_dashboard loan/CBC/sensitivity features:
 *  1. loans       — Global params & stress slider, 6 KPIs, toolbar + baseline A/B banner,
 *                   loan table / mobile cards, loan type structure summary & charts
 *  2. cbc         — Live CBC 4 metric cards, 1-click apply, press releases, collapsible 20-row history, editable cbcRecords
 *  3. sensitivity — Floating vs Fixed exposure bar + 7 clickable ±2碼 sensitivity scenarios
 */

window.ViewsLoans = (function () {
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
      { id: 'loans', label: '🏦 貸款總控' },
      { id: 'cbc', label: '🏛️ 央行利率監控' },
      { id: 'sensitivity', label: '📐 利率敏感度' },
    ];
    return `<div class="subtabs-wrap">
      <div class="subtabs">
        ${tabs.map(t => `<button class="subtab-btn ${active === t.id ? 'active' : ''}" data-subtab-group="loans" data-subtab="${t.id}">${t.label}</button>`).join('')}
      </div>
      <div class="btn-row">
        <button class="btn btn-sm btn-primary" data-action="open-loan-modal" data-loan-idx="-1">＋ 新增貸款</button>
        <button class="btn btn-sm btn-soft" data-action="open-calendar-export" data-preset="loans">📅 繳款日曆 (.ics)</button>
        <button class="btn btn-sm btn-soft" data-action="open-refi-wizard">🔄 轉貸 / 整併精靈</button>
      </div>
    </div>`;
  }

  function renderGlobalControlBar(state, loanRes) {
    const p = state.loanParams;
    const adj = loanRes.rateAdj;
    const isCollapsed = Boolean(state.ui.accordions.params);

    return `<section class="card">
      <button class="accordion-btn" data-toggle-acc="params" type="button" aria-expanded="${isCollapsed ? 'false' : 'true'}">
        <div class="accordion-head-main">
          <div class="accordion-head-title">⚙️ 全域利率與升息壓力測試控制台</div>
          <div class="accordion-head-sub tnum">基準 ${esc(p.baseDate)}｜累計調幅 <strong class="${adj.totalFloatAdjPct > 0 ? 'text-danger' : (adj.totalFloatAdjPct < 0 ? 'text-ok' : '')}">${adj.totalFloatAdjPct >= 0 ? '+' : ''}${adj.totalFloatAdjPct.toFixed(3)}%</strong>（已生效 ${adj.effSteps >= 0 ? '+' : ''}${adj.effSteps}碼 + 壓測 ${adj.stressSteps >= 0 ? '+' : ''}${adj.stressSteps}碼）</div>
        </div>
        <span class="accordion-toggle-pill">${isCollapsed ? '▼ 展開' : '▲ 收合'}</span>
      </button>
      <div class="accordion-body ${isCollapsed ? 'collapsed' : ''}">
        <div class="field-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:12px;">
          <div class="field">
            <label>基準試算日期</label>
            <input type="date" class="editable" value="${esc(p.baseDate)}" data-loanparam="baseDate" />
          </div>
          <div class="field">
            <label>央行重貼現率基準 (%)</label>
            <input type="number" step="0.125" class="editable" value="${p.cbcBaseRate}" data-loanparam="cbcBaseRate" />
          </div>
          <div class="field">
            <label>KPI 覆蓋率配息來源</label>
            <select class="editable" data-loanparam="kpiDivSource">
              <option value="postNormal" ${p.kpiDivSource === 'postNormal' ? 'selected' : ''}>換股後常態月配</option>
              <option value="postActual" ${p.kpiDivSource === 'postActual' ? 'selected' : ''}>2027 實領月均</option>
              <option value="preAvg" ${p.kpiDivSource === 'preAvg' ? 'selected' : ''}>換股前舊倉月均</option>
              <option value="manual" ${p.kpiDivSource === 'manual' ? 'selected' : ''}>手動輸入固定月配</option>
            </select>
          </div>
          <div class="field">
            <label>手動月配息 (元)</label>
            <input type="number" step="1000" class="${p.kpiDivSource === 'manual' ? 'editable' : ''}" value="${p.kpiDivSource === 'manual' ? p.monthlyDividend : loanRes.kpiMonthlyDiv}" ${p.kpiDivSource !== 'manual' ? 'disabled' : ''} data-loanparam="monthlyDividend" />
          </div>
        </div>

        <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:10px 12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <strong style="font-size:0.84rem;">🎚️ 額外升/降息壓力測試：<span class="tnum ${adj.stressSteps > 0 ? 'text-danger' : (adj.stressSteps < 0 ? 'text-ok' : '')}">${adj.stressSteps >= 0 ? '+' : ''}${adj.stressSteps} 碼 (${adj.stressRatePct >= 0 ? '+' : ''}${adj.stressRatePct.toFixed(3)}%)</span></strong>
            <span class="text-muted tnum" style="font-size:0.76rem;">已生效紀錄 ${adj.effSteps >= 0 ? '+' : ''}${adj.effSteps}碼 + 壓測 ${adj.stressSteps >= 0 ? '+' : ''}${adj.stressSteps}碼 = <strong>${adj.totalFloatAdjPct >= 0 ? '+' : ''}${adj.totalFloatAdjPct.toFixed(3)}%</strong></span>
          </div>
          <input type="range" min="-8" max="8" step="0.5" value="${p.stressSteps}" data-loanparam="stressSteps" />
          <div class="btn-row" style="margin-top:6px;">
            ${[[-1, '-1碼'], [-0.5, '-半碼'], [0, '歸零'], [0.5, '+半碼'], [1, '+1碼'], [2, '+2碼']].map(([val, lbl]) => `
              <button class="btn btn-sm ${Number(p.stressSteps) === val ? 'btn-primary' : ''}" data-action="set-stress-steps" data-steps="${val}">${lbl}</button>
            `).join('')}
          </div>
        </div>
      </div>
    </section>`;
  }

  // =========================================================================
  // SUB-TAB 1: LOANS MASTER CONTROL
  // =========================================================================
  function renderLoans(state, computed, undoCount) {
    const { loanRes, clashRes } = computed;
    const t = loanRes.totals;
    const covCls = loanRes.coveragePct >= 120 ? 'text-ok' : (loanRes.coveragePct >= 100 ? 'text-warn' : 'text-danger');
    const visibleItems = state.showPausedLoans ? loanRes.items : loanRes.items.filter(x => x.enabled);
    const isLoansCollapsed = Boolean(state.ui.accordions.loansMaster);
    const isCarryCollapsed = Boolean(state.ui.accordions.carrySpread);
    const typeSummaryText = loanRes.byType.map(g => `${g.type} ${g.count}筆(${g.balShare.toFixed(0)}%)`).join('・');

    // Baseline comparison banner
    let baselineHtml = '';
    if (state.loanBaseline) {
      const b = state.loanBaseline;
      const dBal = t.bal - b.bal;
      const dMon = t.monthly - b.monthly;
      const dPost = t.postGrace - b.postGrace;
      const dBps = (t.weightedRate - b.weightedRate) * 100;
      baselineHtml = `<div class="callout brand">
        <div style="flex:1 1 260px;">
          <div style="font-weight:800;margin-bottom:4px;">📸 轉貸 / 方案對比基準（建立於 ${esc(b.savedAt)}｜原 ${b.count} 筆）</div>
          <div class="tnum" style="font-size:0.8rem;">
            待繳本金 <strong>${fmtSign(dBal)}</strong> ｜
            本月應繳 <strong class="${dMon <= 0 ? 'text-ok' : 'text-danger'}">${fmtSign(dMon)}/月</strong> ｜
            寬限後 <strong class="${dPost <= 0 ? 'text-ok' : 'text-danger'}">${fmtSign(dPost)}/月</strong> ｜
            加權利率 <strong class="${dBps <= 0 ? 'text-ok' : 'text-danger'}">${dBps >= 0 ? '+' : ''}${dBps.toFixed(1)} bps</strong>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-sm" data-action="save-loan-baseline">更新基準</button>
          <button class="btn btn-sm btn-soft" data-action="restore-loan-baseline">↩ 還原基準</button>
          <button class="btn btn-sm" data-action="clear-loan-baseline">✕ 關閉</button>
        </div>
      </div>`;
    }

    return `
      <!-- 6 Main Loan KPIs -->
      <div class="kpi-grid cols-6">
        <div class="kpi-card">
          <div class="kpi-lbl">有效貸款 / 總核貸額</div>
          <div class="kpi-val tnum">${t.activeCount} 筆 · ${(t.amount / 10000).toFixed(0)}萬</div>
          <div class="kpi-sub">機動 ${t.floatCount} · 固定 ${t.fixedCount} · 停用 ${t.pausedCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">目前待繳本金餘額</div>
          <div class="kpi-val tnum">${fmtNT(t.bal)}</div>
          <div class="kpi-sub tnum">累計已還本金 ${fmtNT(t.repaidPrincipal)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">預估待繳總額 (含息)</div>
          <div class="kpi-val tnum">${fmtNT(t.totalRem)}</div>
          <div class="kpi-sub tnum">剩餘利息約 ${fmtNT(t.remInterest)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">本月應繳總金額</div>
          <div class="kpi-val tnum">${fmtNT(t.monthly)}</div>
          <div class="kpi-sub tnum">${clashRes.year} 全年預估 ${fmtNT(clashRes.annualLoan)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">加權利率 / 寬限後月繳</div>
          <div class="kpi-val tnum">${t.weightedRate.toFixed(3)}%</div>
          <div class="kpi-sub tnum">寬限後 ${fmtNT(t.postGrace)} (+${Math.round(t.postGraceDiff).toLocaleString()})</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">月配息覆蓋率</div>
          <div class="kpi-val tnum ${covCls}">${loanRes.coveragePct.toFixed(1)}%</div>
          <div class="kpi-sub tnum">月淨流 ${fmtSign(loanRes.monthlyNetFlow)} · 寬限後 ${loanRes.postGraceCoveragePct.toFixed(1)}%</div>
        </div>
      </div>

      ${baselineHtml}

      <!-- Unified Collapsible Card: Multi-Loan Master Table + Loan Type Structure Summary -->
      <section class="card">
        <button class="accordion-btn" data-toggle-acc="loansMaster" type="button" aria-expanded="${isLoansCollapsed ? 'false' : 'true'}">
          <div class="accordion-head-main">
            <div class="accordion-head-title">🏦 多筆貸款動態總控表 & 類型結構彙總（${t.activeCount}/${loanRes.items.length} 筆有效）</div>
            <div class="accordion-head-sub tnum">本月應繳 ${fmtNT(t.monthly)}｜待繳本金 ${(t.bal / 10000).toFixed(1)}萬｜加權 ${t.weightedRate.toFixed(3)}%${typeSummaryText ? `｜${esc(typeSummaryText)}` : ''}</div>
          </div>
          <span class="accordion-toggle-pill">${isLoansCollapsed ? '▼ 展開' : '▲ 收合'}</span>
        </button>

        <div class="accordion-body ${isLoansCollapsed ? 'collapsed' : ''}">
          <div class="card-head">
            <div>
              <h2 class="card-title">🏦 多筆貸款動態總控表（共 ${loanRes.items.length} 筆）</h2>
              <div class="card-sub">支援一般房貸、理財型房貸（隨借隨還）、信用貸款與 10 層操作復原</div>
            </div>
            <div class="btn-row">
              <button class="btn btn-sm" data-action="save-loan-baseline">📸 設為對比基準</button>
              <button class="btn btn-sm" data-action="renumber-loans">🔢 重排編號</button>
              <button class="btn btn-sm" data-action="undo-loan" ${undoCount === 0 ? 'disabled' : ''}>↩ 復原 (${undoCount})</button>
              <label class="check-label"><input type="checkbox" ${state.showPausedLoans ? 'checked' : ''} data-action-toggle="showPausedLoans" /> 顯示停用 (${t.pausedCount})</label>
              ${t.pausedCount > 0 ? `<button class="btn btn-sm btn-danger" data-action="purge-paused-loans">🧹 刪已停用</button>` : ''}
            </div>
          </div>

          <!-- Desktop Loans Table -->
          <div class="desktop-only table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>納入</th>
                  <th>編號</th>
                  <th>貸款名稱 / 銀行</th>
                  <th>類型 / 利率別</th>
                  <th class="r">核貸金額</th>
                  <th class="r">期數 / 寬限</th>
                  <th>起息 / 繳款日</th>
                  <th class="r">原率 → 適用</th>
                  <th class="r">已繳 / 剩餘</th>
                  <th>狀態</th>
                  <th class="r">本月應繳</th>
                  <th class="r">待繳本金</th>
                  <th class="r">寬限後月繳</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${visibleItems.map(l => {
                  const origIdx = state.loans.findIndex(x => x.id === l.id);
                  return `<tr class="${l.enabled ? '' : 'row-paused'}">
                    <td><input type="checkbox" ${l.enabled ? 'checked' : ''} data-loan-toggle="${origIdx}" /></td>
                    <td style="font-weight:800;">
                      ${esc(l.id)}
                      ${l.refiTag ? `<div class="badge badge-brand" style="margin-top:2px;">${esc(l.refiTag)}</div>` : ''}
                    </td>
                    <td style="font-weight:700;">${esc(l.name)}</td>
                    <td>
                      <span class="badge">${esc(l.type)}</span>
                      <div class="text-muted" style="font-size:0.72rem;margin-top:2px;">${l.isFloat ? '機動(隨央行)' : '固定利率'}</div>
                    </td>
                    <td class="r">${Math.round(l.amount).toLocaleString()}</td>
                    <td class="r">${l.totalPeriods}期 / ${l.grace}月</td>
                    <td style="font-size:0.76rem;">${esc(l.startDate)}<div class="text-muted">每月 ${l.payDay} 日 · 下期 ${esc(l.nextPayDate)}</div></td>
                    <td class="r">${l.origRate.toFixed(3)}% → <strong class="${l.effRate > l.origRate ? 'text-danger' : ''}">${l.effRate.toFixed(3)}%</strong></td>
                    <td class="r">${l.paid} / ${l.rem}</td>
                    <td><span class="badge ${l.status.includes('寬限') ? 'badge-warn' : 'badge-ok'}">${esc(l.status)}</span></td>
                    <td class="r" style="font-weight:800;">${l.monthly.toLocaleString()}</td>
                    <td class="r">${l.bal.toLocaleString()}</td>
                    <td class="r">${l.postGrace.toLocaleString()}</td>
                    <td>
                      <div class="btn-row" style="flex-wrap:nowrap;gap:4px;">
                        <button class="btn btn-sm" title="編輯" data-action="open-loan-modal" data-loan-idx="${origIdx}">✏️</button>
                        <button class="btn btn-sm" title="攤還明細" data-action="open-schedule" data-loan-idx="${origIdx}">📅</button>
                        <button class="btn btn-sm" title="複製" data-action="duplicate-loan" data-loan-idx="${origIdx}">📑</button>
                        <button class="btn btn-sm btn-danger" title="刪除" data-action="delete-loan" data-loan-idx="${origIdx}">🗑️</button>
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>

          <!-- Mobile Zero-Scroll Loan Cards -->
          <div class="mobile-only m-list">
            ${visibleItems.map(l => {
              const origIdx = state.loans.findIndex(x => x.id === l.id);
              return `<div class="m-card ${l.enabled ? '' : 'paused'}">
                <div class="m-card-head">
                  <div>
                    <div class="m-card-title">
                      <span class="badge badge-brand">${esc(l.id)}</span>
                      <span>${esc(l.name)}</span>
                      ${l.refiTag ? `<span class="badge badge-warn">${esc(l.refiTag)}</span>` : ''}
                    </div>
                    <div class="m-card-sub">${esc(l.type)} · ${l.isFloat ? '機動利率' : '固定利率'} · 下期 ${esc(l.nextPayDate)}</div>
                  </div>
                  <span class="badge ${l.enabled ? (l.status.includes('寬限') ? 'badge-warn' : 'badge-ok') : ''}">${l.enabled ? esc(l.status) : '已停用'}</span>
                </div>
                <div class="m-kv-grid cols-3">
                  <div><div class="m-kv-lbl">本月應繳</div><div class="m-kv-val">${fmtNT(l.monthly)}</div></div>
                  <div><div class="m-kv-lbl">待繳本金</div><div class="m-kv-val">${(l.bal / 10000).toFixed(1)}萬</div></div>
                  <div><div class="m-kv-lbl">適用利率</div><div class="m-kv-val ${l.effRate > l.origRate ? 'text-danger' : ''}">${l.effRate.toFixed(3)}%</div></div>
                  <div><div class="m-kv-lbl">寬限後月繳</div><div class="m-kv-val">${fmtNT(l.postGrace)}</div></div>
                  <div><div class="m-kv-lbl">已繳/總期</div><div class="m-kv-val">${l.paid}/${l.totalPeriods}期</div></div>
                  <div><div class="m-kv-lbl">寬限期</div><div class="m-kv-val">${l.grace} 月</div></div>
                </div>
                <div class="m-actions">
                  <button class="btn btn-sm" data-loan-toggle-btn="${origIdx}">${l.enabled ? '⏸ 停用' : '▶ 啟用'}</button>
                  <button class="btn btn-sm btn-soft" data-action="open-loan-modal" data-loan-idx="${origIdx}">✏️ 編輯</button>
                  <button class="btn btn-sm" data-action="open-schedule" data-loan-idx="${origIdx}">📅 明細</button>
                  <button class="btn btn-sm" data-action="duplicate-loan" data-loan-idx="${origIdx}">📑 複製</button>
                  <button class="btn btn-sm btn-danger" data-action="delete-loan" data-loan-idx="${origIdx}">🗑️</button>
                </div>
              </div>`;
            }).join('')}
          </div>

          <!-- Integrated Loan Type Structure Summary -->
          <div class="loan-integrated-divider">
            <div class="card-head" style="margin-bottom:10px;">
              <div>
                <h2 class="card-title">📊 貸款類型結構彙總</h2>
                <div class="card-sub">依一般房貸、理財型房貸與信用貸款統計月繳與本金結構</div>
              </div>
              <span class="badge badge-brand tnum">加權 ${t.weightedRate.toFixed(3)}%</span>
            </div>
            <div class="desktop-only table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>貸款類型</th>
                    <th class="r">筆數</th>
                    <th class="r">核貸總額</th>
                    <th class="r">待繳本金</th>
                    <th class="r">預估待繳總額</th>
                    <th class="r">本月應繳</th>
                    <th class="r">寬限後月繳</th>
                    <th class="r">月繳佔比</th>
                    <th class="r">加權利率</th>
                    <th class="r">本金佔比</th>
                  </tr>
                </thead>
                <tbody>
                  ${loanRes.byType.map(g => `<tr>
                    <td style="font-weight:700;">${esc(g.type)}</td>
                    <td class="r">${g.count}</td>
                    <td class="r">${Math.round(g.amount).toLocaleString()}</td>
                    <td class="r">${Math.round(g.bal).toLocaleString()}</td>
                    <td class="r">${Math.round(g.totalRem).toLocaleString()}</td>
                    <td class="r" style="font-weight:700;">${Math.round(g.monthly).toLocaleString()}</td>
                    <td class="r">${Math.round(g.postGrace).toLocaleString()}</td>
                    <td class="r">${g.monthlyShare.toFixed(1)}%</td>
                    <td class="r">${g.weightedRate.toFixed(3)}%</td>
                    <td class="r">${g.balShare.toFixed(1)}%</td>
                  </tr>`).join('')}
                </tbody>
                <tfoot>
                  <tr>
                    <td>總計</td>
                    <td class="r">${t.activeCount}</td>
                    <td class="r">${Math.round(t.amount).toLocaleString()}</td>
                    <td class="r">${Math.round(t.bal).toLocaleString()}</td>
                    <td class="r">${Math.round(t.totalRem).toLocaleString()}</td>
                    <td class="r">${Math.round(t.monthly).toLocaleString()}</td>
                    <td class="r">${Math.round(t.postGrace).toLocaleString()}</td>
                    <td class="r">100.0%</td>
                    <td class="r">${t.weightedRate.toFixed(3)}%</td>
                    <td class="r">100.0%</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div class="mobile-only m-list">
              ${loanRes.byType.map(g => `
                <div class="m-card" style="box-shadow:none;background:var(--surface-2);">
                  <div class="m-card-head" style="margin-bottom:6px;">
                    <strong>${esc(g.type)} (${g.count} 筆)</strong>
                    <span class="badge badge-brand">${g.weightedRate.toFixed(3)}%</span>
                  </div>
                  <div class="m-kv-grid cols-3" style="margin-bottom:0;background:var(--surface);">
                    <div><div class="m-kv-lbl">待繳本金</div><div class="m-kv-val">${(g.bal / 10000).toFixed(1)}萬 (${g.balShare.toFixed(0)}%)</div></div>
                    <div><div class="m-kv-lbl">本月應繳</div><div class="m-kv-val">${fmtNT(g.monthly)}</div></div>
                    <div><div class="m-kv-lbl">寬限後</div><div class="m-kv-val">${fmtNT(g.postGrace)}</div></div>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </section>

      <!-- Strategy 2: Collapsible Carry Spread Guardrail & Idle Cash Decision Card -->
      ${(() => {
        const cs = computed.carrySpread;
        if (!cs) return '';
        const etfs = state.dividendConfig?.etfs || [];
        return `
        <section class="card">
          <button class="accordion-btn" data-toggle-acc="carrySpread" type="button" aria-expanded="${isCarryCollapsed ? 'false' : 'true'}">
            <div class="accordion-head-main">
              <div class="accordion-head-title">
                <span>🏦 閒置現金決策卡｜安全利差儀表</span>
                <span class="badge ${cs.badgeClass}">${esc(cs.verdictLabel)}</span>
              </div>
              <div class="accordion-head-sub tnum">最高息貸款 ${cs.planA.ratePct.toFixed(3)}% vs. ${cs.targetEtf ? `${esc(cs.targetEtf.code)} 稅後 ${cs.targetEtf.afterTaxYieldPct.toFixed(2)}%` : '配息 ETF'}｜淨利差 <strong class="${cs.spreadVsHighestPct >= cs.minSafeSpreadPct ? 'text-ok' : 'text-warn'}">${cs.spreadVsHighestPct >= 0 ? '+' : ''}${cs.spreadVsHighestPct.toFixed(2)}%</strong>（紅線 ${cs.minSafeSpreadPct.toFixed(1)}%）</div>
            </div>
            <span class="accordion-toggle-pill">${isCarryCollapsed ? '▼ 展開' : '▲ 收合'}</span>
          </button>

          <div class="accordion-body ${isCarryCollapsed ? 'collapsed' : ''}">
            <div class="card-sub" style="margin-bottom:10px;">扣除 54C 所得稅與二代健保 2.11% 後，實測「稅後淨殖利率 − 最高貸款利率」安全邊際</div>

            <div class="field-grid" style="margin-bottom:10px;">
              <div class="field">
                <label>試算閒置現金金額 (NT$)</label>
                <input type="number" step="10000" min="10000" class="editable" value="${cs.idleCash}" data-strategy-input="idleCashAmount" />
              </div>
              <div class="field">
                <label>對比目標配息 ETF</label>
                <select class="editable" data-strategy-input="carryTargetEtfCode">
                  ${etfs.map(e => `<option value="${esc(e.code)}" ${cs.targetEtf && cs.targetEtf.code === e.code ? 'selected' : ''}>${esc(e.code)} ${esc(e.name)} (${(e.estYieldPct || 0).toFixed(1)}%)</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>安全利差紅線 (%)</label>
                <input type="number" step="0.5" min="0" max="10" class="editable" value="${cs.minSafeSpreadPct}" data-strategy-input="minSafeSpreadPct" />
              </div>
            </div>

            <div class="btn-row" style="margin-bottom:12px;">
              ${[100000, 300000, 500000].map(amt => `<button type="button" class="btn btn-sm ${cs.idleCash === amt ? 'btn-primary' : ''}" data-set-strategy="idleCashAmount" data-val="${amt}">${amt / 10000} 萬</button>`).join('')}
              ${cs.defenseCashHint >= 10000 ? `<button type="button" class="btn btn-sm btn-soft" data-set-strategy="idleCashAmount" data-val="${cs.defenseCashHint}">帶入防禦現金池 (${fmtNT(cs.defenseCashHint)})</button>` : ''}
            </div>

            <div class="grid-2" style="margin-bottom:10px;">
              <div class="m-card" style="box-shadow:none;background:var(--surface-2);border-left:3px solid var(--ok);">
                <div class="m-card-head" style="margin-bottom:6px;">
                  <strong>🛡️ 方案 A｜提前還最高利率貸款</strong>
                  <span class="badge badge-ok">零波動・免稅確定</span>
                </div>
                <div style="font-size:0.78rem;color:var(--text-2);margin-bottom:8px;">${esc(cs.planA.label)}（有效利率 <strong>${cs.planA.ratePct.toFixed(3)}%</strong>）</div>
                <div class="m-kv-grid cols-2" style="margin-bottom:0;background:var(--surface);">
                  <div><div class="m-kv-lbl">每年確定省息</div><div class="m-kv-val text-ok">+${fmtNT(cs.planA.annualSave)}</div></div>
                  <div><div class="m-kv-lbl">3 年累計省息</div><div class="m-kv-val text-ok">+${fmtNT(cs.planA.threeYrSave)}</div></div>
                </div>
              </div>

              <div class="m-card" style="box-shadow:none;background:var(--surface-2);border-left:3px solid var(--brand-accent);">
                <div class="m-card-head" style="margin-bottom:6px;">
                  <strong>📈 方案 B｜投入 ${cs.targetEtf ? `${esc(cs.targetEtf.code)} ${esc(cs.targetEtf.name)}` : '配息 ETF'}</strong>
                  ${cs.targetEtf?.premDisc ? `<span class="badge ${cs.targetEtf.premDisc.badgeClass}">${esc(cs.targetEtf.premDisc.label)}</span>` : '<span class="badge badge-brand">需承受市價波動</span>'}
                </div>
                <div style="font-size:0.78rem;color:var(--text-2);margin-bottom:8px;">
                  約可買 <strong>${cs.planB.estShares.toLocaleString()} 股</strong>｜毛殖利率 ${cs.targetEtf ? cs.targetEtf.grossYieldPct.toFixed(2) : '0.00'}% → 稅後淨殖利率 <strong>${cs.targetEtf ? cs.targetEtf.afterTaxYieldPct.toFixed(2) : '0.00'}%</strong>
                </div>
                <div class="m-kv-grid cols-2" style="margin-bottom:0;background:var(--surface);">
                  <div><div class="m-kv-lbl">預估年稅後淨配息</div><div class="m-kv-val">${fmtNT(cs.planB.annualNetDiv)}</div></div>
                  <div><div class="m-kv-lbl">相對方案 A 淨利差/年</div><div class="m-kv-val ${cs.planB.netSpreadAnnualAmt >= 0 ? 'text-up' : 'text-danger'}">${cs.planB.netSpreadAnnualAmt >= 0 ? '+' : ''}${fmtNT(cs.planB.netSpreadAnnualAmt)}</div></div>
                </div>
              </div>
            </div>

            <div class="callout ${cs.spreadVsHighestPct >= cs.minSafeSpreadPct ? 'ok' : 'warn'}" style="margin-bottom:0;">
              <span style="font-size:0.79rem;">
                📊 <strong>安全利差讀數</strong>：對最高利率貸款淨利差 <strong>${cs.spreadVsHighestPct >= 0 ? '+' : ''}${cs.spreadVsHighestPct.toFixed(2)}%</strong>（對全體貸款加權利率 ${cs.weightedLoanRate.toFixed(2)}% 淨利差 <strong>${cs.spreadVsWeightedPct >= 0 ? '+' : ''}${cs.spreadVsWeightedPct.toFixed(2)}%</strong>）${cs.planB.marginalNhiAnnual > 0 ? `｜已計入預估二代健保 ${fmtNT(cs.planB.marginalNhiAnnual)}/年` : ''}。
              </span>
            </div>
          </div>
        </section>
        `;
      })()}

      <!-- Global Rate & Stress-Test Control Bar (Positioned at Bottom) -->
      ${renderGlobalControlBar(state, loanRes)}
    `;
  }

  // =========================================================================
  // SUB-TAB 2: CENTRAL BANK (CBC) LIVE MONITOR & RECORDS
  // =========================================================================
  function renderCbc(state, computed) {
    const cbc = state.cbcOnline;
    const latest = cbc.history?.[0];
    const diff = latest ? Number((latest.rate - state.loanParams.cbcBaseRate).toFixed(3)) : 0;
    const showHist = state.ui.accordions.cbcHistory;

    return `
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">🏛️ 中央銀行政策利率即時監控</h2>
            <div class="card-sub">來源：${esc(cbc.sourceName || '中央銀行官網')}｜最後更新：${esc(cbc.lastSyncedAt || state.syncConfig.lastSyncTime || '尚待同步')}</div>
          </div>
          <div class="btn-row">
            <button class="btn btn-sm btn-primary" data-action="sync-all">🔄 立即同步央行利率</button>
            <a class="btn btn-sm" href="https://www.cbc.gov.tw/tw/lp-640-1-1-20.html" target="_blank" rel="noopener noreferrer">🌐 央行官網</a>
          </div>
        </div>

        <div class="kpi-grid cols-4" style="margin-bottom:12px;">
          <div class="kpi-card">
            <div class="kpi-lbl">央行最新重貼現率</div>
            <div class="kpi-val tnum">${latest ? latest.rate.toFixed(3) + '%' : '—'}</div>
            <div class="kpi-sub">擔保 ${latest?.collateralRate ?? '—'}% · 短期 ${latest?.shortTermRate ?? '—'}%</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">最近一次調整</div>
            <div class="kpi-val tnum">${latest ? esc(latest.date) : '—'}</div>
            <div class="kpi-sub">${latest ? esc(latest.note || '') : '—'}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">與本表基準利率差異</div>
            <div class="kpi-val tnum ${diff > 0 ? 'text-danger' : (diff < 0 ? 'text-ok' : '')}">${diff > 0 ? '+' : ''}${diff.toFixed(3)}%</div>
            <div class="kpi-sub">本表基準 ${state.loanParams.cbcBaseRate.toFixed(3)}% (${(diff / 0.25).toFixed(2)} 碼)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">機動貸款累計調幅</div>
            <div class="kpi-val tnum">${computed.loanRes.rateAdj.effRatePct >= 0 ? '+' : ''}${computed.loanRes.rateAdj.effRatePct.toFixed(3)}%</div>
            <div class="kpi-sub">已套用 ${computed.loanRes.rateAdj.effSteps} 碼紀錄</div>
          </div>
        </div>

        ${diff !== 0 && latest ? `
          <div class="callout warn">
            <div><strong>🔔 偵測到央行利率異動：</strong>官網最新重貼現率為 <strong>${latest.rate.toFixed(3)}%</strong>（${latest.date}），與目前試算基準相差 <strong>${diff > 0 ? '+' : ''}${diff.toFixed(3)}%</strong>。</div>
            <div class="btn-row">
              <button class="btn btn-sm btn-primary" data-action="apply-latest-cbc" data-apply-loans="1">⚡ 更新基準並套用至機動貸款</button>
              <button class="btn btn-sm" data-action="apply-latest-cbc" data-apply-loans="0">僅更新參考基準</button>
            </div>
          </div>
        ` : ''}

        <!-- Latest CBC Policy Press Releases -->
        ${cbc.latestNews && cbc.latestNews.length ? `
          <div style="margin-bottom:12px;">
            <div style="font-size:0.84rem;font-weight:800;margin-bottom:6px;">📰 央行最新理監事與利率政策新聞稿</div>
            <div class="m-list" style="gap:6px;">
              ${cbc.latestNews.map(n => `
                <a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer" class="callout" style="margin-bottom:0;text-decoration:none;color:var(--text);">
                  <span style="font-weight:600;">${esc(n.title)}</span>
                  <span class="badge">${esc(n.date || '查看')}</span>
                </a>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Collapsible Historical Rate Table -->
        <button class="accordion-btn" data-toggle-acc="cbcHistory" type="button" aria-expanded="${showHist ? 'true' : 'false'}">
          <span>📜 歷次央行貼放利率調整清單 (共 ${cbc.history.length} 筆)</span>
          <span class="accordion-toggle-pill">${showHist ? '▲ 收合' : '▼ 展開'}</span>
        </button>
        <div class="accordion-body ${showHist ? '' : 'collapsed'}">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>生效日期</th>
                  <th class="r">重貼現率</th>
                  <th class="r">擔保放款</th>
                  <th class="r">短期融通</th>
                  <th class="r">幅度</th>
                  <th>匯入紀錄</th>
                </tr>
              </thead>
              <tbody>
                ${cbc.history.map((h, i) => `<tr>
                  <td style="font-weight:700;">${esc(h.date)}</td>
                  <td class="r" style="font-weight:800;">${Number(h.rate).toFixed(3)}%</td>
                  <td class="r">${h.collateralRate != null ? Number(h.collateralRate).toFixed(3) + '%' : '—'}</td>
                  <td class="r">${h.shortTermRate != null ? Number(h.shortTermRate).toFixed(3) + '%' : '—'}</td>
                  <td class="r"><span class="badge ${h.deltaPct > 0 ? 'badge-danger' : (h.deltaPct < 0 ? 'badge-ok' : '')}">${esc(h.note || '—')}</span></td>
                  <td>
                    <div class="btn-row" style="gap:4px;">
                      <button class="btn btn-sm" data-action="import-cbc-row" data-cbc-idx="${i}" data-apply="否">匯入</button>
                      <button class="btn btn-sm btn-soft" data-action="import-cbc-row" data-cbc-idx="${i}" data-apply="是">匯入並套用</button>
                    </div>
                  </td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Editable CBC Adjustment Log -->
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">📝 我的央行升降息套用紀錄</h2>
            <div class="card-sub">將「計入現有貸款」切換為「是」即可即時連動所有機動利率貸款</div>
          </div>
          <button class="btn btn-sm btn-primary" data-action="open-cbc-modal" data-rec-idx="-1">＋ 新增升降息紀錄</button>
        </div>

        <div class="m-list">
          ${state.cbcRecords.map((r, idx) => `
            <div class="m-card" style="box-shadow:none;background:var(--surface-2);">
              <div class="m-card-head" style="margin-bottom:6px;">
                <div>
                  <div class="m-card-title">
                    <span>${esc(r.date || '未填日期')}</span>
                    <span class="badge ${r.steps > 0 ? 'badge-danger' : (r.steps < 0 ? 'badge-ok' : '')}">${r.steps >= 0 ? '+' : ''}${r.steps} 碼 (${(r.steps * 0.25) >= 0 ? '+' : ''}${(r.steps * 0.25).toFixed(3)}%)</span>
                  </div>
                  <div class="m-card-sub">${esc(r.desc)} ${r.note ? `· ${esc(r.note)}` : ''}</div>
                </div>
                <span class="badge ${r.apply === '是' ? 'badge-brand' : ''}">${r.apply === '是' ? '⚡ 已套用' : '未套用'}</span>
              </div>
              <div class="m-actions">
                <button class="btn btn-sm ${r.apply === '是' ? 'btn-primary' : 'btn-soft'}" data-action="toggle-cbc-apply" data-rec-idx="${idx}">${r.apply === '是' ? '取消套用' : '⚡ 套用至機動貸款'}</button>
                <button class="btn btn-sm" data-action="open-cbc-modal" data-rec-idx="${idx}">✏️ 編輯</button>
                <button class="btn btn-sm btn-danger" data-action="delete-cbc-rec" data-rec-idx="${idx}">🗑️</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  // =========================================================================
  // SUB-TAB 3: CBC SENSITIVITY SIMULATOR (±2碼)
  // =========================================================================
  function renderSensitivity(state, computed) {
    const { loanRes } = computed;
    const t = loanRes.totals;
    const floatPct = t.bal > 0 ? (t.floatingBal / t.bal) * 100 : 0;
    const fixedPct = 100 - floatPct;
    const halfStepMonthly = Math.round((t.floatingBal * 0.00125) / 12);

    return `
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">📐 央行升/降息敏感度模擬器（點擊情境即時套用壓測）</h2>
            <div class="card-sub tnum">機動利率曝險本金 ${fmtNT(t.floatingBal)}（佔總本金 ${floatPct.toFixed(1)}%）｜每升息半碼月增約 ${fmtNT(halfStepMonthly)}（年增 ${fmtNT(halfStepMonthly * 12)}）</div>
          </div>
        </div>

        <!-- Floating vs Fixed Stacked Bar -->
        <div style="margin-bottom:16px;">
          <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:5px;">
            <span><strong>機動利率曝險</strong> ${fmtNT(t.floatingBal)} (${floatPct.toFixed(1)}%)</span>
            <span><strong>固定利率鎖定</strong> ${fmtNT(t.fixedBal)} (${fixedPct.toFixed(1)}%)</span>
          </div>
          <div style="display:flex;height:12px;border-radius:99px;overflow:hidden;background:var(--surface-3);">
            <div style="width:${floatPct.toFixed(1)}%;background:var(--loan-home);"></div>
            <div style="width:${fixedPct.toFixed(1)}%;background:var(--loan-revolve);"></div>
          </div>
        </div>

        <div class="desktop-only table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>利率變動情境</th>
                <th class="r">月繳變化</th>
                <th class="r">年利息變化</th>
                <th class="r">預估月繳總額</th>
                <th class="r">預估配息覆蓋率</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${loanRes.scenarios.map(sc => {
                const isCur = Number(state.loanParams.stressSteps) === sc.steps;
                return `<tr class="row-clickable ${isCur ? 'row-active' : ''}" data-action="set-stress-steps" data-steps="${sc.steps}">
                  <td style="font-weight:700;">${esc(sc.label)}</td>
                  <td class="r ${sc.deltaMonthly > 0 ? 'text-danger' : (sc.deltaMonthly < 0 ? 'text-ok' : '')}" style="font-weight:700;">${fmtSign(sc.deltaMonthly)}</td>
                  <td class="r ${sc.deltaAnnual > 0 ? 'text-danger' : (sc.deltaAnnual < 0 ? 'text-ok' : '')}">${fmtSign(sc.deltaAnnual)}</td>
                  <td class="r" style="font-weight:800;">${fmtNT(sc.estMonthly)}</td>
                  <td class="r ${sc.cov >= 120 ? 'text-ok' : (sc.cov >= 100 ? 'text-warn' : 'text-danger')}" style="font-weight:800;">${sc.cov.toFixed(1)}%</td>
                  <td><span class="badge ${isCur ? 'badge-brand' : ''}">${isCur ? '✓ 套用中' : '點擊套用'}</span></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="mobile-only m-list">
          ${loanRes.scenarios.map(sc => {
            const isCur = Number(state.loanParams.stressSteps) === sc.steps;
            return `<div class="m-card" style="cursor:pointer;${isCur ? 'border-color:var(--brand-accent);background:var(--brand-soft);' : ''}" data-action="set-stress-steps" data-steps="${sc.steps}">
              <div class="m-card-head" style="margin-bottom:6px;">
                <strong>${esc(sc.label)}</strong>
                <span class="badge ${isCur ? 'badge-brand' : ''}">${isCur ? '✓ 目前壓測' : '點擊套用'}</span>
              </div>
              <div class="m-kv-grid cols-3" style="margin-bottom:0;">
                <div><div class="m-kv-lbl">月繳變化</div><div class="m-kv-val ${sc.deltaMonthly > 0 ? 'text-danger' : (sc.deltaMonthly < 0 ? 'text-ok' : '')}">${fmtSign(sc.deltaMonthly)}</div></div>
                <div><div class="m-kv-lbl">預估月繳</div><div class="m-kv-val">${fmtNT(sc.estMonthly)}</div></div>
                <div><div class="m-kv-lbl">配息覆蓋率</div><div class="m-kv-val ${sc.cov >= 100 ? 'text-ok' : 'text-danger'}">${sc.cov.toFixed(1)}%</div></div>
              </div>
            </div>`;
          }).join('')}
        </div>
      </section>

      <!-- Global Rate & Stress-Test Control Bar (Positioned at Bottom) -->
      ${renderGlobalControlBar(state, loanRes)}
    `;
  }

  function render(state, computed, undoCount) {
    const sub = state.ui.subTabs.loans || 'loans';
    let body = '';
    if (sub === 'loans') body = renderLoans(state, computed, undoCount);
    else if (sub === 'cbc') body = renderCbc(state, computed);
    else body = renderSensitivity(state, computed);
    return renderSubTabs(sub) + body;
  }

  return { render };
})();
