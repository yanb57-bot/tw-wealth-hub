/**
 * Universal Bottom-Sheet / Modal Engine
 * Covers every editor, wizard, amortization schedule, sync settings, smart paste,
 * diagnostics, self-check, backup/legacy import, CSV export, and PWA install guide.
 */

window.Modals = (function () {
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

  let _onClose = null;

  function open({ title, bodyHtml, footHtml = '', wide = false, onMount = null, onClose = null }) {
    const bd = document.getElementById('sheetBackdrop');
    const panel = document.getElementById('sheetPanel');
    document.getElementById('sheetTitle').textContent = title;
    document.getElementById('sheetBody').innerHTML = bodyHtml;
    const footEl = document.getElementById('sheetFoot');
    footEl.innerHTML = footHtml;
    footEl.style.display = footHtml ? 'flex' : 'none';
    panel.classList.toggle('wide', Boolean(wide));
    bd.classList.add('open');
    document.body.style.overflow = 'hidden';
    _onClose = onClose;
    if (typeof onMount === 'function') onMount(document.getElementById('sheetBody'), footEl);
  }

  function close() {
    const bd = document.getElementById('sheetBackdrop');
    bd.classList.remove('open');
    document.body.style.overflow = '';
    if (typeof _onClose === 'function') {
      const fn = _onClose;
      _onClose = null;
      fn();
    }
  }

  // =========================================================================
  // 1. ADD / EDIT STOCK MODAL
  // =========================================================================
  function openStockModal(app, stockId) {
    const isEdit = Boolean(stockId);
    const s = isEdit
      ? app.state.stocks.find(x => x.id === stockId)
      : window.Defaults.normalizeStock({
          id: 'stk_' + Date.now(),
          code: '', name: '', type: 'ETF', market: '上市', category: 'ETF',
          shares: 1000, avgCost: 0, price: 20, refHigh: 22, ma20: 20, div: 0,
          corePct: 50, defPct: 30, gridPct: 20,
        });
    if (!s) return;

    open({
      title: isEdit ? `✏️ 編輯持股｜${s.code} ${s.name}` : '＋ 新增台股 / ETF 持股',
      bodyHtml: `
        <div class="field-grid">
          <div class="field">
            <label>股票 / ETF 代號</label>
            <div style="display:flex;gap:6px;">
              <input type="text" id="mStkCode" class="editable" value="${esc(s.code)}" placeholder="如 0050、00919、2330" />
              <button type="button" class="btn btn-sm btn-primary" id="mStkLookupBtn">🔍 查價</button>
            </div>
          </div>
          <div class="field">
            <label>名稱</label>
            <input type="text" id="mStkName" class="editable" value="${esc(s.name)}" placeholder="自動填入" />
          </div>
          <div class="field">
            <label>商品類型</label>
            <select id="mStkType" class="editable">
              <option value="ETF" ${s.type === 'ETF' ? 'selected' : ''}>ETF (0.1%證交稅)</option>
              <option value="STOCK" ${s.type === 'STOCK' ? 'selected' : ''}>個股 (0.3%證交稅)</option>
            </select>
          </div>
          <div class="field">
            <label>市場別</label>
            <select id="mStkMarket" class="editable">
              <option value="上市" ${s.market === '上市' ? 'selected' : ''}>上市 (TWSE)</option>
              <option value="上櫃" ${s.market === '上櫃' ? 'selected' : ''}>上櫃 (TPEx)</option>
            </select>
          </div>
          <div class="field">
            <label>持有股數 (1張=1000股)</label>
            <input type="number" id="mStkShares" class="editable" value="${s.shares}" min="0" step="100" />
          </div>
          <div class="field">
            <label>平均成本 (元)</label>
            <input type="number" id="mStkAvgCost" class="editable" value="${s.avgCost}" min="0" step="0.05" />
          </div>
          <div class="field">
            <label>目前現價 (元)</label>
            <input type="number" id="mStkPrice" class="editable" value="${s.price}" min="0.01" step="0.05" />
          </div>
          <div class="field">
            <label>區間參考高點 H</label>
            <input type="number" id="mStkRefHigh" class="editable" value="${s.refHigh}" min="0.01" step="0.05" />
          </div>
          <div class="field">
            <label>20日均線 (20MA)</label>
            <input type="number" id="mStkMa20" class="editable" value="${s.ma20}" min="0" step="0.05" />
          </div>
          <div class="field">
            <label>最近除息金額 D</label>
            <input type="number" id="mStkDiv" class="editable" value="${s.div}" min="0" step="0.001" />
          </div>
          <div class="field">
            <label>除息日期</label>
            <input type="date" id="mStkExDate" class="editable" value="${esc(s.exDate)}" />
          </div>
          <div class="field">
            <label>分類標籤</label>
            <input type="text" id="mStkCat" class="editable" value="${esc(s.category)}" placeholder="高息防禦/科技權值" />
          </div>
          <div class="field">
            <label>⚖️ 再平衡資產類型</label>
            <select id="mStkBucket" class="editable">
              <option value="" ${!s.assetBucket ? 'selected' : ''}>自動判定 (${esc((window.Engines.ASSET_BUCKET_DEFS.find(b => b.id === window.Engines.classifyAssetBucket({ ...s, assetBucket: '' })) || {}).label || '大盤市值')})</option>
              ${(window.Engines.ASSET_BUCKET_DEFS || []).map(b => `<option value="${esc(b.id)}" ${s.assetBucket === b.id ? 'selected' : ''}>${esc(b.label)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="callout" style="margin-top:12px;">
          <div style="width:100%;">
            <div style="font-weight:800;margin-bottom:8px;">🔀 股票分割 / 反分割還原</div>
            <div class="field-grid" style="grid-template-columns:1fr 1fr auto;align-items:end;">
              <div class="field"><label>分割倍數 (如 1拆4 填 4)</label><input type="number" id="mStkSplit" class="editable" value="${s.splitRatio}" step="0.5" min="0.1" /></div>
              <div class="field"><label>分割生效日</label><input type="date" id="mStkSplitDate" class="editable" value="${esc(s.splitDate)}" /></div>
              <button type="button" class="btn btn-sm btn-soft" id="mStkApplySplitBtn">一鍵還原庫存與高點</button>
            </div>
          </div>
        </div>

        <div class="field-grid" style="grid-template-columns:repeat(3,1fr);">
          <div class="field"><label>核心艙 %</label><input type="number" id="mStkCore" class="editable" value="${s.corePct}" min="0" max="100" /></div>
          <div class="field"><label>防禦艙 %</label><input type="number" id="mStkDef" class="editable" value="${s.defPct}" min="0" max="100" /></div>
          <div class="field"><label>蛛網艙 % (自動)</label><input type="number" id="mStkGrid" value="${s.gridPct}" readonly /></div>
        </div>
      `,
      footHtml: `
        ${isEdit && app.state.stocks.length > 1 ? `<button type="button" class="btn btn-danger" style="margin-right:auto;" id="mStkDelBtn">🗑️ 刪除此持股</button>` : ''}
        <button type="button" class="btn" id="mCloseBtn">取消</button>
        <button type="button" class="btn btn-primary" id="mStkSaveBtn">💾 儲存持股</button>
      `,
      onMount(body, foot) {
        const updateGridPct = () => {
          const c = Math.max(0, Math.min(100, Number(body.querySelector('#mStkCore').value) || 0));
          const d = Math.max(0, Math.min(100 - c, Number(body.querySelector('#mStkDef').value) || 0));
          body.querySelector('#mStkGrid').value = Math.max(0, 100 - c - d);
        };
        body.querySelector('#mStkCore').addEventListener('input', updateGridPct);
        body.querySelector('#mStkDef').addEventListener('input', updateGridPct);

        body.querySelector('#mStkLookupBtn').addEventListener('click', async () => {
          const code = body.querySelector('#mStkCode').value.trim().toUpperCase();
          if (!code) return app.toast('請先輸入股票代號', 'warn');
          const btn = body.querySelector('#mStkLookupBtn');
          btn.disabled = true; btn.textContent = '查詢中…';
          try {
            const res = await window.LiveSync.lookupSymbol(code, app.state);
            body.querySelector('#mStkCode').value = res.code;
            body.querySelector('#mStkName').value = res.name;
            body.querySelector('#mStkType').value = res.type;
            body.querySelector('#mStkMarket').value = res.market;
            body.querySelector('#mStkPrice').value = res.price;
            body.querySelector('#mStkMa20').value = Number((res.ma20 || res.price).toFixed(2));
            body.querySelector('#mStkRefHigh').value = Number((res.high3m || res.price).toFixed(2));
            if (res.latestDiv > 0) body.querySelector('#mStkDiv').value = res.latestDiv;
            if (res.lastExDate) body.querySelector('#mStkExDate').value = res.lastExDate;
            app.toast(`已查到 ${res.code} ${res.name} 現價 ${res.price}（${res.source}）`, 'ok');
          } catch (err) {
            app.toast(err.message, 'danger');
          } finally {
            btn.disabled = false; btn.textContent = '🔍 查價';
          }
        });

        body.querySelector('#mStkApplySplitBtn').addEventListener('click', () => {
          const sr = Number(body.querySelector('#mStkSplit').value) || 1;
          if (sr === 1) return app.toast('分割倍數為 1，無須還原', 'warn');
          body.querySelector('#mStkShares').value = Math.round((Number(body.querySelector('#mStkShares').value) || 0) * sr);
          body.querySelector('#mStkAvgCost').value = Number(((Number(body.querySelector('#mStkAvgCost').value) || 0) / sr).toFixed(2));
          body.querySelector('#mStkRefHigh').value = Number(((Number(body.querySelector('#mStkRefHigh').value) || 0) / sr).toFixed(2));
          body.querySelector('#mStkSplit').value = 1;
          app.toast(`已依 ${sr} 倍完成股數/均價/高點還原並歸零倍數`, 'ok');
        });

        foot.querySelector('#mCloseBtn').addEventListener('click', close);
        const delBtn = foot.querySelector('#mStkDelBtn');
        if (delBtn) {
          delBtn.addEventListener('click', () => {
            if (!confirm(`確定刪除持股 ${s.code} ${s.name}？`)) return;
            app.state.stocks = app.state.stocks.filter(x => x.id !== s.id);
            if (app.state.ui.selectedStockId === s.id) app.state.ui.selectedStockId = app.state.stocks[0]?.id || '';
            app.saveAndRender();
            close();
            app.toast(`已刪除 ${s.code}`, 'ok');
          });
        }

        foot.querySelector('#mStkSaveBtn').addEventListener('click', () => {
          const code = body.querySelector('#mStkCode').value.trim().toUpperCase();
          if (!code) return app.toast('請輸入代號', 'warn');
          if (!isEdit && app.state.stocks.length >= 25) return app.toast('最多追蹤 25 檔標的', 'warn');
          const corePct = Math.max(0, Math.min(100, Number(body.querySelector('#mStkCore').value) || 0));
          const defPct = Math.max(0, Math.min(100 - corePct, Number(body.querySelector('#mStkDef').value) || 0));
          const type = body.querySelector('#mStkType').value;
          const price = window.Engines.roundToTwTick(Number(body.querySelector('#mStkPrice').value) || 10, type);
          const next = window.Defaults.normalizeStock({
            ...s,
            code,
            name: body.querySelector('#mStkName').value.trim() || code,
            type,
            market: body.querySelector('#mStkMarket').value,
            category: body.querySelector('#mStkCat').value.trim() || type,
            assetBucket: body.querySelector('#mStkBucket').value,
            shares: Math.max(0, parseInt(body.querySelector('#mStkShares').value, 10) || 0),
            avgCost: Math.max(0, Number(body.querySelector('#mStkAvgCost').value) || 0),
            price,
            refHigh: window.Engines.roundToTwTick(Number(body.querySelector('#mStkRefHigh').value) || price, type),
            ma20: Math.max(0, Number(body.querySelector('#mStkMa20').value) || price),
            div: Math.max(0, Number(body.querySelector('#mStkDiv').value) || 0),
            exDate: body.querySelector('#mStkExDate').value,
            splitRatio: Number(body.querySelector('#mStkSplit').value) || 1,
            splitDate: body.querySelector('#mStkSplitDate').value,
            corePct,
            defPct,
            gridPct: 100 - corePct - defPct,
          });
          if (!isEdit) {
            const smart = window.Engines.smartAllocateStock(next);
            smart.corePct = next.corePct; smart.defPct = next.defPct; smart.gridPct = next.gridPct;
            app.state.stocks.push(smart);
            app.state.ui.selectedStockId = smart.id;
          } else {
            const idx = app.state.stocks.findIndex(x => x.id === s.id);
            if (idx >= 0) app.state.stocks[idx] = next;
          }
          app.saveAndRender();
          close();
          app.toast(`已儲存 ${next.code} ${next.name}`, 'ok');
        });
      },
    });
  }

  // =========================================================================
  // 2. ADD / EDIT LOAN MODAL
  // =========================================================================
  function openLoanModal(app, loanIdx) {
    const isEdit = loanIdx >= 0 && loanIdx < app.state.loans.length;
    const l = isEdit
      ? app.state.loans[loanIdx]
      : window.Defaults.normalizeLoan({
          id: `L${String(app.state.loans.length + 1).padStart(2, '0')}`,
          enabled: true, name: '', type: '一般房貸', rateType: '機動利率(隨央行連動)',
          amount: 2000000, years: 30, totalPeriods: 360, grace: 0,
          startDate: window.Defaults.todayTaipei(), payDay: 15, origRate: 2.35,
        }, app.state.loans.length);

    open({
      title: isEdit ? `✏️ 編輯貸款｜${l.id} ${l.name}` : '＋ 新增貸款項目',
      bodyHtml: `
        <div class="field-grid">
          <div class="field"><label>編號</label><input type="text" id="mLoanId" class="editable" value="${esc(l.id)}" /></div>
          <div class="field"><label>貸款名稱 / 承貸銀行</label><input type="text" id="mLoanName" class="editable" value="${esc(l.name)}" placeholder="如 富邦一般房貸" /></div>
          <div class="field">
            <label>貸款類型</label>
            <select id="mLoanType" class="editable">
              <option value="一般房貸" ${l.type === '一般房貸' ? 'selected' : ''}>一般房貸</option>
              <option value="理財型房貸" ${l.type === '理財型房貸' ? 'selected' : ''}>理財型房貸 (隨借隨還)</option>
              <option value="信用貸款" ${l.type === '信用貸款' ? 'selected' : ''}>信用貸款</option>
            </select>
          </div>
          <div class="field">
            <label>利率類型</label>
            <select id="mLoanRateType" class="editable">
              <option value="機動利率(隨央行連動)" ${l.rateType.includes('機動') ? 'selected' : ''}>機動利率 (隨央行連動)</option>
              <option value="固定利率" ${l.rateType.includes('固定') ? 'selected' : ''}>固定利率</option>
            </select>
          </div>
          <div class="field"><label>貸款 / 動用金額 (元)</label><input type="number" id="mLoanAmt" class="editable" value="${l.amount}" step="50000" min="0" /></div>
          <div class="field"><label>原始年利率 (%)</label><input type="number" id="mLoanRate" class="editable" value="${l.origRate}" step="0.01" min="0" /></div>
          <div class="field"><label>年限 (年)</label><input type="number" id="mLoanYears" class="editable" value="${l.years}" step="1" min="1" max="40" /></div>
          <div class="field"><label>總期數 (月)</label><input type="number" id="mLoanPeriods" class="editable" value="${l.totalPeriods}" step="1" min="1" max="480" /></div>
          <div class="field"><label>寬限期 (月)</label><input type="number" id="mLoanGrace" class="editable" value="${l.grace}" step="12" min="0" /></div>
          <div class="field"><label>每月繳款日 (1~31)</label><input type="number" id="mLoanPayDay" class="editable" value="${l.payDay}" min="1" max="31" /></div>
          <div class="field"><label>撥款 / 起息日</label><input type="date" id="mLoanStart" class="editable" value="${esc(l.startDate)}" /></div>
          <div class="field" style="justify-content:flex-end;">
            <label class="check-label"><input type="checkbox" id="mLoanEnabled" ${l.enabled ? 'checked' : ''} /> 納入總控試算</label>
          </div>
        </div>
      `,
      footHtml: `
        <button type="button" class="btn" id="mCloseBtn">取消</button>
        <button type="button" class="btn btn-primary" id="mLoanSaveBtn">💾 儲存貸款</button>
      `,
      onMount(body, foot) {
        body.querySelector('#mLoanYears').addEventListener('input', e => {
          const y = Number(e.target.value) || 0;
          if (y > 0) body.querySelector('#mLoanPeriods').value = Math.round(y * 12);
        });
        foot.querySelector('#mCloseBtn').addEventListener('click', close);
        foot.querySelector('#mLoanSaveBtn').addEventListener('click', () => {
          app.pushLoanUndo();
          const next = window.Defaults.normalizeLoan({
            ...l,
            id: body.querySelector('#mLoanId').value.trim() || l.id,
            name: body.querySelector('#mLoanName').value.trim() || '未命名貸款',
            type: body.querySelector('#mLoanType').value,
            rateType: body.querySelector('#mLoanRateType').value,
            amount: Number(body.querySelector('#mLoanAmt').value) || 0,
            origRate: Number(body.querySelector('#mLoanRate').value) || 0,
            years: Number(body.querySelector('#mLoanYears').value) || 10,
            totalPeriods: Number(body.querySelector('#mLoanPeriods').value) || 120,
            grace: Number(body.querySelector('#mLoanGrace').value) || 0,
            payDay: Number(body.querySelector('#mLoanPayDay').value) || 15,
            startDate: body.querySelector('#mLoanStart').value || window.Defaults.todayTaipei(),
            enabled: body.querySelector('#mLoanEnabled').checked,
          }, isEdit ? loanIdx : app.state.loans.length);
          if (isEdit) app.state.loans[loanIdx] = next;
          else app.state.loans.push(next);
          app.saveAndRender();
          close();
          app.toast(`已儲存貸款 ${next.id} ${next.name}`, 'ok');
        });
      },
    });
  }

  // =========================================================================
  // 3. AMORTIZATION SCHEDULE MODAL
  // =========================================================================
  function openScheduleModal(app, loanIdx) {
    const computed = app.getComputed();
    const snap = computed.loanRes.items[loanIdx];
    if (!snap) return;
    const sched = window.Engines.buildAmortizationSchedule(snap);

    let bodyHtml = '';
    if (sched.isRevolving) {
      bodyHtml = `
        <div class="callout brand"><div><strong>理財型房貸（隨借隨還）</strong>：動用期間按日計息、本金可隨時彈性償還或續約。</div></div>
        <div class="kpi-grid cols-3">
          <div class="kpi-card"><div class="kpi-lbl">動用本金</div><div class="kpi-val tnum">${fmtNT(snap.amount)}</div><div class="kpi-sub">適用利率 ${snap.effRate.toFixed(3)}%</div></div>
          <div class="kpi-card"><div class="kpi-lbl">每日利息 (÷365)</div><div class="kpi-val tnum text-warn">${fmtNT(sched.dailyInterest)}</div><div class="kpi-sub">月息約 ${fmtNT(sched.monthlyInterest)}</div></div>
          <div class="kpi-card"><div class="kpi-lbl">合約剩餘期數總估</div><div class="kpi-val tnum">${fmtNT(snap.totalRem)}</div><div class="kpi-sub">剩餘 ${snap.rem} 期 · 年息 ${fmtNT(sched.annualInterest)}</div></div>
        </div>
      `;
    } else {
      const isCompact = window.innerWidth < 900;
      const rows = isCompact
        ? sched.rows.filter(r => r.period === 1 || r.period === sched.rows.length || (r.period >= snap.paid - 1 && r.period <= Math.max(snap.paid + 36, snap.grace + 6)))
        : sched.rows;
      bodyHtml = `
        <div class="m-kv-grid cols-4" style="margin-bottom:12px;">
          <div><div class="m-kv-lbl">適用利率</div><div class="m-kv-val">${snap.effRate.toFixed(3)}%</div></div>
          <div><div class="m-kv-lbl">已繳 / 剩餘</div><div class="m-kv-val">${snap.paid} / ${snap.rem} 期</div></div>
          <div><div class="m-kv-lbl">待繳本金</div><div class="m-kv-val">${fmtNT(snap.bal)}</div></div>
          <div><div class="m-kv-lbl">寬限期</div><div class="m-kv-val">${snap.grace} 月</div></div>
        </div>
        <div class="table-wrap" style="max-height:55vh;overflow-y:auto;">
          <table class="data-table">
            <thead>
              <tr><th>期數</th><th>繳款日</th><th class="r">應繳總額</th><th class="r">償還本金</th><th class="r">利息</th><th class="r">剩餘本金</th></tr>
            </thead>
            <tbody>
              ${rows.map(r => `<tr class="${r.isNext ? 'row-active' : (r.isPaid ? 'row-paused' : '')}">
                <td>${r.period} ${r.isNext ? '<span class="badge badge-brand">下期</span>' : (r.isGrace ? '<span class="badge badge-warn">寬限</span>' : '')}</td>
                <td>${r.date}</td>
                <td class="r" style="font-weight:700;">${r.payment.toLocaleString()}</td>
                <td class="r">${r.principal.toLocaleString()}</td>
                <td class="r text-muted">${r.interest.toLocaleString()}</td>
                <td class="r">${r.balance.toLocaleString()}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    open({
      title: `📅 攤還明細｜${snap.id} ${snap.name}`,
      wide: true,
      bodyHtml,
      footHtml: `<button type="button" class="btn btn-primary" id="mCloseBtn">關閉</button>`,
      onMount(_, foot) { foot.querySelector('#mCloseBtn').addEventListener('click', close); },
    });
  }

  // =========================================================================
  // 4. 4-STEP REFINANCE / CONSOLIDATION / SPLIT WIZARD (1→1, N→1, 1→N, N→M)
  // =========================================================================
  function openRefiWizard(app) {
    const computed = app.getComputed();
    const activeLoans = computed.loanRes.items.filter(x => x.enabled);
    if (!activeLoans.length) return app.toast('目前無有效貸款可進行轉貸試算', 'warn');

    const wiz = {
      selectedIds: new Set([activeLoans[0].id]),
      adjAmount: 0,
      refiCost: 15000,
      applyMode: 'pause', // pause | delete | keep
      newLoans: [{
        name: '轉貸新房貸 / 整合方案',
        type: activeLoans[0].type,
        rateType: '機動利率(隨央行連動)',
        amount: activeLoans[0].bal,
        years: 30,
        grace: 36,
        origRate: Math.max(1.5, Number((activeLoans[0].origRate - 0.25).toFixed(3))),
        payDay: 20,
      }],
    };

    function renderWiz(body) {
      const selLoans = activeLoans.filter(l => wiz.selectedIds.has(l.id));
      const oldBal = selLoans.reduce((a, b) => a + b.bal, 0);
      const targetBal = Math.max(0, Math.round(oldBal + wiz.adjAmount));
      const newSum = wiz.newLoans.reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const balDiff = newSum - targetBal;

      const draftObjs = wiz.newLoans.map((n, i) => window.Defaults.normalizeLoan({
        ...n,
        id: `NEW${i + 1}`,
        totalPeriods: Math.round((Number(n.years) || 20) * 12),
        startDate: app.state.loanParams.baseDate,
        enabled: true,
      }, i));
      const cmp = window.Engines.computeRefiComparison(
        selLoans, draftObjs, wiz.refiCost, app.state.loanParams.baseDate, computed.loanRes.rateAdj.totalFloatAdjPct
      );

      body.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-head" style="margin-bottom:8px;">
            <strong style="font-size:0.9rem;">步驟 1｜選擇欲轉貸 / 整併的舊貸款（支援 1→1、N→1、1→N、N→M）</strong>
            <div class="btn-row">
              <button type="button" class="btn btn-sm" data-wiz-sel="home">全選房貸</button>
              <button type="button" class="btn btn-sm" data-wiz-sel="credit">全選信貸</button>
              <button type="button" class="btn btn-sm" data-wiz-sel="all">全選</button>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;">
            ${activeLoans.map(l => `
              <label class="check-label" style="justify-content:space-between;padding:7px 10px;background:var(--surface-2);border-radius:8px;">
                <span><input type="checkbox" data-wiz-chk="${esc(l.id)}" ${wiz.selectedIds.has(l.id) ? 'checked' : ''} /> <strong>${esc(l.id)}</strong> ${esc(l.name)} (${esc(l.type)})</span>
                <span class="tnum" style="font-weight:700;">餘額 ${fmtNT(l.bal)} · ${l.effRate.toFixed(2)}%</span>
              </label>
            `).join('')}
          </div>
          <div class="field-grid">
            <div class="field"><label>增貸 (+) / 提前還本 (-) 調整額</label><input type="number" step="50000" class="editable" id="wizAdj" value="${wiz.adjAmount}" /></div>
            <div class="field"><label>預估轉貸手續/規費 (元)</label><input type="number" step="5000" class="editable" id="wizCost" value="${wiz.refiCost}" /></div>
          </div>
        </div>

        <div class="card" style="margin-bottom:12px;">
          <div class="card-head" style="margin-bottom:8px;">
            <strong style="font-size:0.9rem;">步驟 2｜設定新貸款方案（目標本金 ${fmtNT(targetBal)}）</strong>
            <div class="btn-row">
              <button type="button" class="btn btn-sm btn-soft" id="wizAddNew">＋ 拆分成多筆</button>
              <button type="button" class="btn btn-sm" id="wizEvenSplit">均分本金</button>
              <button type="button" class="btn btn-sm" id="wizFillRem">差額補至末筆</button>
            </div>
          </div>
          ${balDiff !== 0 ? `<div class="callout warn" style="margin-bottom:10px;"><span>⚠️ 新貸款總額與目標本金相差 <strong>${fmtSign(balDiff)}</strong>（可按「差額補至末筆」自動對齊）。</span></div>` : ''}
          ${wiz.newLoans.map((n, i) => `
            <div style="border:1px solid var(--border);border-radius:10px;padding:10px;margin-bottom:8px;background:var(--surface-2);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <strong>新貸款 #${i + 1}</strong>
                ${wiz.newLoans.length > 1 ? `<button type="button" class="btn btn-sm btn-danger" data-wiz-del="${i}">移除</button>` : ''}
              </div>
              <div class="field-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));">
                <div class="field" style="grid-column:span 2;"><label>名稱</label><input type="text" class="editable" value="${esc(n.name)}" data-wiz-new="${i}" data-f="name" /></div>
                <div class="field"><label>類型</label>
                  <select class="editable" data-wiz-new="${i}" data-f="type">
                    <option value="一般房貸" ${n.type === '一般房貸' ? 'selected' : ''}>一般房貸</option>
                    <option value="理財型房貸" ${n.type === '理財型房貸' ? 'selected' : ''}>理財型房貸</option>
                    <option value="信用貸款" ${n.type === '信用貸款' ? 'selected' : ''}>信用貸款</option>
                  </select>
                </div>
                <div class="field"><label>本金 (元)</label><input type="number" step="50000" class="editable" value="${n.amount}" data-wiz-new="${i}" data-f="amount" /></div>
                <div class="field"><label>利率 (%)</label><input type="number" step="0.01" class="editable" value="${n.origRate}" data-wiz-new="${i}" data-f="origRate" /></div>
                <div class="field"><label>年限</label><input type="number" step="1" class="editable" value="${n.years}" data-wiz-new="${i}" data-f="years" /></div>
                <div class="field"><label>寬限(月)</label><input type="number" step="12" class="editable" value="${n.grace}" data-wiz-new="${i}" data-f="grace" /></div>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="card" style="margin-bottom:12px;">
          <strong style="font-size:0.9rem;display:block;margin-bottom:8px;">步驟 3｜轉貸前後 A/B 即時比較</strong>
          <div class="m-kv-grid cols-4" style="margin-bottom:0;">
            <div><div class="m-kv-lbl">本月應繳變化</div><div class="m-kv-val ${cmp.dMonthly <= 0 ? 'text-ok' : 'text-danger'}">${fmtSign(cmp.dMonthly)}/月</div></div>
            <div><div class="m-kv-lbl">寬限滿月繳變化</div><div class="m-kv-val ${cmp.dPostGrace <= 0 ? 'text-ok' : 'text-danger'}">${fmtSign(cmp.dPostGrace)}/月</div></div>
            <div><div class="m-kv-lbl">首月利息 / 利差</div><div class="m-kv-val ${cmp.dInt <= 0 ? 'text-ok' : 'text-danger'}">${fmtSign(cmp.dInt)} (${cmp.dBps >= 0 ? '+' : ''}${cmp.dBps.toFixed(1)}bps)</div></div>
            <div><div class="m-kv-lbl">轉貸費用回本期</div><div class="m-kv-val">${cmp.paybackMonths ? `${cmp.paybackMonths} 個月` : '無節省利息'}</div></div>
          </div>
        </div>

        <div class="field">
          <label>步驟 4｜套用方式（套用前會自動建立復原點）</label>
          <select id="wizApplyMode" class="editable">
            <option value="pause" ${wiz.applyMode === 'pause' ? 'selected' : ''}>保留舊貸並停用 + 新增新貸（推薦，附轉貸標記）</option>
            <option value="delete" ${wiz.applyMode === 'delete' ? 'selected' : ''}>直接刪除舊貸並以新貸取代</option>
            <option value="keep" ${wiz.applyMode === 'keep' ? 'selected' : ''}>並存試算（不停用舊貸）</option>
          </select>
        </div>
      `;

      // Bind interactive wizard events
      body.querySelectorAll('[data-wiz-sel]').forEach(btn => btn.addEventListener('click', () => {
        const mode = btn.dataset.wizSel;
        wiz.selectedIds.clear();
        activeLoans.forEach(l => {
          if (mode === 'all' || (mode === 'home' && l.type.includes('房貸')) || (mode === 'credit' && l.type === '信用貸款')) {
            wiz.selectedIds.add(l.id);
          }
        });
        const newTarget = Math.max(0, activeLoans.filter(l => wiz.selectedIds.has(l.id)).reduce((a, b) => a + b.bal, 0) + wiz.adjAmount);
        if (wiz.newLoans.length === 1) wiz.newLoans[0].amount = newTarget;
        renderWiz(body);
      }));

      body.querySelectorAll('[data-wiz-chk]').forEach(chk => chk.addEventListener('change', () => {
        if (chk.checked) wiz.selectedIds.add(chk.dataset.wizChk);
        else wiz.selectedIds.delete(chk.dataset.wizChk);
        renderWiz(body);
      }));
      body.querySelector('#wizAdj').addEventListener('change', e => { wiz.adjAmount = Number(e.target.value) || 0; renderWiz(body); });
      body.querySelector('#wizCost').addEventListener('change', e => { wiz.refiCost = Number(e.target.value) || 0; renderWiz(body); });
      body.querySelector('#wizApplyMode').addEventListener('change', e => { wiz.applyMode = e.target.value; });
      body.querySelector('#wizAddNew').addEventListener('click', () => {
        wiz.newLoans.push({ name: `新拆筆貸款 #${wiz.newLoans.length + 1}`, type: '一般房貸', rateType: '機動利率(隨央行連動)', amount: 0, years: 30, grace: 0, origRate: 2.35, payDay: 20 });
        renderWiz(body);
      });
      body.querySelector('#wizEvenSplit').addEventListener('click', () => {
        const each = Math.round(targetBal / wiz.newLoans.length);
        wiz.newLoans.forEach((n, i) => { n.amount = i < wiz.newLoans.length - 1 ? each : Math.max(0, targetBal - each * (wiz.newLoans.length - 1)); });
        renderWiz(body);
      });
      body.querySelector('#wizFillRem').addEventListener('click', () => {
        const prevSum = wiz.newLoans.slice(0, -1).reduce((a, b) => a + (Number(b.amount) || 0), 0);
        wiz.newLoans[wiz.newLoans.length - 1].amount = Math.max(0, targetBal - prevSum);
        renderWiz(body);
      });
      body.querySelectorAll('[data-wiz-del]').forEach(btn => btn.addEventListener('click', () => {
        wiz.newLoans.splice(Number(btn.dataset.wizDel), 1);
        renderWiz(body);
      }));
      body.querySelectorAll('[data-wiz-new]').forEach(inp => inp.addEventListener('change', () => {
        const idx = Number(inp.dataset.wizNew);
        const f = inp.dataset.f;
        wiz.newLoans[idx][f] = inp.type === 'number' ? (Number(inp.value) || 0) : inp.value;
        renderWiz(body);
      }));
    }

    open({
      title: '🔄 轉貸 / 整併 / 拆筆精靈',
      wide: true,
      bodyHtml: '',
      footHtml: `
        <button type="button" class="btn" id="mCloseBtn">取消</button>
        <button type="button" class="btn btn-primary" id="wizApplyBtn">⚡ 套用此轉貸方案</button>
      `,
      onMount(body, foot) {
        renderWiz(body);
        foot.querySelector('#mCloseBtn').addEventListener('click', close);
        foot.querySelector('#wizApplyBtn').addEventListener('click', () => {
          if (!wiz.selectedIds.size) return app.toast('請至少勾選一筆舊貸款', 'warn');
          app.pushLoanUndo();
          const oldIds = [...wiz.selectedIds];
          if (wiz.applyMode === 'pause') {
            app.state.loans.forEach(l => {
              if (wiz.selectedIds.has(l.id)) {
                l.enabled = false;
                l.refiTag = '已轉貸停用';
              }
            });
          } else if (wiz.applyMode === 'delete') {
            app.state.loans = app.state.loans.filter(l => !wiz.selectedIds.has(l.id));
          }
          wiz.newLoans.forEach(n => {
            const newIdx = app.state.loans.length;
            app.state.loans.push(window.Defaults.normalizeLoan({
              ...n,
              id: `L${String(newIdx + 1).padStart(2, '0')}`,
              totalPeriods: Math.round((Number(n.years) || 20) * 12),
              startDate: app.state.loanParams.baseDate,
              enabled: true,
              refiTag: `轉貸自 ${oldIds.join('+')}`,
            }, newIdx));
          });
          app.saveAndRender();
          close();
          app.toast(`已完成轉貸方案套用（可隨時點「復原」還原）`, 'ok');
        });
      },
    });
  }

  // =========================================================================
  // 5. ADD / EDIT DIVIDEND ETF MODAL
  // =========================================================================
  function openEtfModal(app, etfIdx) {
    const isEdit = etfIdx >= 0 && etfIdx < app.state.dividendConfig.etfs.length;
    const e = isEdit
      ? JSON.parse(JSON.stringify(app.state.dividendConfig.etfs[etfIdx]))
      : window.Defaults.normalizeEtf({ code: '', label: '', name: '', lots: 10, divPerShare: 0.5, months: [1, 4, 7, 10], isJanOldBonus: false });

    const quickPicks = ['00878', '0056', '00713', '00915', '00940', '00687B', '00937B', '2330'];
    const selectedMonths = new Set(e.months);

    open({
      title: isEdit ? `✏️ 編輯配息標的｜${e.code}` : '＋ 新增配息標的',
      bodyHtml: `
        ${!isEdit ? `
          <div style="margin-bottom:10px;">
            <div style="font-size:0.75rem;color:var(--text-3);margin-bottom:5px;">熱門快速帶入：</div>
            <div class="btn-row">${quickPicks.map(c => `<button type="button" class="btn btn-sm" data-quick-etf="${c}">${c}</button>`).join('')}</div>
          </div>
        ` : ''}
        <div class="field-grid">
          <div class="field">
            <label>代號</label>
            <div style="display:flex;gap:6px;">
              <input type="text" id="mEtfCode" class="editable" value="${esc(e.code)}" placeholder="如 00919" />
              <button type="button" class="btn btn-sm btn-primary" id="mEtfFetchBtn">🔍 線上更新</button>
            </div>
          </div>
          <div class="field"><label>名稱</label><input type="text" id="mEtfName" class="editable" value="${esc(e.name)}" /></div>
          <div class="field"><label>持有張數</label><input type="number" step="0.5" id="mEtfLots" class="editable" value="${e.lots}" /></div>
          <div class="field"><label>預估單次配息 (元/股)</label><input type="number" step="0.001" id="mEtfDiv" class="editable" value="${e.divPerShare}" /></div>
          <div class="field">
            <label>54C 股利所得占比 (%) <span class="text-muted">留空=沿用預設</span></label>
            <input type="number" min="0" max="100" step="0.5" id="mEtfC54" class="editable" value="${e.c54Pct !== null && e.c54Pct !== undefined ? e.c54Pct : ''}" placeholder="如 29.0" />
          </div>
          <div class="field" style="justify-content:flex-end;">
            <div class="btn-row" id="mEtfC54Btns">
              ${e.c54AvgPct !== null && e.c54AvgPct !== undefined ? `<button type="button" class="btn btn-sm btn-soft" id="mEtfC54Avg">套年均 (${e.c54AvgPct}%)</button>` : ''}
              ${e.c54LatestPct !== null && e.c54LatestPct !== undefined ? `<button type="button" class="btn btn-sm" id="mEtfC54Latest">套最新 (${e.c54LatestPct}%)</button>` : ''}
              <span class="badge">${esc(e.c54Source || '尚未揭露')}</span>
            </div>
          </div>
        </div>

        <div style="margin-top:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:6px;">
            <label style="font-size:0.78rem;font-weight:700;color:var(--text-2);">配息入帳月份</label>
            <div class="btn-row" style="gap:4px;">
              <button type="button" class="btn btn-sm" data-mpreset="1,2,3,4,5,6,7,8,9,10,11,12">月配</button>
              <button type="button" class="btn btn-sm" data-mpreset="1,4,7,10">1/4/7/10</button>
              <button type="button" class="btn btn-sm" data-mpreset="2,5,8,11">2/5/8/11</button>
              <button type="button" class="btn btn-sm" data-mpreset="3,6,9,12">3/6/9/12</button>
              <button type="button" class="btn btn-sm" data-mpreset="2,8">半年配</button>
            </div>
          </div>
          <div class="month-grid" id="mEtfMonthGrid">
            ${Array.from({ length: 12 }, (_, i) => i + 1).map(m => `
              <button type="button" class="month-pill ${selectedMonths.has(m) ? 'active' : ''}" data-m="${m}">${m}月</button>
            `).join('')}
          </div>
        </div>

        <label class="check-label" style="margin-top:12px;">
          <input type="checkbox" id="mEtfJanBonus" ${e.isJanOldBonus ? 'checked' : ''} />
          計入 2027/01 雙領 12 月舊倉配息紅利
        </label>

        ${e.history && e.history.length ? `
          <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <strong style="font-size:0.82rem;">近期配息紀錄</strong>
              <div class="btn-row">
                <button type="button" class="btn btn-sm" id="mEtfUseLatest">套最新 (${e.history[0].div})</button>
                ${e.avgDiv ? `<button type="button" class="btn btn-sm" id="mEtfUseAvg">套年均 (${e.avgDiv})</button>` : ''}
              </div>
            </div>
            <div style="font-size:0.76rem;color:var(--text-2);display:flex;flex-direction:column;gap:4px;">
              ${e.history.slice(0, 6).map(h => `<div>除息 ${esc(h.exDate)} → 入帳 ${esc(h.payDate || '—')}｜<strong>NT$${h.div}</strong> (${esc(h.source || '')})</div>`).join('')}
            </div>
          </div>
        ` : ''}
      `,
      footHtml: `
        <button type="button" class="btn" id="mCloseBtn">取消</button>
        <button type="button" class="btn btn-primary" id="mEtfSaveBtn">💾 儲存標的</button>
      `,
      onMount(body, foot) {
        const refreshMonthPills = () => {
          body.querySelectorAll('.month-pill').forEach(p => {
            p.classList.toggle('active', selectedMonths.has(Number(p.dataset.m)));
          });
        };
        body.querySelectorAll('.month-pill').forEach(p => p.addEventListener('click', () => {
          const m = Number(p.dataset.m);
          if (selectedMonths.has(m)) selectedMonths.delete(m);
          else selectedMonths.add(m);
          refreshMonthPills();
        }));
        body.querySelectorAll('[data-mpreset]').forEach(btn => btn.addEventListener('click', () => {
          selectedMonths.clear();
          btn.dataset.mpreset.split(',').forEach(x => selectedMonths.add(Number(x)));
          refreshMonthPills();
        }));
        body.querySelector('#mEtfC54Avg')?.addEventListener('click', () => { body.querySelector('#mEtfC54').value = e.c54AvgPct; });
        body.querySelector('#mEtfC54Latest')?.addEventListener('click', () => { body.querySelector('#mEtfC54').value = e.c54LatestPct; });

        const runLookup = async code => {
          if (!code) return app.toast('請輸入代號', 'warn');
          const btn = body.querySelector('#mEtfFetchBtn');
          btn.disabled = true; btn.textContent = '查詢中…';
          try {
            const res = await window.LiveSync.lookupSymbol(code, app.state);
            body.querySelector('#mEtfCode').value = res.code;
            body.querySelector('#mEtfName').value = res.name;
            if (res.latestDiv > 0) body.querySelector('#mEtfDiv').value = res.latestDiv;
            if (res.payoutMonths?.length) {
              selectedMonths.clear();
              res.payoutMonths.forEach(m => selectedMonths.add(m));
              refreshMonthPills();
            }
            e.lastPrice = res.price || 0;
            e.avgDiv = res.avgDiv || res.latestDiv || 0;
            e.lastExDate = res.lastExDate || '';
            e.lastPayDate = res.lastPayDate || '';
            e.history = res.divHistory || [];
            e.source = res.source || '線上查詢';
            if (res.c54) {
              const basis = app.state.dividendConfig.c54SyncBasis || 'avg';
              window.LiveSync.apply54cToEtf(e, res.c54, basis, true);
              if (e.c54Pct !== null && e.c54Pct !== undefined) {
                body.querySelector('#mEtfC54').value = e.c54Pct;
              }
            }
            const c54Msg = e.c54Pct !== null ? `・54C ${e.c54Pct}%` : '・54C尚未揭露';
            app.toast(`已帶入 ${res.code} ${res.name}（最新配息 ${res.latestDiv}${c54Msg}）`, 'ok');
          } catch (err) {
            app.toast(err.message, 'danger');
          } finally {
            btn.disabled = false; btn.textContent = '🔍 線上更新';
          }
        };

        body.querySelector('#mEtfFetchBtn').addEventListener('click', () => runLookup(body.querySelector('#mEtfCode').value.trim().toUpperCase()));
        body.querySelectorAll('[data-quick-etf]').forEach(btn => btn.addEventListener('click', () => {
          body.querySelector('#mEtfCode').value = btn.dataset.quickEtf;
          runLookup(btn.dataset.quickEtf);
        }));
        body.querySelector('#mEtfUseLatest')?.addEventListener('click', () => { body.querySelector('#mEtfDiv').value = e.history[0].div; });
        body.querySelector('#mEtfUseAvg')?.addEventListener('click', () => { body.querySelector('#mEtfDiv').value = e.avgDiv; });

        foot.querySelector('#mCloseBtn').addEventListener('click', close);
        foot.querySelector('#mEtfSaveBtn').addEventListener('click', () => {
          const code = body.querySelector('#mEtfCode').value.trim().toUpperCase();
          if (!code) return app.toast('請輸入代號', 'warn');
          const months = [...selectedMonths].sort((a, b) => a - b);
          const divVal = Math.max(0, Number(body.querySelector('#mEtfDiv').value) || 0);
          const rawC54 = body.querySelector('#mEtfC54').value.trim();
          const c54Val = rawC54 === '' ? null : Math.max(0, Math.min(100, Number(rawC54)));
          const c54Changed = c54Val !== e.c54Pct;
          const next = window.Defaults.normalizeEtf({
            ...e,
            code,
            label: code,
            name: body.querySelector('#mEtfName').value.trim() || code,
            lots: Math.max(0, Number(body.querySelector('#mEtfLots').value) || 0),
            divPerShare: divVal,
            months,
            isJanOldBonus: body.querySelector('#mEtfJanBonus').checked,
            c54Pct: c54Val,
            c54Auto: c54Changed ? (c54Val === null) : e.c54Auto,
            c54Source: c54Changed ? (c54Val === null ? '尚未揭露(預設)' : '手動設定') : e.c54Source,
            estYieldPct: e.lastPrice > 0 && months.length > 0 ? Number(((divVal * months.length / e.lastPrice) * 100).toFixed(2)) : e.estYieldPct,
          });
          if (isEdit) app.state.dividendConfig.etfs[etfIdx] = next;
          else app.state.dividendConfig.etfs.push(next);
          app.saveAndRender();
          close();
          app.toast(`已儲存配息標的 ${next.code}`, 'ok');
        });
      },
    });
  }

  // =========================================================================
  // 6. STOCK LEDGER MODAL / LOAN LEDGER MODAL / CBC RECORD MODAL
  // =========================================================================
  function openStockLedgerModal(app) {
    const today = window.Defaults.todayTaipei();
    open({
      title: '✍️ 新增台股實戰交易紀錄',
      bodyHtml: `
        <div class="field-grid">
          <div class="field"><label>日期</label><input type="date" id="mTxDate" class="editable" value="${today}" /></div>
          <div class="field">
            <label>標的代號</label>
            <input type="text" id="mTxCode" class="editable" value="${esc(app.state.stocks[0]?.code || '0050')}" list="dlStocks" />
            <datalist id="dlStocks">${app.state.stocks.map(s => `<option value="${esc(s.code)}">${esc(s.name)}</option>`).join('')}</datalist>
          </div>
          <div class="field"><label>艙層</label><select id="mTxLayer" class="editable"><option>蛛網</option><option>防禦</option><option>核心</option><option>配息</option></select></div>
          <div class="field"><label>方向</label><select id="mTxSide" class="editable"><option>賣出</option><option>買進</option><option>入帳</option></select></div>
          <div class="field"><label>成交價 / 配息(元)</label><input type="number" step="0.01" id="mTxPrice" class="editable" value="${app.state.stocks[0]?.price || 50}" /></div>
          <div class="field"><label>股數</label><input type="number" step="10" id="mTxShares" class="editable" value="100" /></div>
          <div class="field"><label>手續費 + 證交稅</label><input type="number" step="1" id="mTxFee" class="editable" value="15" /></div>
          <div class="field"><label>已實現損益 (元)</label><input type="number" step="10" id="mTxPnl" class="editable" value="0" /></div>
          <div class="field full"><label>備註</label><input type="text" id="mTxNote" class="editable" placeholder="如 蛛網高拋止盈 / 防禦第1批" /></div>
        </div>
        <label class="check-label" style="margin-top:10px;">
          <input type="checkbox" id="mTxSyncShares" /> 同步加減台股戰情對應持股的持有股數（避免帳本與庫存脫鉤）
        </label>
      `,
      footHtml: `
        <button type="button" class="btn" id="mCloseBtn">取消</button>
        <button type="button" class="btn btn-primary" id="mTxSaveBtn">💾 寫入帳本</button>
      `,
      onMount(body, foot) {
        foot.querySelector('#mCloseBtn').addEventListener('click', close);
        foot.querySelector('#mTxSaveBtn').addEventListener('click', () => {
          const code = body.querySelector('#mTxCode').value.trim().toUpperCase();
          const side = body.querySelector('#mTxSide').value;
          const shares = Math.max(0, Number(body.querySelector('#mTxShares').value) || 0);
          const tx = {
            id: 'tx_' + Date.now(),
            date: body.querySelector('#mTxDate').value || today,
            code,
            layer: body.querySelector('#mTxLayer').value,
            side,
            price: Number(body.querySelector('#mTxPrice').value) || 0,
            shares,
            feeTax: Number(body.querySelector('#mTxFee').value) || 0,
            realizedPnl: Number(body.querySelector('#mTxPnl').value) || 0,
            note: body.querySelector('#mTxNote').value.trim(),
          };
          app.state.stockLedger.unshift(tx);
          if (body.querySelector('#mTxSyncShares').checked && shares > 0) {
            const stk = app.state.stocks.find(s => s.code === code);
            if (stk) {
              if (side === '買進') stk.shares += shares;
              else if (side === '賣出') stk.shares = Math.max(0, stk.shares - shares);
            }
          }
          app.saveAndRender();
          close();
          app.toast('已新增交易紀錄', 'ok');
        });
      },
    });
  }

  function openLoanLedgerModal(app, idx) {
    const row = app.state.loanLedger[idx];
    if (!row) return;
    open({
      title: `✏️ 貸款實繳登錄｜${row.ym}`,
      bodyHtml: `
        <div class="field-grid">
          <div class="field"><label>一般房貸實繳</label><input type="number" id="mLlHome" class="editable" value="${row.actualHome}" /></div>
          <div class="field"><label>理財房貸實繳</label><input type="number" id="mLlRev" class="editable" value="${row.actualRevolve}" /></div>
          <div class="field"><label>信用貸款實繳</label><input type="number" id="mLlCred" class="editable" value="${row.actualCredit}" /></div>
          <div class="field">
            <label>繳款狀態</label>
            <select id="mLlStatus" class="editable">
              ${['', '待扣款', '已扣款', '提前還款', '異常/補繳'].map(st => `<option value="${st}" ${row.status === st ? 'selected' : ''}>${st || '—'}</option>`).join('')}
            </select>
          </div>
          <div class="field full"><label>備註 / 扣款帳戶</label><input type="text" id="mLlNote" class="editable" value="${esc(row.note)}" /></div>
        </div>
      `,
      footHtml: `
        <button type="button" class="btn btn-ok" style="margin-right:auto;" id="mLlFillBtn">✓ 帶入預算</button>
        <button type="button" class="btn" id="mCloseBtn">取消</button>
        <button type="button" class="btn btn-primary" id="mLlSaveBtn">💾 儲存</button>
      `,
      onMount(body, foot) {
        foot.querySelector('#mCloseBtn').addEventListener('click', close);
        foot.querySelector('#mLlFillBtn').addEventListener('click', () => {
          app.quickFillLoanLedger(idx);
          close();
        });
        foot.querySelector('#mLlSaveBtn').addEventListener('click', () => {
          row.actualHome = body.querySelector('#mLlHome').value;
          row.actualRevolve = body.querySelector('#mLlRev').value;
          row.actualCredit = body.querySelector('#mLlCred').value;
          row.status = body.querySelector('#mLlStatus').value;
          row.note = body.querySelector('#mLlNote').value.trim();
          app.saveAndRender();
          close();
          app.toast(`已更新 ${row.ym} 實繳紀錄`, 'ok');
        });
      },
    });
  }

  function openCbcRecordModal(app, idx) {
    const isEdit = idx >= 0 && idx < app.state.cbcRecords.length;
    const r = isEdit ? app.state.cbcRecords[idx] : { date: window.Defaults.todayTaipei(), desc: '央行理監事會議決議', steps: 0.5, apply: '否', note: '' };
    open({
      title: isEdit ? '✏️ 編輯央行利率紀錄' : '＋ 新增央行升降息紀錄',
      bodyHtml: `
        <div class="field-grid">
          <div class="field"><label>生效日期</label><input type="date" id="mCbcDate" class="editable" value="${esc(r.date)}" /></div>
          <div class="field"><label>升降碼數 (1碼=0.25%)</label><input type="number" step="0.5" id="mCbcSteps" class="editable" value="${r.steps}" /></div>
          <div class="field full">
            <div class="btn-row">
              ${[-1, -0.5, 0.5, 1].map(v => `<button type="button" class="btn btn-sm" data-qstep="${v}">${v > 0 ? '+' : ''}${v} 碼</button>`).join('')}
            </div>
          </div>
          <div class="field full"><label>說明</label><input type="text" id="mCbcDesc" class="editable" value="${esc(r.desc)}" /></div>
          <div class="field">
            <label>計入現有機動貸款</label>
            <select id="mCbcApply" class="editable">
              <option value="否" ${r.apply !== '是' ? 'selected' : ''}>否 (僅記錄)</option>
              <option value="是" ${r.apply === '是' ? 'selected' : ''}>是 (立即套用)</option>
            </select>
          </div>
          <div class="field"><label>備註</label><input type="text" id="mCbcNote" class="editable" value="${esc(r.note)}" /></div>
        </div>
      `,
      footHtml: `
        <button type="button" class="btn" id="mCloseBtn">取消</button>
        <button type="button" class="btn btn-primary" id="mCbcSaveBtn">💾 儲存</button>
      `,
      onMount(body, foot) {
        body.querySelectorAll('[data-qstep]').forEach(btn => btn.addEventListener('click', () => {
          body.querySelector('#mCbcSteps').value = btn.dataset.qstep;
        }));
        foot.querySelector('#mCloseBtn').addEventListener('click', close);
        foot.querySelector('#mCbcSaveBtn').addEventListener('click', () => {
          const next = {
            date: body.querySelector('#mCbcDate').value,
            steps: Number(body.querySelector('#mCbcSteps').value) || 0,
            desc: body.querySelector('#mCbcDesc').value.trim() || '央行利率調整',
            apply: body.querySelector('#mCbcApply').value,
            note: body.querySelector('#mCbcNote').value.trim(),
          };
          if (isEdit) app.state.cbcRecords[idx] = next;
          else app.state.cbcRecords.push(next);
          app.saveAndRender();
          close();
          app.toast('已儲存央行利率紀錄', 'ok');
        });
      },
    });
  }

  // =========================================================================
  // 7. UNIFIED SETTINGS, SYNC, SMART PASTE, DIAGNOSTICS & BACKUP HUB
  // =========================================================================
  function openSettingsModal(app, initialTab = 'sync') {
    let activeTab = initialTab;

    function renderSettings(body) {
      const sc = app.state.syncConfig;
      const dh = window.Engines.computeDataHealth(app.state);
      const brHead = window.Engines.computeBackupReminder(app.state);
      body.innerHTML = `
        <div class="subtabs" style="margin-bottom:14px;width:100%;">
          <button type="button" class="subtab-btn ${activeTab === 'sync' ? 'active' : ''}" data-stab="sync">🔄 同步與診斷</button>
          <button type="button" class="subtab-btn ${activeTab === 'cloud' ? 'active' : ''}" data-stab="cloud">☁️ 跨裝置同步</button>
          <button type="button" class="subtab-btn ${activeTab === 'paste' ? 'active' : ''}" data-stab="paste">📋 智慧貼上</button>
          <button type="button" class="subtab-btn ${activeTab === 'backup' ? 'active' : ''}" data-stab="backup">💾 備份與安裝${brHead.needsBackup ? ' <span style="color:var(--warn);">●</span>' : ''}</button>
        </div>

        ${activeTab === 'sync' ? `
          <div class="callout ${dh.status === 'ok' ? 'ok' : (dh.status === 'danger' ? 'danger' : 'warn')}" style="margin-bottom:12px;">
            <div style="min-width:0;">
              <strong>🩺 資料健康狀態：${dh.status === 'ok' ? '全部正常' : `發現 ${dh.warningCount} 項待檢查`}</strong>
              <div style="font-size:0.78rem;color:var(--text-2);margin-top:2px;">
                快照距今：${esc(dh.snapshotAgeText)}（${esc(dh.lastSyncDisplay)}）${dh.items.length ? `<br>${dh.items.map(i => `• ${esc(i.title)}`).join('<br>')}` : ''}
              </div>
            </div>
          </div>

          <div class="field-grid" style="margin-bottom:12px;">
            <div class="field">
              <label>背景定時自動刷新</label>
              <select id="sAutoRefresh" class="editable">
                <option value="0" ${sc.autoRefreshSec == 0 ? 'selected' : ''}>僅於開啟 App 時自動更新</option>
                <option value="60" ${sc.autoRefreshSec == 60 ? 'selected' : ''}>每 60 秒自動刷新</option>
                <option value="300" ${sc.autoRefreshSec == 300 ? 'selected' : ''}>每 5 分鐘自動刷新</option>
                <option value="900" ${sc.autoRefreshSec == 900 ? 'selected' : ''}>每 15 分鐘自動刷新</option>
              </select>
            </div>
            <div class="field">
              <label>FinMind Token (選填，提高直連額度)</label>
              <input type="text" id="sFmToken" class="editable" value="${esc(sc.finmindToken)}" placeholder="免費版留空即可" />
            </div>
            <div class="field full">
              <label>自訂統一 Google Apps Script 代理網址 (選填，盤中秒級 TWSE+央行+雲端同步)</label>
              <input type="url" id="sGasUrl" class="editable" value="${esc(sc.customGasUrl)}" placeholder="https://script.google.com/macros/s/.../exec" />
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
            <label class="check-label"><input type="checkbox" id="sAutoOpen" ${sc.autoSyncOnOpen ? 'checked' : ''} /> 開啟 App 或回到前景時自動更新最新行情、配息與央行利率</label>
            <label class="check-label"><input type="checkbox" id="sAutoHigh" ${sc.autoRaiseHigh ? 'checked' : ''} /> 現價創高時自動調升區間高點 H</label>
            <label class="check-label"><input type="checkbox" id="sSyncDiv" ${sc.syncDividend ? 'checked' : ''} /> 同步時自動更新最新現金股利與除息日</label>
            <label class="check-label"><input type="checkbox" id="sSyncSplit" ${sc.syncSplit ? 'checked' : ''} /> 自動偵測 ETF / 股票正向分割</label>
          </div>

          <div class="btn-row" style="margin-bottom:12px;">
            <button type="button" class="btn btn-primary" id="sSaveSyncBtn">💾 儲存設定並立即同步</button>
            <button type="button" class="btn btn-soft" id="sCopyGasBtn">📋 複製統一 GAS 程式碼</button>
          </div>

          <div class="card" style="background:var(--surface-2);margin-bottom:0;">
            <div class="btn-row" style="margin-bottom:8px;">
              <button type="button" class="btn btn-sm" id="sRunDiagBtn">▶ 開始即時通道診斷</button>
              <button type="button" class="btn btn-sm" id="sRunSelfBtn">🧪 執行 10 項系統自我檢測</button>
            </div>
            <div id="sDiagOut" style="font-size:0.78rem;color:var(--text-2);">點擊上方按鈕檢查所有即時報價通道與核心公式精度。</div>
          </div>
        ` : ''}

        ${activeTab === 'cloud' ? (() => {
          const cloudReady = Boolean((sc.customGasUrl || '').trim() && String(sc.cloudSyncKey || '').trim().length >= 4);
          const lastCloudStr = sc.lastCloudSyncAt
            ? new Date(sc.lastCloudSyncAt).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false })
            : '尚未執行雲端同步';
          const dirMap = { push: '⬆️ 上傳至雲端', pull: '⬇️ 從雲端下載', code: '⚡ 同步碼還原' };
          const dirTxt = dirMap[sc.lastCloudDirection] || '';
          return `
          <div class="callout brand" style="margin-bottom:12px;">
            <div>
              <strong>📱↔💻 為什麼手機與電腦原本不同步？</strong><br>
              <span style="font-size:0.78rem;color:var(--text-2);">本工具採純前端離線隱私架構，資料存在各裝置瀏覽器本機。現在提供<strong>兩種免帳號外掛的跨裝置同步方式</strong>（完整同步持股、五大類配置、貸款、配息月曆與帳本，且自動略過個人 Token）。</span>
            </div>
          </div>

          <div class="card" style="background:var(--surface-2);margin-bottom:12px;">
            <strong style="display:block;margin-bottom:6px;">⚡ 方式一：免設定一鍵同步碼／同步連結（馬上可用，3 秒完成）</strong>
            <div style="font-size:0.77rem;color:var(--text-2);margin-bottom:10px;line-height:1.5;">
              在有最新持股的裝置點「複製同步連結」傳給自己（LINE Keep / 訊息 / Email），在另一台裝置直接點開連結即可一鍵還原；或複製「同步碼」貼到下方套用。
            </div>
            <div class="btn-row" style="margin-bottom:10px;">
              <button type="button" class="btn btn-primary" id="cCopyLinkBtn">🔗 複製同步連結（最推薦）</button>
              <button type="button" class="btn btn-soft" id="cCopyCodeBtn">📋 複製同步碼</button>
            </div>
            <div class="field">
              <label>從另一台裝置接收：貼上同步碼或完整同步連結</label>
              <textarea id="cPasteCode" rows="2" class="editable" placeholder="在此貼上 TWH1Z:... 同步碼或 https://...#sync=TWH1Z:... 連結"></textarea>
            </div>
            <button type="button" class="btn btn-sm btn-primary" style="margin-top:6px;" id="cApplyCodeBtn">📥 套用同步碼並覆蓋還原</button>
          </div>

          <div class="card" style="background:var(--surface-2);margin-bottom:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <strong>☁️ 方式二：個人 Google 雲端硬碟自動雙向同步（設一次自動同步）</strong>
              <span class="badge ${cloudReady ? 'badge-ok' : 'badge-warn'}">${cloudReady ? (sc.cloudAutoSync !== false ? '✅ 自動雙向已啟用' : '✅ 手動雲端已就緒') : '⚙️ 尚未設定'}</span>
            </div>
            <div style="font-size:0.75rem;color:var(--text-2);margin-bottom:10px;" class="tnum">
              最近同步：${esc(lastCloudStr)}${dirTxt ? `（${dirTxt}）` : ''}
            </div>

            <div class="field-grid" style="margin-bottom:10px;">
              <div class="field full">
                <label>Google Apps Script 網址（手機與電腦填同一組）</label>
                <input type="url" id="cGasUrl" class="editable" value="${esc(sc.customGasUrl)}" placeholder="https://script.google.com/macros/s/.../exec" />
              </div>
              <div class="field full">
                <label>自訂同步金鑰（至少 4 字元，手機與電腦設同一組密碼）</label>
                <input type="password" id="cSyncKey" class="editable" value="${esc(sc.cloudSyncKey)}" placeholder="例如：my8888（僅用於保護您雲端硬碟的同步檔）" autocomplete="off" />
              </div>
            </div>

            <label class="check-label" style="margin-bottom:10px;">
              <input type="checkbox" id="cAutoCloud" ${sc.cloudAutoSync !== false ? 'checked' : ''} />
              開啟 App／回到前景時自動拉取雲端最新版；修改持股、貸款或帳本後自動背景上傳
            </label>

            <div class="btn-row" style="margin-bottom:10px;">
              <button type="button" class="btn btn-primary" id="cSaveCloudBtn">💾 儲存雲端設定</button>
              <button type="button" class="btn btn-soft" id="cPushBtn">⬆️ 立即上傳至雲端</button>
              <button type="button" class="btn btn-soft" id="cPullBtn">⬇️ 立即從雲端下載</button>
              <button type="button" class="btn" id="cCopyGasBtn">📋 複製最新統一版 GAS 程式碼</button>
            </div>

            <div style="font-size:0.74rem;color:var(--text-3);line-height:1.55;">
              💡 <strong>3 步驟開通自動雲端同步（完全免費、資料只存在您自己的 Google 雲端硬碟）</strong>：<br>
              1. 點上方「複製最新統一版 GAS 程式碼」，貼到 <a href="https://script.google.com" target="_blank" rel="noopener">script.google.com</a>（若之前已建過盤中 GAS，直接覆蓋貼上並「管理部署作業 → 建立新版本」即可）。<br>
              2. 部署為網頁應用程式（執行身分：<strong>我</strong>、存取權限：<strong>所有人</strong>），授權存取自己的 Google 雲端硬碟，複製 <code>/exec</code> 網址。<br>
              3. 在<strong>有最新持股的裝置</strong>填入網址與自訂金鑰並按「⬆️ 立即上傳至雲端」，再到另一台裝置填入同一組網址與金鑰並按「⬇️ 立即從雲端下載」，之後便會自動雙向同步！
            </div>
          </div>
        `;
        })() : ''}

        ${activeTab === 'paste' ? `
          <div class="field" style="margin-bottom:12px;">
            <label>1. 批次貼上最新股價（每行一檔：代號 價格）</label>
            <textarea id="pPrices" rows="3" class="editable" placeholder="0050 89.25&#10;2330 2120&#10;00919 26.16"></textarea>
            <button type="button" class="btn btn-sm btn-primary" style="align-self:flex-start;margin-top:4px;" id="pApplyPrices">⚡ 套用批次股價</button>
          </div>
          <div class="field" style="margin-bottom:12px;">
            <label>2. 智慧貼上配息公告（支援多檔含日期與金額）</label>
            <textarea id="pDivs" rows="3" class="editable" placeholder="00919 2026/12/16 1.25 2027/01/13&#10;00929 2026/12/17 0.38"></textarea>
            <button type="button" class="btn btn-sm btn-primary" style="align-self:flex-start;margin-top:4px;" id="pApplyDivs">⚡ 解析並更新配息</button>
          </div>
          <div class="field">
            <label>3. 智慧貼上央行利率公告（支援民國/西元日期或新聞稿文字）</label>
            <textarea id="pCbc" rows="3" class="editable" placeholder="2026/12/18 2.125 2.5 4.375&#10;或：重貼現率調整為年息2.125%"></textarea>
            <button type="button" class="btn btn-sm btn-primary" style="align-self:flex-start;margin-top:4px;" id="pApplyCbc">⚡ 解析央行利率</button>
          </div>
        ` : ''}

        ${activeTab === 'backup' ? (() => {
          const br = window.Engines.computeBackupReminder(app.state);
          const brCls = br.needsBackup ? 'warn' : (br.severity === 'ok' ? 'ok' : 'brand');
          const lastDisp = br.lastBackupAt ? new Date(br.lastBackupAt).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) : '尚未匯出';
          return `
          <div class="callout ${brCls}">
            <div>
              <strong>${br.needsBackup ? '⚠️ 備份提醒：' : '🛡️ 備份狀態：'}${esc(br.statusLabel)}</strong><br>
              <span>${esc(br.reason)}</span><br>
              <span class="tnum" style="font-size:0.75rem;color:var(--text-2);">上次 JSON 備份時間：${esc(lastDisp)}</span>
            </div>
            <button type="button" class="btn btn-sm btn-primary" id="sExpJsonQuick">⬇️ 立即備份</button>
          </div>

          <div class="callout brand">
            <div><strong>📲 手機安裝成桌面 App (PWA) & 版本更新</strong><br>
              ・<strong>iPhone (Safari)</strong>：點擊下方「分享」按鈕 → 選擇「加入主畫面」即可全螢幕操作。<br>
              ・<strong>Android (Chrome)</strong>：點擊瀏覽器右上角選單 →「安裝應用程式」或點下方安裝按鈕。<br>
              ・若畫面未即時顯示最新改版，點擊「強制載入最新版」可清掉舊快取（<strong>完整保留您的持股、貸款與帳本資料</strong>）。
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-sm btn-primary" id="sPwaInstallBtn">📲 觸發安裝提示</button>
              <button type="button" class="btn btn-sm btn-soft" id="sForceRefreshBtn">🔄 強制載入最新版</button>
            </div>
          </div>

          <div class="card" style="background:var(--surface-2);">
            <strong style="display:block;margin-bottom:8px;">💾 備份、舊版相容匯入、AI 診斷摘要與報表匯出</strong>
            <div style="font-size:0.78rem;color:var(--text-2);margin-bottom:10px;">
              「匯入 JSON」支援本整合版備份，也<strong>直接相容舊版「台股戰情 v7」與「貸款×配息總控」匯出的 JSON 備份檔</strong>；「複製摘要給 AI」會自動略過個人 Token，只整理持股、五大類權重與貸款水位方便貼到對話框診斷！
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-primary" id="sExpJson">⬇️ 下載完整 JSON 備份</button>
              <button type="button" class="btn btn-soft" id="sCopyAiBrief">🤖 複製持股摘要給 AI</button>
              <label class="btn" style="cursor:pointer;">⬆️ 匯入 JSON (相容舊版)<input type="file" id="sImpJson" accept=".json" style="display:none;" /></label>
              <button type="button" class="btn" id="sExpCsv">📊 匯出整合 CSV 報表</button>
              <button type="button" class="btn" id="sPrintBtn">🖨️ 列印 / 存成 PDF</button>
            </div>
          </div>

          <div class="callout danger" style="margin-bottom:0;">
            <div><strong>🔄 還原預設示範資料</strong>：將清除本機所有修改並恢復為預設組合。</div>
            <button type="button" class="btn btn-sm btn-danger" id="sResetBtn">重置資料</button>
          </div>
        `;
        })() : ''}
      `;

      body.querySelectorAll('[data-stab]').forEach(btn => btn.addEventListener('click', () => {
        activeTab = btn.dataset.stab;
        renderSettings(body);
      }));

      if (activeTab === 'sync') {
        body.querySelector('#sSaveSyncBtn').addEventListener('click', async () => {
          sc.autoRefreshSec = Number(body.querySelector('#sAutoRefresh').value) || 0;
          sc.finmindToken = body.querySelector('#sFmToken').value.trim();
          sc.customGasUrl = body.querySelector('#sGasUrl').value.trim();
          sc.autoSyncOnOpen = body.querySelector('#sAutoOpen').checked;
          sc.autoRaiseHigh = body.querySelector('#sAutoHigh').checked;
          sc.syncDividend = body.querySelector('#sSyncDiv').checked;
          sc.syncSplit = body.querySelector('#sSyncSplit').checked;
          app.saveAndRender(false);
          app.setupAutoRefresh();
          close();
          await app.triggerSync(true);
        });
        body.querySelector('#sCopyGasBtn').addEventListener('click', () => {
          app.copyText(window.LiveSync.UNIFIED_GAS_SCRIPT, '已複製統一版 GAS 程式碼（含跨裝置雲端同步）');
        });
        body.querySelector('#sRunDiagBtn').addEventListener('click', async () => {
          const out = body.querySelector('#sDiagOut');
          out.innerHTML = '診斷測試中，請稍候…';
          const list = await window.LiveSync.runChannelDiagnostics(app.state);
          out.innerHTML = list.map(c => `<div style="margin-bottom:4px;">${c.ok ? '✅' : '❌'} <strong>${esc(c.name)}</strong> (${c.ms}ms) — ${esc(c.detail)}</div>`).join('');
        });
        body.querySelector('#sRunSelfBtn').addEventListener('click', () => {
          const out = body.querySelector('#sDiagOut');
          const list = window.LiveSync.runSystemSelfCheck(app.state);
          const pass = list.filter(x => x.ok).length;
          out.innerHTML = `<div style="font-weight:800;margin-bottom:6px;">檢測結果：${pass} / ${list.length} 通過</div>` +
            list.map(t => `<div style="margin-bottom:3px;">${t.ok ? '✅' : '❌'} <strong>${esc(t.name)}</strong> — ${esc(t.detail)}</div>`).join('');
        });
      } else if (activeTab === 'cloud') {
        const readCloudInputs = () => {
          sc.customGasUrl = body.querySelector('#cGasUrl').value.trim();
          sc.cloudSyncKey = body.querySelector('#cSyncKey').value.trim();
          sc.cloudAutoSync = body.querySelector('#cAutoCloud').checked;
          app.saveState();
        };
        body.querySelector('#cCopyLinkBtn').addEventListener('click', () => app.copySyncCode(true));
        body.querySelector('#cCopyCodeBtn').addEventListener('click', () => app.copySyncCode(false));
        body.querySelector('#cApplyCodeBtn').addEventListener('click', async () => {
          const raw = body.querySelector('#cPasteCode').value.trim();
          if (!raw) return app.toast('請先在上方貼上同步碼或同步連結', 'warn');
          await app.applySyncCodeText(raw, () => close());
        });
        body.querySelector('#cSaveCloudBtn').addEventListener('click', () => {
          readCloudInputs();
          app.render();
          renderSettings(body);
          app.toast('✅ 已儲存雲端同步設定（本機生效）', 'ok');
        });
        body.querySelector('#cPushBtn').addEventListener('click', async () => {
          readCloudInputs();
          const btn = body.querySelector('#cPushBtn');
          btn.disabled = true; btn.textContent = '上傳中…';
          try {
            await app.cloudPush(false);
            renderSettings(body);
          } finally {
            if (btn.isConnected) { btn.disabled = false; btn.textContent = '⬆️ 立即上傳至雲端'; }
          }
        });
        body.querySelector('#cPullBtn').addEventListener('click', async () => {
          readCloudInputs();
          const btn = body.querySelector('#cPullBtn');
          btn.disabled = true; btn.textContent = '下載中…';
          try {
            const applied = await app.cloudPull(false);
            if (applied) close();
          } finally {
            if (btn.isConnected) { btn.disabled = false; btn.textContent = '⬇️ 立即從雲端下載'; }
          }
        });
        body.querySelector('#cCopyGasBtn').addEventListener('click', () => {
          app.copyText(window.LiveSync.UNIFIED_GAS_SCRIPT, '✅ 已複製最新統一版 GAS 程式碼（含即時行情＋跨裝置雲端同步）');
        });
      } else if (activeTab === 'paste') {
        body.querySelector('#pApplyPrices').addEventListener('click', () => {
          const n = window.LiveSync.parseBatchPrices(body.querySelector('#pPrices').value, app.state);
          if (!n) return app.toast('未偵測到有效的「代號 價格」格式', 'warn');
          app.saveAndRender();
          app.toast(`已更新 ${n} 檔股價`, 'ok');
        });
        body.querySelector('#pApplyDivs').addEventListener('click', () => {
          const n = window.LiveSync.parsePastedDividendText(body.querySelector('#pDivs').value, app.state);
          if (!n) return app.toast('未偵測到有效的配息資料', 'warn');
          app.saveAndRender();
          app.toast(`已解析更新 ${n} 檔配息設定`, 'ok');
        });
        body.querySelector('#pApplyCbc').addEventListener('click', () => {
          const n = window.LiveSync.parsePastedCbcText(body.querySelector('#pCbc').value, app.state);
          if (!n) return app.toast('未偵測到有效的央行利率格式', 'warn');
          app.saveAndRender();
          app.toast(`已解析 ${n} 筆央行利率紀錄`, 'ok');
        });
      } else if (activeTab === 'backup') {
        body.querySelector('#sPwaInstallBtn').addEventListener('click', () => app.promptPwaInstall());
        body.querySelector('#sForceRefreshBtn')?.addEventListener('click', () => app.forceRefreshApp());
        body.querySelector('#sExpJsonQuick')?.addEventListener('click', () => { app.exportJson(); renderSettings(body); });
        body.querySelector('#sExpJson').addEventListener('click', () => { app.exportJson(); renderSettings(body); });
        body.querySelector('#sCopyAiBrief')?.addEventListener('click', () => app.copyAiBrief());
        body.querySelector('#sExpCsv').addEventListener('click', () => app.exportCsv());
        body.querySelector('#sPrintBtn').addEventListener('click', () => { close(); setTimeout(() => window.print(), 150); });
        body.querySelector('#sImpJson').addEventListener('change', e => {
          const f = e.target.files?.[0];
          if (f) app.importJsonFile(f, close);
        });
        body.querySelector('#sResetBtn').addEventListener('click', () => {
          if (!confirm('確定要還原所有設定與資料為預設值？')) return;
          app.resetAll();
          close();
        });
      }
    }

    open({
      title: '⚙️ 設定、即時同步與資料工具箱',
      wide: true,
      bodyHtml: '',
      footHtml: `<button type="button" class="btn btn-primary" id="mCloseBtn">完成</button>`,
      onMount(body, foot) {
        renderSettings(body);
        foot.querySelector('#mCloseBtn').addEventListener('click', close);
      },
    });
  }

  // =========================================================================
  // 8. DATA HEALTH & FRESHNESS DIAGNOSTICS MODAL
  // =========================================================================
  function openDataHealthModal(app) {
    const dh = window.Engines.computeDataHealth(app.state);
    const statusLabel = dh.status === 'ok'
      ? '🟢 所有資料狀態健康'
      : (dh.status === 'danger' ? `🔴 發現 ${dh.warningCount} 項異常（含關鍵缺漏）` : `🟡 發現 ${dh.warningCount} 項資料待檢查`);

    const itemsHtml = dh.items.length
      ? `<div class="m-list">
          ${dh.items.map((item, idx) => `
            <div class="callout ${item.level === 'danger' ? 'danger' : 'warn'}" style="margin-bottom:0;">
              <div style="min-width:0;">
                <strong>${item.level === 'danger' ? '🔴' : '🟡'} ${esc(item.title)}</strong>
                <div style="font-size:0.79rem;color:var(--text-2);margin-top:3px;">${esc(item.detail)}</div>
              </div>
              <button type="button" class="btn btn-sm" data-health-jump="${idx}" style="white-space:nowrap;">前往處理 →</button>
            </div>
          `).join('')}
        </div>`
      : `<div class="callout ok" style="margin-bottom:0;">
          <span>✅ 行情快照新鮮、持股價格與除息日齊全、配息 54C 占比與央行利率皆正常，目前無任何資料異常。</span>
        </div>`;

    const bodyHtml = `
      <div class="callout ${dh.status === 'ok' ? 'ok' : (dh.status === 'danger' ? 'danger' : 'warn')}" style="margin-bottom:12px;">
        <div style="min-width:0;">
          <strong>${statusLabel}</strong>
          <div style="font-size:0.79rem;color:var(--text-2);margin-top:3px;">
            快照距今：<strong>${esc(dh.snapshotAgeText)}</strong>｜最後同步：${esc(dh.lastSyncDisplay)}<br>
            來源：${esc(app.state.syncConfig.lastSyncSource || '預設離線資料')}
          </div>
        </div>
      </div>

      ${itemsHtml}

      <div style="font-size:0.75rem;color:var(--text-3);margin-top:12px;line-height:1.5;">
        💡 判斷規則：系統會自動略過週末休市日（週六、週日顯示週五盤後快照不會誤報過期）；當超過 1 個交易日未更新，或持股缺少有效價格、除息日與 54C 實測占比時，頂欄同步燈號會自動轉黃提醒。
      </div>
    `;

    open({
      title: '🩺 資料健康與新鮮度診斷',
      bodyHtml,
      footHtml: `
        <button type="button" class="btn btn-soft" id="mHealthSyncBtn">🔄 立即重新同步</button>
        <button type="button" class="btn btn-primary" id="mHealthCloseBtn">關閉</button>
      `,
      onMount(body, foot) {
        body.querySelectorAll('[data-health-jump]').forEach(btn => {
          btn.addEventListener('click', () => {
            const item = dh.items[Number(btn.dataset.healthJump)];
            close();
            if (!item) return;
            if (item.targetTab === 'settings') {
              openSettingsModal(app, item.targetSub || 'sync');
            } else {
              app.state.ui.activeTab = item.targetTab;
              if (item.targetSub && app.state.ui.subTabs[item.targetTab] !== undefined) {
                app.state.ui.subTabs[item.targetTab] = item.targetSub;
              }
              app.saveAndRender();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          });
        });
        foot.querySelector('#mHealthSyncBtn').addEventListener('click', async () => {
          close();
          await app.triggerSync(true, false, true);
        });
        foot.querySelector('#mHealthCloseBtn').addEventListener('click', close);
      },
    });
  }

  // =========================================================================
  // 9. MOBILE CALENDAR (.ICS) REMINDER EXPORT MODAL
  // =========================================================================
  function openCalendarExportModal(app, preset = 'all') {
    const opts = {
      monthsAhead: 6,
      remindDaysBefore: 1,
      includeExDiv: preset !== 'loans',
      includePayDiv: preset !== 'loans',
      includeEstimatedDivs: true,
      includeLoanPay: preset !== 'dividends',
      includeGraceEnd: preset !== 'dividends',
    };

    const catBadge = {
      grace_end: { text: '寬限期滿', cls: 'badge-danger' },
      loan_pay: { text: '貸款扣款', cls: 'badge-warn' },
      ex_div: { text: '除息日', cls: 'badge-brand' },
      pay_div: { text: '配息入帳', cls: 'badge-ok' },
    };

    function renderPreview(body, foot) {
      const events = window.Engines.collectCalendarEvents(app.state, opts);
      const countEl = body.querySelector('#icsCountBadge');
      const listEl = body.querySelector('#icsPreviewList');
      const dlBtn = foot.querySelector('#mIcsDownloadBtn');

      if (countEl) countEl.textContent = `共 ${events.length} 筆提醒`;
      if (dlBtn) dlBtn.disabled = events.length === 0;

      if (!listEl) return;
      if (!events.length) {
        listEl.innerHTML = `<div class="callout warn" style="margin-bottom:0;"><span>目前篩選條件下沒有符合的未來提醒，請勾選更多事件類型或拉長匯出區間。</span></div>`;
        return;
      }

      const preview = events.slice(0, 10);
      listEl.innerHTML = `
        <div class="m-list" style="gap:6px;">
          ${preview.map(ev => {
            const b = catBadge[ev.category] || { text: '提醒', cls: '' };
            return `<div class="callout" style="margin-bottom:0;padding:8px 10px;">
              <div style="min-width:0;">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:2px;">
                  <span class="badge ${b.cls}">${b.text}</span>
                  <strong class="tnum" style="font-size:0.8rem;">${esc(ev.date)}</strong>
                  ${ev.estimated ? '<span class="badge">預估</span>' : ''}
                </div>
                <div style="font-size:0.8rem;font-weight:600;color:var(--text);">${esc(ev.title)}</div>
              </div>
            </div>`;
          }).join('')}
          ${events.length > preview.length ? `<div style="text-align:center;font-size:0.76rem;color:var(--text-3);padding:4px 0;">… 還有 ${events.length - preview.length} 筆提醒將一併匯出至 .ics 檔案</div>` : ''}
        </div>
      `;
    }

    const bodyHtml = `
      <div class="field-grid" style="margin-bottom:12px;">
        <div class="field">
          <label>匯出未來區間</label>
          <select id="icsMonths" class="editable">
            <option value="3" ${opts.monthsAhead === 3 ? 'selected' : ''}>未來 3 個月</option>
            <option value="6" ${opts.monthsAhead === 6 ? 'selected' : ''}>未來 6 個月（推薦）</option>
            <option value="12" ${opts.monthsAhead === 12 ? 'selected' : ''}>未來 12 個月（全年）</option>
          </select>
        </div>
        <div class="field">
          <label>手機通知時間（早上 09:00）</label>
          <select id="icsRemind" class="editable">
            <option value="1" ${opts.remindDaysBefore === 1 ? 'selected' : ''}>前 1 天 09:00 提醒（推薦）</option>
            <option value="3" ${opts.remindDaysBefore === 3 ? 'selected' : ''}>前 3 天 09:00 提醒</option>
            <option value="7" ${opts.remindDaysBefore === 7 ? 'selected' : ''}>前 7 天 09:00 提醒</option>
            <option value="0" ${opts.remindDaysBefore === 0 ? 'selected' : ''}>當天早上 09:00 提醒</option>
            <option value="-1">不設定推播通知（僅顯示於日曆）</option>
          </select>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
        <label class="check-label"><input type="checkbox" id="icsExDiv" ${opts.includeExDiv ? 'checked' : ''} /> 📅 <strong>除息日提醒</strong>（提醒除息前買進與除息日重掛蛛網條件單）</label>
        <label class="check-label"><input type="checkbox" id="icsPayDiv" ${opts.includePayDiv ? 'checked' : ''} /> 💰 <strong>配息發放日提醒</strong>（附預估配息金額）</label>
        <label class="check-label"><input type="checkbox" id="icsLoanPay" ${opts.includeLoanPay ? 'checked' : ''} /> 🏦 <strong>貸款每月繳款日</strong>（所有啟用貸款與當月扣款金額）</label>
        <label class="check-label"><input type="checkbox" id="icsGraceEnd" ${opts.includeGraceEnd ? 'checked' : ''} /> ⚠️ <strong>寬限期滿切換提醒</strong>（本息攤還首月特別警示）</label>
        <label class="check-label"><input type="checkbox" id="icsEstDiv" ${opts.includeEstimatedDivs ? 'checked' : ''} /> 🔮 依 ETF 歷史配息週期自動推估尚未公告之未來除息／發放日（標註預估）</label>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <strong style="font-size:0.84rem;">即將匯出的提醒預覽</strong>
        <span class="badge badge-brand" id="icsCountBadge">計算中…</span>
      </div>
      <div id="icsPreviewList" style="max-height:240px;overflow-y:auto;"></div>

      <div style="font-size:0.75rem;color:var(--text-3);margin-top:10px;line-height:1.5;">
        📲 <strong>手機匯入方式</strong>：iPhone（Safari）下載後直接點擊檔案即可一鍵加入 Apple 行事曆；Android / Google Calendar 點開即可匯入。每筆行程均具備唯一識別碼，日後更新重匯不會產生重複項目。
      </div>
    `;

    open({
      title: '📅 匯出手機日曆提醒 (.ics)',
      wide: true,
      bodyHtml,
      footHtml: `
        <button type="button" class="btn btn-soft" id="mIcsCloseBtn">關閉</button>
        <button type="button" class="btn btn-primary" id="mIcsDownloadBtn">⬇️ 下載 .ics 日曆檔</button>
      `,
      onMount(body, foot) {
        const syncOpts = () => {
          opts.monthsAhead = Number(body.querySelector('#icsMonths').value) || 6;
          opts.remindDaysBefore = Number(body.querySelector('#icsRemind').value);
          opts.includeExDiv = body.querySelector('#icsExDiv').checked;
          opts.includePayDiv = body.querySelector('#icsPayDiv').checked;
          opts.includeLoanPay = body.querySelector('#icsLoanPay').checked;
          opts.includeGraceEnd = body.querySelector('#icsGraceEnd').checked;
          opts.includeEstimatedDivs = body.querySelector('#icsEstDiv').checked;
          renderPreview(body, foot);
        };

        ['#icsMonths', '#icsRemind', '#icsExDiv', '#icsPayDiv', '#icsLoanPay', '#icsGraceEnd', '#icsEstDiv'].forEach(sel => {
          body.querySelector(sel).addEventListener('change', syncOpts);
        });

        foot.querySelector('#mIcsDownloadBtn').addEventListener('click', () => {
          const events = window.Engines.collectCalendarEvents(app.state, opts);
          if (!events.length) {
            app.toast('沒有可匯出的提醒事件', 'warn');
            return;
          }
          const icsText = window.Engines.generateIcsCalendar(events, {
            calName: '台股戰情 × 貸款配息提醒',
            remindDaysBefore: opts.remindDaysBefore,
          });
          const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const stamp = new Date().toISOString().slice(0, 10);
          a.href = url;
          a.download = `tw-wealth-hub-reminders-${stamp}.ics`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          app.toast(`📅 已下載日曆提醒檔（共 ${events.length} 筆行程），點開即可加入手機日曆！`, 'ok');
        });

        foot.querySelector('#mIcsCloseBtn').addEventListener('click', close);
        renderPreview(body, foot);
      },
    });
  }

  // =========================================================================
  // 10. DIVIDEND MONTH DETAIL BOTTOM SHEET (LAYERED DRILL-DOWN)
  // =========================================================================
  function openDividendMonthModal(app, initialMonth, initialMode) {
    let month = Math.max(1, Math.min(12, parseInt(initialMonth, 10) || 1));
    const mode = initialMode || app.state.ui.calendarMode || 'postActual';

    function renderMonthSheet(body) {
      const cfg = app.state.dividendConfig;
      const etfs = cfg.etfs || [];
      const divRes = window.Engines.computeDividendsAndTax(cfg);
      const m = divRes.months[month - 1];
      if (!m) return;

      const prevM = month === 1 ? 12 : month - 1;
      const nextM = month === 12 ? 1 : month + 1;
      const payers = etfs
        .map((e, idx) => ({ e, idx, amt: m.perEtf[e.code] || 0 }))
        .filter(x => x.amt > 0)
        .sort((a, b) => b.amt - a.amt);
      const isJanBonus = month === 1 && cfg.includeJanDoubleBonus && divRes.janOldBonus > 0;
      const titleEl = document.getElementById('sheetTitle');
      if (titleEl) titleEl.textContent = `🗓️ ${month} 月配息明細`;

      body.innerHTML = `
        <div class="cal-sheet-nav">
          <button type="button" class="btn btn-sm" id="mDivPrevBtn">◀ ${prevM} 月</button>
          <span class="badge badge-brand">${mode === 'postActual' ? '✨ 2027 實領模式' : (mode === 'postNormal' ? '🟢 換後常態模式' : '📦 換股前舊倉模式')}</span>
          <button type="button" class="btn btn-sm" id="mDivNextBtn">${nextM} 月 ▶</button>
        </div>

        <div class="m-kv-grid cols-3" style="margin-bottom:10px;">
          <div>
            <div class="m-kv-lbl">換股前舊倉</div>
            <div class="m-kv-val tnum">${fmtNT(m.preSum)}</div>
          </div>
          <div>
            <div class="m-kv-lbl">換後常態</div>
            <div class="m-kv-val tnum text-ok">${fmtNT(m.postNormal)}</div>
          </div>
          <div>
            <div class="m-kv-lbl">2027 實領</div>
            <div class="m-kv-val tnum" style="color:var(--brand-text);">${fmtNT(m.postActual)}</div>
          </div>
        </div>

        <div class="callout ${m.diff >= 0 ? 'ok' : 'warn'}" style="margin-bottom:12px;">
          <div style="font-size:0.8rem;" class="tnum">
            <strong>常態月差額（換後 − 舊倉）：</strong>
            <strong class="${m.diff >= 0 ? 'text-ok' : 'text-danger'}">${fmtSign(m.diff)}</strong>
            ${isJanBonus ? `<br>🎉 <strong>含 1 月舊息雙領紅利 +${fmtNT(divRes.janOldBonus)}</strong>（合計實領 ${fmtNT(m.postActual)}）` : ''}
          </div>
        </div>

        <div style="font-size:0.8rem;font-weight:800;margin-bottom:6px;color:var(--text-2);">🟢 換股後主力月配</div>
        <div class="cal-etf-detail-row" style="margin-bottom:12px;border-left:3px solid var(--ok);">
          <div class="cal-etf-detail-top">
            <div style="min-width:0;">
              <strong>${esc(divRes.postTarget.code)} ${esc(divRes.postTarget.name)}</strong>
              <span class="badge badge-ok" style="margin-left:4px;">主力月配</span>
            </div>
            <strong class="tnum text-ok">${fmtNT(m.postNormal)}</strong>
          </div>
          <div class="cal-etf-detail-sub tnum">
            <span>目標 ${cfg.postSwapLots406A} 張 × ${divRes.postTarget.divPerShare} 元/股</span>
            <span>${divRes.postTarget.lastExDate ? `最近除息 ${esc(divRes.postTarget.lastExDate)}` : ''}${divRes.postTarget.lastPayDate ? ` · 發放 ${esc(divRes.postTarget.lastPayDate)}` : ''}</span>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
          <strong style="font-size:0.8rem;color:var(--text-2);">📦 ${month} 月舊倉逐檔配息明細（共 ${payers.length} 檔）</strong>
          <span class="text-muted tnum" style="font-size:0.74rem;">合計 ${fmtNT(m.preSum)}</span>
        </div>

        ${payers.length ? `
          <div class="m-list" style="gap:7px;">
            ${payers.map(({ e, idx, amt }) => {
              const c54Txt = e.c54Pct != null ? `${e.c54Pct.toFixed(1)}%` : `${cfg.c54RatioPct}%(預設)`;
              const freq = (e.months || []).length >= 12 ? '月配' : ((e.months || []).length === 4 ? '季配' : ((e.months || []).length === 2 ? '半年配' : '年配'));
              return `<div class="cal-etf-detail-row">
                <div class="cal-etf-detail-top">
                  <div style="min-width:0;">
                    <strong>${esc(e.code)}</strong> ${esc(e.name)}
                    <span class="badge badge-brand">${freq}</span>
                    ${month === 1 && e.isJanOldBonus ? '<span class="badge badge-warn">1月雙領</span>' : ''}
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                    <strong class="tnum">${fmtNT(amt)}</strong>
                    <button type="button" class="btn btn-sm" data-m-edit-etf="${idx}" title="編輯標的">✏️</button>
                  </div>
                </div>
                <div class="cal-etf-detail-sub tnum">
                  <span>${e.lots} 張 × ${e.divPerShare} 元/股 · 54C ${c54Txt}${e.estYieldPct ? ` · 殖利率 ${e.estYieldPct}%` : ''}</span>
                  <span>${e.lastExDate ? `除息 ${esc(e.lastExDate)}` : ''}${e.lastPayDate ? ` · 發放 ${esc(e.lastPayDate)}` : ''}</span>
                </div>
              </div>`;
            }).join('')}
          </div>
        ` : `<div class="callout" style="margin-bottom:0;"><span class="text-muted">舊倉在 ${month} 月沒有配息入帳標的。</span></div>`}
      `;

      body.querySelector('#mDivPrevBtn').addEventListener('click', () => {
        month = prevM;
        renderMonthSheet(body);
      });
      body.querySelector('#mDivNextBtn').addEventListener('click', () => {
        month = nextM;
        renderMonthSheet(body);
      });
      body.querySelectorAll('[data-m-edit-etf]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.mEditEtf);
          openEtfModal(app, idx);
        });
      });
    }

    open({
      title: `🗓️ ${month} 月配息明細`,
      bodyHtml: '',
      footHtml: `<button type="button" class="btn btn-soft" id="mDivExportIcsBtn">📅 匯出除息/領息日曆</button><button type="button" class="btn btn-primary" id="mDivCloseBtn">完成</button>`,
      onMount(body, foot) {
        renderMonthSheet(body);
        foot.querySelector('#mDivExportIcsBtn').addEventListener('click', () => openCalendarExportModal(app, 'dividends'));
        foot.querySelector('#mDivCloseBtn').addEventListener('click', close);
      },
    });
  }

  // =========================================================================
  // 11. ANNUAL CLASH MONTH DETAIL BOTTOM SHEET (LAYERED DRILL-DOWN)
  // =========================================================================
  function openClashMonthModal(app, initialMonth) {
    let month = Math.max(1, Math.min(12, parseInt(initialMonth, 10) || 1));

    function renderClashSheet(body) {
      const E = window.Engines;
      const cfg = app.state.dividendConfig;
      const divRes = E.computeDividendsAndTax(cfg);
      const loanRes = E.computeLoans(app.state, divRes);
      const clashRes = E.computeCashflowClash(app.state, divRes, loanRes);
      const m = clashRes.months[month - 1];
      if (!m) return;

      const prevM = month === 1 ? 12 : month - 1;
      const nextM = month === 12 ? 1 : month + 1;
      const titleEl = document.getElementById('sheetTitle');
      if (titleEl) titleEl.textContent = `💥 ${m.ym} 對撞明細`;

      const totalPay = Math.max(1, m.totalLoanPay);
      const homePct = (m.payHome / totalPay) * 100;
      const revPct = (m.payRevolve / totalPay) * 100;
      const credPct = (m.payCredit / totalPay) * 100;

      // Per-loan payment breakdown for this exact year/month
      const floatAdj = loanRes.rateAdj.totalFloatAdjPct;
      const loanBreakdowns = (app.state.loans || [])
        .filter(l => l.enabled)
        .map(l => {
          const r = E.computeLoanPaymentForMonth(l, clashRes.year, month, floatAdj);
          return { l, pay: r.pay, graceEnded: r.graceEndedThisMonth, inGrace: r.inGrace };
        })
        .filter(x => x.pay > 0 || x.graceEnded)
        .sort((a, b) => b.pay - a.pay);

      const graceNames = loanBreakdowns.filter(x => x.graceEnded).map(x => `${x.l.id} ${x.l.name}`);
      const lv2Reached = m.runningPool >= clashRes.lv2Threshold;

      body.innerHTML = `
        <div class="cal-sheet-nav">
          <button type="button" class="btn btn-sm" id="mClashPrevBtn">◀ ${prevM} 月</button>
          <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
            ${m.badges.map(b => `<span class="badge ${b.cls}">${esc(b.text)}</span>`).join('')}
          </div>
          <button type="button" class="btn btn-sm" id="mClashNextBtn">${nextM} 月 ▶</button>
        </div>

        <div class="m-kv-grid cols-4" style="margin-bottom:10px;">
          <div>
            <div class="m-kv-lbl">實拿配息</div>
            <div class="m-kv-val tnum text-ok">${fmtNT(m.netDiv)}</div>
          </div>
          <div>
            <div class="m-kv-lbl">貸款應繳</div>
            <div class="m-kv-val tnum">${fmtNT(m.totalLoanPay)}</div>
          </div>
          <div>
            <div class="m-kv-lbl">當月淨流</div>
            <div class="m-kv-val tnum ${m.netCash >= 0 ? 'text-ok' : 'text-danger'}">${fmtSign(m.netCash)}</div>
          </div>
          <div>
            <div class="m-kv-lbl">累計水庫</div>
            <div class="m-kv-val tnum">${(m.runningPool / 10000).toFixed(1)}萬</div>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">
          <div class="progress-track" style="flex:1;">
            <div class="progress-fill" style="width:${Math.min(100, m.covPct).toFixed(0)}%;background:${m.covPct >= 100 ? 'var(--ok)' : 'var(--danger)'};"></div>
          </div>
          <span class="tnum" style="font-size:0.78rem;font-weight:800;">覆蓋 ${m.covPct.toFixed(1)}% · ${lv2Reached ? '💎 已達 Lv.2' : `距 Lv.2 ${fmtNT(Math.max(0, clashRes.lv2Threshold - m.runningPool))}`}</span>
        </div>

        ${graceNames.length ? `
          <div class="callout warn" style="margin-bottom:12px;">
            <div style="font-size:0.8rem;">
              ⚠️ <strong>本月寬限期滿跳升：</strong>${esc(graceNames.join('、'))} 進入本息攤還期，月繳金額增加。
            </div>
          </div>
        ` : ''}

        <div style="font-size:0.8rem;font-weight:800;margin-bottom:6px;color:var(--text-2);">🟢 配息入帳拆解</div>
        <div class="cal-etf-detail-row" style="margin-bottom:12px;border-left:3px solid var(--ok);">
          <div class="cal-etf-detail-top">
            <strong>預估總配息${m.hasJanBonus ? '（含1月雙領舊息）' : ''}</strong>
            <strong class="tnum text-ok">${fmtNT(m.grossDiv)}</strong>
          </div>
          <div class="cal-etf-detail-sub tnum">
            <span>預估二代健保：${fmtNT(m.estNhi)}（${cfg.deductNhiInClash ? '已於對撞扣除' : '僅參考未扣除'}）</span>
            <span>實拿淨額 <strong class="text-ok">${fmtNT(m.netDiv)}</strong></span>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
          <strong style="font-size:0.8rem;color:var(--text-2);">🏦 貸款三類扣款拆解</strong>
          <span class="text-muted tnum" style="font-size:0.74rem;">合計 ${fmtNT(m.totalLoanPay)}</span>
        </div>

        <div class="clash-loan-bar" title="一般房貸 ${homePct.toFixed(0)}% / 理財房貸 ${revPct.toFixed(0)}% / 信用貸款 ${credPct.toFixed(0)}%">
          ${homePct > 0 ? `<div style="width:${homePct.toFixed(1)}%;background:var(--loan-home);"></div>` : ''}
          ${revPct > 0 ? `<div style="width:${revPct.toFixed(1)}%;background:var(--loan-revolve);"></div>` : ''}
          ${credPct > 0 ? `<div style="width:${credPct.toFixed(1)}%;background:var(--loan-credit);"></div>` : ''}
        </div>

        <div class="m-kv-grid cols-3" style="margin-bottom:12px;">
          <div>
            <div class="m-kv-lbl">一般房貸 (${homePct.toFixed(0)}%)</div>
            <div class="m-kv-val tnum">${fmtNT(m.payHome)}</div>
          </div>
          <div>
            <div class="m-kv-lbl">理財型房貸 (${revPct.toFixed(0)}%)</div>
            <div class="m-kv-val tnum">${fmtNT(m.payRevolve)}</div>
          </div>
          <div>
            <div class="m-kv-lbl">信用貸款 (${credPct.toFixed(0)}%)</div>
            <div class="m-kv-val tnum">${fmtNT(m.payCredit)}</div>
          </div>
        </div>

        ${loanBreakdowns.length ? `
          <div style="font-size:0.78rem;font-weight:800;margin-bottom:6px;color:var(--text-2);">📄 本月逐筆貸款扣款（共 ${loanBreakdowns.length} 筆）</div>
          <div class="m-list" style="gap:6px;">
            ${loanBreakdowns.map(({ l, pay, graceEnded, inGrace }) => `
              <div class="cal-etf-detail-row" style="${graceEnded ? 'border-color:var(--warn);' : ''}">
                <div class="cal-etf-detail-top">
                  <div style="min-width:0;">
                    <span class="badge badge-brand">${esc(l.id)}</span>
                    <strong>${esc(l.name)}</strong>
                    ${graceEnded ? '<span class="badge badge-warn">寬限期滿</span>' : (inGrace ? '<span class="badge">寬限期</span>' : '')}
                  </div>
                  <strong class="tnum">${fmtNT(pay)}</strong>
                </div>
                <div class="cal-etf-detail-sub tnum">
                  <span>${esc(l.type)} · 每月 ${l.payDay} 日扣款</span>
                  <span>佔本月貸款 ${((pay / totalPay) * 100).toFixed(1)}%</span>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      `;

      body.querySelector('#mClashPrevBtn').addEventListener('click', () => {
        month = prevM;
        renderClashSheet(body);
      });
      body.querySelector('#mClashNextBtn').addEventListener('click', () => {
        month = nextM;
        renderClashSheet(body);
      });
    }

    open({
      title: `💥 ${app.state.dividendConfig.clashYear}/${String(month).padStart(2, '0')} 對撞明細`,
      bodyHtml: '',
      footHtml: `<button type="button" class="btn btn-soft" id="mClashToDivCalBtn">🗓️ 看該月配息明細</button><button type="button" class="btn btn-primary" id="mClashCloseBtn">完成</button>`,
      onMount(body, foot) {
        renderClashSheet(body);
        foot.querySelector('#mClashToDivCalBtn').addEventListener('click', () => openDividendMonthModal(app, month, app.state.dividendConfig.clashMode));
        foot.querySelector('#mClashCloseBtn').addEventListener('click', close);
      },
    });
  }

  return {
    open,
    close,
    openStockModal,
    openLoanModal,
    openScheduleModal,
    openRefiWizard,
    openEtfModal,
    openStockLedgerModal,
    openLoanLedgerModal,
    openCbcRecordModal,
    openSettingsModal,
    openDataHealthModal,
    openCalendarExportModal,
    openDividendMonthModal,
    openClashMonthModal,
  };
})();
