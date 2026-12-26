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
    const cbcDiff = latestCbc ? Number((latestCbc.rate - state.loanParams.cbcBaseRate).toFixed(3)) : 0;

    const covColor = loanRes.coveragePct >= 120 ? '#34d399' : (loanRes.coveragePct >= 100 ? '#fbbf24' : '#f87171');
    const pnlColor = portSum.totalPnl >= 0 ? '#fca5a5' : '#6ee7b7';

    // Daily Action Center items (top 5 prioritized actionable tasks)
    const ac = actionCenter || { items: [], urgentCount: 0, totalCount: 0, allClear: true };
    const topActionItems = ac.items.slice(0, 5);
    const extraActionCount = Math.max(0, ac.items.length - topActionItems.length);

    const actionCenterHtml = `
      <section class="card action-center-card ${ac.allClear ? 'all-clear' : (ac.urgentCount > 0 ? 'has-urgent' : '')}">
        <div class="card-head" style="margin-bottom:${ac.allClear ? '6px' : '10px'};">
          <div>
            <h2 class="card-title">🎯 今日行動中心</h2>
            <div class="card-sub">集中顯示今天真正需要處理的減碼、蛛網、7日除息繳款、再平衡與備份提醒</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${backupReminder?.needsBackup ? `<button type="button" class="btn btn-sm btn-primary" data-action="quick-backup-json">⬇️ 一鍵備份</button>` : ''}
            <span class="badge ${ac.allClear ? 'badge-ok' : (ac.urgentCount > 0 ? 'badge-danger' : 'badge-brand')}">
              ${ac.allClear ? '✅ 今日無須操作' : `${ac.totalCount} 項待辦`}
            </span>
          </div>
        </div>
        ${ac.allClear ? `
          <div class="callout ok" style="margin-bottom:0;">
            <div>
              <strong>✅ 今日無須操作，紀律續抱</strong>
              <div style="font-size:0.76rem;color:var(--text-2);margin-top:2px;">持股防禦線、蛛網掛單、未來 7 日除息／繳款、再平衡門檻與本機備份皆在安全範圍。</div>
            </div>
            <button type="button" class="health-chip ${computed.dataHealth.status}" data-action="open-health">
              <span class="health-dot"></span>
              <span>${computed.dataHealth.status === 'ok' ? '資料健康' : `資料待檢(${computed.dataHealth.warningCount})`}</span>
            </button>
          </div>
        ` : `
          <div class="m-list" style="gap:7px;">
            ${topActionItems.map(item => {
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
                <span class="btn btn-sm ${item.action === 'quick-backup-json' ? 'btn-primary' : 'btn-soft'}" style="white-space:nowrap;flex-shrink:0;">${esc(item.ctaLabel || '前往 →')}</span>
              </div>`;
            }).join('')}
            ${extraActionCount > 0 ? `<div style="font-size:0.73rem;color:var(--text-3);text-align:right;padding-top:2px;">另有 ${extraActionCount} 項次要提醒，可於下方雷達或各分頁檢視</div>` : ''}
          </div>
        `}
      </section>
    `;

    // Combine alerts from BOTH systems
    const combinedAlerts = [];
    if (cbcDiff !== 0 && latestCbc) {
      combinedAlerts.push({
        badge: '🔔 央行利率異動',
        cls: 'badge-warn',
        title: `最新重貼現率 ${latestCbc.rate.toFixed(3)}% (${latestCbc.date})`,
        detail: `與本表基準 ${state.loanParams.cbcBaseRate.toFixed(3)}% 相差 ${cbcDiff > 0 ? '+' : ''}${cbcDiff}%，建議檢視機動貸款。`,
        action: `data-jump-tab="loans" data-jump-sub="cbc"`,
      });
    }
    if (clashRes.deficitMonths > 0) {
      combinedAlerts.push({
        badge: `🔴 ${clashRes.year} 有 ${clashRes.deficitMonths} 個缺口月`,
        cls: 'badge-danger',
        title: `${clashRes.year} 配息對撞提醒`,
        detail: `全年覆蓋率 ${clashRes.annualCovPct.toFixed(1)}%，年底水庫預估 ${fmtNT(clashRes.endingPool)}`,
        action: `data-jump-tab="clash" data-jump-sub="clash"`,
      });
    }
    if (clashRes.graceEndEvents.length > 0) {
      combinedAlerts.push({
        badge: '⚠️ 寬限期滿',
        cls: 'badge-warn',
        title: `${clashRes.year} 年將有貸款進入本息攤還`,
        detail: clashRes.graceEndEvents.slice(0, 2).join('、'),
        action: `data-jump-tab="clash" data-jump-sub="clash"`,
      });
    }
    portSum.alerts.forEach(a => {
      combinedAlerts.push({
        badge: a.sig.label,
        cls: a.sig.badgeClass,
        title: `${a.code} ${a.name}`,
        detail: a.detail,
        action: `data-jump-stock="${esc(a.stockId)}" data-jump-sub="${esc(a.targetSubTab)}"`,
      });
    });

    const tierDonut = window.Charts.renderDonutSvg(
      [
        { label: '核心長抱 (Core)', value: portSum.coreVal, color: 'var(--tier-core)' },
        { label: '波段防禦 (Defense)', value: portSum.defVal, color: 'var(--tier-def)' },
        { label: '蛛網套利 (Grid)', value: portSum.gridVal, color: 'var(--tier-grid)' },
      ],
      '台股市值',
      fmtWan(portSum.totalVal)
    );

    const loanDonut = window.Charts.renderDonutSvg(
      [
        { label: '一般房貸', value: loanRes.byType[0].bal, color: 'var(--loan-home)' },
        { label: '理財型房貸', value: loanRes.byType[1].bal, color: 'var(--loan-revolve)' },
        { label: '信用貸款', value: loanRes.byType[2].bal, color: 'var(--loan-credit)' },
      ],
      '待繳本金',
      fmtWan(loanRes.totals.bal)
    );

    return `
      <!-- Daily Action Center -->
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

      <!-- Unified Action Alerts -->
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">🚨 即時行動訊號與風險雷達</h2>
            <div class="card-sub">整合台股防禦減碼、蛛網破框、寬限期滿與央行利率異動提醒</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" class="health-chip ${computed.dataHealth.status}" data-action="open-health" title="檢視行情快照新鮮度、54C 完整度與除息日診斷">
              <span class="health-dot"></span>
              <span>${computed.dataHealth.status === 'ok' ? '資料健康' : `資料待檢 (${computed.dataHealth.warningCount})`}</span>
            </button>
            <span class="badge ${combinedAlerts.length ? 'badge-warn' : 'badge-ok'}">${combinedAlerts.length ? `${combinedAlerts.length} 項提醒` : '✅ 全數穩健'}</span>
          </div>
        </div>
        ${combinedAlerts.length ? `
          <div class="m-list">
            ${combinedAlerts.map(a => `
              <div class="callout" style="margin-bottom:0;cursor:pointer;" ${a.action}>
                <div style="min-width:0;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                    <span class="badge ${a.cls}">${esc(a.badge)}</span>
                    <strong>${esc(a.title)}</strong>
                  </div>
                  <div style="font-size:0.79rem;color:var(--text-2);">${esc(a.detail)}</div>
                </div>
                <span style="color:var(--brand-text);font-weight:700;font-size:0.8rem;white-space:nowrap;">前往處理 →</span>
              </div>
            `).join('')}
          </div>
        ` : `<div class="callout ok" style="margin-bottom:0;"><span>✅ 目前所有持股皆處於穩健區間，且現金流覆蓋率健康無缺口。</span></div>`}
        ${computed.dataHealth.status !== 'ok' ? `
          <div class="callout ${computed.dataHealth.status === 'danger' ? 'danger' : 'warn'}" style="margin-top:10px;margin-bottom:0;cursor:pointer;" data-action="open-health">
            <div style="min-width:0;">
              <strong>🩺 資料健康提醒（${computed.dataHealth.warningCount} 項）</strong>
              <div style="font-size:0.78rem;color:var(--text-2);margin-top:2px;">
                ${esc(computed.dataHealth.items.slice(0, 2).map(x => x.title).join(' · '))}${computed.dataHealth.items.length > 2 ? ' …' : ''}
              </div>
            </div>
            <span style="font-weight:700;font-size:0.79rem;white-space:nowrap;">查看診斷 →</span>
          </div>
        ` : ''}
      </section>

      <!-- Visual Charts Row -->
      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <h2 class="card-title">🥧 台股三層分艙結構</h2>
            <button class="btn btn-sm" data-jump-tab="stocks" data-jump-sub="holdings">管理持股</button>
          </div>
          ${tierDonut}
        </section>

        <section class="card">
          <div class="card-head">
            <h2 class="card-title">🏦 貸款結構與配息覆蓋</h2>
            <button class="btn btn-sm" data-jump-tab="loans" data-jump-sub="loans">管理貸款</button>
          </div>
          ${loanDonut}
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
            ${window.Charts.renderCoverageBars(loanRes.totals.monthly, loanRes.totals.postGrace, loanRes.kpiMonthlyDiv)}
          </div>
        </section>
      </div>
    `;
  }

  return { render };
})();
