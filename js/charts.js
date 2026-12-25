/**
 * Pure Inline SVG Chart Engine (Zero CDN dependencies, instant mobile + desktop rendering)
 * - renderDonutSvg: Asset / Loan allocation donut with legend
 * - renderClashSvg: 12-Month Dual-Bar (Dividend vs Loan) + Rolling Cash Pool Line + Lv.2 threshold
 * - renderStressBarSvg: 6-Scenario Grouped Bar (Buy & Hold vs 3-Tier Spiderweb)
 * - renderCoverageBars: Horizontal bar comparison (Current vs Post-Grace vs Dividend)
 */

window.Charts = (function () {
  function fmtWan(n) {
    return (n / 10000).toFixed(1) + '萬';
  }
  function fmtK(n) {
    return (n / 1000).toFixed(0) + 'k';
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function renderDonutSvg(items, centerTitle, centerValue, size = 152) {
    const total = items.reduce((a, b) => a + Math.max(0, b.value), 0);
    const r = 54;
    const cx = 76;
    const cy = 76;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const slices = total > 0
      ? items.map(it => {
          const val = Math.max(0, it.value);
          const frac = val / total;
          const dash = frac * circ;
          const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${it.color}" stroke-width="18"
            stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}"
            stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})">
            <title>${esc(it.label)}: ${Math.round(val).toLocaleString()} (${(frac * 100).toFixed(1)}%)</title>
          </circle>`;
          offset += dash;
          return seg;
        }).join('')
      : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border)" stroke-width="18" />`;

    const legend = items.map(it => {
      const pct = total > 0 ? ((Math.max(0, it.value) / total) * 100).toFixed(1) : '0.0';
      return `<div class="legend-row">
        <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;">
          <span class="legend-dot" style="background:${it.color}"></span>
          <span style="font-weight:600;color:var(--text-2)">${esc(it.label)}</span>
        </span>
        <span class="tnum" style="font-weight:800;white-space:nowrap;">${esc(it.display || fmtWan(it.value))} <span class="text-muted" style="font-weight:600">(${pct}%)</span></span>
      </div>`;
    }).join('');

    return `<div class="donut-wrap">
      <svg viewBox="0 0 152 152" width="${size}" height="${size}" style="flex-shrink:0;" aria-label="${esc(centerTitle)}">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--surface-3)" stroke-width="18" />
        ${slices}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--text-3)" font-size="10" font-weight="700">${esc(centerTitle)}</text>
        <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="var(--text)" font-size="14" font-weight="800">${esc(centerValue)}</text>
      </svg>
      <div class="donut-legend">${legend}</div>
    </div>`;
  }

  function renderClashSvg(months, lv2Threshold, isCompact) {
    const W = isCompact ? 420 : 940;
    const H = isCompact ? 225 : 275;
    const padL = isCompact ? 38 : 50;
    const padR = isCompact ? 42 : 54;
    const padT = 26;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxBar = Math.max(
      10000,
      ...months.map(m => Math.max(m.netDiv, m.totalLoanPay))
    ) * 1.15;

    const pools = months.map(m => m.runningPool);
    const minPool = Math.min(0, ...pools, lv2Threshold * 0.6);
    const maxPool = Math.max(lv2Threshold * 1.15, ...pools) * 1.08;
    const poolSpan = Math.max(10000, maxPool - minPool);

    const yBar = v => padT + plotH - (Math.max(0, v) / maxBar) * plotH;
    const yPool = v => padT + plotH - ((v - minPool) / poolSpan) * plotH;
    const stepX = plotW / 12;
    const barW = Math.max(6, Math.min(18, stepX * 0.3));

    // Horizontal grid lines (4 ticks)
    let gridLines = '';
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH * i) / 4;
      const barVal = maxBar * (1 - i / 4);
      const poolVal = maxPool - (poolSpan * i) / 4;
      gridLines += `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3" />
        <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--text-3)" font-size="9.5">${fmtK(barVal)}</text>
        <text x="${W - padR + 5}" y="${(y + 3).toFixed(1)}" text-anchor="start" fill="var(--text-3)" font-size="9.5">${Math.round(poolVal / 10000)}萬</text>
      `;
    }

    // Lv.2 Threshold line
    const yLv2 = yPool(lv2Threshold);
    const lv2Line = `
      <line x1="${padL}" y1="${yLv2.toFixed(1)}" x2="${W - padR}" y2="${yLv2.toFixed(1)}" stroke="#d97706" stroke-width="1.5" stroke-dasharray="5 4" />
      <text x="${W - padR - 4}" y="${Math.max(padT + 10, yLv2 - 4).toFixed(1)}" text-anchor="end" fill="#d97706" font-size="10" font-weight="700">Lv.2 防線 ${Math.round(lv2Threshold / 10000)}萬</text>
    `;

    // Bars & Polyline points
    let bars = '';
    const linePts = [];
    let dots = '';

    months.forEach((m, idx) => {
      const cx = padL + stepX * idx + stepX / 2;
      const divY = yBar(m.netDiv);
      const divH = Math.max(1, padT + plotH - divY);
      const loanY = yBar(m.totalLoanPay);
      const loanH = Math.max(1, padT + plotH - loanY);
      const loanColor = m.netCash < 0 ? '#dc2626' : '#2563eb';
      const py = yPool(m.runningPool);
      linePts.push(`${cx.toFixed(1)},${py.toFixed(1)}`);

      bars += `
        <rect x="${(cx - barW - 1).toFixed(1)}" y="${divY.toFixed(1)}" width="${barW.toFixed(1)}" height="${divH.toFixed(1)}" rx="3" fill="#10b981">
          <title>${m.month}月 實拿配息: NT$${Math.round(m.netDiv).toLocaleString()}</title>
        </rect>
        <rect x="${(cx + 1).toFixed(1)}" y="${loanY.toFixed(1)}" width="${barW.toFixed(1)}" height="${loanH.toFixed(1)}" rx="3" fill="${loanColor}">
          <title>${m.month}月 貸款應繳: NT$${Math.round(m.totalLoanPay).toLocaleString()}</title>
        </rect>
        <text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="var(--text-2)" font-size="10" font-weight="700">${m.month}月</text>
      `;

      if (!isCompact || idx % 2 === 0 || m.netCash < 0) {
        const netLabel = (m.netCash >= 0 ? '+' : '') + Math.round(m.netCash / 1000) + 'k';
        const netY = Math.min(divY, loanY) - 4;
        bars += `<text x="${cx.toFixed(1)}" y="${Math.max(padT + 8, netY).toFixed(1)}" text-anchor="middle" fill="${m.netCash >= 0 ? '#059669' : '#dc2626'}" font-size="9" font-weight="700">${netLabel}</text>`;
      }

      dots += `<circle cx="${cx.toFixed(1)}" cy="${py.toFixed(1)}" r="3.5" fill="var(--surface)" stroke="var(--pool-line)" stroke-width="2">
        <title>${m.month}月 累計水庫: NT$${Math.round(m.runningPool).toLocaleString()}</title>
      </circle>`;
    });

    return `
      <div class="chart-box">
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="年度配息與貸款現金流對撞圖">
          ${gridLines}
          ${lv2Line}
          ${bars}
          <polyline fill="none" stroke="var(--pool-line)" stroke-width="2.4" stroke-linejoin="round" points="${linePts.join(' ')}" />
          ${dots}
        </svg>
        <div style="display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap;font-size:0.75rem;color:var(--text-2);margin-top:4px;">
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="legend-dot" style="background:#10b981"></span>實拿配息</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="legend-dot" style="background:#2563eb"></span>貸款應繳</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="legend-dot" style="background:#dc2626"></span>缺口月貸款</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="legend-dot" style="background:var(--pool-line)"></span>累計水庫 (右軸)</span>
        </div>
      </div>`;
  }

  function renderStressBarSvg(scenarios, isCompact) {
    const W = isCompact ? 420 : 880;
    const H = isCompact ? 220 : 250;
    const padL = 42;
    const padR = 16;
    const padT = 22;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const allVals = scenarios.flatMap(s => [s.bhRet * 100, s.stratRet * 100]);
    const maxV = Math.max(20, ...allVals) * 1.12;
    const minV = Math.min(-20, ...allVals) * 1.12;
    const span = maxV - minV;
    const yPos = v => padT + ((maxV - v) / span) * plotH;
    const yZero = yPos(0);
    const stepX = plotW / scenarios.length;
    const barW = Math.max(10, Math.min(26, stepX * 0.28));

    let grid = '';
    [-40, -20, 0, 20, 40].forEach(t => {
      if (t >= minV && t <= maxV) {
        const y = yPos(t);
        grid += `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${t === 0 ? 'var(--text-3)' : 'var(--border)'}" stroke-width="${t === 0 ? 1.4 : 1}" stroke-dasharray="${t === 0 ? '' : '3 3'}" />
          <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--text-3)" font-size="9.5">${t > 0 ? '+' : ''}${t}%</text>
        `;
      }
    });

    let bars = '';
    scenarios.forEach((sc, i) => {
      const cx = padL + stepX * i + stepX / 2;
      const bh = sc.bhRet * 100;
      const st = sc.stratRet * 100;

      const bhTop = bh >= 0 ? yPos(bh) : yZero;
      const bhH = Math.max(2, Math.abs(yPos(bh) - yZero));
      const stTop = st >= 0 ? yPos(st) : yZero;
      const stH = Math.max(2, Math.abs(yPos(st) - yZero));

      bars += `
        <rect x="${(cx - barW - 2).toFixed(1)}" y="${bhTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${bhH.toFixed(1)}" rx="3" fill="#94a3b8">
          <title>${esc(sc.name)} 單純死抱: ${bh >= 0 ? '+' : ''}${bh.toFixed(1)}%</title>
        </rect>
        <rect x="${(cx + 2).toFixed(1)}" y="${stTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${stH.toFixed(1)}" rx="3" fill="${st >= 0 ? '#ef4444' : '#10b981'}">
          <title>${esc(sc.name)} 三層蛛網策略: ${st >= 0 ? '+' : ''}${st.toFixed(1)}%</title>
        </rect>
        <text x="${cx.toFixed(1)}" y="${H - 18}" text-anchor="middle" fill="var(--text-2)" font-size="${isCompact ? 9 : 10.5}" font-weight="700">${esc(sc.shortName || sc.name)}</text>
      `;
    });

    return `
      <div class="chart-box">
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="六大情境壓力測試報酬比較圖">
          ${grid}
          ${bars}
        </svg>
        <div style="display:flex;align-items:center;justify-content:center;gap:14px;font-size:0.75rem;color:var(--text-2);margin-top:4px;">
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="legend-dot" style="background:#94a3b8"></span>單純死抱 (Buy &amp; Hold)</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="legend-dot" style="background:#ef4444"></span>三層蛛網正報酬</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="legend-dot" style="background:#10b981"></span>三層蛛網抗跌表現</span>
        </div>
      </div>`;
  }

  function renderCoverageBars(monthlyPay, postGracePay, monthlyDiv) {
    const maxV = Math.max(1, monthlyPay, postGracePay, monthlyDiv);
    const rows = [
      { label: '目前每月應繳貸款', val: monthlyPay, color: '#2563eb' },
      { label: '寬限期滿每月應繳', val: postGracePay, color: '#d97706' },
      { label: '投組預估每月配息', val: monthlyDiv, color: '#10b981' },
    ];
    return `<div style="display:flex;flex-direction:column;gap:11px;">
      ${rows.map(r => {
        const pct = Math.min(100, (r.val / maxV) * 100).toFixed(1);
        return `<div>
          <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:4px;">
            <span style="font-weight:700;color:var(--text-2)">${r.label}</span>
            <span class="tnum" style="font-weight:800;">NT$${Math.round(r.val).toLocaleString()}</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${r.color};"></div></div>
        </div>`;
      }).join('')}
    </div>`;
  }

  return { renderDonutSvg, renderClashSvg, renderStressBarSvg, renderCoverageBars };
})();
