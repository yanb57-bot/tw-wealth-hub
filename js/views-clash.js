/**
 * Tab 3: Dividend x Loan Clash, Dynamic Dividend Calendar & Tax / 2nd-Gen NHI
 * 3 clean sub-tabs preserving 100% of loan_dashboard dividend/clash/tax features.
 */

window.ViewsClash = (function () {
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmtNT(n) {
    return 'NT$' + Math.round(Number(n) || 0).toLocaleString();
  }
  function fmtSign(n) {
    const v = Math.round(Number(n) || 0);
    return (v >= 0 ? '+NT$' : '-NT$') + Math.abs(v).toLocaleString();
  }
  function freqLabel(months) {
    const len = (months || []).length;
    if (len >= 12) return '月配';
    if (len === 4) return '季配';
    if (len === 2) return '半年配';
    if (len === 1) return '年配';
    return len > 0 ? `${len}次/年` : '不配息';
  }

  function renderSubTabs(active) {
    const tabs = [
      { id: 'clash', label: '💥 年度對撞' },
      { id: 'calendar', label: '🗓️ 配息月曆' },
      { id: 'tax', label: '🧾 稅務健保' },
    ];
    return `<div class="subtabs-wrap">
      <div class="subtabs">
        ${tabs.map(t => `<button class="subtab-btn ${active === t.id ? 'active' : ''}" data-subtab-group="clash" data-subtab="${t.id}">${t.label}</button>`).join('')}
      </div>
      <div class="btn-row">
        <button class="btn btn-sm btn-soft" data-action="open-calendar-export" data-preset="dividends">📅 匯出除息/配息日曆 (.ics)</button>
        <button class="btn btn-sm btn-soft" data-action="sync-all-deep">🔄 更新配息行情</button>
      </div>
    </div>`;
  }

  // =========================================================================
  // SUB-TAB 1: 12-MONTH DIVIDEND x LOAN CASHFLOW CLASH (3-LAYER MOBILE-FIRST)
  // =========================================================================
  function fmtSignedWan(n) {
    const v = Number(n) || 0;
    const sign = v >= 0 ? '+' : '-';
    const abs = Math.abs(v);
    if (abs >= 10000) return `${sign}${(abs / 10000).toFixed(1)}萬`;
    return `${sign}${Math.round(abs).toLocaleString()}`;
  }

  function renderClash(state, computed) {
    const { clashRes, loanRes } = computed;
    const cfg = state.dividendConfig;
    const isCompact = window.innerWidth < 900 || state.ui.forceMobile;
    const isChartCollapsed = state.ui.accordions.clashChart !== false;
    const isWaterfallCollapsed = state.ui.accordions.clashWaterfall !== false;
    const isSettingsCollapsed = state.ui.accordions.clashSettings !== false;
    const isTableCollapsed = Boolean(state.ui.accordions.clashTable);

    const lv2Status = clashRes.firstLv2Month === 0
      ? '期初已達 Lv.2 防線'
      : (clashRes.firstLv2Month ? `${clashRes.firstLv2Month} 月達 Lv.2 防線` : '年底未達 Lv.2 防線');
    const modeLabel = cfg.clashMode === 'postActual'
      ? '換股後實領'
      : (cfg.clashMode === 'postNormal' ? '換後常態月配' : '換股前舊倉');

    // Current Taipei year & month for highlighting "本月"
    let curYear = 0;
    let curMonth = 0;
    try {
      const tp = window.Defaults?.todayTaipei ? window.Defaults.todayTaipei() : new Date().toISOString().slice(0, 10);
      curYear = parseInt(tp.slice(0, 4), 10) || 0;
      curMonth = parseInt(tp.slice(5, 7), 10) || 0;
    } catch (_) {}

    const yearOpts = [
      { yr: 2027, tag: '含雙領' },
      { yr: 2028, tag: '常態年' },
      { yr: 2029, tag: '寬限觀察' },
      { yr: 2030, tag: '全額攤還' },
    ];

    return `
      <!-- LAYER 1: One-Tap Year Switcher + 2x2 Core KPIs + Concise Cashflow Summary -->
      <section class="card">
        <div class="clash-year-bar" role="tablist" aria-label="模擬年度切換">
          ${yearOpts.map(o => `
            <button type="button" class="clash-year-btn ${Number(cfg.clashYear) === o.yr ? 'active' : ''}" data-clash-year="${o.yr}">
              <span>${o.yr}</span>
              <small>${o.tag}</small>
            </button>
          `).join('')}
        </div>

        <div class="clash-kpi-2x2">
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">全年實拿配息</div>
            <div class="cal-kpi-cell-val tnum text-ok">${fmtNT(clashRes.annualNetDiv)}</div>
            <div class="cal-kpi-cell-sub tnum">月均 ${fmtNT(clashRes.annualNetDiv / 12)}${cfg.deductNhiInClash ? ` · 扣健保 ${fmtWan(clashRes.annualNhi)}` : ''}</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">全年貸款應繳</div>
            <div class="cal-kpi-cell-val tnum">${fmtNT(clashRes.annualLoan)}</div>
            <div class="cal-kpi-cell-sub tnum">房 ${Math.round(clashRes.annualHome / 10000)}萬 · 理 ${Math.round(clashRes.annualRevolve / 10000)}萬 · 信 ${Math.round(clashRes.annualCredit / 10000)}萬</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">全年淨流 / 覆蓋率</div>
            <div class="cal-kpi-cell-val tnum ${clashRes.annualNetCash >= 0 ? 'text-ok' : 'text-danger'}">${fmtSign(clashRes.annualNetCash)}</div>
            <div class="cal-kpi-cell-sub tnum">覆蓋 ${clashRes.annualCovPct.toFixed(1)}% · ${clashRes.deficitMonths > 0 ? `<span class="text-danger">缺口 ${clashRes.deficitMonths} 月</span>` : '全年無缺口'}</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">年底滾動水庫</div>
            <div class="cal-kpi-cell-val tnum">${fmtNT(clashRes.endingPool)}</div>
            <div class="cal-kpi-cell-sub">${esc(lv2Status)}</div>
          </div>
        </div>

        <div class="callout ${clashRes.deficitMonths > 0 || clashRes.graceEndEvents.length ? 'warn' : 'ok'}" style="margin-bottom:0;">
          <div style="font-size:0.78rem;" class="tnum">
            <strong>💡 ${clashRes.year} 現金流判讀：</strong>月均淨流 <strong>${fmtSign(clashRes.annualNetCash / 12)}</strong>（央行壓測 ${loanRes.rateAdj.totalFloatAdjPct >= 0 ? '+' : ''}${loanRes.rateAdj.totalFloatAdjPct.toFixed(3)}%）。
            ${clashRes.graceEndEvents.length ? `⚠️ 本年寬限期滿：<strong>${esc(clashRes.graceEndEvents.join('、'))}</strong>，點擊橘標月份檢視跳升細節。` : '本年無寬限期滿衝擊，可點上方 2029 / 2030 秒切預演。'}
          </div>
        </div>
      </section>

      <!-- LAYER 2: Interactive 3x4 (Mobile) / 4x3 (Desktop) 12-Month Clash Grid -->
      <section class="card">
        <div class="card-head" style="margin-bottom:10px;">
          <div>
            <h2 class="card-title">💥 ${clashRes.year} 全年 12 個月對撞方格</h2>
            <div class="card-sub">點擊任一月份，從底部滑出該月配息入帳、房貸/理財/信貸扣款拆解與累計水庫</div>
          </div>
          <span class="badge ${clashRes.deficitMonths > 0 ? 'badge-danger' : 'badge-ok'}">${clashRes.deficitMonths > 0 ? `缺口 ${clashRes.deficitMonths} 月` : '全年正向'}</span>
        </div>

        <div class="cal-grid-12">
          ${clashRes.months.map(m => {
            const isDeficit = m.netCash < 0;
            const isGrace = m.graceEndedLoans && m.graceEndedLoans.length > 0;
            const isCur = Number(clashRes.year) === curYear && m.month === curMonth;
            const barPct = Math.min(100, Math.max(4, Math.round(m.covPct)));
            let tagHtml = `<span style="font-size:0.65rem;color:var(--text-3);">${m.covPct.toFixed(0)}%</span>`;
            if (isGrace) tagHtml = '<span class="cal-tile-tag bonus">寬限滿</span>';
            else if (isDeficit) tagHtml = '<span class="cal-tile-tag danger">缺口</span>';
            else if (m.hasJanBonus) tagHtml = '<span class="cal-tile-tag bonus">雙領</span>';
            else if (isCur) tagHtml = '<span class="cal-tile-tag">本月</span>';

            return `<button type="button" class="cal-tile ${isDeficit ? 'is-deficit' : ''} ${isGrace ? 'is-grace' : ''} ${isCur ? 'is-current' : ''}" data-action="open-clash-month-modal" data-month="${m.month}" title="${esc(m.ym)} 淨流 ${fmtSign(m.netCash)}｜覆蓋 ${m.covPct.toFixed(1)}%（點擊看明細）">
              <div class="cal-tile-top">
                <span class="cal-tile-month">${m.month} 月</span>
                ${tagHtml}
              </div>
              <div class="cal-tile-amt tnum ${isDeficit ? 'neg' : ''}">${fmtSignedWan(m.netCash)}</div>
              <div class="cal-tile-meta tnum">
                <span>覆蓋 ${m.covPct.toFixed(0)}%</span>
                <span>庫 ${fmtWan(m.runningPool)}</span>
              </div>
              <div class="cal-tile-bar"><div class="cal-tile-bar-fill ${isDeficit ? 'danger' : ''}" style="width:${barPct}%;"></div></div>
            </button>`;
          }).join('')}
        </div>

        <!-- Optional Desktop Full 12-Month Clash Table (Collapsible) -->
        <div class="desktop-only loan-integrated-divider">
          <button class="accordion-btn" data-toggle-acc="clashTable" type="button" aria-expanded="${isTableCollapsed ? 'false' : 'true'}">
            <div class="accordion-head-main">
              <div class="accordion-head-title">📋 桌面版 ${clashRes.year} 逐月對撞完整明細表</div>
              <div class="accordion-head-sub">並列檢視配息、健保、一般房貸、理財房貸、信貸與累計水庫（點擊任一列開啟月份彈窗）</div>
            </div>
            <span class="accordion-toggle-pill">${isTableCollapsed ? '▼ 展開' : '▲ 收合'}</span>
          </button>
          <div class="accordion-body ${isTableCollapsed ? 'collapsed' : ''}">
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>月份</th>
                    <th class="r">預估配息</th>
                    <th class="r">二代健保</th>
                    <th class="r">實拿淨額</th>
                    <th class="r">一般房貸</th>
                    <th class="r">理財房貸</th>
                    <th class="r">信用貸款</th>
                    <th class="r">貸款應繳</th>
                    <th class="r">當月淨流</th>
                    <th class="r">覆蓋率</th>
                    <th class="r">累計水庫</th>
                    <th>狀態燈號</th>
                  </tr>
                </thead>
                <tbody>
                  ${clashRes.months.map(m => `<tr class="row-clickable" data-action="open-clash-month-modal" data-month="${m.month}">
                    <td style="font-weight:700;">${esc(m.ym)}</td>
                    <td class="r">${Math.round(m.grossDiv).toLocaleString()}</td>
                    <td class="r text-muted">${Math.round(m.estNhi).toLocaleString()}</td>
                    <td class="r text-ok" style="font-weight:700;">${Math.round(m.netDiv).toLocaleString()}</td>
                    <td class="r">${Math.round(m.payHome).toLocaleString()}</td>
                    <td class="r">${Math.round(m.payRevolve).toLocaleString()}</td>
                    <td class="r">${Math.round(m.payCredit).toLocaleString()}</td>
                    <td class="r" style="font-weight:700;">${Math.round(m.totalLoanPay).toLocaleString()}</td>
                    <td class="r ${m.netCash >= 0 ? 'text-ok' : 'text-danger'}" style="font-weight:800;">${m.netCash >= 0 ? '+' : ''}${Math.round(m.netCash).toLocaleString()}</td>
                    <td class="r">${m.covPct.toFixed(1)}%</td>
                    <td class="r" style="font-weight:700;">${Math.round(m.runningPool).toLocaleString()}</td>
                    <td>${m.badges.map(b => `<span class="badge ${b.cls}">${esc(b.text)}</span>`).join(' ')}</td>
                  </tr>`).join('')}
                </tbody>
                <tfoot>
                  <tr>
                    <td>全年合計</td>
                    <td class="r">${Math.round(clashRes.annualGrossDiv).toLocaleString()}</td>
                    <td class="r">${Math.round(clashRes.annualNhi).toLocaleString()}</td>
                    <td class="r text-ok">${Math.round(clashRes.annualNetDiv).toLocaleString()}</td>
                    <td class="r">${Math.round(clashRes.annualHome).toLocaleString()}</td>
                    <td class="r">${Math.round(clashRes.annualRevolve).toLocaleString()}</td>
                    <td class="r">${Math.round(clashRes.annualCredit).toLocaleString()}</td>
                    <td class="r">${Math.round(clashRes.annualLoan).toLocaleString()}</td>
                    <td class="r ${clashRes.annualNetCash >= 0 ? 'text-ok' : 'text-danger'}">${clashRes.annualNetCash >= 0 ? '+' : ''}${Math.round(clashRes.annualNetCash).toLocaleString()}</td>
                    <td class="r">${clashRes.annualCovPct.toFixed(1)}%</td>
                    <td class="r">${Math.round(clashRes.endingPool).toLocaleString()}</td>
                    <td>${esc(lv2Status)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </section>

      <!-- LAYER 3A: Collapsible 12-Month Dual-Bar & Cash Pool Trend Chart (Default Collapsed) -->
      <section class="card">
        <button class="accordion-btn" data-toggle-acc="clashChart" type="button" aria-expanded="${isChartCollapsed ? 'false' : 'true'}">
          <div class="accordion-head-main">
            <div class="accordion-head-title">📈 ${clashRes.year} 配息 vs. 貸款 & 滾動水庫走勢圖</div>
            <div class="accordion-head-sub tnum">全年覆蓋率 ${clashRes.annualCovPct.toFixed(1)}%｜年底水庫 ${fmtWan(clashRes.endingPool)}｜${esc(lv2Status)}</div>
          </div>
          <span class="accordion-toggle-pill">${isChartCollapsed ? '▼ 展開' : '▲ 收合'}</span>
        </button>
        <div class="accordion-body ${isChartCollapsed ? 'collapsed' : ''}">
          ${window.Charts.renderClashSvg(clashRes.months, clashRes.lv2Threshold, isCompact)}
        </div>
      </section>

      <!-- LAYER 3B: Collapsible Strategy 1 — Dynamic Cash Reserve Dual-Line Waterfall & Dual-Shock Stress Test -->
      ${(() => {
        const wf = computed.waterfall;
        if (!wf) return '';
        const st = wf.stress;
        const stressTag = st.runwayMonths === null ? '✅ 壓測仍正向覆蓋' : `水庫可撐 ${st.runwayMonths} 個月`;
        return `
        <section class="card">
          <button class="accordion-btn" data-toggle-acc="clashWaterfall" type="button" aria-expanded="${isWaterfallCollapsed ? 'false' : 'true'}">
            <div class="accordion-head-main">
              <div class="accordion-head-title">
                <span>💧 現金水庫雙防線・瀑布分流與雙殺壓測</span>
                <span class="badge ${wf.badgeClass}">${esc(wf.zoneLabel)}</span>
              </div>
              <div class="accordion-head-sub tnum">總水庫 ${fmtWan(wf.totalCashReserve)}（可撐 ${wf.reserveMonths} 個月）｜雙殺壓測（-${st.divHaircutPct}% / +${st.extraHikeSteps}碼）：${esc(stressTag)}</div>
            </div>
            <span class="accordion-toggle-pill">${isWaterfallCollapsed ? '▼ 展開' : '▲ 收合'}</span>
          </button>

          <div class="accordion-body ${isWaterfallCollapsed ? 'collapsed' : ''}">
            <div class="callout ${wf.zone === 'survival' ? 'danger' : (wf.zone === 'buffer' ? 'warn' : 'ok')}" style="margin-bottom:12px;">
              <div style="min-width:0;">
                <strong>目前總現金水庫 ${fmtNT(wf.totalCashReserve)}（可撐 ${wf.reserveMonths} 個月貸款｜備援 ${fmtNT(wf.backupPool)} + 戰情現金池 ${fmtNT(wf.stockCashPool)}）</strong>
                <div style="font-size:0.79rem;color:var(--text-2);margin-top:3px;">${esc(wf.ruleDesc)}</div>
              </div>
            </div>

            <div class="grid-2" style="margin-bottom:12px;">
              <div class="kpi-card" style="box-shadow:none;background:var(--surface-2);">
                <div class="kpi-lbl"><span>🛡️ Lv.1 生存防線 (${wf.lv1Months}個月)</span><strong class="tnum">${wf.lv1ProgressPct.toFixed(0)}%</strong></div>
                <div class="tnum" style="font-weight:800;font-size:0.95rem;margin:4px 0 6px;">目標 ${fmtNT(wf.lv1Amt)}</div>
                <div class="progress-track"><div class="progress-fill" style="width:${wf.lv1ProgressPct.toFixed(0)}%;background:${wf.lv1ProgressPct >= 100 ? 'var(--ok)' : 'var(--danger)'};"></div></div>
              </div>
              <div class="kpi-card" style="box-shadow:none;background:var(--surface-2);">
                <div class="kpi-lbl"><span>💎 Lv.2 充裕安全線 (${wf.lv2Months}個月)</span><strong class="tnum">${wf.lv2ProgressPct.toFixed(0)}%</strong></div>
                <div class="tnum" style="font-weight:800;font-size:0.95rem;margin:4px 0 6px;">目標 ${fmtNT(wf.lv2Amt)}${wf.surplusAboveLv2 > 0 ? `（超額 +${fmtNT(wf.surplusAboveLv2)}）` : ''}</div>
                <div class="progress-track"><div class="progress-fill" style="width:${wf.lv2ProgressPct.toFixed(0)}%;background:${wf.lv2ProgressPct >= 100 ? 'var(--ok)' : 'var(--warn)'};"></div></div>
              </div>
            </div>

            <div class="m-kv-grid cols-3" style="margin-bottom:14px;">
              <div>
                <div class="m-kv-lbl">本月結餘鎖入水庫 (${wf.split.toReservePct}%)</div>
                <div class="m-kv-val text-brand">${fmtNT(wf.allocToReserve)}</div>
              </div>
              <div>
                <div class="m-kv-lbl">滾入核心長抱艙 (${wf.split.toCorePct}%)</div>
                <div class="m-kv-val text-ok">${fmtNT(wf.allocToCore)}</div>
              </div>
              <div>
                <div class="m-kv-lbl">接回 / 還高利貸 (${wf.split.toOpportunityPct}%)</div>
                <div class="m-kv-val">${fmtNT(wf.allocToOpportunity)}</div>
              </div>
            </div>

            <div style="border-top:1px solid var(--border);padding-top:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                <strong style="font-size:0.86rem;">🌪️ 極端雙殺壓力測試（高息 ETF 降息 × 央行升息）</strong>
                <span class="badge ${st.stressSafe ? 'badge-ok' : 'badge-danger'}">${esc(stressTag)}</span>
              </div>

              <div class="grid-2" style="margin-bottom:10px;">
                <div>
                  <div style="font-size:0.74rem;color:var(--text-3);font-weight:700;margin-bottom:5px;">模擬配息縮水（目前 -${st.divHaircutPct}%）</div>
                  <div class="btn-row">
                    ${[0, 15, 20, 30].map(p => `<button type="button" class="btn btn-sm ${st.divHaircutPct === p ? 'btn-primary' : ''}" data-set-strategy="divHaircutPct" data-val="${p}">${p === 0 ? '無縮水' : `打${10 - p / 10}折 (-${p}%)`}</button>`).join('')}
                  </div>
                </div>
                <div>
                  <div style="font-size:0.74rem;color:var(--text-3);font-weight:700;margin-bottom:5px;">模擬央行額外升息（目前 +${st.extraHikeSteps} 碼 / +${st.extraHikePct.toFixed(2)}%）</div>
                  <div class="btn-row">
                    ${[0, 1, 2, 4].map(s => `<button type="button" class="btn btn-sm ${st.extraHikeSteps === s ? 'btn-primary' : ''}" data-set-strategy="extraHikeSteps" data-val="${s}">+${s} 碼</button>`).join('')}
                  </div>
                </div>
              </div>

              <div class="m-kv-grid cols-4" style="margin-bottom:0;">
                <div><div class="m-kv-lbl">壓測月配息</div><div class="m-kv-val">${fmtNT(st.stressedMonthlyDiv)}</div></div>
                <div><div class="m-kv-lbl">壓測月繳款</div><div class="m-kv-val">${fmtNT(st.stressedMonthlyLoan)}</div></div>
                <div><div class="m-kv-lbl">壓測月淨流</div><div class="m-kv-val ${st.stressedNetMonthly >= 0 ? 'text-ok' : 'text-danger'}">${st.stressedNetMonthly >= 0 ? '+' : ''}${fmtNT(st.stressedNetMonthly)}</div></div>
                <div><div class="m-kv-lbl">壓測覆蓋率</div><div class="m-kv-val ${st.stressedCovPct >= 100 ? 'text-ok' : 'text-danger'}">${st.stressedCovPct.toFixed(1)}%</div></div>
              </div>
            </div>
          </div>
        </section>
        `;
      })()}

      <!-- LAYER 3C: Collapsible Clash Simulation Parameters (Positioned at Bottom, Default Collapsed) -->
      <section class="card">
        <button class="accordion-btn" data-toggle-acc="clashSettings" type="button" aria-expanded="${isSettingsCollapsed ? 'false' : 'true'}">
          <div class="accordion-head-main">
            <div class="accordion-head-title">⚙️ 對撞模擬參數設定</div>
            <div class="accordion-head-sub tnum">${esc(modeLabel)}｜期初水庫 ${fmtWan(cfg.initialPool)}｜Lv.2 ${fmtWan(cfg.lv2Threshold)}｜${cfg.deductNhiInClash ? '含扣二代健保' : '未扣二代健保'}</div>
          </div>
          <span class="accordion-toggle-pill">${isSettingsCollapsed ? '▼ 展開' : '▲ 收合'}</span>
        </button>

        <div class="accordion-body ${isSettingsCollapsed ? 'collapsed' : ''}">
          <div class="field-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:10px;">
            <div class="field">
              <label>配息來源模式</label>
              <select class="editable" data-divcfg="clashMode">
                <option value="postActual" ${cfg.clashMode === 'postActual' ? 'selected' : ''}>換股後實領 (含2027/01雙領舊息)</option>
                <option value="postNormal" ${cfg.clashMode === 'postNormal' ? 'selected' : ''}>換股後常態月配</option>
                <option value="preSwap" ${cfg.clashMode === 'preSwap' ? 'selected' : ''}>換股前舊倉配息</option>
              </select>
            </div>
            <div class="field">
              <label>期初現金水庫 (元)</label>
              <input type="number" step="10000" class="editable" value="${cfg.initialPool}" data-divcfg="initialPool" />
            </div>
            <div class="field">
              <label>Lv.2 深熊防線門檻 (元)</label>
              <input type="number" step="10000" class="editable" value="${cfg.lv2Threshold}" data-divcfg="lv2Threshold" />
            </div>
          </div>

          <label class="check-label">
            <input type="checkbox" ${cfg.deductNhiInClash ? 'checked' : ''} data-divcfg-bool="deductNhiInClash" />
            對撞時先扣除預估二代健保補充保費 (2.11%)
          </label>
        </div>
      </section>
    `;
  }

  // =========================================================================
  // SUB-TAB 2: DYNAMIC DIVIDEND CALENDAR & ETF PORTFOLIO (3-LAYER MOBILE-FIRST)
  // =========================================================================
  function fmtWan(n) {
    const v = Number(n) || 0;
    if (v <= 0) return '0';
    if (v >= 10000) return `${(v / 10000).toFixed(1)}萬`;
    return Math.round(v).toLocaleString();
  }

  function renderCalendar(state, computed, extra = {}) {
    const { divRes } = computed;
    const cfg = state.dividendConfig;
    const etfs = cfg.etfs || [];
    const calMode = ['postActual', 'postNormal', 'preSwap'].includes(state.ui.calendarMode)
      ? state.ui.calendarMode
      : 'postActual';
    const isEtfListCollapsed = state.ui.accordions.divEtfList !== false;
    const isTargetCfgCollapsed = state.ui.accordions.divTargetCfg !== false;
    const isMatrixCollapsed = Boolean(state.ui.accordions.divMatrix);
    const expEtfSet = extra.expandedEtfCodes instanceof Set ? extra.expandedEtfCodes : new Set();
    const allEtfsExpanded = etfs.length > 0 && etfs.every(e => expEtfSet.has(e.code));

    // Current month in Asia/Taipei (1..12)
    let curMonth = 0;
    try {
      const tp = window.Defaults?.todayTaipei ? window.Defaults.todayTaipei() : new Date().toISOString().slice(0, 10);
      curMonth = parseInt(tp.slice(5, 7), 10) || 0;
    } catch (_) {
      curMonth = new Date().getMonth() + 1;
    }

    // Active mode summary figures
    const modeInfo = calMode === 'postActual'
      ? {
          label: '2027 實領',
          annual: divRes.postActualAnnual,
          monthlyAvg: divRes.postActualMonthlyAvg,
          thirdLbl: '1月雙領紅利',
          thirdVal: divRes.janOldBonus > 0 ? `+${fmtWan(divRes.janOldBonus)}` : '未計入',
          thirdSub: divRes.janOldBonus > 0 ? fmtNT(divRes.janOldBonus) : '可於底部設定開啟',
          thirdCls: divRes.janOldBonus > 0 ? 'text-warn' : 'text-muted',
          getMonthVal: m => m.postActual,
        }
      : (calMode === 'postNormal'
        ? {
            label: '換後常態',
            annual: divRes.postNormalAnnual,
            monthlyAvg: divRes.postMonthly,
            thirdLbl: `主力 ${divRes.postTarget.code}`,
            thirdVal: `${cfg.postSwapLots406A} 張`,
            thirdSub: `單次 ${divRes.postTarget.divPerShare} 元/股`,
            thirdCls: 'text-ok',
            getMonthVal: m => m.postNormal,
          }
        : {
            label: '換股前舊倉',
            annual: divRes.preAnnual,
            monthlyAvg: divRes.preMonthlyAvg,
            thirdLbl: '月配波動區間',
            thirdVal: `${fmtWan(divRes.preMin)}～${fmtWan(divRes.preMax)}`,
            thirdSub: `共 ${etfs.length} 檔舊倉標的`,
            thirdCls: '',
            getMonthVal: m => m.preSum,
          });

    const maxMonthVal = Math.max(1, ...divRes.months.map(m => modeInfo.getMonthVal(m)));

    // Upcoming ex-dividend / payout countdown banner (using live/estimated calendar events)
    let upcomingEvents = [];
    try {
      if (window.Engines?.collectCalendarEvents) {
        const allEv = window.Engines.collectCalendarEvents(state, {
          includeDividends: true,
          includeLoans: false,
          includeGraceEnd: false,
          includeEstimated: true,
          horizonDays: 60,
        });
        const todayStr = window.Defaults?.todayTaipei ? window.Defaults.todayTaipei() : new Date().toISOString().slice(0, 10);
        const todayMs = Date.parse(todayStr + 'T00:00:00Z');
        upcomingEvents = allEv.slice(0, 2).map(ev => {
          const evMs = Date.parse(ev.date + 'T00:00:00Z');
          const diffDays = Number.isFinite(evMs) && Number.isFinite(todayMs) ? Math.round((evMs - todayMs) / 86400000) : null;
          const kind = ev.category === 'ex_div' ? '除息' : '領息';
          const mmdd = ev.date ? ev.date.slice(5).replace('-', '/') : '';
          const dayTxt = diffDays === 0 ? '今天' : (diffDays === 1 ? '明天' : (diffDays > 1 ? `${diffDays}天後` : ''));
          return { code: ev.code || '', kind, mmdd, dayTxt, estimated: ev.estimated };
        });
      }
    } catch (_) {}

    // Frequency counts for collapsed ETF list summary
    const freqCounts = { m: 0, q: 0, other: 0 };
    etfs.forEach(e => {
      const len = (e.months || []).length;
      if (len >= 12) freqCounts.m++;
      else if (len === 4) freqCounts.q++;
      else freqCounts.other++;
    });

    return `
      <!-- LAYER 1: Compact Top Overview + Mode Switcher + Upcoming Dividend Countdown -->
      <section class="card">
        <div class="cal-mode-bar" role="tablist" aria-label="配息月曆顯示模式">
          <button type="button" class="cal-mode-btn ${calMode === 'postActual' ? 'active' : ''}" data-cal-mode="postActual">✨ 2027 實領</button>
          <button type="button" class="cal-mode-btn ${calMode === 'postNormal' ? 'active' : ''}" data-cal-mode="postNormal">🟢 換後常態</button>
          <button type="button" class="cal-mode-btn ${calMode === 'preSwap' ? 'active' : ''}" data-cal-mode="preSwap">📦 換股前舊倉</button>
        </div>

        <div class="cal-kpi-strip">
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">${esc(modeInfo.label)}年配息</div>
            <div class="cal-kpi-cell-val tnum text-ok">${fmtNT(modeInfo.annual)}</div>
            <div class="cal-kpi-cell-sub tnum">對比舊倉 ${modeInfo.annual - divRes.preAnnual >= 0 ? '+' : ''}${fmtWan(modeInfo.annual - divRes.preAnnual)}</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">月均入帳</div>
            <div class="cal-kpi-cell-val tnum">${fmtNT(modeInfo.monthlyAvg)}</div>
            <div class="cal-kpi-cell-sub tnum">${calMode === 'preSwap' ? '波動較大' : `常態 ${fmtWan(divRes.postMonthly)}/月`}</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">${esc(modeInfo.thirdLbl)}</div>
            <div class="cal-kpi-cell-val tnum ${modeInfo.thirdCls}">${esc(modeInfo.thirdVal)}</div>
            <div class="cal-kpi-cell-sub tnum">${esc(modeInfo.thirdSub)}</div>
          </div>
        </div>

        <div class="cal-upcoming-strip">
          <div class="cal-upcoming-items">
            <strong>🔔 近期除息/領息</strong>
            ${upcomingEvents.length
              ? upcomingEvents.map(u => `<span class="badge ${u.kind === '領息' ? 'badge-ok' : 'badge-brand'}">${esc(u.code)} ${u.kind} ${esc(u.mmdd)}${u.dayTxt ? ` (${u.dayTxt})` : ''}${u.estimated ? ' 估' : ''}</span>`).join('')
              : '<span class="text-muted">近 60 天無已公告除息或領息行程</span>'}
          </div>
          <button type="button" class="btn btn-sm" style="flex-shrink:0;" data-action="open-calendar-export" data-preset="dividends">📅 日曆</button>
        </div>
      </section>

      <!-- LAYER 2: Interactive 3x4 (Mobile) / 4x3 (Desktop) 12-Month Calendar Grid -->
      <section class="card">
        <div class="card-head" style="margin-bottom:10px;">
          <div>
            <h2 class="card-title">🗓️ 12 個月配息月曆（${esc(modeInfo.label)}）</h2>
            <div class="card-sub">點擊任一月份，從底部彈出該月逐檔明細、除息發放日與換股前後比較</div>
          </div>
          <span class="badge badge-brand">${esc(modeInfo.label)}</span>
        </div>

        <div class="cal-grid-12">
          ${divRes.months.map(m => {
            const val = modeInfo.getMonthVal(m);
            const pct = Math.min(100, Math.round((val / maxMonthVal) * 100));
            const payers = etfs.filter(e => m.perEtf[e.code] > 0);
            const isCur = m.month === curMonth;
            const isJanBonus = m.month === 1 && calMode === 'postActual' && cfg.includeJanDoubleBonus && divRes.janOldBonus > 0;
            const subRight = calMode === 'preSwap'
              ? `${payers.length} 檔`
              : (m.diff === 0 ? '持平' : `${m.diff > 0 ? '+' : '-'}${fmtWan(Math.abs(m.diff))}`);
            const subRightCls = calMode === 'preSwap' ? '' : (m.diff >= 0 ? 'text-ok' : 'text-danger');
            return `<button type="button" class="cal-tile ${isCur ? 'is-current' : ''} ${isJanBonus ? 'is-bonus' : ''}" data-action="open-div-month-modal" data-month="${m.month}" data-mode="${calMode}" title="${m.month}月 ${esc(modeInfo.label)} ${fmtNT(val)}（點擊查看明細）">
              <div class="cal-tile-top">
                <span class="cal-tile-month">${m.month} 月</span>
                ${isJanBonus
                  ? '<span class="cal-tile-tag bonus">雙領</span>'
                  : (isCur ? '<span class="cal-tile-tag">本月</span>' : `<span style="font-size:0.65rem;color:var(--text-3);">${payers.length}檔</span>`)}
              </div>
              <div class="cal-tile-amt tnum ${val <= 0 ? 'zero' : ''}">${fmtWan(val)}</div>
              <div class="cal-tile-meta tnum">
                <span>${isJanBonus || isCur ? `${payers.length}檔` : 'vs舊倉'}</span>
                <span class="${subRightCls}" style="font-weight:700;">${subRight}</span>
              </div>
              <div class="cal-tile-bar"><div class="cal-tile-bar-fill" style="width:${pct}%;"></div></div>
            </button>`;
          }).join('')}
        </div>

        <!-- Optional Desktop Full 12-Month Matrix (Collapsible) -->
        <div class="desktop-only loan-integrated-divider">
          <button class="accordion-btn" data-toggle-acc="divMatrix" type="button" aria-expanded="${isMatrixCollapsed ? 'false' : 'true'}">
            <div class="accordion-head-main">
              <div class="accordion-head-title">📅 桌面版完整 12 個月展開矩陣表</div>
              <div class="accordion-head-sub">並列檢視全部 ${etfs.length} 檔各月配息金額與全年合計</div>
            </div>
            <span class="accordion-toggle-pill">${isMatrixCollapsed ? '▼ 展開' : '▲ 收合'}</span>
          </button>
          <div class="accordion-body ${isMatrixCollapsed ? 'collapsed' : ''}">
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>月份</th>
                    ${etfs.map(e => `<th class="r">${esc(e.code)}</th>`).join('')}
                    <th class="r">換股前月總</th>
                    <th class="r">換後常態月總</th>
                    <th class="r">月差額</th>
                    <th class="r">2027實領</th>
                  </tr>
                </thead>
                <tbody>
                  ${divRes.months.map(m => `<tr class="row-clickable" data-action="open-div-month-modal" data-month="${m.month}" data-mode="${calMode}">
                    <td style="font-weight:700;">${m.month} 月</td>
                    ${etfs.map(e => `<td class="r ${m.perEtf[e.code] > 0 ? '' : 'text-muted'}">${m.perEtf[e.code] > 0 ? m.perEtf[e.code].toLocaleString() : '—'}</td>`).join('')}
                    <td class="r" style="font-weight:700;">${m.preSum.toLocaleString()}</td>
                    <td class="r text-ok" style="font-weight:700;">${m.postNormal.toLocaleString()}</td>
                    <td class="r ${m.diff >= 0 ? 'text-ok' : 'text-danger'}">${m.diff >= 0 ? '+' : ''}${m.diff.toLocaleString()}</td>
                    <td class="r" style="font-weight:800;">${m.postActual.toLocaleString()}</td>
                  </tr>`).join('')}
                </tbody>
                <tfoot>
                  <tr>
                    <td>全年合計</td>
                    ${etfs.map(e => `<td class="r">${divRes.months.reduce((a, b) => a + (b.perEtf[e.code] || 0), 0).toLocaleString()}</td>`).join('')}
                    <td class="r">${divRes.preAnnual.toLocaleString()}</td>
                    <td class="r text-ok">${divRes.postNormalAnnual.toLocaleString()}</td>
                    <td class="r">${(divRes.postNormalAnnual - divRes.preAnnual) >= 0 ? '+' : ''}${(divRes.postNormalAnnual - divRes.preAnnual).toLocaleString()}</td>
                    <td class="r">${divRes.postActualAnnual.toLocaleString()}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </section>

      <!-- LAYER 3A: Collapsible ETF Dividend List (Default Collapsed; Per-ETF Compact Rows Expand on Tap) -->
      <section class="card">
        <button class="accordion-btn" data-toggle-acc="divEtfList" type="button" aria-expanded="${isEtfListCollapsed ? 'false' : 'true'}">
          <div class="accordion-head-main">
            <div class="accordion-head-title">📋 我的配息標的清單（共 ${etfs.length} 檔）</div>
            <div class="accordion-head-sub tnum">月配 ${freqCounts.m}・季配 ${freqCounts.q}・半年/年配 ${freqCounts.other}｜點擊展開管理各檔張數與單次配息</div>
          </div>
          <span class="accordion-toggle-pill">${isEtfListCollapsed ? '▼ 展開' : '▲ 收合'}</span>
        </button>

        <div class="accordion-body ${isEtfListCollapsed ? 'collapsed' : ''}">
          <div class="m-cards-toolbar" style="margin-bottom:8px;">
            <div class="btn-row">
              <button type="button" class="btn btn-sm btn-primary" data-action="open-etf-modal" data-etf-idx="-1">＋ 新增標的</button>
              <button type="button" class="btn btn-sm" data-action="bridge-stocks-to-etfs" title="將台股戰情相同代號的張數同步至配息標的">🔗 同步張數</button>
            </div>
            <button type="button" class="btn btn-sm" data-toggle-all-etf-cards="${allEtfsExpanded ? 'collapse' : 'expand'}">${allEtfsExpanded ? '▴ 全部收合' : '▾ 展開全部'}</button>
          </div>

          <div class="m-list">
            ${etfs.map((e, idx) => {
              const isExp = expEtfSet.has(e.code);
              const singleAmt = Math.round((Number(e.lots) || 0) * 1000 * (Number(e.divPerShare) || 0));
              const c54Label = e.c54Pct != null ? `${e.c54Pct.toFixed(1)}%` : `${cfg.c54RatioPct}%(預設)`;
              const matchedStock = (state.stocks || []).find(s => s.code === e.code) || null;
              const trf = window.Engines.calcTotalReturnAndFill(e, state.stockLedger || [], matchedStock);
              const tr = trf.totalReturn;
              const fl = trf.fill;
              const fillBarPct = fl.progressPct !== null ? Math.max(fl.status === 'underwater' ? 6 : 0, Math.min(100, Math.round(fl.progressPct))) : 0;
              return `<div class="m-card collapsible ${isExp ? 'expanded' : ''}" style="box-shadow:none;background:var(--surface-2);">
                <button type="button" class="m-card-toggle" data-toggle-etf-card="${esc(e.code)}" aria-expanded="${isExp ? 'true' : 'false'}">
                  <div class="m-card-head" style="margin-bottom:0;align-items:center;">
                    <div style="min-width:0;">
                      <div class="m-card-title">
                        <span>${esc(e.code)} ${esc(e.name)}</span>
                        <span class="badge badge-brand">${freqLabel(e.months)}</span>
                        ${e.isJanOldBonus ? '<span class="badge badge-warn">1月雙領</span>' : ''}
                        ${fl.status !== 'none' ? `<span class="badge ${fl.badgeClass}">${esc(fl.shortLabel)}</span>` : ''}
                      </div>
                      <div class="m-card-sub tnum">
                        ${e.lots}張 × ${e.divPerShare}元 · 54C ${c54Label}${tr.hasHoldingBasis ? ` · 含息 <strong class="${tr.totalReturnAmt >= 0 ? 'text-up' : 'text-down'}">${tr.totalReturnPct >= 0 ? '+' : ''}${tr.totalReturnPct.toFixed(1)}%</strong>` : (tr.estAnnualYieldPct > 0 ? ` · 年殖利率 ${tr.estAnnualYieldPct.toFixed(1)}%` : '')}
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                      <span class="tnum text-ok" style="font-size:0.84rem;font-weight:800;">${fmtNT(singleAmt)}</span>
                      <span class="m-card-chevron" aria-hidden="true">▾</span>
                    </div>
                  </div>
                </button>

                ${isExp ? `
                  <div class="m-card-detail" style="padding-top:10px;border-top:1px dashed var(--border);">
                    <div class="tr-fill-box" style="background:var(--surface);">
                      <div class="tr-fill-head">
                        <strong style="font-size:0.76rem;">🔄 實質含息總報酬 & 填息進度</strong>
                        <span class="badge ${fl.badgeClass}">${esc(fl.shortLabel)}</span>
                      </div>
                      ${tr.hasHoldingBasis ? `
                        <div class="tr-fill-metrics tnum">
                          <span>價差 <strong class="${tr.pricePnl >= 0 ? 'text-up' : 'text-down'}">${tr.priceRoiPct >= 0 ? '+' : ''}${tr.priceRoiPct.toFixed(1)}%</strong> ＋ 息 <strong class="text-ok">+${tr.divYieldOnCostPct.toFixed(1)}%</strong></span>
                          <span class="${tr.totalReturnAmt >= 0 ? 'text-up' : 'text-down'}" style="font-weight:800;">含息 ${tr.totalReturnPct >= 0 ? '+' : ''}${tr.totalReturnPct.toFixed(1)}% (${fmtSign(tr.totalReturnAmt)})</span>
                        </div>
                        <div class="tr-fill-note tnum" style="margin-bottom:${fl.progressPct !== null ? '6px' : '2px'};">
                          ${esc(tr.divSourceLabel)} ${fmtNT(tr.divCash)} · 近1年每股 $${tr.trailingDivPerShare.toFixed(2)}（殖利率 ${tr.estAnnualYieldPct.toFixed(1)}%）
                        </div>
                      ` : `
                        <div class="tr-fill-note tnum" style="margin-bottom:${fl.progressPct !== null ? '6px' : '2px'};">
                          近1年每股配息 $${tr.trailingDivPerShare.toFixed(2)}（預估年殖利率 ${tr.estAnnualYieldPct.toFixed(1)}%）｜若同時加入「台股戰情」持股即可連動計算含息總報酬
                        </div>
                      `}
                      ${fl.progressPct !== null ? `
                        <div class="tr-fill-bar-wrap">
                          <div class="tr-fill-bar"><div class="tr-fill-bar-fill ${esc(fl.status)}" style="width:${fillBarPct}%;"></div></div>
                          <div class="tr-fill-note tnum">${esc(fl.detailText)}</div>
                        </div>
                      ` : `<div class="tr-fill-note tnum">${esc(fl.detailText)}</div>`}
                    </div>

                    <div class="field-grid" style="gap:8px;margin-bottom:8px;">
                      <div class="field">
                        <label>原倉張數</label>
                        <input type="number" step="0.5" class="editable cell-input" value="${e.lots}" data-etf-inline="${idx}" data-field="lots" />
                      </div>
                      <div class="field">
                        <label>單次配息 (元/股)</label>
                        <input type="number" step="0.001" class="editable cell-input" value="${e.divPerShare}" data-etf-inline="${idx}" data-field="divPerShare" />
                      </div>
                    </div>
                    <div style="font-size:0.74rem;color:var(--text-3);display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;margin-bottom:8px;" class="tnum">
                      <span>發放月：${e.months.length === 12 ? '每月' : (e.months.join(', ') || '無')}</span>
                      <span>${e.lastExDate ? `除息 ${esc(e.lastExDate)}` : ''}${e.lastPayDate ? ` · 發放 ${esc(e.lastPayDate)}` : ''}${e.lastPrice ? ` · 現價 ${e.lastPrice}` : ''}</span>
                    </div>
                    <div class="m-actions">
                      <button type="button" class="btn btn-sm btn-soft" data-action="open-etf-modal" data-etf-idx="${idx}">✏️ 完整編輯</button>
                      <button type="button" class="btn btn-sm btn-danger" data-action="delete-etf" data-etf-idx="${idx}">🗑️ 移除標的</button>
                    </div>
                  </div>
                ` : ''}
              </div>`;
            }).join('')}
          </div>
        </div>
      </section>

      <!-- LAYER 3B: Collapsible Swap Target & Sync Settings (Positioned at Bottom, Default Collapsed) -->
      <section class="card">
        <button class="accordion-btn" data-toggle-acc="divTargetCfg" type="button" aria-expanded="${isTargetCfgCollapsed ? 'false' : 'true'}">
          <div class="accordion-head-main">
            <div class="accordion-head-title">⚙️ 換股目標與配息同步設定</div>
            <div class="accordion-head-sub tnum">主力 ${esc(cfg.postSwapTargetCode)} × ${cfg.postSwapLots406A} 張｜${cfg.divSyncMode === 'avg' ? '年均配息' : '最新單次'}｜${cfg.includeJanDoubleBonus ? '含1月雙領' : '不含1月雙領'}｜同步 ${esc(cfg.divLastSyncedAt || state.syncConfig.lastSyncTime || '尚未同步')}</div>
          </div>
          <span class="accordion-toggle-pill">${isTargetCfgCollapsed ? '▼ 展開' : '▲ 收合'}</span>
        </button>

        <div class="accordion-body ${isTargetCfgCollapsed ? 'collapsed' : ''}">
          <div class="field-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:10px;">
            <div class="field">
              <label>換股目標主力月配標的</label>
              <select class="editable" data-divcfg="postSwapTargetCode">
                ${etfs.map(e => `<option value="${esc(e.code)}" ${e.code === cfg.postSwapTargetCode ? 'selected' : ''}>${esc(e.code)} ${esc(e.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>換股後目標張數</label>
              <input type="number" step="0.5" class="editable" value="${cfg.postSwapLots406A}" data-divcfg="postSwapLots406A" />
            </div>
            <div class="field">
              <label>線上同步配息採用值</label>
              <select class="editable" data-divcfg="divSyncMode">
                <option value="latest" ${cfg.divSyncMode === 'latest' ? 'selected' : ''}>最新單次配息</option>
                <option value="avg" ${cfg.divSyncMode === 'avg' ? 'selected' : ''}>近一年平均配息</option>
              </select>
            </div>
            <div class="field" style="justify-content:flex-end;">
              <label class="check-label"><input type="checkbox" ${cfg.includeJanDoubleBonus ? 'checked' : ''} data-divcfg-bool="includeJanDoubleBonus" /> 計入 2027/01 雙領 12 月舊息 (${fmtNT(divRes.janOldBonus)})</label>
              <label class="check-label" style="margin-top:4px;"><input type="checkbox" ${cfg.divAutoUpdateMonths ? 'checked' : ''} data-divcfg-bool="divAutoUpdateMonths" /> 同步時自動更新發放月份</label>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  // =========================================================================
  // SUB-TAB 3: TAX, LIVE 54C QUERY & PER-ETF 2ND-GEN NHI PRECISION TABLE
  // =========================================================================
  function renderCompBar(c54, eq, cap) {
    const p54 = Math.max(0, Math.min(100, Number(c54) || 0));
    const pEq = Math.max(0, Math.min(100 - p54, Number(eq) || 0));
    const pCap = Math.max(0, Math.min(100 - p54 - pEq, Number(cap) || 0));
    const pOth = Math.max(0, 100 - p54 - pEq - pCap);
    return `<div style="display:flex;height:7px;border-radius:99px;overflow:hidden;background:var(--surface-3);min-width:72px;" title="54C ${p54.toFixed(1)}% / 平準金 ${pEq.toFixed(1)}% / 資本利得 ${pCap.toFixed(1)}%">
      ${p54 > 0 ? `<div style="width:${p54}%;background:#ef4444;"></div>` : ''}
      ${pEq > 0 ? `<div style="width:${pEq}%;background:#3b82f6;"></div>` : ''}
      ${pCap > 0 ? `<div style="width:${pCap}%;background:#10b981;"></div>` : ''}
      ${pOth > 0 ? `<div style="width:${pOth}%;background:#94a3b8;"></div>` : ''}
    </div>`;
  }

  function renderTax(state, computed, extra = {}) {
    const { divRes } = computed;
    const cfg = state.dividendConfig;
    const usePerEtf = (cfg.c54CalcMode || 'perEtf') === 'perEtf';
    const qRes = extra.c54QueryResult || null;
    const qCode = extra.c54QueryCode || '';
    const isEtfListCollapsed = state.ui.accordions.taxEtfList !== false;
    // Keep 54C query box automatically expanded when there is an active lookup result
    const isQueryCollapsed = qRes ? false : (state.ui.accordions.taxQueryBox !== false);
    const isTaxSettingsCollapsed = state.ui.accordions.taxSettings !== false;
    const expTaxSet = extra.expandedTaxEtfCodes instanceof Set ? extra.expandedTaxEtfCodes : new Set();
    const details = divRes.etfTaxDetails || [];
    const allTaxEtfsExpanded = details.length > 0 && details.every(d => expTaxSet.has(d.code));

    const overLimitCount = details.filter(d => d.maxFreeLots !== null && d.lots > d.maxFreeLots).length;
    const mainRow = divRes.taxRows[2] || divRes.taxRows[0] || {
      label: '2027 實領', totalDiv: 0, effC54Pct: 0, taxable54C: 0, credit85: 0, incomeTax: 0, nhi: 0, netRefund: 0, hitCap: false, note: '',
    };
    const quickCodes = ['00878', '0056', '00713', '00919', '00929', '00940', '0050', '00981A', '2330'];

    return `
      <!-- LAYER 1: Top 2027 Tax & 2nd-Gen NHI Conclusion + 3-Scenario Comparison -->
      <section class="card">
        <div class="card-head" style="margin-bottom:10px;">
          <div>
            <h2 class="card-title">🧾 2027 股利稅務與二代健保精算總覽</h2>
            <div class="card-sub">綜所稅 ${cfg.taxRatePct}%｜${usePerEtf ? '逐檔實測 54C' : `統一 54C ${cfg.c54RatioPct}%`}｜單筆 54C+5A ≥ 2 萬扣 2.11%</div>
          </div>
          <span class="badge ${mainRow.netRefund >= 0 ? 'badge-ok' : 'badge-danger'}">${mainRow.netRefund >= 0 ? '淨退稅 ' : '淨稅負 '}${fmtNT(Math.abs(mainRow.netRefund))}</span>
        </div>

        <div class="clash-kpi-2x2">
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">2027 實領淨退稅 / 稅負</div>
            <div class="cal-kpi-cell-val tnum ${mainRow.netRefund >= 0 ? 'text-ok' : 'text-danger'}">${mainRow.netRefund >= 0 ? '+' : '-'}${fmtNT(Math.abs(mainRow.netRefund))}</div>
            <div class="cal-kpi-cell-sub tnum">應納綜所稅 ${fmtNT(mainRow.incomeTax)}</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">全年預估二代健保</div>
            <div class="cal-kpi-cell-val tnum ${mainRow.nhi > 0 ? 'text-warn' : 'text-ok'}">${fmtNT(mainRow.nhi)}</div>
            <div class="cal-kpi-cell-sub">${overLimitCount > 0 ? `⚠️ ${overLimitCount} 檔超過免扣張數` : '✅ 全數在免扣安全線內'}</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">8.5% 股利抵減額</div>
            <div class="cal-kpi-cell-val tnum text-ok">${fmtNT(mainRow.credit85)}</div>
            <div class="cal-kpi-cell-sub">${mainRow.hitCap ? '已達每戶 8 萬頂標' : '每戶上限 80,000'}</div>
          </div>
          <div class="cal-kpi-cell">
            <div class="cal-kpi-cell-lbl">應稅 54C 總額</div>
            <div class="cal-kpi-cell-val tnum">${fmtNT(mainRow.taxable54C)}</div>
            <div class="cal-kpi-cell-sub tnum">加權 54C ${mainRow.effC54Pct.toFixed(1)}% · 總息 ${fmtWan(mainRow.totalDiv)}</div>
          </div>
        </div>

        <div class="desktop-only table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>配息情境</th>
                <th class="r">預估總配息</th>
                <th class="r">加權 54C%</th>
                <th class="r">應稅 54C</th>
                <th class="r">8.5% 抵減 (上限8萬)</th>
                <th class="r">應納綜所稅</th>
                <th class="r">二代健保 2.11%</th>
                <th class="r">最終淨退稅 / 淨稅負</th>
                <th>決策判讀</th>
              </tr>
            </thead>
            <tbody>
              ${divRes.taxRows.map((r, idx) => `<tr class="${idx === 2 ? 'row-active' : ''}">
                <td style="font-weight:${idx === 2 ? '800' : '600'};">${esc(r.label)}</td>
                <td class="r">${r.totalDiv.toLocaleString()}</td>
                <td class="r">${r.effC54Pct.toFixed(1)}%</td>
                <td class="r">${r.taxable54C.toLocaleString()}</td>
                <td class="r text-ok">${r.credit85.toLocaleString()} ${r.hitCap ? '<span class="badge badge-warn">頂標</span>' : ''}</td>
                <td class="r">${r.incomeTax.toLocaleString()}</td>
                <td class="r text-warn">${r.nhi.toLocaleString()}</td>
                <td class="r ${r.netRefund >= 0 ? 'text-ok' : 'text-danger'}" style="font-weight:800;">${r.netRefund >= 0 ? '+' : ''}${r.netRefund.toLocaleString()}</td>
                <td style="font-size:0.78rem;color:var(--text-2);">${esc(r.note)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <div class="mobile-only m-list">
          ${divRes.taxRows.map((r, idx) => `
            <div class="m-card" style="padding:10px 11px;box-shadow:none;${idx === 2 ? 'border-color:var(--brand-accent);background:var(--brand-soft);' : 'background:var(--surface-2);'}">
              <div class="m-card-head" style="margin-bottom:6px;">
                <strong style="font-size:0.84rem;">${esc(r.label)}</strong>
                <span class="badge ${r.netRefund >= 0 ? 'badge-ok' : 'badge-danger'}">${r.netRefund >= 0 ? '淨退稅 ' : '淨稅負 '}${fmtNT(Math.abs(r.netRefund))}</span>
              </div>
              <div class="m-kv-grid cols-4" style="margin-bottom:5px;background:var(--surface);">
                <div><div class="m-kv-lbl">總配息</div><div class="m-kv-val">${Math.round(r.totalDiv / 1000)}k</div></div>
                <div><div class="m-kv-lbl">54C(${r.effC54Pct.toFixed(0)}%)</div><div class="m-kv-val">${Math.round(r.taxable54C / 1000)}k</div></div>
                <div><div class="m-kv-lbl">8.5%抵減</div><div class="m-kv-val text-ok">${r.credit85.toLocaleString()}</div></div>
                <div><div class="m-kv-lbl">二代健保</div><div class="m-kv-val text-warn">${r.nhi.toLocaleString()}</div></div>
              </div>
              <div style="font-size:0.73rem;color:var(--text-2);">${esc(r.note)}</div>
            </div>
          `).join('')}
        </div>

        <div class="callout brand" style="margin-top:12px;margin-bottom:0;">
          <div style="font-size:0.78rem;">
            <strong>📌 節稅判讀：</strong>凡以「76 資本利得／平準金」配息為主的標的（54C=0%），不計入股利所得亦免扣 2.11% 二代健保；主力 ${esc(divRes.postTarget.code)} 搭配低 54C 標的能最大化 8.5% 退稅額度。
          </div>
        </div>
      </section>

      <!-- LAYER 2: Collapsible Per-ETF 54C & 2nd-Gen NHI Free-Lot List (Default Collapsed; Compact Single Rows Expand on Tap) -->
      <section class="card">
        <button class="accordion-btn" data-toggle-acc="taxEtfList" type="button" aria-expanded="${isEtfListCollapsed ? 'false' : 'true'}">
          <div class="accordion-head-main">
            <div class="accordion-head-title">
              <span>📊 各標的 54C 占比與二代健保免扣門檻（${details.length} 檔）</span>
              <span class="badge ${overLimitCount > 0 ? 'badge-danger' : 'badge-ok'}">${overLimitCount > 0 ? `${overLimitCount} 檔超標` : '全數安全'}</span>
            </div>
            <div class="accordion-head-sub">自動帶入：${(cfg.c54SyncBasis || 'avg') === 'avg' ? '近一年平均 54C' : '最新單期 54C'}｜點擊展開檢視組成圖與微調單檔 54C%</div>
          </div>
          <span class="accordion-toggle-pill">${isEtfListCollapsed ? '▼ 展開' : '▲ 收合'}</span>
        </button>

        <div class="accordion-body ${isEtfListCollapsed ? 'collapsed' : ''}">
          <div class="m-cards-toolbar" style="margin-bottom:10px;flex-wrap:wrap;">
            <div class="btn-row">
              <button type="button" class="btn btn-sm btn-primary" data-action="sync-all-54c">🔄 更新全部 54C</button>
              <select class="editable" style="width:auto;min-height:30px;font-size:0.76rem;padding:2px 8px;" data-divcfg="c54SyncBasis" title="自動套用基準">
                <option value="avg" ${(cfg.c54SyncBasis || 'avg') === 'avg' ? 'selected' : ''}>自動帶入：年均 54C</option>
                <option value="latest" ${cfg.c54SyncBasis === 'latest' ? 'selected' : ''}>自動帶入：最新 54C</option>
              </select>
            </div>
            <button type="button" class="btn btn-sm mobile-only" data-toggle-all-tax-etfs="${allTaxEtfsExpanded ? 'collapse' : 'expand'}">${allTaxEtfsExpanded ? '▴ 全部收合' : '▾ 展開全部'}</button>
          </div>

          <div class="desktop-only table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>標的</th>
                  <th>來源 / 組成圖</th>
                  <th class="r">最新 / 年均 54C</th>
                  <th class="r">套用 54C (%)</th>
                  <th class="r">單次配息 / 54C</th>
                  <th class="r">免二代健保上限</th>
                  <th class="r">全年預估 54C</th>
                  <th class="r">全年二代健保</th>
                </tr>
              </thead>
              <tbody>
                ${details.map((d, idx) => {
                  const overLimit = d.maxFreeLots !== null && d.lots > d.maxFreeLots;
                  return `<tr>
                    <td>
                      <strong>${esc(d.code)}</strong> ${esc(d.name)}
                      ${d.isJanOldBonus ? '<span class="badge badge-warn">1月雙領</span>' : ''}
                      <div class="text-muted tnum" style="font-size:0.72rem;">${d.lots}張 × ${d.divPerShare}元 (${d.freqCount}次/年)</div>
                    </td>
                    <td style="min-width:130px;">
                      <span class="badge ${d.usingFallback ? 'badge-warn' : 'badge-ok'}">${esc(d.c54Source)}</span>
                      <div style="margin-top:4px;">${renderCompBar(d.effC54Pct, d.eqPct, d.capPct)}</div>
                    </td>
                    <td class="r tnum" style="font-size:0.76rem;">
                      ${d.c54LatestPct !== null ? `最新 ${d.c54LatestPct}%<div class="text-muted">年均 ${d.c54AvgPct}%</div>` : '<span class="text-muted">尚未揭露</span>'}
                    </td>
                    <td class="r" style="width:94px;">
                      <input type="number" min="0" max="100" step="0.5" class="editable cell-input" value="${d.effC54Pct}" data-etf-c54="${idx}" />
                    </td>
                    <td class="r tnum">
                      <div>${d.singlePayout.toLocaleString()}</div>
                      <div class="text-muted" style="font-size:0.72rem;">54C ${d.single54C.toLocaleString()}</div>
                    </td>
                    <td class="r tnum">
                      ${d.maxFreeLots === null
                        ? '<span class="badge badge-ok">無上限 (免扣)</span>'
                        : `<span class="badge ${overLimit ? 'badge-danger' : 'badge-ok'}">≤ ${d.maxFreeLots.toLocaleString()} 張</span>`}
                    </td>
                    <td class="r tnum" style="font-weight:700;">${d.annual54C.toLocaleString()}</td>
                    <td class="r tnum ${d.annualNhi > 0 ? 'text-warn' : 'text-ok'}" style="font-weight:700;">${d.annualNhi.toLocaleString()}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>

          <div class="mobile-only m-list">
            ${details.map((d, idx) => {
              const overLimit = d.maxFreeLots !== null && d.lots > d.maxFreeLots;
              const isExp = expTaxSet.has(d.code);
              return `<div class="m-card collapsible ${isExp ? 'expanded' : ''}" style="box-shadow:none;background:var(--surface-2);">
                <button type="button" class="m-card-toggle" data-toggle-tax-etf="${esc(d.code)}" aria-expanded="${isExp ? 'true' : 'false'}">
                  <div class="m-card-head" style="margin-bottom:5px;align-items:center;">
                    <div style="min-width:0;">
                      <div class="m-card-title">
                        <span>${esc(d.code)} ${esc(d.name)}</span>
                        <span class="badge ${overLimit ? 'badge-danger' : 'badge-ok'}">${d.maxFreeLots === null ? '免健保' : `免扣≤${d.maxFreeLots}張`}</span>
                      </div>
                      <div class="m-card-sub tnum">54C <strong>${d.effC54Pct}%</strong> · 年健保 <strong class="${d.annualNhi > 0 ? 'text-warn' : 'text-ok'}">${fmtNT(d.annualNhi)}</strong></div>
                    </div>
                    <span class="m-card-chevron" aria-hidden="true">▾</span>
                  </div>
                  ${renderCompBar(d.effC54Pct, d.eqPct, d.capPct)}
                </button>

                ${isExp ? `
                  <div class="m-card-detail" style="padding-top:10px;border-top:1px dashed var(--border);">
                    <div class="text-muted tnum" style="font-size:0.73rem;margin-bottom:8px;">
                      來源：${esc(d.c54Source)} ${d.c54LatestPct !== null ? `· 最新 ${d.c54LatestPct}% / 年均 ${d.c54AvgPct}%` : '· 尚未揭露（採預設）'} · ${d.lots}張 × ${d.divPerShare}元
                    </div>
                    <div class="m-kv-grid cols-4" style="margin-bottom:0;background:var(--surface);">
                      <div>
                        <div class="m-kv-lbl">套用 54C%</div>
                        <input type="number" min="0" max="100" step="0.5" class="editable cell-input" style="margin-top:2px;" value="${d.effC54Pct}" data-etf-c54="${idx}" />
                      </div>
                      <div><div class="m-kv-lbl">單次 54C</div><div class="m-kv-val">${d.single54C.toLocaleString()}</div></div>
                      <div><div class="m-kv-lbl">全年 54C</div><div class="m-kv-val">${d.annual54C.toLocaleString()}</div></div>
                      <div><div class="m-kv-lbl">年二代健保</div><div class="m-kv-val ${d.annualNhi > 0 ? 'text-warn' : 'text-ok'}">${d.annualNhi.toLocaleString()}</div></div>
                    </div>
                  </div>
                ` : ''}
              </div>`;
            }).join('')}
          </div>
        </div>
      </section>

      <!-- LAYER 3A: Collapsible Online 54C Lookup Tool (Default Collapsed unless Query Result Present) -->
      <section class="card">
        <button class="accordion-btn" data-toggle-acc="taxQueryBox" type="button" aria-expanded="${isQueryCollapsed ? 'false' : 'true'}">
          <div class="accordion-head-main">
            <div class="accordion-head-title">🔍 線上即時查詢任意標的 54C 占比</div>
            <div class="accordion-head-sub">TWSE e添富 113+ 檔 ETF ＋ FinMind 個股｜上次同步 ${esc(cfg.c54LastSyncedAt || state.syncConfig.lastSyncTime || '自動同步')}</div>
          </div>
          <span class="accordion-toggle-pill">${isQueryCollapsed ? '▼ 展開' : '▲ 收合'}</span>
        </button>

        <div class="accordion-body ${isQueryCollapsed ? 'collapsed' : ''}">
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <input type="text" id="c54LookupInput" class="editable" style="flex:1 1 200px;" value="${esc(qCode)}" placeholder="輸入台股 / ETF 代號（如 00878、0056、00713、00940、2330）" />
            <button type="button" class="btn btn-primary" data-action="lookup-54c">🔍 查詢 54C</button>
          </div>
          <div class="btn-row" style="margin-bottom:${qRes ? '12px' : '0'};">
            <span class="text-muted" style="font-size:0.74rem;">快速查：</span>
            ${quickCodes.map(c => `<button type="button" class="btn btn-sm" data-action="quick-lookup-54c" data-code="${c}">${c}</button>`).join('')}
          </div>

          ${qRes ? `
            <div class="callout brand" style="margin-bottom:0;flex-direction:column;align-items:stretch;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                <div>
                  <strong style="font-size:0.96rem;">${esc(qRes.code)} ${esc(qRes.name || '')}</strong>
                  <span class="badge badge-brand">${esc(qRes.source || '線上查詢')}</span>
                  ${qRes.latestExDate ? `<span class="text-muted" style="font-size:0.74rem;margin-left:6px;">最新除息 ${esc(qRes.latestExDate)}</span>` : ''}
                </div>
                ${qRes.c54LatestPct !== null && qRes.c54LatestPct !== undefined ? `
                  <div class="btn-row">
                    <button type="button" class="btn btn-sm btn-primary" data-action="apply-queried-54c" data-basis="avg">⚡ 套用年均 (${qRes.c54AvgPct}%)</button>
                    <button type="button" class="btn btn-sm btn-soft" data-action="apply-queried-54c" data-basis="latest">套用最新 (${qRes.c54LatestPct}%)</button>
                  </div>
                ` : ''}
              </div>

              ${qRes.c54LatestPct !== null && qRes.c54LatestPct !== undefined ? `
                <div class="m-kv-grid cols-4" style="margin:8px 0 6px;background:var(--surface);">
                  <div><div class="m-kv-lbl">最新單期 54C</div><div class="m-kv-val text-danger">${qRes.c54LatestPct}%</div></div>
                  <div><div class="m-kv-lbl">近一年平均 54C</div><div class="m-kv-val" style="color:var(--brand-text)">${qRes.c54AvgPct}%</div></div>
                  <div><div class="m-kv-lbl">收益平準金</div><div class="m-kv-val">${qRes.eqLatestPct ?? 0}%</div></div>
                  <div><div class="m-kv-lbl">76 資本利得</div><div class="m-kv-val text-ok">${qRes.capLatestPct ?? 0}%</div></div>
                </div>
                ${renderCompBar(qRes.c54AvgPct, qRes.eqAvgPct ?? qRes.eqLatestPct, qRes.capAvgPct ?? qRes.capLatestPct)}
                ${qRes.history && qRes.history.length ? `
                  <div style="margin-top:8px;font-size:0.75rem;color:var(--text-2);display:flex;flex-direction:column;gap:3px;">
                    <strong>近期官方配息組成明細（近 ${Math.min(6, qRes.history.length)} 期）：</strong>
                    ${qRes.history.slice(0, 6).map(h => `
                      <div class="tnum">• ${esc(h.exDate)} ${h.amt ? `配 ${h.amt} 元` : ''} → <strong>54C ${h.c54}%</strong>｜5A ${h.c5a ?? 0}%｜平準金 ${h.eq ?? 0}%｜資本利得 ${h.cap ?? 0}%</div>
                    `).join('')}
                  </div>
                ` : ''}
              ` : `
                <div style="font-size:0.82rem;color:var(--text-2);margin-top:6px;">
                  ⚠️ 證交所目前尚未揭露 <strong>${esc(qRes.code)}</strong> 的收益分配組成占比，將先以預設 54C (${cfg.c54RatioPct}%) 試算。
                </div>
              `}
            </div>
          ` : ''}
        </div>
      </section>

      <!-- LAYER 3B: Collapsible Tax Rate & 54C Parameters (Positioned at Bottom, Default Collapsed) -->
      <section class="card">
        <button class="accordion-btn" data-toggle-acc="taxSettings" type="button" aria-expanded="${isTaxSettingsCollapsed ? 'false' : 'true'}">
          <div class="accordion-head-main">
            <div class="accordion-head-title">⚙️ 綜所稅率與 54C 試算參數設定</div>
            <div class="accordion-head-sub tnum">綜所稅 ${cfg.taxRatePct}%｜${usePerEtf ? '逐檔實測 54C' : '全投組統一 54C'}｜未揭露預設 ${cfg.c54RatioPct}%</div>
          </div>
          <span class="accordion-toggle-pill">${isTaxSettingsCollapsed ? '▼ 展開' : '▲ 收合'}</span>
        </button>

        <div class="accordion-body ${isTaxSettingsCollapsed ? 'collapsed' : ''}">
          <div class="field-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));">
            <div class="field">
              <label>預估綜所稅邊際稅率 (%)</label>
              <input type="number" min="0" max="40" step="1" class="editable" value="${cfg.taxRatePct}" data-divcfg="taxRatePct" />
            </div>
            <div class="field">
              <label>54C 計算模式</label>
              <select class="editable" data-divcfg="c54CalcMode">
                <option value="perEtf" ${usePerEtf ? 'selected' : ''}>逐檔依線上實測 54C 精算（推薦）</option>
                <option value="uniform" ${!usePerEtf ? 'selected' : ''}>全部標的統一套用下方預設值</option>
              </select>
            </div>
            <div class="field">
              <label>${usePerEtf ? '尚未揭露標的之預設 54C (%)' : '全投組統一 54C 占比 (%)'}</label>
              <input type="number" min="0" max="100" step="5" class="editable" value="${cfg.c54RatioPct}" data-divcfg="c54RatioPct" />
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function render(state, computed, extra) {
    const sub = state.ui.subTabs.clash || 'clash';
    let body = '';
    if (sub === 'clash') body = renderClash(state, computed);
    else if (sub === 'calendar') body = renderCalendar(state, computed, extra);
    else body = renderTax(state, computed, extra);
    return renderSubTabs(sub) + body;
  }

  return { render };
})();
