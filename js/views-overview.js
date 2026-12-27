/**
 * Tab 1: Unified Overview Command Center (總覽)
 * Combines Net Worth, Stock War Room alerts, Dividend Coverage, CBC Policy Rate,
 * 3-Tier Allocation Donut, Loan Structure Donut, and Quick Actions.
 */

window.ViewsOverview = (function () {
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmtNT(n) {
    return 'NT$' + Math.round(Number(n) || 0).toLocaleString();
  }
  function fmtWan(n) {
    return ((Number(n) || 0) / 10000).toFixed(1) + ' 萬';
  }
  function fmtSignNT(n) {
    const v = Math.round(Number(n) || 0);
    return (v >= 0 ? '+NT$' : '-NT$') + Math.abs(v).toLocaleString();
  }

  function render(state, computed) {
    const { portSum, divRes, loanRes, clashRes, actionCenter, backupReminder } = computed;
    const totalAssets = portSum.totalEquity + (Number(state.dividendConfig.initialPool) || 0);
    const netWorth = totalAssets - loanRes.totals.bal;
    const latestCbc = state.cbcOnline.history?.[0];

    const covColor = loanRes.coveragePct >= 120 ? '#34d399' : (loanRes.coveragePct >= 100 ? '#fbbf24' : '#f87171');
    const pnlColor = portSum.totalPnl >= 0 ? '#fca5a5' : '#6ee7b7';

    // Collapsible Daily Action Center (default collapsed; displays ALL pending items; supports marking done/deleting)
    const ac = actionCenter || { items: [], allItems: [], dismissedCount: 0, urgentCount: 0, totalCount: 0, allClear: true };
    const isCollapsed = state.ui?.accordions?.overviewActionCenter !== false;
    const accSub = ac.allClear
      ? (ac.dismissedCount > 0
        ? `✅ 今日 ${ac.dismissedCount} 項待辦已全數完成（點擊可展開或恢復顯示）`
        : '✅ 今日無須操作，持股防禦、蛛網、7日除息繳款與備份皆正常')
      : `尚有 ${ac.totalCount} 項待辦與建議操作${ac.urgentCount > 0 ? `（含 ${ac.urgentCount} 項優先提醒）` : ''}${ac.dismissedCount > 0 ? ` · 已完成 ${ac.dismissedCount} 項` : ''}｜點擊展開檢視`;

    const actionCenterHtml = `
      <section class="card action-center-card ${ac.allClear ? 'all-clear' : (ac.urgentCount > 0 ? 'has-urgent' : '')}">
        <button class="accordion-btn" data-toggle-acc="overviewActionCenter" type="button" aria-expanded="${isCollapsed ? 'false' : 'true'}">
          <div class="accordion-head-main">
            <div class="accordion-head-title" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span>🎯 今日行動中心</span>
              <span class="badge ${ac.allClear ? 'badge-ok' : (ac.urgentCount > 0 ? 'badge-danger' : 'badge-brand')}">
                ${ac.allClear ? (ac.dismissedCount > 0 ? '✅ 全部完成' : '✅ 無須操作') : `${ac.totalCount} 項待辦`}
              </span>
            </div>
            <div class="accordion-head-sub tnum">${esc(accSub)}</div>
          </div>
          <span class="accordion-toggle-pill">${isCollapsed ? '▼ 展開' : '▲ 收合'}</span>
        </button>

        <div class="accordion-body ${isCollapsed ? 'collapsed' : ''}">
          ${ac.allClear ? `
            <div class="callout ok" style="margin-bottom:0;">
              <div>
                <strong>${ac.dismissedCount > 0 ? '✅ 今日待辦已全部完成！' : '✅ 今日無須操作，紀律續抱'}</strong>
                <div style="font-size:0.76rem;color:var(--text-2);margin-top:2px;">
                  ${ac.dismissedCount > 0
                    ? `您今日已勾選完成／刪除 ${ac.dismissedCount} 項提醒，明日將依最新行情重新計算。`
                    : '持股防禦線、蛛網掛單、未來 7 日除息／繳款、配息對撞、再平衡門檻與本機備份皆在安全範圍。'}
                </div>
              </div>
              <div class="btn-row">
                ${ac.dismissedCount > 0 ? `<button type="button" class="btn btn-sm" data-action="restore-dismissed-actions">↺ 恢復已刪除 (${ac.dismissedCount})</button>` : ''}
                <button type="button" class="health-chip ${computed.dataHealth.status}" data-action="open-health">
                  <span class="health-dot"></span>
                  <span>${computed.dataHealth.status === 'ok' ? '資料健康' : `資料待檢(${computed.dataHealth.warningCount})`}</span>
                </button>
              </div>
            </div>
          ` : `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="text-muted" style="font-size:0.74rem;">共 ${ac.totalCount} 項待辦與建議操作（點擊項目跳轉處理，或點「✓ 完成」刪除顯示）</span>
              <div class="btn-row">
                ${backupReminder?.needsBackup ? `<button type="button" class="btn btn-sm btn-primary" data-action="quick-backup-json">⬇️ 一鍵備份</button>` : ''}
                ${ac.dismissedCount > 0 ? `<button type="button" class="btn btn-sm" data-action="restore-dismissed-actions">↺ 恢復 (${ac.dismissedCount})</button>` : ''}
              </div>
            </div>
            <div class="m-list" style="gap:7px;">
              ${ac.items.map(item => {
                const clickAttr = item.action
                  ? `data-action="${esc(item.action)}"`
                  : (item.jumpStockId
                    ? `data-jump-stock="${esc(item.jumpStockId)}" data-jump-sub="${esc(item.jumpSub || 'defense')}"`
                    : `data-jump-tab="${esc(item.jumpTab || 'overview')}" data-jump-sub="${esc(item.jumpSub || '')}"`);
                return `<div class="action-row sev-${esc(item.severity || 'info')}" ${clickAttr}>
                  <div class="action-row-main">
                    <div class="action-row-top">
                      <span class="badge ${esc(item.badgeClass || 'badge-brand')}">${esc(item.badge)}</span>
                      <span class="action-row-title">${esc(item.title)}</span>
                    </div>
                    <div class="action-row-sub tnum">${esc(item.subtitle)}</div>
                  </div>
                  <div class="action-row-ops">
                    <span class="btn btn-sm ${item.action === 'quick-backup-json' ? 'btn-primary' : 'btn-soft'}" style="white-space:nowrap;">${esc(item.ctaLabel || '前往 →')}</span>
                    <button type="button" class="btn btn-sm action-done-btn" data-dismiss-action-item="${esc(item.id)}" title="標記已完成並從今日清單刪除">✓ 完成</button>
                  </div>
                </div>`;
              }).join('')}
            </div>
          `}
        </div>
      </section>
    `;

    return `
      <!-- Collapsible Daily Action Center (Default Collapsed) -->
      ${actionCenterHtml}

      <!-- Unified Wealth Hero Card -->
      <section class="hero-card">
        <div class="hero-top">
          <div>
            <div class="hero-label">整合資產總覽 (台股淨值 + 現金水庫 − 貸款餘額)</div>
            <div class="hero-amount tnum">${fmtNT(netWorth)}</div>
            <div class="hero-sub tnum">
              總資產 ${fmtNT(totalAssets)}（台股 ${fmtWan(portSum.totalVal)} + 戰情現金 ${fmtWan(portSum.ledger.totalCashPool)} + 備援水庫 ${fmtWan(state.dividendConfig.initialPool)}）｜負債 ${fmtNT(loanRes.totals.bal)}
            </div>
          </div>
          <div class="btn-row">
            <button class="btn btn-sm" style="background:rgba(255,255,255,0.16);border-color:rgba(255,255,255,0.28);color:#fff;" data-action="sync-all">🔄 立即更新行情</button>
            <button class="btn btn-sm" style="background:rgba(255,255,255,0.16);border-color:rgba(255,255,255,0.28);color:#fff;" data-action="open-cloud-sync" title="手機與電腦雙向同步持股、貸款與帳本">☁️ 跨裝置同步</button>
            <button class="btn btn-sm" style="background:rgba(255,255,255,0.16);border-color:rgba(255,255,255,0.28);color:#fff;" data-action="copy-ai-brief" title="複製最新持股與五大類配置摘要給 AI 診斷（自動略過個人 Token）">🤖 複製給 AI</button>
            <button class="btn btn-sm" style="background:rgba(255,255,255,0.16);border-color:rgba(255,255,255,0.28);color:#fff;" data-action="open-calendar-export" data-preset="all">📅 匯出日曆</button>
            <button class="btn btn-sm" style="background:rgba(255,255,255,0.16);border-color:rgba(255,255,255,0.28);color:#fff;" data-action="open-settings">⚙️ 設定與備份</button>
          </div>
        </div>

        <div class="hero-grid">
          <div class="hero-metric">
            <div class="hero-metric-lbl">台股未實現損益 (${state.stocks.length}檔)</div>
            <div class="hero-metric-val tnum" style="color:${pnlColor}">${fmtSignNT(portSum.totalPnl)}</div>
            <div class="hero-metric-sub tnum">報酬率 ${portSum.totalRoiPct >= 0 ? '+' : ''}${portSum.totalRoiPct.toFixed(2)}%</div>
          </div>
          <div class="hero-metric">
            <div class="hero-metric-lbl">月配息貸款覆蓋率</div>
            <div class="hero-metric-val tnum" style="color:${covColor}">${loanRes.coveragePct.toFixed(1)}%</div>
            <div class="hero-metric-sub tnum">月配 ${fmtNT(loanRes.kpiMonthlyDiv)} / 月繳 ${fmtNT(loanRes.totals.monthly)}</div>
          </div>
          <div class="hero-metric">
            <div class="hero-metric-lbl">${clashRes.year} 年底水庫預估</div>
            <div class="hero-metric-val tnum">${fmtNT(clashRes.endingPool)}</div>
            <div class="hero-metric-sub tnum">年淨流 ${fmtSignNT(clashRes.annualNetCash)}</div>
          </div>
          <div class="hero-metric">
            <div class="hero-metric-lbl">央行利率 / 貸款加權利率</div>
            <div class="hero-metric-val tnum">${latestCbc ? latestCbc.rate.toFixed(3) : state.loanParams.cbcBaseRate.toFixed(3)}% / ${loanRes.totals.weightedRate.toFixed(2)}%</div>
            <div class="hero-metric-sub">寬限期後覆蓋率 ${loanRes.postGraceCoveragePct.toFixed(1)}%</div>
          </div>
        </div>
      </section>

      <!-- Quick Jump Strip -->
      <div class="kpi-grid cols-4">
        <div class="kpi-card" style="cursor:pointer" data-jump-tab="stocks" data-jump-sub="holdings">
          <div class="kpi-lbl"><span>📈 台股戰情持股</span><span class="badge badge-brand">${state.stocks.length} 檔</span></div>
          <div class="kpi-val tnum">${fmtNT(portSum.totalVal)}</div>
          <div class="kpi-sub">🔵接回 ${portSum.reentryAlerts || 0} · 🔴防禦 ${portSum.defenseAlerts} · 🟡破線 ${portSum.ma20Alerts} · 🟣破框 ${portSum.gridBreakAlerts}</div>
        </div>
        <div class="kpi-card" style="cursor:pointer" data-jump-tab="clash" data-jump-sub="clash">
          <div class="kpi-lbl"><span>💥 ${clashRes.year} 配息對撞</span><span class="badge ${clashRes.annualCovPct >= 100 ? 'badge-ok' : 'badge-danger'}">${clashRes.annualCovPct.toFixed(0)}%</span></div>
          <div class="kpi-val tnum">${fmtSignNT(clashRes.annualNetCash)}</div>
          <div class="kpi-sub">全年實拿配息 ${fmtNT(clashRes.annualNetDiv)}</div>
        </div>
        <div class="kpi-card" style="cursor:pointer" data-jump-tab="loans" data-jump-sub="loans">
          <div class="kpi-lbl"><span>🏦 貸款總控 (${loanRes.totals.activeCount}筆)</span><span class="badge">${loanRes.totals.weightedRate.toFixed(2)}%</span></div>
          <div class="kpi-val tnum">${fmtNT(loanRes.totals.monthly)}<span style="font-size:0.72rem;font-weight:600;color:var(--text-3)">/月</span></div>
          <div class="kpi-sub">寬限期滿 ${fmtNT(loanRes.totals.postGrace)}/月</div>
        </div>
        <div class="kpi-card" style="cursor:pointer" data-jump-tab="clash" data-jump-sub="tax">
          <div class="kpi-lbl"><span>🧾 2027 稅務預估</span><span class="badge badge-ok">${state.dividendConfig.taxRatePct}% 級距</span></div>
          <div class="kpi-val tnum ${divRes.taxRows[2].netRefund >= 0 ? 'text-ok' : 'text-danger'}">${fmtSignNT(divRes.taxRows[2].netRefund)}</div>
          <div class="kpi-sub">抵減 ${fmtNT(divRes.taxRows[2].credit85)} · 二代健保 ${fmtNT(divRes.taxRows[2].nhi)}</div>
        </div>
      </div>
    `;
  }

  return { render };
})();
