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
  // SUB-TAB 1: 12-MONTH DIVIDEND x LOAN CASHFLOW CLASH
  // =========================================================================
  function renderClash(state, computed) {
    const { clashRes, loanRes } = computed;
    const cfg = state.dividendConfig;
    const isCompact = window.innerWidth < 900 || state.ui.forceMobile;
    const lv2Status = clashRes.firstLv2Month === 0
      ? '期初已達 Lv.2 防線'
      : (clashRes.firstLv2Month ? `${clashRes.firstLv2Month} 月跨過 Lv.2 防線` : '年底尚未達 Lv.2 防線');

    return `
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">💥 ${clashRes.year} 逐月配息 × 貸款扣款對撞儀表板</h2>
            <div class="card-sub">動態連動所有有效貸款寬限期、央行升息壓測 (${loanRes.rateAdj.totalFloatAdjPct >= 0 ? '+' : ''}${loanRes.rateAdj.totalFloatAdjPct.toFixed(3)}%) 與滾動現金水庫</div>
          </div>
        </div>

        <div class="field-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:12px;">
          <div class="field">
            <label>模擬年度</label>
            <select class="editable" data-divcfg="clashYear">
              <option value="2027" ${cfg.clashYear == 2027 ? 'selected' : ''}>2027 年</option>
              <option value="2028" ${cfg.clashYear == 2028 ? 'selected' : ''}>2028 年</option>
              <option value="2029" ${cfg.clashYear == 2029 ? 'selected' : ''}>2029 年 (寬限期滿觀察)</option>
              <option value="2030" ${cfg.clashYear == 2030 ? 'selected' : ''}>2030 年 (全額本息攤還)</option>
            </select>
          </div>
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

        <label class="check-label" style="margin-bottom:14px;">
          <input type="checkbox" ${cfg.deductNhiInClash ? 'checked' : ''} data-divcfg-bool="deductNhiInClash" />
          對撞時先扣除預估二代健保補充保費 (2.11%)
        </label>

        <div class="kpi-grid cols-4" style="margin-bottom:14px;">
          <div class="kpi-card">
            <div class="kpi-lbl">全年實拿配息入帳</div>
            <div class="kpi-val tnum text-ok">${fmtNT(clashRes.annualNetDiv)}</div>
            <div class="kpi-sub tnum">月均 ${fmtNT(clashRes.annualNetDiv / 12)} · 健保 ${fmtNT(clashRes.annualNhi)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">全年貸款應繳總額</div>
            <div class="kpi-val tnum">${fmtNT(clashRes.annualLoan)}</div>
            <div class="kpi-sub tnum">房貸 ${Math.round(clashRes.annualHome / 10000)}萬 · 理財 ${Math.round(clashRes.annualRevolve / 10000)}萬 · 信貸 ${Math.round(clashRes.annualCredit / 10000)}萬</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">全年淨現金流 / 覆蓋率</div>
            <div class="kpi-val tnum ${clashRes.annualNetCash >= 0 ? 'text-ok' : 'text-danger'}">${fmtSign(clashRes.annualNetCash)}</div>
            <div class="kpi-sub tnum">覆蓋率 ${clashRes.annualCovPct.toFixed(1)}% · 缺口月數 ${clashRes.deficitMonths} 個月</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">年底滾動現金水庫</div>
            <div class="kpi-val tnum">${fmtNT(clashRes.endingPool)}</div>
            <div class="kpi-sub">${lv2Status}</div>
          </div>
        </div>

        ${window.Charts.renderClashSvg(clashRes.months, clashRes.lv2Threshold, isCompact)}

        <div class="callout ${clashRes.deficitMonths > 0 ? 'warn' : 'ok'}" style="margin-top:14px;margin-bottom:0;">
          <div>
            <strong>💡 現金流判讀：</strong>
            ${clashRes.year} 年平均每月淨結餘 <strong>${fmtSign(clashRes.annualNetCash / 12)}</strong>，
            ${clashRes.graceEndEvents.length ? `本年度有貸款寬限期滿（${esc(clashRes.graceEndEvents.join('、'))}），月繳將跳升。` : '本年度無新增寬限期滿衝擊，建議同時切換至 2029 / 2030 年預演寬限期滿壓力測試。'}
          </div>
        </div>
      </section>

      <!-- Desktop 12-Month Table -->
      <section class="card desktop-only">
        <div class="card-head">
          <h2 class="card-title">📋 ${clashRes.year} 逐月配息對撞明細表</h2>
        </div>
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
              ${clashRes.months.map(m => `<tr>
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
                <td>${lv2Status}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <!-- Mobile 12-Month Clash Cards -->
      <div class="mobile-only m-list">
        ${clashRes.months.map(m => `
          <div class="m-card">
            <div class="m-card-head" style="margin-bottom:8px;">
              <div>
                <div class="m-card-title">${esc(m.ym)}</div>
                <div class="m-card-sub tnum">房貸 ${Math.round(m.payHome).toLocaleString()} · 理財 ${Math.round(m.payRevolve).toLocaleString()} · 信貸 ${Math.round(m.payCredit).toLocaleString()}</div>
              </div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;">
                ${m.badges.map(b => `<span class="badge ${b.cls}">${esc(b.text)}</span>`).join('')}
              </div>
            </div>
            <div class="m-kv-grid cols-4" style="margin-bottom:8px;">
              <div><div class="m-kv-lbl">實拿配息</div><div class="m-kv-val text-ok">${Math.round(m.netDiv).toLocaleString()}</div></div>
              <div><div class="m-kv-lbl">貸款應繳</div><div class="m-kv-val">${Math.round(m.totalLoanPay).toLocaleString()}</div></div>
              <div><div class="m-kv-lbl">淨現金流</div><div class="m-kv-val ${m.netCash >= 0 ? 'text-ok' : 'text-danger'}">${m.netCash >= 0 ? '+' : ''}${Math.round(m.netCash).toLocaleString()}</div></div>
              <div><div class="m-kv-lbl">累計水庫</div><div class="m-kv-val">${(m.runningPool / 10000).toFixed(1)}萬</div></div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <div class="progress-track" style="flex:1;"><div class="progress-fill" style="width:${Math.min(100, m.covPct).toFixed(0)}%;background:${m.covPct >= 100 ? 'var(--ok)' : 'var(--danger)'};"></div></div>
              <span class="tnum" style="font-size:0.75rem;font-weight:800;">覆蓋 ${m.covPct.toFixed(0)}%</span>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Strategy 1: Dynamic Cash Reserve Dual-Line Waterfall & Dual-Shock Stress Test -->
      ${(() => {
        const wf = computed.waterfall;
        if (!wf) return '';
        const st = wf.stress;
        return `
        <section class="card" style="margin-top:14px;">
          <div class="card-head">
            <div>
              <h2 class="card-title">💧 現金水庫雙防線・配息瀑布分流與雙殺壓測</h2>
              <div class="card-sub">Lv.1 生存線（${wf.lv1Months}個月貸款）× Lv.2 安全線（${wf.lv2Months}個月貸款）｜模擬「配息縮水＋央行升息」同時來襲</div>
            </div>
            <span class="badge ${wf.badgeClass}">${esc(wf.zoneLabel)}</span>
          </div>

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
              <span class="badge ${st.stressSafe ? 'badge-ok' : 'badge-danger'}">${st.runwayMonths === null ? '✅ 壓測下仍正向覆蓋' : `水庫可撐 ${st.runwayMonths} 個月`}</span>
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
        </section>
        `;
      })()}
    `;
  }

  // =========================================================================
  // SUB-TAB 2: DYNAMIC DIVIDEND CALENDAR & ETF PORTFOLIO
  // =========================================================================
  function renderCalendar(state, computed) {
    const { divRes } = computed;
    const cfg = state.dividendConfig;
    const etfs = cfg.etfs || [];

    return `
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">🗓️ 動態配息月曆與換股目標設定</h2>
            <div class="card-sub">最後配息同步：${esc(cfg.divLastSyncedAt || state.syncConfig.lastSyncTime || '尚未同步')}</div>
          </div>
          <div class="btn-row">
            <button class="btn btn-sm btn-primary" data-action="open-etf-modal" data-etf-idx="-1">＋ 新增配息標的</button>
            <button class="btn btn-sm" data-action="bridge-stocks-to-etfs" title="將台股戰情相同代號的張數同步至配息標的">🔗 同步戰情張數</button>
          </div>
        </div>

        <div class="field-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:12px;">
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

        <!-- ETF Parameter Chips -->
        <div class="etf-grid">
          ${etfs.map((e, idx) => `
            <div class="etf-chip">
              <div class="etf-chip-head">
                <div style="min-width:0;">
                  <strong style="font-size:0.92rem;">${esc(e.code)}</strong>
                  <span class="badge badge-brand">${freqLabel(e.months)}</span>
                  ${e.isJanOldBonus ? '<span class="badge badge-warn">1月雙領</span>' : ''}
                  <div class="text-muted" style="font-size:0.74rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(e.name)}</div>
                </div>
                <div class="btn-row" style="gap:4px;">
                  <button class="btn btn-sm" title="編輯標的" data-action="open-etf-modal" data-etf-idx="${idx}">✏️</button>
                  <button class="btn btn-sm btn-danger" title="刪除" data-action="delete-etf" data-etf-idx="${idx}">✕</button>
                </div>
              </div>
              <div class="field-grid" style="gap:8px;margin-bottom:6px;">
                <div class="field">
                  <label>原倉張數</label>
                  <input type="number" step="0.5" class="editable cell-input" value="${e.lots}" data-etf-inline="${idx}" data-field="lots" />
                </div>
                <div class="field">
                  <label>單次配息(元/股)</label>
                  <input type="number" step="0.001" class="editable cell-input" value="${e.divPerShare}" data-etf-inline="${idx}" data-field="divPerShare" />
                </div>
              </div>
              <div style="font-size:0.72rem;color:var(--text-3);display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;">
                <span>發放月: ${e.months.length === 12 ? '每月' : (e.months.join(',') || '無')} · <strong style="color:var(--brand-text);">54C ${e.c54Pct != null ? e.c54Pct.toFixed(1) + '%' : `${cfg.c54RatioPct}%(預設)`}</strong></span>
                <span class="tnum">${e.lastPrice ? `現價 ${e.lastPrice}` : ''} ${e.estYieldPct ? `· 殖利率 ${e.estYieldPct}%` : ''}</span>
              </div>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- 12-Month Summary Comparison -->
      <div class="kpi-grid cols-3">
        <div class="kpi-card">
          <div class="kpi-lbl">換股前舊倉年配息</div>
          <div class="kpi-val tnum">${fmtNT(divRes.preAnnual)}</div>
          <div class="kpi-sub tnum">月均 ${fmtNT(divRes.preMonthlyAvg)}（月波動 ${fmtNT(divRes.preMin)}～${fmtNT(divRes.preMax)}）</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">換股後常態年配息 (${esc(divRes.postTarget.code)})</div>
          <div class="kpi-val tnum text-ok">${fmtNT(divRes.postNormalAnnual)}</div>
          <div class="kpi-sub tnum">每月穩定 ${fmtNT(divRes.postMonthly)}（${cfg.postSwapLots406A} 張 × ${divRes.postTarget.divPerShare}）</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">2027 實領現金流 (含1月雙領)</div>
          <div class="kpi-val tnum" style="color:var(--brand-text)">${fmtNT(divRes.postActualAnnual)}</div>
          <div class="kpi-sub tnum">月均 ${fmtNT(divRes.postActualMonthlyAvg)} · 1月舊息紅利 ${fmtNT(divRes.janOldBonus)}</div>
        </div>
      </div>

      <!-- Desktop 12-Month Matrix -->
      <section class="card desktop-only">
        <div class="card-head">
          <h2 class="card-title">📅 12 個月動態配息月曆比較表</h2>
        </div>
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
              ${divRes.months.map(m => `<tr>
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
      </section>

      <!-- Mobile Monthly Dividend Cards -->
      <div class="mobile-only m-list">
        ${divRes.months.map(m => {
          const payers = etfs.filter(e => m.perEtf[e.code] > 0);
          return `<div class="m-card">
            <div class="m-card-head" style="margin-bottom:6px;">
              <strong>${m.month} 月配息</strong>
              <span class="tnum text-ok" style="font-weight:800;">實領 ${fmtNT(m.postActual)}</span>
            </div>
            <div class="m-kv-grid cols-3" style="margin-bottom:8px;">
              <div><div class="m-kv-lbl">換股前</div><div class="m-kv-val">${m.preSum.toLocaleString()}</div></div>
              <div><div class="m-kv-lbl">換後常態</div><div class="m-kv-val text-ok">${m.postNormal.toLocaleString()}</div></div>
              <div><div class="m-kv-lbl">常態差額</div><div class="m-kv-val ${m.diff >= 0 ? 'text-ok' : 'text-danger'}">${m.diff >= 0 ? '+' : ''}${m.diff.toLocaleString()}</div></div>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              ${payers.map(e => `<span class="badge">${esc(e.code)} ${m.perEtf[e.code].toLocaleString()}</span>`).join('') || '<span class="text-muted" style="font-size:0.75rem;">舊倉本月無配息</span>'}
            </div>
          </div>`;
        }).join('')}
      </div>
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

    const quickCodes = ['00878', '0056', '00713', '00919', '00929', '00940', '0050', '00981A', '2330'];

    return `
      <!-- Live Online 54C Query Box -->
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">🔍 線上即時查詢各標的配息 54C 占比</h2>
            <div class="card-sub">串接 TWSE e添富官方收益分配組成（113+ 檔台股 ETF）＋ FinMind 個股盈餘配息比，開啟即自動更新｜上次更新：${esc(cfg.c54LastSyncedAt || state.syncConfig.lastSyncTime || '自動同步')}</div>
          </div>
          <button class="btn btn-sm btn-primary" data-action="sync-all-54c">🔄 立即更新全部 54C 占比</button>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <input type="text" id="c54LookupInput" class="editable" style="flex:1 1 200px;" value="${esc(qCode)}" placeholder="輸入台股 / ETF 代號（如 00878、0056、00713、00940、00400A、2330）" />
          <button class="btn btn-primary" data-action="lookup-54c">🔍 線上查詢 54C</button>
        </div>
        <div class="btn-row" style="margin-bottom:${qRes ? '12px' : '0'};">
          <span class="text-muted" style="font-size:0.74rem;">快速查：</span>
          ${quickCodes.map(c => `<button class="btn btn-sm" data-action="quick-lookup-54c" data-code="${c}">${c}</button>`).join('')}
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
                  <button class="btn btn-sm btn-primary" data-action="apply-queried-54c" data-basis="avg">⚡ 套用年均 (${qRes.c54AvgPct}%)</button>
                  <button class="btn btn-sm btn-soft" data-action="apply-queried-54c" data-basis="latest">套用最新 (${qRes.c54LatestPct}%)</button>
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
                ⚠️ 證交所目前尚未揭露 <strong>${esc(qRes.code)}</strong> 的收益分配組成占比（例如新掛牌或尚未公告之主動式 ETF），稅務頁將自動先以「未揭露預設 54C (${cfg.c54RatioPct}%)」試算，待公告後開啟 App 即會自動更新填入。
              </div>
            `}
          </div>
        ` : ''}
      </section>

      <!-- Per-ETF 54C Composition & 2nd-Gen NHI Free-Lot Threshold Table -->
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">📊 各持股標的 54C 占比與二代健保免扣門檻</h2>
            <div class="card-sub">開啟 App 自動填入最新官方 54C，也可直接修改單檔占比；紅色=54C應稅、藍色=平準金、綠色=資本利得免稅</div>
          </div>
          <div class="btn-row">
            <select class="editable" style="width:auto;min-height:34px;font-size:0.8rem;" data-divcfg="c54SyncBasis" title="自動套用基準">
              <option value="avg" ${(cfg.c54SyncBasis || 'avg') === 'avg' ? 'selected' : ''}>自動帶入：近一年平均 54C（推薦）</option>
              <option value="latest" ${cfg.c54SyncBasis === 'latest' ? 'selected' : ''}>自動帶入：最新單期 54C</option>
            </select>
          </div>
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
              ${divRes.etfTaxDetails.map((d, idx) => {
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
          ${divRes.etfTaxDetails.map((d, idx) => {
            const overLimit = d.maxFreeLots !== null && d.lots > d.maxFreeLots;
            return `<div class="m-card" style="box-shadow:none;background:var(--surface-2);">
              <div class="m-card-head" style="margin-bottom:6px;">
                <div>
                  <div class="m-card-title">${esc(d.code)} ${esc(d.name)}</div>
                  <div class="m-card-sub">${esc(d.c54Source)} ${d.c54LatestPct !== null ? `· 最新 ${d.c54LatestPct}% / 年均 ${d.c54AvgPct}%` : ''}</div>
                </div>
                <span class="badge ${overLimit ? 'badge-danger' : 'badge-ok'}">${d.maxFreeLots === null ? '免健保' : `免扣≤${d.maxFreeLots}張`}</span>
              </div>
              <div style="margin-bottom:8px;">${renderCompBar(d.effC54Pct, d.eqPct, d.capPct)}</div>
              <div class="m-kv-grid cols-4" style="margin-bottom:0;background:var(--surface);">
                <div>
                  <div class="m-kv-lbl">套用 54C%</div>
                  <input type="number" min="0" max="100" step="0.5" class="editable cell-input" style="margin-top:2px;" value="${d.effC54Pct}" data-etf-c54="${idx}" />
                </div>
                <div><div class="m-kv-lbl">單次 54C</div><div class="m-kv-val">${d.single54C.toLocaleString()}</div></div>
                <div><div class="m-kv-lbl">全年 54C</div><div class="m-kv-val">${d.annual54C.toLocaleString()}</div></div>
                <div><div class="m-kv-lbl">年二代健保</div><div class="m-kv-val ${d.annualNhi > 0 ? 'text-warn' : 'text-ok'}">${d.annualNhi.toLocaleString()}</div></div>
              </div>
            </div>`;
          }).join('')}
        </div>
      </section>

      <!-- Tax & 2nd-Gen NHI Summary Table -->
      <section class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">🧾 2027 股利稅務與二代健保精算表</h2>
            <div class="card-sub">自動套用各標的線上 54C 占比精算 8.5% 抵減（每戶上限 8 萬）與單筆 54C+5A ≥ 2 萬元之 2.11% 二代健保</div>
          </div>
        </div>

        <div class="field-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:14px;">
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
            <div class="m-card" style="${idx === 2 ? 'border-color:var(--brand-accent);background:var(--brand-soft);' : ''}">
              <div class="m-card-head" style="margin-bottom:6px;">
                <strong>${esc(r.label)}</strong>
                <span class="badge ${r.netRefund >= 0 ? 'badge-ok' : 'badge-danger'}">${r.netRefund >= 0 ? '淨退稅 ' : '淨稅負 '}${fmtNT(Math.abs(r.netRefund))}</span>
              </div>
              <div class="m-kv-grid cols-4" style="margin-bottom:6px;">
                <div><div class="m-kv-lbl">總配息</div><div class="m-kv-val">${Math.round(r.totalDiv / 1000)}k</div></div>
                <div><div class="m-kv-lbl">54C (${r.effC54Pct.toFixed(0)}%)</div><div class="m-kv-val">${Math.round(r.taxable54C / 1000)}k</div></div>
                <div><div class="m-kv-lbl">8.5%抵減</div><div class="m-kv-val text-ok">${r.credit85.toLocaleString()}</div></div>
                <div><div class="m-kv-lbl">二代健保</div><div class="m-kv-val text-warn">${r.nhi.toLocaleString()}</div></div>
              </div>
              <div style="font-size:0.75rem;color:var(--text-2);">${esc(r.note)}</div>
            </div>
          `).join('')}
        </div>

        <div class="callout brand" style="margin-top:14px;margin-bottom:0;">
          <div>
            <strong>📌 實測 54C 節稅判讀：</strong>
            本表已直接讀取證交所官方收益分配組成；凡當期以「76 資本利得」或「收益平準金」配息為主的標的（54C 為 0%），不計入股利所得稅亦免扣 2.11% 二代健保。市值型標的若欲保留 8.5% 退稅額度給高息主力 ${esc(divRes.postTarget.code)}，可優先評估不配息型（如 009816）；1 月雙領舊息（${fmtNT(divRes.janOldBonus)}）則可優先注入現金水庫跨過 Lv.2 深熊防線（${fmtNT(cfg.lv2Threshold)}）。
          </div>
        </div>
      </section>
    `;
  }

  function render(state, computed, extra) {
    const sub = state.ui.subTabs.clash || 'clash';
    let body = '';
    if (sub === 'clash') body = renderClash(state, computed);
    else if (sub === 'calendar') body = renderCalendar(state, computed);
    else body = renderTax(state, computed, extra);
    return renderSubTabs(sub) + body;
  }

  return { render };
})();
