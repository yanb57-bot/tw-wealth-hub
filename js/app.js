/**
 * Main Application Controller (台股戰情 × 貸款配息總控)
 * Handles state persistence, auto-update on app open & visibility resume,
 * unified event delegation, 10-step loan undo, CSV/JSON export, and PWA lifecycle.
 */

(function () {
  const App = {
    state: null,
    loanUndoStack: [],
    refreshTimer: null,
    cloudPushTimer: null,
    deferredInstallPrompt: null,
    isSyncing: false,
    isCloudSyncing: false,
    lastSyncMs: 0,
    lastCloudPullMs: 0,
    c54QueryCode: '',
    c54QueryResult: null,
    expandedStockIds: new Set(),
    expandedAssetGroups: new Set(),
    expandedEtfCodes: new Set(),
    expandedTaxEtfCodes: new Set(),
    expandedStockTxIds: new Set(),
    expandedLoanLedgerYms: new Set(),

    init() {
      this.state = this.loadState();
      this.applyTheme();
      this.applyUrlTab();
      this.bindGlobalEvents();
      this.initPwa();
      this.render();
      this.setupAutoRefresh();

      // Handle cross-device #sync= link first, otherwise auto-pull from user's cloud Drive if configured
      if (/^#sync=/i.test(window.location.hash || '')) {
        this.checkUrlSyncHash();
      } else if (this.hasAutoCloudSync()) {
        this.cloudPull(true);
      }

      // Automatically fetch latest live quotes, dividends, 54C ratios, and CBC rates on app open!
      if (this.state.syncConfig.autoSyncOnOpen !== false) {
        this.triggerSync(false, true);
      }
    },

    loadState() {
      try {
        const raw = localStorage.getItem(window.Defaults.STORAGE_KEY);
        if (raw) return window.Defaults.normalizeState(JSON.parse(raw));
      } catch (e) {
        console.warn('localStorage load failed, using defaults', e);
      }
      return window.Defaults.createDefaultState();
    },

    saveState() {
      try {
        localStorage.setItem(window.Defaults.STORAGE_KEY, JSON.stringify(this.state));
      } catch (e) {
        console.warn('localStorage save failed', e);
      }
    },

    saveAndRender(markDataEdit = true) {
      if (markDataEdit && this.state && this.state.syncConfig) {
        this.state.syncConfig.lastDataEditAt = new Date().toISOString();
      }
      this.saveState();
      this.render();
      if (markDataEdit) {
        this.scheduleCloudPush();
      }
    },

    applyTheme() {
      const dark = this.state.ui.theme === 'dark';
      document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
      document.body.classList.toggle('force-mobile', Boolean(this.state.ui.forceMobile));
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', dark ? '#0b111d' : '#0f294a');
      const btn = document.getElementById('themeToggleBtn');
      if (btn) btn.textContent = dark ? '☀️' : '🌙';
    },

    applyUrlTab() {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (['overview', 'stocks', 'clash', 'loans', 'ledger'].includes(tab)) {
        this.state.ui.activeTab = tab;
      }
      const sub = params.get('sub');
      if (sub && this.state.ui.subTabs[tab]) {
        this.state.ui.subTabs[tab] = sub;
      }
    },

    getComputed() {
      const E = window.Engines;
      const portSum = E.calcPortfolioSummary(this.state.stocks, this.state.stockLedger, this.state.cashReserve);
      const divRes = E.computeDividendsAndTax(this.state.dividendConfig);
      const loanRes = E.computeLoans(this.state, divRes);
      const clashRes = E.computeCashflowClash(this.state, divRes, loanRes);
      const dataHealth = E.computeDataHealth(this.state);
      const waterfall = E.computeWaterfallAndStress(this.state, divRes, loanRes, portSum);
      const carrySpread = E.computeCarrySpreadDecision(this.state, divRes, loanRes, portSum);
      const rebalancePlan = E.computeRebalancePlan(this.state, portSum);
      const backupReminder = E.computeBackupReminder(this.state);
      const actionCenter = E.computeDailyActionCenter(this.state, {
        portSum, divRes, loanRes, clashRes, dataHealth, waterfall, carrySpread, rebalancePlan, backupReminder,
      });
      return { portSum, divRes, loanRes, clashRes, dataHealth, waterfall, carrySpread, rebalancePlan, backupReminder, actionCenter };
    },

    render() {
      const computed = this.getComputed();
      const tab = this.state.ui.activeTab || 'overview';

      // Update Desktop & Mobile Nav active states
      document.querySelectorAll('[data-nav-tab]').forEach(el => {
        el.classList.toggle('active', el.dataset.navTab === tab);
      });

      // Update Prominent 6-Index Global Market Bar
      this.renderMarketIndices();

      // Update Live Ticker Strip
      this.renderTickerStrip(computed);

      // Update Sync Pill & Settings Backup Reminder Dot
      this.renderSyncPill(computed);
      const bDot = document.getElementById('settingsBackupDot');
      if (bDot) {
        bDot.style.display = computed.backupReminder?.needsBackup ? 'block' : 'none';
      }

      // Render Active Tab View
      const mainEl = document.getElementById('appMain');
      if (tab === 'overview') mainEl.innerHTML = window.ViewsOverview.render(this.state, computed);
      else if (tab === 'stocks') mainEl.innerHTML = window.ViewsStocks.render(this.state, computed, { expandedStockIds: this.expandedStockIds, expandedAssetGroups: this.expandedAssetGroups });
      else if (tab === 'clash') mainEl.innerHTML = window.ViewsClash.render(this.state, computed, { c54QueryCode: this.c54QueryCode, c54QueryResult: this.c54QueryResult, expandedEtfCodes: this.expandedEtfCodes, expandedTaxEtfCodes: this.expandedTaxEtfCodes });
      else if (tab === 'loans') mainEl.innerHTML = window.ViewsLoans.render(this.state, computed, this.loanUndoStack.length);
      else if (tab === 'ledger') mainEl.innerHTML = window.ViewsLedger.render(this.state, computed, { expandedStockTxIds: this.expandedStockTxIds, expandedLoanLedgerYms: this.expandedLoanLedgerYms });
    },

    renderMarketIndices() {
      const grid = document.getElementById('marketGrid');
      if (!grid) return;
      const mi = this.state.syncConfig.marketIndices || {};
      const taiex = mi.taiex || this.state.syncConfig.taiex || null;
      const defs = [
        { key: 'taiex', data: taiex, label: '加權指數', tag: '台股', isTw: true },
        { key: 'txf', data: mi.txf || null, label: '台指期近一', tag: '期貨', isTw: true },
        { key: 'dji', data: mi.dji || null, label: '道瓊工業', tag: '美股', isTw: false },
        { key: 'ixic', data: mi.ixic || null, label: '那斯達克', tag: '美股', isTw: false },
        { key: 'gspc', data: mi.gspc || null, label: '標普 500', tag: '美股', isTw: false },
        { key: 'sox', data: mi.sox || null, label: '費城半導體', tag: '美股', isTw: false },
      ];

      grid.innerHTML = defs.map(item => {
        const d = item.data;
        if (!d || !(Number(d.price) > 0)) {
          return `<div class="mkt-pill ${item.isTw ? 'tw-core' : ''}">
            <div class="mkt-head"><span>${item.label}</span><span class="mkt-tag">${item.tag}</span></div>
            <div class="mkt-val tnum text-muted">—</div>
            <div class="mkt-chg text-muted">待同步</div>
          </div>`;
        }
        const chg = Number(d.change) || 0;
        const pct = Number(d.changePct) || 0;
        const dir = chg > 1e-6 ? 'up' : (chg < -1e-6 ? 'down' : 'flat');
        const cls = dir === 'up' ? 'text-up' : (dir === 'down' ? 'text-down' : 'text-muted');
        const arrow = dir === 'up' ? '▲' : (dir === 'down' ? '▼' : '—');
        const sign = chg > 0 ? '+' : '';
        const priceStr = Number(d.price).toLocaleString(undefined, { minimumFractionDigits: item.key === 'txf' ? 0 : 2, maximumFractionDigits: 2 });
        const chgStr = `${arrow} ${sign}${chg.toFixed(item.key === 'txf' ? 0 : 2)} (${sign}${pct.toFixed(2)}%)`;
        return `<div class="mkt-pill ${dir} ${item.isTw ? 'tw-core' : ''}" title="${item.label}${d.time ? ` · 更新 ${d.time}` : ''}">
          <div class="mkt-head"><span>${item.label}</span><span class="mkt-tag">${item.tag}</span></div>
          <div class="mkt-val tnum ${cls}">${priceStr}</div>
          <div class="mkt-chg tnum ${cls}">${chgStr}</div>
        </div>`;
      }).join('');
    },

    renderTickerStrip(computed) {
      const el = document.getElementById('tickerInner');
      if (!el) return;
      const cbc = this.state.cbcOnline.history?.[0];
      const dh = computed.dataHealth;
      const cbcHtml = cbc
        ? `<span class="ticker-item tnum">🏛️ 央行重貼現率 <strong>${Number(cbc.rate).toFixed(3)}%</strong> (${cbc.date})</span>`
        : '';
      const covHtml = `<span class="ticker-item tnum">💥 配息覆蓋率 <strong class="${computed.loanRes.coveragePct >= 100 ? 'text-ok' : 'text-danger'}">${computed.loanRes.coveragePct.toFixed(1)}%</strong></span>`;
      const healthChip = `<button type="button" class="health-chip ${dh.status}" data-action="open-health" title="點擊檢視資料新鮮度、54C 完整度與除息日診斷"><span class="health-dot"></span><span>${dh.status === 'ok' ? '資料健康' : `資料待檢(${dh.warningCount})`}</span></button>`;
      const syncHtml = `<div style="display:flex;align-items:center;gap:8px;white-space:nowrap;">${healthChip}<span class="text-muted tnum">${this.state.syncConfig.lastSyncTime ? `更新：${this.state.syncConfig.lastSyncTime}` : '開啟自動同步'}</span></div>`;
      el.innerHTML = `<div class="ticker-group">${cbcHtml}${covHtml}</div>${syncHtml}`;
    },

    renderSyncPill(computed) {
      const pill = document.getElementById('syncPillBtn');
      if (!pill) return;
      const dh = computed?.dataHealth || window.Engines.computeDataHealth(this.state);
      const hasLive = Boolean(this.state.syncConfig.lastSyncTime);
      pill.classList.toggle('syncing', this.isSyncing);
      pill.classList.toggle('live', !this.isSyncing && hasLive && dh.status === 'ok');
      pill.classList.toggle('warn', !this.isSyncing && dh.status === 'warn');
      pill.classList.toggle('danger', !this.isSyncing && dh.status === 'danger');
      const lbl = pill.querySelector('.sync-lbl');
      if (lbl) {
        lbl.textContent = this.isSyncing ? '更新中…' : (this.state.syncConfig.marketStatus || '即時更新');
      }
    },

    async triggerSync(deepFinMind = false, silent = false, force54c = false) {
      if (this.isSyncing) return;
      this.isSyncing = true;
      this.renderSyncPill();
      try {
        const res = await window.LiveSync.syncAllLive(this.state, { deepFinMind, force54c });
        this.lastSyncMs = Date.now();
        this.saveAndRender(false);
        if (!silent) {
          this.toast(`✅ 已更新 ${res.stocks} 檔持股、${res.etfs} 檔配息、${res.c54Count} 檔 54C 占比${res.cbc ? '與央行最新利率' : ''}（${res.source}）`, 'ok');
        }
      } catch (err) {
        if (!silent) this.toast(`同步發生錯誤：${err.message}`, 'warn');
      } finally {
        this.isSyncing = false;
        this.renderSyncPill();
      }
    },

    async run54cLookup(rawCode) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) return this.toast('請輸入股票或 ETF 代號', 'warn');
      this.c54QueryCode = code;
      try {
        const res = await window.LiveSync.lookup54c(code, this.state);
        this.c54QueryResult = res;
        this.render();
        if (res.c54LatestPct !== null && res.c54LatestPct !== undefined) {
          this.toast(`✅ ${res.code} ${res.name}｜最新 54C ${res.c54LatestPct}% · 年均 ${res.c54AvgPct}%`, 'ok');
        } else {
          this.toast(`⚠️ ${res.code} 目前證交所尚未揭露配息組成占比`, 'info');
        }
      } catch (err) {
        this.toast(`查詢 54C 失敗：${err.message}`, 'danger');
      }
    },

    setupAutoRefresh() {
      if (this.refreshTimer) clearInterval(this.refreshTimer);
      const sec = Number(this.state.syncConfig.autoRefreshSec) || 0;
      if (sec >= 30) {
        this.refreshTimer = setInterval(() => {
          if (!document.hidden) this.triggerSync(false, true);
        }, sec * 1000);
      }
    },

    pushLoanUndo() {
      this.loanUndoStack.push(JSON.stringify(this.state.loans));
      if (this.loanUndoStack.length > 10) this.loanUndoStack.shift();
    },

    undoLoan() {
      if (!this.loanUndoStack.length) return;
      this.state.loans = JSON.parse(this.loanUndoStack.pop());
      this.saveAndRender();
      this.toast('已復原上一筆貸款操作', 'ok');
    },

    quickFillLoanLedger(idx) {
      const row = this.state.loanLedger[idx];
      if (!row) return;
      const computed = this.getComputed();
      const [y, m] = String(row.ym || '2027/01').split('/').map(Number);
      let bHome = 0, bRev = 0, bCred = 0;
      this.state.loans.forEach(l => {
        const res = window.Engines.computeLoanPaymentForMonth(l, y, m, computed.loanRes.rateAdj.totalFloatAdjPct);
        if (l.type === '一般房貸') bHome += res.pay;
        else if (l.type === '理財型房貸') bRev += res.pay;
        else bCred += res.pay;
      });
      row.actualHome = bHome;
      row.actualRevolve = bRev;
      row.actualCredit = bCred;
      row.status = '已扣款';
      this.saveAndRender();
      this.toast(`已依預算帶入 ${row.ym} 並標記「已扣款」`, 'ok');
    },

    toast(message, kind = 'info', actionLabel = null, actionFn = null) {
      const stack = document.getElementById('toastStack');
      if (!stack) return;
      const el = document.createElement('div');
      el.className = `toast ${kind}`;
      const span = document.createElement('span');
      span.textContent = message;
      el.appendChild(span);
      if (actionLabel && typeof actionFn === 'function') {
        const btn = document.createElement('button');
        btn.className = 'toast-action';
        btn.textContent = actionLabel;
        btn.addEventListener('click', () => { actionFn(); el.remove(); });
        el.appendChild(btn);
      }
      stack.appendChild(el);
      setTimeout(() => el.remove(), actionLabel ? 5500 : 2800);
    },

    async copyText(text, okMsg = '已複製到剪貼簿') {
      try {
        await navigator.clipboard.writeText(text);
        this.toast(okMsg, 'ok');
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        this.toast(okMsg, 'ok');
      }
    },

    copyAiBrief() {
      const computed = this.getComputed();
      const brief = window.Engines.buildAiPortfolioBrief(this.state, computed);
      this.copyText(brief, '✅ 已複製最新持股摘要（已略過個人 Token），直接貼給 AI 即可診斷！');
    },

    hasAutoCloudSync() {
      const sc = this.state?.syncConfig;
      return Boolean(sc && String(sc.customGasUrl || '').trim() && String(sc.cloudSyncKey || '').trim().length >= 4 && sc.cloudAutoSync !== false);
    },

    applySyncedState(payload, sourceLabel, cloudUpdatedAt = '') {
      const prevSc = this.state?.syncConfig || {};
      const preserved = {
        customGasUrl: prevSc.customGasUrl || '',
        cloudSyncKey: prevSc.cloudSyncKey || '',
        cloudAutoSync: prevSc.cloudAutoSync !== false,
        finmindToken: prevSc.finmindToken || '',
        autoRefreshSec: Number(prevSc.autoRefreshSec) || 0,
        autoSyncOnOpen: prevSc.autoSyncOnOpen !== false,
        autoRaiseHigh: prevSc.autoRaiseHigh !== false,
        syncDividend: prevSc.syncDividend !== false,
        syncSplit: prevSc.syncSplit !== false,
        lastBackupAt: prevSc.lastBackupAt || '',
      };
      const next = window.Defaults.normalizeState(payload);
      Object.assign(next.syncConfig, preserved);
      next.syncConfig.lastCloudSyncAt = new Date().toISOString();
      next.syncConfig.lastCloudDirection = sourceLabel || 'code';
      const editTs = cloudUpdatedAt || payload?.syncMeta?.lastDataEditAt || payload?.exportedAt || '';
      if (editTs) next.syncConfig.lastDataEditAt = editTs;

      this.state = next;
      this.loanUndoStack = [];
      this.applyTheme();
      this.setupAutoRefresh();
      this.saveAndRender(false);
    },

    async copySyncCode(asLink = false) {
      try {
        const code = await window.Engines.encodeSyncCode(this.state);
        if (asLink) {
          const url = `${location.origin}${location.pathname}#sync=${code}`;
          await this.copyText(url, '✅ 已複製跨裝置同步連結！傳給自己並在另一台裝置打開即可同步');
        } else {
          await this.copyText(code, `✅ 已複製跨裝置同步碼（約 ${code.length} 字元）！到另一台裝置貼上即可還原`);
        }
      } catch (err) {
        this.toast(`產生同步碼失敗：${err.message}`, 'danger');
      }
    },

    async applySyncCodeText(rawText, onDone) {
      try {
        const parsed = await window.Engines.decodeSyncCode(rawText);
        const sCnt = Array.isArray(parsed.stocks) ? parsed.stocks.length : 0;
        const lCnt = Array.isArray(parsed.loans) ? parsed.loans.length : 0;
        if (!confirm(`確認套用同步資料（含 ${sCnt} 檔持股、${lCnt} 筆貸款）並覆蓋本裝置資料？（本機的 GAS 網址與金鑰會保留）`)) {
          return false;
        }
        this.applySyncedState(parsed, 'code', parsed.syncMeta?.lastDataEditAt || parsed.exportedAt || '');
        if (typeof onDone === 'function') onDone();
        this.toast(`✅ 已完成跨裝置同步（${this.state.stocks.length} 檔持股、${this.state.loans.length} 筆貸款）`, 'ok');
        this.triggerSync(false, true);
        return true;
      } catch (err) {
        this.toast(`同步碼還原失敗：${err.message}`, 'danger');
        return false;
      }
    },

    async checkUrlSyncHash() {
      const hash = window.location.hash || '';
      if (!/^#sync=/i.test(hash)) return;
      try {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch (_) {}
      try {
        const parsed = await window.Engines.decodeSyncCode(hash);
        const sCnt = Array.isArray(parsed.stocks) ? parsed.stocks.length : 0;
        const lCnt = Array.isArray(parsed.loans) ? parsed.loans.length : 0;
        if (confirm(`偵測到跨裝置同步連結（含 ${sCnt} 檔持股、${lCnt} 筆貸款），是否立即覆蓋還原至本裝置？`)) {
          this.applySyncedState(parsed, 'code', parsed.syncMeta?.lastDataEditAt || parsed.exportedAt || '');
          this.toast(`✅ 已從同步連結還原 ${this.state.stocks.length} 檔持股與 ${this.state.loans.length} 筆貸款！`, 'ok');
          this.triggerSync(false, true);
        }
      } catch (err) {
        this.toast(`無法解析同步連結：${err.message}`, 'warn');
      }
    },

    scheduleCloudPush() {
      if (!this.hasAutoCloudSync()) return;
      if (this.cloudPushTimer) clearTimeout(this.cloudPushTimer);
      this.cloudPushTimer = setTimeout(() => {
        this.cloudPushTimer = null;
        this.cloudPush(true);
      }, 2000);
    },

    async cloudPush(silent = false) {
      if (this.isCloudSyncing) return false;
      this.isCloudSyncing = true;
      try {
        const res = await window.LiveSync.cloudPushState(this.state);
        this.state.syncConfig.lastCloudSyncAt = new Date().toISOString();
        this.state.syncConfig.lastCloudDirection = 'push';
        if (res.updatedAt) this.state.syncConfig.lastDataEditAt = res.updatedAt;
        this.saveState();
        this.render();
        if (!silent) {
          this.toast(`☁️ 已上傳至個人 Google 雲端硬碟（${res.stocksCount ?? this.state.stocks.length} 檔持股、${res.loansCount ?? this.state.loans.length} 筆貸款）`, 'ok');
        }
        return true;
      } catch (err) {
        if (!silent) this.toast(`雲端上傳失敗：${err.message}`, 'danger');
        else console.warn('[Auto cloud push skipped]', err.message);
        return false;
      } finally {
        this.isCloudSyncing = false;
      }
    },

    async cloudPull(silent = false) {
      if (this.isCloudSyncing) return false;
      this.isCloudSyncing = true;
      try {
        const res = await window.LiveSync.cloudPullState(this.state);
        this.lastCloudPullMs = Date.now();
        if (res.empty || !res.state) {
          if (!silent) this.toast('雲端尚無資料，請先從有最新持股的裝置點「⬆️ 立即上傳至雲端」', 'warn');
          return false;
        }
        const cloudMs = Date.parse(res.updatedAt || res.state?.syncMeta?.lastDataEditAt || '') || 0;
        const localMs = Date.parse(this.state.syncConfig?.lastDataEditAt || '') || 0;
        if (silent && localMs > 0 && cloudMs > 0 && cloudMs <= localMs + 2000) {
          return false;
        }
        if (!silent) {
          const sCnt = Array.isArray(res.state.stocks) ? res.state.stocks.length : 0;
          const lCnt = Array.isArray(res.state.loans) ? res.state.loans.length : 0;
          if (!confirm(`已讀取雲端資料（${sCnt} 檔持股、${lCnt} 筆貸款），是否立即覆蓋還原至本裝置？`)) {
            return false;
          }
        }
        this.applySyncedState(res.state, 'pull', res.updatedAt || '');
        this.toast(silent ? '☁️ 已自動同步雲端最新持股與帳本' : `☁️ 已從雲端下載 ${this.state.stocks.length} 檔持股與 ${this.state.loans.length} 筆貸款`, 'ok');
        this.triggerSync(false, true);
        return true;
      } catch (err) {
        if (!silent) this.toast(`雲端下載失敗：${err.message}`, 'danger');
        else console.warn('[Auto cloud pull skipped]', err.message);
        return false;
      } finally {
        this.isCloudSyncing = false;
      }
    },

    exportJson() {
      const nowIso = new Date().toISOString();
      if (this.state && this.state.syncConfig) {
        this.state.syncConfig.lastBackupAt = nowIso;
      }
      const safeClone = JSON.parse(JSON.stringify(this.state));
      // Do not leak personal tokens in default export unless user kept them empty
      const blob = new Blob([JSON.stringify(safeClone, null, 2)], { type: 'application/json;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `台股戰情貸款總控_備份_${window.Defaults.todayTaipei()}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      this.saveAndRender(false);
      this.toast('✅ 已下載完整 JSON 備份檔並更新備份時間', 'ok');
    },

    importJsonFile(file, onDone) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          const { state, kind } = window.Defaults.importAnyBackup(this.state, parsed);
          this.state = state;
          this.loanUndoStack = [];
          this.applyTheme();
          this.setupAutoRefresh();
          this.saveAndRender(false);
          if (typeof onDone === 'function') onDone();
          this.toast(`✅ 成功匯入${kind}`, 'ok');
        } catch (err) {
          this.toast(`匯入失敗：${err.message}`, 'danger');
        }
      };
      reader.readAsText(file);
    },

    exportCsv() {
      const computed = this.getComputed();
      const lines = ['\uFEFF=== 台股戰情持股 ===', '代號,名稱,市場,股數,均價,現價,還原高點H\',未實現損益,三層比例'];
      this.state.stocks.forEach(s => {
        const u = window.Engines.calcUnrealized(s);
        const h = window.Engines.calcAdjustedHigh(s);
        lines.push(`${s.code},"${s.name}",${s.market},${s.shares},${s.avgCost},${s.price},${h},${Math.round(u.pnl)},${s.corePct}/${s.defPct}/${s.gridPct}`);
      });
      lines.push('', '=== 貸款總控清單 ===', '編號,名稱,類型,利率別,核貸額,適用利率%,本月應繳,待繳本金,寬限後月繳,狀態');
      computed.loanRes.items.forEach(l => {
        lines.push(`${l.id},"${l.name}",${l.type},${l.isFloat ? '機動' : '固定'},${l.amount},${l.effRate.toFixed(3)},${l.monthly},${l.bal},${l.postGrace},"${l.status}"`);
      });
      lines.push('', `=== ${computed.clashRes.year} 配息×貸款對撞 ===`, '月份,實拿配息,貸款應繳,淨現金流,覆蓋率%,累計水庫');
      computed.clashRes.months.forEach(m => {
        lines.push(`${m.ym},${Math.round(m.netDiv)},${Math.round(m.totalLoanPay)},${Math.round(m.netCash)},${m.covPct.toFixed(1)},${Math.round(m.runningPool)}`);
      });
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `台股戰情貸款總控_報表_${window.Defaults.todayTaipei()}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      this.toast('已匯出整合 CSV 報表', 'ok');
    },

    resetAll() {
      this.state = window.Defaults.createDefaultState();
      this.loanUndoStack = [];
      this.applyTheme();
      this.saveAndRender(false);
      this.toast('已還原預設資料，正在同步最新行情…', 'ok');
      this.triggerSync(false, true);
    },

    initPwa() {
      if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
          this._swReg = reg;
          reg.update().catch(() => {});
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') reg.update().catch(() => {});
          });
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                this.toast('偵測到新版 App，點擊立即更新', 'ok', '立即更新', () => {
                  nw.postMessage({ type: 'SKIP_WAITING' });
                });
              }
            });
          });
        }).catch(() => {});
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (!this._reloading) { this._reloading = true; location.reload(); }
        });
      }

      const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
      window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        this.deferredInstallPrompt = e;
        if (!isStandalone && !sessionStorage.getItem('pwa_banner_closed')) {
          const b = document.getElementById('pwaBanner');
          if (b) b.style.display = 'block';
        }
      });
      window.addEventListener('appinstalled', () => {
        const b = document.getElementById('pwaBanner');
        if (b) b.style.display = 'none';
        this.toast('✅ App 已成功安裝到主畫面', 'ok');
      });

      // Auto-refresh when returning to foreground if stale > 5 minutes (and pull cloud updates if > 30s)
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          if (this.hasAutoCloudSync() && Date.now() - this.lastCloudPullMs > 30 * 1000) {
            this.cloudPull(true);
          }
          if (this.state.syncConfig.autoSyncOnOpen !== false && Date.now() - this.lastSyncMs > 5 * 60 * 1000) {
            this.triggerSync(false, true);
          }
        }
      });
    },

    async promptPwaInstall() {
      if (this.deferredInstallPrompt) {
        this.deferredInstallPrompt.prompt();
        const choice = await this.deferredInstallPrompt.userChoice;
        this.deferredInstallPrompt = null;
        if (choice?.outcome === 'accepted') {
          const b = document.getElementById('pwaBanner');
          if (b) b.style.display = 'none';
        }
      } else {
        this.toast('iPhone 請點 Safari 分享 →「加入主畫面」；Android 請點 Chrome 右上選單 →「安裝應用程式」', 'info');
      }
    },

    async forceRefreshApp() {
      this.toast('🔄 正在清除舊快取並載入最新版（保留全部資料）…', 'info');
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.filter(k => k.startsWith('tw-wealth-hub-')).map(k => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map(r => r.unregister()));
        }
      } catch (e) {
        console.warn('forceRefreshApp error:', e);
      }
      const nextUrl = new URL(location.href);
      nextUrl.searchParams.set('_v', String(Date.now()));
      location.replace(nextUrl.toString());
    },

    bindGlobalEvents() {
      // Sheet backdrop close
      const bd = document.getElementById('sheetBackdrop');
      bd.addEventListener('click', e => { if (e.target === bd) window.Modals.close(); });
      document.getElementById('sheetCloseBtn').addEventListener('click', () => window.Modals.close());
      document.addEventListener('keydown', e => { if (e.key === 'Escape') window.Modals.close(); });

      // Header buttons
      document.getElementById('syncPillBtn').addEventListener('click', () => this.triggerSync(true, false));
      document.getElementById('themeToggleBtn').addEventListener('click', () => {
        this.state.ui.theme = this.state.ui.theme === 'dark' ? 'light' : 'dark';
        this.applyTheme();
        this.saveState();
      });
      document.getElementById('settingsBtn').addEventListener('click', () => window.Modals.openSettingsModal(this, 'sync'));

      // PWA banner buttons
      document.getElementById('pwaInstallBtn')?.addEventListener('click', () => this.promptPwaInstall());
      document.getElementById('pwaDismissBtn')?.addEventListener('click', () => {
        sessionStorage.setItem('pwa_banner_closed', '1');
        document.getElementById('pwaBanner').style.display = 'none';
      });

      // Delegated clicks across whole document
      document.addEventListener('click', e => {
        const dismissBtn = e.target.closest('[data-dismiss-action-item]');
        if (dismissBtn) {
          e.stopPropagation();
          const itemId = String(dismissBtn.dataset.dismissActionItem || '').trim();
          if (itemId) {
            const todayIso = window.Defaults.todayTaipei();
            const cur = this.state.ui.dismissedActions || { date: '', ids: [] };
            const ids = cur.date === todayIso && Array.isArray(cur.ids) ? [...cur.ids] : [];
            if (!ids.includes(itemId)) ids.push(itemId);
            this.state.ui.dismissedActions = { date: todayIso, ids };
            this.saveAndRender(false);
            this.toast('✓ 已標記完成並從今日行動清單刪除', 'ok', '↩ 復原', () => {
              const latest = this.state.ui.dismissedActions;
              if (latest && latest.date === todayIso) {
                latest.ids = latest.ids.filter(x => x !== itemId);
                this.saveAndRender(false);
              }
            });
          }
          return;
        }

        const navBtn = e.target.closest('[data-nav-tab]');
        if (navBtn) {
          this.state.ui.activeTab = navBtn.dataset.navTab;
          this.saveAndRender(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }

        const subBtn = e.target.closest('[data-subtab-group]');
        if (subBtn) {
          this.state.ui.subTabs[subBtn.dataset.subtabGroup] = subBtn.dataset.subtab;
          this.saveAndRender(false);
          return;
        }

        const jumpStock = e.target.closest('[data-jump-stock]');
        if (jumpStock) {
          this.state.ui.selectedStockId = jumpStock.dataset.jumpStock;
          this.state.ui.activeTab = 'stocks';
          this.state.ui.subTabs.stocks = jumpStock.dataset.jumpSub || 'defense';
          this.saveAndRender(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }

        const jumpTab = e.target.closest('[data-jump-tab]');
        if (jumpTab) {
          const t = jumpTab.dataset.jumpTab;
          this.state.ui.activeTab = t;
          if (jumpTab.dataset.jumpSub && this.state.ui.subTabs[t] !== undefined) {
            this.state.ui.subTabs[t] = jumpTab.dataset.jumpSub;
          }
          this.saveAndRender(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }

        const accBtn = e.target.closest('[data-toggle-acc]');
        if (accBtn) {
          const k = accBtn.dataset.toggleAcc;
          this.state.ui.accordions[k] = !this.state.ui.accordions[k];
          this.saveAndRender(false);
          return;
        }

        const loanToggleBtn = e.target.closest('[data-loan-toggle-btn]');
        if (loanToggleBtn) {
          const idx = Number(loanToggleBtn.dataset.loanToggleBtn);
          if (this.state.loans[idx]) {
            this.pushLoanUndo();
            this.state.loans[idx].enabled = !this.state.loans[idx].enabled;
            this.saveAndRender();
          }
          return;
        }

        const setStratBtn = e.target.closest('[data-set-strategy]');
        if (setStratBtn) {
          const k = setStratBtn.dataset.setStrategy;
          const v = Number(setStratBtn.dataset.val);
          if (k && Number.isFinite(v)) {
            this.state.strategyConfig[k] = v;
            this.saveAndRender();
          }
          return;
        }

        const toggleAssetGrpBtn = e.target.closest('[data-toggle-asset-group]');
        if (toggleAssetGrpBtn) {
          const gId = toggleAssetGrpBtn.dataset.toggleAssetGroup;
          if (this.expandedAssetGroups.has(gId)) this.expandedAssetGroups.delete(gId);
          else this.expandedAssetGroups.add(gId);
          this.render();
          return;
        }

        const toggleAllAssetGrpsBtn = e.target.closest('[data-toggle-all-asset-groups]');
        if (toggleAllAssetGrpsBtn) {
          if (toggleAllAssetGrpsBtn.dataset.toggleAllAssetGroups === 'expand') {
            const groups = window.Engines.groupStocksByAssetBucket(this.state.stocks, { includeEmpty: true });
            const nonEmpty = groups.filter(g => g.count > 0);
            (nonEmpty.length ? nonEmpty : groups).forEach(g => this.expandedAssetGroups.add(g.id));
          } else {
            this.expandedAssetGroups.clear();
          }
          this.render();
          return;
        }

        const toggleCardBtn = e.target.closest('[data-toggle-stock-card]');
        if (toggleCardBtn) {
          const id = toggleCardBtn.dataset.toggleStockCard;
          if (this.expandedStockIds.has(id)) this.expandedStockIds.delete(id);
          else this.expandedStockIds.add(id);
          this.render();
          return;
        }

        const toggleAllBtn = e.target.closest('[data-toggle-all-stock-cards]');
        if (toggleAllBtn) {
          if (toggleAllBtn.dataset.toggleAllStockCards === 'expand') {
            const groups = window.Engines.groupStocksByAssetBucket(this.state.stocks, { includeEmpty: true });
            groups
              .filter(g => this.expandedAssetGroups.has(g.id))
              .forEach(g => g.stocks.forEach(s => this.expandedStockIds.add(s.id)));
          } else {
            this.expandedStockIds.clear();
          }
          this.render();
          return;
        }

        const clashYearBtn = e.target.closest('[data-clash-year]');
        if (clashYearBtn) {
          this.state.dividendConfig.clashYear = Number(clashYearBtn.dataset.clashYear) || 2027;
          this.saveAndRender(false);
          return;
        }

        const calModeBtn = e.target.closest('[data-cal-mode]');
        if (calModeBtn) {
          this.state.ui.calendarMode = calModeBtn.dataset.calMode;
          this.saveAndRender(false);
          return;
        }

        const toggleEtfBtn = e.target.closest('[data-toggle-etf-card]');
        if (toggleEtfBtn) {
          const code = toggleEtfBtn.dataset.toggleEtfCard;
          if (this.expandedEtfCodes.has(code)) this.expandedEtfCodes.delete(code);
          else this.expandedEtfCodes.add(code);
          this.render();
          return;
        }

        const toggleAllEtfBtn = e.target.closest('[data-toggle-all-etf-cards]');
        if (toggleAllEtfBtn) {
          if (toggleAllEtfBtn.dataset.toggleAllEtfCards === 'expand') {
            (this.state.dividendConfig.etfs || []).forEach(etf => this.expandedEtfCodes.add(etf.code));
          } else {
            this.expandedEtfCodes.clear();
          }
          this.render();
          return;
        }

        const toggleTaxEtfBtn = e.target.closest('[data-toggle-tax-etf]');
        if (toggleTaxEtfBtn) {
          const code = toggleTaxEtfBtn.dataset.toggleTaxEtf;
          if (this.expandedTaxEtfCodes.has(code)) this.expandedTaxEtfCodes.delete(code);
          else this.expandedTaxEtfCodes.add(code);
          this.render();
          return;
        }

        const toggleAllTaxBtn = e.target.closest('[data-toggle-all-tax-etfs]');
        if (toggleAllTaxBtn) {
          if (toggleAllTaxBtn.dataset.toggleAllTaxEtfs === 'expand') {
            (this.state.dividendConfig.etfs || []).forEach(etf => this.expandedTaxEtfCodes.add(etf.code));
          } else {
            this.expandedTaxEtfCodes.clear();
          }
          this.render();
          return;
        }

        const stockLedFilterBtn = e.target.closest('[data-stock-ledger-filter]');
        if (stockLedFilterBtn) {
          this.state.ui.stockLedgerFilter = stockLedFilterBtn.dataset.stockLedgerFilter || 'all';
          this.saveAndRender(false);
          return;
        }

        const toggleStockTxBtn = e.target.closest('[data-toggle-stock-tx]');
        if (toggleStockTxBtn) {
          const id = toggleStockTxBtn.dataset.toggleStockTx;
          if (this.expandedStockTxIds.has(id)) this.expandedStockTxIds.delete(id);
          else this.expandedStockTxIds.add(id);
          this.render();
          return;
        }

        const toggleAllTxBtn = e.target.closest('[data-toggle-all-stock-txs]');
        if (toggleAllTxBtn) {
          if (toggleAllTxBtn.dataset.toggleAllStockTxs === 'expand') {
            (this.state.stockLedger || []).forEach(tx => this.expandedStockTxIds.add(tx.id));
          } else {
            this.expandedStockTxIds.clear();
          }
          this.render();
          return;
        }

        const loanLedFilterBtn = e.target.closest('[data-loan-ledger-filter]');
        if (loanLedFilterBtn) {
          this.state.ui.loanLedgerFilter = loanLedFilterBtn.dataset.loanLedgerFilter || 'all';
          this.saveAndRender(false);
          return;
        }

        const toggleLoanLedBtn = e.target.closest('[data-toggle-loan-ledger]');
        if (toggleLoanLedBtn) {
          const ym = toggleLoanLedBtn.dataset.toggleLoanLedger;
          if (this.expandedLoanLedgerYms.has(ym)) this.expandedLoanLedgerYms.delete(ym);
          else this.expandedLoanLedgerYms.add(ym);
          this.render();
          return;
        }

        const toggleAllLoanLedBtn = e.target.closest('[data-toggle-all-loan-ledgers]');
        if (toggleAllLoanLedBtn) {
          if (toggleAllLoanLedBtn.dataset.toggleAllLoanLedgers === 'expand') {
            (this.state.loanLedger || []).forEach(r => this.expandedLoanLedgerYms.add(r.ym));
          } else {
            this.expandedLoanLedgerYms.clear();
          }
          this.render();
          return;
        }

        const act = e.target.closest('[data-action]');
        if (!act) return;
        this.handleAction(act.dataset.action, act);
      });

      // Delegated input & change events
      document.addEventListener('change', e => {
        const el = e.target;
        if (el.dataset.bind === 'select-stock') {
          this.state.ui.selectedStockId = el.value;
          this.saveAndRender(false);
        } else if (el.dataset.bind === 'cashReserve') {
          this.state.cashReserve = Math.max(0, Number(el.value) || 0);
          this.saveAndRender();
        } else if (el.dataset.strategyInput) {
          const k = el.dataset.strategyInput;
          const rawVal = el.type === 'number' ? Number(el.value) : el.value;
          this.state.strategyConfig[k] = k === 'rebalanceExtraCash' ? Math.max(0, Number(rawVal) || 0) : rawVal;
          this.saveAndRender();
        } else if (el.dataset.rebalanceTarget) {
          const bId = el.dataset.rebalanceTarget;
          this.state.strategyConfig.rebalanceTargets[bId] = Math.max(0, Math.min(100, Number(el.value) || 0));
          this.saveAndRender();
        } else if (el.dataset.stockBucket) {
          const s = this.state.stocks.find(x => x.id === el.dataset.stockBucket);
          if (s) {
            const validIds = (window.Engines.ASSET_BUCKET_DEFS || []).map(b => b.id);
            s.assetBucket = validIds.includes(el.value) ? el.value : '';
            const resolvedBucket = window.Engines.classifyAssetBucket(s);
            if (resolvedBucket) this.expandedAssetGroups.add(resolvedBucket);
            const lbl = (window.Engines.ASSET_BUCKET_DEFS || []).find(b => b.id === s.assetBucket)?.label || '自動判定';
            this.saveAndRender();
            this.toast(`⚖️ 已將 ${s.code} 再平衡資產類型設為「${lbl}」`, 'ok');
          }
        } else if (el.dataset.stockInline) {
          const s = this.state.stocks.find(x => x.id === el.dataset.stockInline);
          if (s) {
            const f = el.dataset.field;
            const v = Number(el.value);
            if (Number.isFinite(v)) {
              s[f] = f === 'splitRatio' ? Math.max(0.1, v) : Math.max(0, v);
              this.saveAndRender();
            }
          }
        } else if (el.dataset.gridInput) {
          const s = this.state.stocks.find(x => x.id === el.dataset.gridInput);
          if (s) {
            const f = el.dataset.field;
            s.grid[f] = (f === 'spacingMode' || f === 'profitMode') ? el.value : Number(el.value);
            this.saveAndRender();
          }
        } else if (el.dataset.divcfg) {
          const k = el.dataset.divcfg;
          this.state.dividendConfig[k] = el.type === 'number' || k === 'clashYear' ? Number(el.value) : el.value;
          if (k === 'c54SyncBasis') {
            const basis = el.value;
            this.state.dividendConfig.etfs.forEach(etf => {
              if (etf.c54Auto !== false && etf.c54LatestPct !== null && etf.c54LatestPct !== undefined) {
                etf.c54Pct = basis === 'latest' ? etf.c54LatestPct : (etf.c54AvgPct ?? etf.c54LatestPct);
              }
            });
          }
          this.saveAndRender();
        } else if (el.dataset.divcfgBool) {
          this.state.dividendConfig[el.dataset.divcfgBool] = el.checked;
          this.saveAndRender();
        } else if (el.dataset.etfInline !== undefined) {
          const etf = this.state.dividendConfig.etfs[Number(el.dataset.etfInline)];
          if (etf) {
            etf[el.dataset.field] = Math.max(0, Number(el.value) || 0);
            if (etf.lastPrice > 0 && etf.months.length > 0) {
              etf.estYieldPct = Number(((etf.divPerShare * etf.months.length / etf.lastPrice) * 100).toFixed(2));
            }
            this.saveAndRender();
          }
        } else if (el.dataset.etfC54 !== undefined) {
          const etf = this.state.dividendConfig.etfs[Number(el.dataset.etfC54)];
          if (etf) {
            const raw = el.value.trim();
            if (raw === '') {
              etf.c54Pct = null;
              etf.c54Auto = true;
              etf.c54Source = '尚未揭露(預設)';
            } else {
              etf.c54Pct = Math.max(0, Math.min(100, Number(raw) || 0));
              etf.c54Auto = false;
              etf.c54Source = '手動調整';
            }
            this.saveAndRender();
          }
        } else if (el.dataset.loanparam) {
          const k = el.dataset.loanparam;
          this.state.loanParams[k] = (el.type === 'number' || el.type === 'range') ? Number(el.value) : el.value;
          this.saveAndRender();
        } else if (el.dataset.loanToggle !== undefined) {
          const idx = Number(el.dataset.loanToggle);
          if (this.state.loans[idx]) {
            this.pushLoanUndo();
            this.state.loans[idx].enabled = el.checked;
            this.saveAndRender();
          }
        } else if (el.dataset.actionToggle) {
          this.state[el.dataset.actionToggle] = el.checked;
          this.saveAndRender();
        } else if (el.dataset.llIdx !== undefined) {
          const row = this.state.loanLedger[Number(el.dataset.llIdx)];
          if (row) {
            row[el.dataset.llField] = el.value;
            this.saveAndRender();
          }
        }
      });

      // Enter key triggers live 54C lookup
      document.addEventListener('keydown', e => {
        if (e.key === 'Enter' && e.target?.id === 'c54LookupInput') {
          e.preventDefault();
          this.run54cLookup(e.target.value);
        }
      });

      // Live slider drag for CBC stress test
      document.addEventListener('input', e => {
        if (e.target.type === 'range' && e.target.dataset.loanparam === 'stressSteps') {
          this.state.loanParams.stressSteps = Number(e.target.value);
          this.saveAndRender();
        }
      });
    },

    handleAction(action, el) {
      switch (action) {
        case 'sync-all':
          this.triggerSync(false, false);
          break;
        case 'sync-all-deep':
          this.triggerSync(true, false);
          break;
        case 'sync-all-54c':
          this.triggerSync(false, false, true);
          break;
        case 'lookup-54c': {
          const inp = document.getElementById('c54LookupInput');
          this.run54cLookup(inp ? inp.value : '');
          break;
        }
        case 'quick-lookup-54c':
          this.run54cLookup(el.dataset.code || '');
          break;
        case 'apply-queried-54c': {
          const q = this.c54QueryResult;
          if (!q || q.c54LatestPct === null || q.c54LatestPct === undefined) break;
          const basis = el.dataset.basis || 'avg';
          let etf = this.state.dividendConfig.etfs.find(x => x.code === q.code);
          if (!etf) {
            etf = window.Defaults.normalizeEtf({ code: q.code, label: q.code, name: q.name || q.code, lots: 1, divPerShare: q.history?.[0]?.amt || 0, months: [1, 4, 7, 10] });
            this.state.dividendConfig.etfs.push(etf);
            window.LiveSync.lookupSymbol(q.code, this.state).then(sym => {
              if (sym.price) etf.lastPrice = sym.price;
              if (sym.latestDiv) etf.divPerShare = sym.latestDiv;
              if (sym.payoutMonths?.length) etf.months = sym.payoutMonths;
              this.saveAndRender();
            }).catch(() => {});
          }
          window.LiveSync.apply54cToEtf(etf, q, basis, true);
          this.saveAndRender();
          this.toast(`⚡ 已將 ${q.code} 的 54C 占比更新為 ${etf.c54Pct}%`, 'ok');
          break;
        }
        case 'open-settings':
          window.Modals.openSettingsModal(this, el.dataset.tab || 'sync');
          break;
        case 'open-cloud-sync':
          window.Modals.openSettingsModal(this, 'cloud');
          break;
        case 'quick-backup-json':
          this.exportJson();
          break;
        case 'copy-ai-brief':
          this.copyAiBrief();
          break;
        case 'restore-dismissed-actions':
          this.state.ui.dismissedActions = { date: '', ids: [] };
          this.saveAndRender(false);
          this.toast('↺ 已恢復今日所有待辦顯示', 'ok');
          break;
        case 'open-health':
          window.Modals.openDataHealthModal(this);
          break;
        case 'open-calendar-export':
          window.Modals.openCalendarExportModal(this, el.dataset.preset || 'all');
          break;
        case 'open-stock-modal':
          window.Modals.openStockModal(this, el.dataset.stockId || '');
          break;
        case 'simulate-tick':
          this.state.stocks.forEach(s => {
            const delta = (Math.random() - 0.51) * 0.036;
            s.price = window.Engines.roundToTwTick(Math.max(0.5, s.price * (1 + delta)), s.type);
            s.priceSource = '模擬盤中';
          });
          this.saveAndRender();
          this.toast('⚡ 已模擬一輪盤中股價波動', 'info');
          break;
        case 'smart-alloc': {
          const idx = this.state.stocks.findIndex(s => s.id === el.dataset.stockId);
          if (idx >= 0) {
            this.state.stocks[idx] = window.Engines.smartAllocateStock(this.state.stocks[idx]);
            this.saveAndRender();
            this.toast(`✨ 已為 ${this.state.stocks[idx].code} 完成智慧三層與蛛網配置`, 'ok');
          }
          break;
        }
        case 'set-def-model': {
          const s = this.state.stocks.find(x => x.id === el.dataset.stockId);
          if (s) { s.defenseModel = el.dataset.model; this.saveAndRender(); }
          break;
        }
        case 'fix-min-fee': {
          const s = this.state.stocks.find(x => x.id === el.dataset.stockId);
          if (s) { s.grid.minFee = 1; this.saveAndRender(); this.toast('已將低消調整為 1 元', 'ok'); }
          break;
        }
        case 'fix-grid-conflict': {
          const s = this.state.stocks.find(x => x.id === el.dataset.stockId);
          if (s) {
            const def1 = window.Engines.getDefenseTranches(s)[0].triggerPrice;
            const tick = window.Engines.getTwTickSize(def1, s.type);
            s.grid.lower = window.Engines.roundToTwTick(def1 + tick, s.type);
            if (s.grid.upper <= s.grid.lower) s.grid.upper = window.Engines.roundToTwTick(s.grid.lower * 1.08, s.type);
            this.saveAndRender();
            this.toast(`已將蛛網下界對齊防禦線上方 (${s.grid.lower})`, 'ok');
          }
          break;
        }
        case 'copy-broker': {
          const ta = document.getElementById(`broker-txt-${el.dataset.brokerIdx}`);
          if (ta) this.copyText(ta.value, '已複製券商智慧單設定參數');
          break;
        }
        case 'open-clash-month-modal':
          window.Modals.openClashMonthModal(this, Number(el.dataset.month));
          break;
        case 'open-div-month-modal':
          window.Modals.openDividendMonthModal(this, Number(el.dataset.month), el.dataset.mode || this.state.ui.calendarMode);
          break;
        case 'open-etf-modal':
          window.Modals.openEtfModal(this, Number(el.dataset.etfIdx));
          break;
        case 'delete-etf': {
          const idx = Number(el.dataset.etfIdx);
          const etf = this.state.dividendConfig.etfs[idx];
          if (etf && confirm(`確定移除配息標的 ${etf.code}？`)) {
            this.state.dividendConfig.etfs.splice(idx, 1);
            this.saveAndRender();
            this.toast(`已移除 ${etf.code}`, 'ok');
          }
          break;
        }
        case 'bridge-stocks-to-etfs': {
          let synced = 0;
          this.state.dividendConfig.etfs.forEach(e => {
            const st = this.state.stocks.find(s => s.code === e.code);
            if (st) {
              e.lots = Number((st.shares / 1000).toFixed(2));
              e.lastPrice = st.price;
              synced++;
            }
          });
          this.saveAndRender();
          this.toast(synced ? `🔗 已從台股戰情同步 ${synced} 檔相同代號的張數` : '目前沒有相同代號可同步', synced ? 'ok' : 'info');
          break;
        }
        case 'set-stress-steps':
          this.state.loanParams.stressSteps = Number(el.dataset.steps);
          this.saveAndRender();
          break;
        case 'open-loan-modal':
          window.Modals.openLoanModal(this, Number(el.dataset.loanIdx));
          break;
        case 'open-schedule':
          window.Modals.openScheduleModal(this, Number(el.dataset.loanIdx));
          break;
        case 'open-refi-wizard':
          window.Modals.openRefiWizard(this);
          break;
        case 'duplicate-loan': {
          const idx = Number(el.dataset.loanIdx);
          const src = this.state.loans[idx];
          if (src) {
            this.pushLoanUndo();
            const copy = { ...src, id: `L${String(this.state.loans.length + 1).padStart(2, '0')}`, name: src.name + ' (複製)', refiTag: '' };
            this.state.loans.push(copy);
            this.saveAndRender();
            this.toast(`已複製貸款為 ${copy.id}`, 'ok');
          }
          break;
        }
        case 'delete-loan': {
          const idx = Number(el.dataset.loanIdx);
          const l = this.state.loans[idx];
          if (l && confirm(`確定刪除貸款 ${l.id} ${l.name}？`)) {
            this.pushLoanUndo();
            this.state.loans.splice(idx, 1);
            this.saveAndRender();
            this.toast(`已刪除 ${l.id}`, 'ok', '↩ 復原', () => this.undoLoan());
          }
          break;
        }
        case 'undo-loan':
          this.undoLoan();
          break;
        case 'renumber-loans':
          this.pushLoanUndo();
          this.state.loans.forEach((l, i) => { l.id = `L${String(i + 1).padStart(2, '0')}`; });
          this.saveAndRender();
          this.toast('已重新編排編號 L01..Ln', 'ok');
          break;
        case 'purge-paused-loans':
          if (confirm('確定刪除所有已停用的貸款？')) {
            this.pushLoanUndo();
            this.state.loans = this.state.loans.filter(l => l.enabled);
            this.saveAndRender();
            this.toast('已清除停用貸款', 'ok', '↩ 復原', () => this.undoLoan());
          }
          break;
        case 'save-loan-baseline': {
          const c = this.getComputed();
          this.state.loanBaseline = {
            savedAt: window.Defaults.nowTaipeiDisplay(),
            count: c.loanRes.totals.activeCount,
            bal: c.loanRes.totals.bal,
            monthly: c.loanRes.totals.monthly,
            postGrace: c.loanRes.totals.postGrace,
            weightedRate: c.loanRes.totals.weightedRate,
            loans: JSON.parse(JSON.stringify(this.state.loans)),
          };
          this.saveAndRender();
          this.toast('📸 已儲存目前貸款組合為對比基準', 'ok');
          break;
        }
        case 'restore-loan-baseline':
          if (this.state.loanBaseline?.loans && confirm('確定還原為對比基準的貸款組合？')) {
            this.pushLoanUndo();
            this.state.loans = JSON.parse(JSON.stringify(this.state.loanBaseline.loans));
            this.saveAndRender();
            this.toast('已還原基準貸款組合', 'ok');
          }
          break;
        case 'clear-loan-baseline':
          this.state.loanBaseline = null;
          this.saveAndRender();
          break;
        case 'apply-latest-cbc': {
          const latest = this.state.cbcOnline.history?.[0];
          if (!latest) break;
          const applyLoans = el.dataset.applyLoans === '1';
          const diff = Number((latest.rate - this.state.loanParams.cbcBaseRate).toFixed(4));
          const steps = Number((diff / 0.25).toFixed(3));
          this.state.loanParams.cbcBaseRate = latest.rate;
          const exists = this.state.cbcRecords.find(r => r.date === latest.date);
          if (exists) {
            exists.steps = steps || latest.steps || 0;
            exists.apply = applyLoans ? '是' : exists.apply;
          } else {
            this.state.cbcRecords.push({
              date: latest.date,
              desc: `央行貼放利率調整至 ${latest.rate.toFixed(3)}% (${latest.note || ''})`,
              steps: steps || latest.steps || 0,
              apply: applyLoans ? '是' : '否',
              note: '由央行官網監控匯入',
            });
          }
          this.saveAndRender();
          this.toast(applyLoans ? `⚡ 已更新基準至 ${latest.rate}% 並套用至機動貸款` : `已更新基準利率至 ${latest.rate}%`, 'ok');
          break;
        }
        case 'import-cbc-row': {
          const h = this.state.cbcOnline.history?.[Number(el.dataset.cbcIdx)];
          if (!h) break;
          this.state.cbcRecords.push({
            date: h.date,
            desc: `央行調整至 ${Number(h.rate).toFixed(3)}% (${h.note || ''})`,
            steps: h.steps || 0,
            apply: el.dataset.apply || '否',
            note: '歷次清單匯入',
          });
          this.saveAndRender();
          this.toast(`已匯入 ${h.date} 利率紀錄`, 'ok');
          break;
        }
        case 'open-cbc-modal':
          window.Modals.openCbcRecordModal(this, Number(el.dataset.recIdx));
          break;
        case 'toggle-cbc-apply': {
          const rec = this.state.cbcRecords[Number(el.dataset.recIdx)];
          if (rec) {
            rec.apply = rec.apply === '是' ? '否' : '是';
            this.saveAndRender();
          }
          break;
        }
        case 'delete-cbc-rec': {
          const idx = Number(el.dataset.recIdx);
          if (this.state.cbcRecords[idx] && confirm('確定刪除此筆央行紀錄？')) {
            this.state.cbcRecords.splice(idx, 1);
            this.saveAndRender();
          }
          break;
        }
        case 'open-stock-ledger-modal':
          window.Modals.openStockLedgerModal(this);
          break;
        case 'delete-stock-tx': {
          const id = el.dataset.txId;
          if (confirm('確定刪除此筆交易紀錄？')) {
            this.state.stockLedger = this.state.stockLedger.filter(x => x.id !== id);
            this.saveAndRender();
            this.toast('已刪除交易紀錄', 'ok');
          }
          break;
        }
        case 'quick-fill-loan-ledger':
          this.quickFillLoanLedger(Number(el.dataset.llIdx));
          break;
        case 'open-loan-ledger-modal':
          window.Modals.openLoanLedgerModal(this, Number(el.dataset.llIdx));
          break;
        case 'add-loan-ledger-month': {
          const last = this.state.loanLedger[this.state.loanLedger.length - 1];
          const [y, m] = (last?.ym || '2027/12').split('/').map(Number);
          const ny = m === 12 ? y + 1 : y;
          const nm = m === 12 ? 1 : m + 1;
          const nextYm = `${ny}/${String(nm).padStart(2, '0')}`;
          this.state.loanLedger.push({ ym: nextYm, actualHome: '', actualRevolve: '', actualCredit: '', status: '', note: '' });
          this.saveAndRender();
          this.toast(`已新增 ${nextYm} 帳本月份`, 'ok');
          break;
        }
      }
    },
  };

  window.WealthApp = App;
  document.addEventListener('DOMContentLoaded', () => App.init());
})();
