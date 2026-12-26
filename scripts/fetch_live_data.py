#!/usr/bin/env python3
"""
Fetches real-time / latest Taiwan stock & ETF quotes, technicals (MA20, 60-day 3M high),
cash dividend history, splits, upcoming ex-dividends, and Central Bank (CBC) policy rates
& press releases.

Outputs:
  - data/live-snapshot.json  (rich data for tracked symbols + TAIEX + CBC rates & news)
  - data/tw-all-quotes.json  (compact lookup for all TWSE + TPEx listed stocks/ETFs)
"""

import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

TZ_TAIPEI = timezone(timedelta(hours=8))
NOW_TPE = datetime.now(TZ_TAIPEI)

TRACKED_SYMBOLS = [
    # Stock War Room default holdings
    "0050", "0052", "00981A", "009815", "00662", "2330", "00878",
    # Loan x Dividend default ETFs
    "00406A", "00929", "00919", "00918", "00927", "006208", "00923",
    # Popular quick-pick / reference symbols
    "009816", "0056", "00713", "00915", "00940", "00757", "00687B", "00937B",
    "2317", "2454", "2308", "2881", "2882",
]

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "application/json, text/html, */*",
    "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
}


def http_get(url, timeout=12):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def http_get_json(url, timeout=12):
    return json.loads(http_get(url, timeout=timeout))


def parse_float(val):
    if val is None:
        return None
    s = str(val).replace(",", "").strip()
    if not s or s in ("-", "--", "---", "N/A", "null"):
        return None
    try:
        v = float(s)
        return v if v == v else None
    except ValueError:
        return None


def roc_to_iso(date_str):
    if not date_str:
        return ""
    s = str(date_str).strip().replace(".", "/").replace("-", "/")
    # Handle 7-digit ROC like 1151225
    m7 = re.match(r"^(\d{3})(\d{2})(\d{2})$", s)
    if m7:
        y = int(m7.group(1)) + 1911
        return f"{y:04d}-{int(m7.group(2)):02d}-{int(m7.group(3)):02d}"
    m8 = re.match(r"^(\d{4})(\d{2})(\d{2})$", s)
    if m8:
        return f"{int(m8.group(1)):04d}-{int(m8.group(2)):02d}-{int(m8.group(3)):02d}"
    m = re.match(r"^(\d{2,4})[/年](\d{1,2})[/月](\d{1,2})", s)
    if m:
        y = int(m.group(1))
        if y < 1911:
            y += 1911
        return f"{y:04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    return ""


def fetch_twse_tpex_all():
    """Fetch complete TWSE + TPEx close quotes map."""
    all_quotes = {}
    # 1. TWSE STOCK_DAY_ALL
    try:
        rows = http_get_json("https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL", timeout=15)
        for r in rows:
            code = str(r.get("Code", "")).strip()
            name = str(r.get("Name", "")).strip()
            close = parse_float(r.get("ClosingPrice"))
            chg = parse_float(r.get("Change"))
            if code and close and close > 0:
                prev = round(close - chg, 4) if chg is not None else close
                all_quotes[code] = [name, "上市", round(close, 4), round(prev, 4)]
        print(f"[TWSE ALL] loaded {len(all_quotes)} tickers")
    except Exception as e:
        print(f"[TWSE ALL] error: {e}")

    # 2. TPEx daily close
    tpex_count = 0
    try:
        rows = http_get_json("https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes", timeout=15)
        for r in rows:
            code = str(r.get("SecuritiesCompanyCode", "")).strip()
            name = str(r.get("CompanyName", "")).strip()
            close = parse_float(r.get("Close"))
            chg = parse_float(r.get("Change"))
            if code and close and close > 0 and code not in all_quotes:
                prev = round(close - chg, 4) if chg is not None else close
                all_quotes[code] = [name, "上櫃", round(close, 4), round(prev, 4)]
                tpex_count += 1
        print(f"[TPEx ALL] loaded {tpex_count} tickers")
    except Exception as e:
        print(f"[TPEx ALL] error: {e}")

    return all_quotes


def fetch_twse_mis(symbols, all_quotes):
    """Fetch real-time quotes from TWSE MIS including TAIEX."""
    mis_map = {}
    taiex = None
    channels = ["tse_t00.tw"]
    for c in symbols:
        mkt = all_quotes.get(c, [None, None])[1]
        if mkt == "上櫃":
            channels.append(f"otc_{c}.tw")
        elif mkt == "上市":
            channels.append(f"tse_{c}.tw")
        else:
            channels.append(f"tse_{c}.tw")
            channels.append(f"otc_{c}.tw")

    # Query in chunks of 25 channels
    for i in range(0, len(channels), 25):
        chunk = "|".join(channels[i:i + 25])
        url = f"https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch={urllib.parse.quote(chunk)}&json=1&delay=0&_={int(time.time()*1000)}"
        try:
            data = http_get_json(url, timeout=10)
            for row in data.get("msgArray", []):
                code = str(row.get("c", "")).strip()
                if not code:
                    continue
                z = parse_float(row.get("z"))
                y = parse_float(row.get("y"))
                # fallback best bid / best ask
                b_raw = str(row.get("b", "")).split("_")[0]
                a_raw = str(row.get("a", "")).split("_")[0]
                b = parse_float(b_raw)
                a = parse_float(a_raw)
                price = z if (z and z > 0) else (b if (b and b > 0) else (a if (a and a > 0) else y))
                if not price or price <= 0:
                    continue
                name = str(row.get("n", "")).strip()
                ex = "上櫃" if row.get("ex") == "otc" else "上市"
                is_live_trade = bool(z and z > 0)
                trade_time = str(row.get("t", "")).strip()
                trade_date = str(row.get("d", "")).strip()
                if code == "t00":
                    chg = round(price - y, 2) if y else 0
                    chg_pct = round((chg / y) * 100, 2) if y else 0
                    taiex = {
                        "price": round(price, 2),
                        "prevClose": round(y, 2) if y else round(price, 2),
                        "change": chg,
                        "changePct": chg_pct,
                        "time": trade_time,
                        "date": trade_date,
                    }
                    continue
                mis_map[code] = {
                    "code": code,
                    "name": name,
                    "market": ex,
                    "price": round(price, 4),
                    "prevClose": round(y, 4) if y else round(price, 4),
                    "isLiveTrade": is_live_trade,
                    "tradeTime": trade_time,
                    "tradeDate": trade_date,
                }
        except Exception as e:
            print(f"[TWSE MIS] chunk error: {e}")
    print(f"[TWSE MIS] fetched {len(mis_map)} live quotes, TAIEX={taiex['price'] if taiex else 'N/A'}")
    return mis_map, taiex


def fetch_twse_upcoming_dividends():
    """Fetch upcoming ex-dividends from TWSE OpenAPI TWT48U_ALL."""
    upcoming = {}
    try:
        rows = http_get_json("https://openapi.twse.com.tw/v1/exchangeReport/TWT48U_ALL", timeout=12)
        for r in rows:
            code = str(r.get("Code", "")).strip()
            div = parse_float(r.get("CashDividend") or r.get("CashDividendRatio") or r.get("Dividend"))
            ex_date = roc_to_iso(r.get("Date") or r.get("ExdividendDate"))
            if code and div and div > 0 and ex_date:
                try:
                    pay_dt = (datetime.strptime(ex_date, "%Y-%m-%d") + timedelta(days=26)).strftime("%Y-%m-%d")
                except Exception:
                    pay_dt = ""
                upcoming.setdefault(code, []).append({
                    "exDate": ex_date,
                    "payDate": pay_dt,
                    "div": round(div, 4),
                    "source": "TWSE公告",
                })
        print(f"[TWSE TWT48U] upcoming ex-divs for {len(upcoming)} tickers")
    except Exception as e:
        print(f"[TWSE TWT48U] error: {e}")
    return upcoming


def fetch_yahoo_symbol(code, market):
    """Fetch Yahoo v8 2y daily chart for accurate 60-day 3M high, 20MA/60MA/240MA, dividends, splits."""
    suffixes = [".TWO", ".TW"] if market == "上櫃" else [".TW", ".TWO"]
    for sfx in suffixes:
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(code + sfx)}?range=2y&interval=1d&events=div,split"
        try:
            d = http_get_json(url, timeout=8)
            res = (d.get("chart") or {}).get("result")
            if not res:
                continue
            r0 = res[0]
            meta = r0.get("meta") or {}
            timestamps = r0.get("timestamp") or []
            quote = ((r0.get("indicators") or {}).get("quote") or [{}])[0]
            raw_closes = quote.get("close") or []
            raw_highs = quote.get("high") or []

            events = r0.get("events") or {}
            # Splits
            split_ratio = 1.0
            split_date = ""
            split_list = sorted((events.get("splits") or {}).values(), key=lambda x: x.get("date", 0))
            if split_list:
                sp = split_list[-1]
                num = parse_float(sp.get("numerator"))
                den = parse_float(sp.get("denominator"))
                if num and den and den > 0 and num != den:
                    split_ratio = round(num / den, 6)
                    split_date = datetime.fromtimestamp(sp["date"], TZ_TAIPEI).strftime("%Y-%m-%d")

            # Normalize pre-split bars if Yahoo returned unadjusted OHLC prior to a split
            closes = []
            highs = []
            for idx_b, ts in enumerate(timestamps):
                c_val = raw_closes[idx_b] if idx_b < len(raw_closes) else None
                h_val = raw_highs[idx_b] if idx_b < len(raw_highs) else None
                # Check if Yahoo left pre-split values unadjusted by comparing with latest close
                if c_val is not None and c_val > 0:
                    closes.append((ts, c_val))
                if h_val is not None and h_val > 0:
                    highs.append((ts, h_val))

            latest_close = closes[-1][1] if closes else None
            adj_closes = []
            adj_highs = []
            series_by_date = {}
            for ts, val in closes:
                v = val
                for sp in split_list:
                    sp_ts = sp.get("date", 0)
                    num = parse_float(sp.get("numerator")) or 1
                    den = parse_float(sp.get("denominator")) or 1
                    r = num / den
                    if ts < sp_ts and r > 1.2 and latest_close and v > latest_close * (r * 0.6):
                        v = v / r
                adj_closes.append(v)
                d_str = datetime.fromtimestamp(ts, TZ_TAIPEI).strftime("%Y-%m-%d")
                series_by_date[d_str] = [v, v]
            for ts, val in highs:
                v = val
                for sp in split_list:
                    sp_ts = sp.get("date", 0)
                    num = parse_float(sp.get("numerator")) or 1
                    den = parse_float(sp.get("denominator")) or 1
                    r = num / den
                    if ts < sp_ts and r > 1.2 and latest_close and v > latest_close * (r * 0.6):
                        v = v / r
                adj_highs.append(v)
                d_str = datetime.fromtimestamp(ts, TZ_TAIPEI).strftime("%Y-%m-%d")
                if d_str in series_by_date:
                    series_by_date[d_str][1] = max(series_by_date[d_str][1], v)
                else:
                    series_by_date[d_str] = [v, v]
            series = [(d_k, round(pair[0], 4), round(pair[1], 4)) for d_k, pair in sorted(series_by_date.items())]

            price = parse_float(meta.get("regularMarketPrice")) or (adj_closes[-1] if adj_closes else None)
            prev_close = (adj_closes[-2] if len(adj_closes) >= 2 else None) or parse_float(meta.get("previousClose")) or parse_float(meta.get("chartPreviousClose")) or price
            ma20 = round(sum(adj_closes[-20:]) / len(adj_closes[-20:]), 4) if adj_closes else price
            ma60 = round(sum(adj_closes[-60:]) / len(adj_closes[-60:]), 4) if len(adj_closes) >= 40 else None
            ma240 = round(sum(adj_closes[-240:]) / len(adj_closes[-240:]), 4) if len(adj_closes) >= 180 else None
            # Strict 60-trading-day (~3-month) high
            high3m = round(max(adj_highs[-60:]), 4) if adj_highs else price
            high1y = round(max(adj_highs[-240:]), 4) if adj_highs else high3m

            # Dividends
            divs = []
            for ev in (events.get("dividends") or {}).values():
                amt = parse_float(ev.get("amount"))
                ts = ev.get("date")
                if amt and amt > 0 and ts:
                    ex_d = datetime.fromtimestamp(ts, TZ_TAIPEI).strftime("%Y-%m-%d")
                    pay_d = (datetime.fromtimestamp(ts, TZ_TAIPEI) + timedelta(days=26)).strftime("%Y-%m-%d")
                    divs.append({"exDate": ex_d, "payDate": pay_d, "div": round(amt, 4), "source": "Yahoo"})
            divs.sort(key=lambda x: x["exDate"], reverse=True)

            return {
                "price": round(price, 4) if price else None,
                "prevClose": round(prev_close, 4) if prev_close else None,
                "ma20": ma20,
                "ma60": ma60,
                "ma240": ma240,
                "high3m": high3m,
                "high1y": high1y,
                "series": series,
                "market": "上櫃" if sfx == ".TWO" else "上市",
                "enName": meta.get("shortName") or meta.get("longName") or "",
                "dividends": divs,
                "splitRatio": split_ratio,
                "splitDate": split_date,
            }
        except Exception:
            continue
    return None


def fetch_finmind_dividends(code):
    """Fetch accurate cash dividend history with official payment dates & earnings 54C ratio from FinMind."""
    start_date = (NOW_TPE - timedelta(days=740)).strftime("%Y-%m-%d")
    url = f"https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockDividend&data_id={urllib.parse.quote(code)}&start_date={start_date}"
    try:
        d = http_get_json(url, timeout=8)
        rows = d.get("data") or []
        out = []
        for r in rows:
            earn = parse_float(r.get("CashEarningsDistribution")) or 0.0
            surp = parse_float(r.get("CashStatutorySurplus")) or 0.0
            amt = earn + surp
            if amt <= 0:
                amt = parse_float(r.get("CashDividend")) or 0.0
                earn = amt
            ex_d = str(r.get("CashExDividendTradingDate") or r.get("date") or "").strip()[:10]
            pay_d = str(r.get("CashDividendPaymentDate") or "").strip()[:10]
            if amt > 0 and ex_d and re.match(r"^\d{4}-\d{2}-\d{2}$", ex_d):
                if not pay_d or not re.match(r"^\d{4}-\d{2}-\d{2}$", pay_d):
                    try:
                        pay_d = (datetime.strptime(ex_d, "%Y-%m-%d") + timedelta(days=26)).strftime("%Y-%m-%d")
                    except Exception:
                        pay_d = ""
                earn_pct = round((earn / amt) * 100, 2) if amt > 0 else 100.0
                out.append({
                    "exDate": ex_d,
                    "payDate": pay_d,
                    "div": round(amt, 4),
                    "earnPct": earn_pct,
                    "source": "FinMind",
                })
        out.sort(key=lambda x: x["exDate"], reverse=True)
        return out
    except Exception:
        return []


def fetch_twse_etf_54c():
    """Fetch official TWSE ETFortune distribution composition (54C, 5A, equalization, capital gain) for all listed ETFs."""
    etf_map = {}
    try:
        html = http_get("https://www.twse.com.tw/zh/ETFortune/dividendList", timeout=15)
        trs = re.findall(r"<tr[^>]*>(.*?)</tr>", html, flags=re.S | re.I)
        raw_by_code = {}
        names_by_code = {}
        for tr in trs:
            tds = re.findall(r"<td[^>]*>(.*?)</td>", tr, flags=re.S | re.I)
            if len(tds) < 7:
                continue
            code = re.sub(r"<[^>]+>", "", tds[0]).strip().upper()
            name = re.sub(r"<[^>]+>", "", tds[1]).strip()
            ex_raw = re.sub(r"<[^>]+>", "", tds[2]).strip()
            pay_raw = re.sub(r"<[^>]+>", "", tds[4]).strip()
            amt = parse_float(re.sub(r"<[^>]+>", "", tds[5]).strip())
            m_pct = re.search(r'<div class="percentage-data"[^>]*>(.*)', tds[6], flags=re.S | re.I)
            if not code or not m_pct:
                continue
            names_by_code[code] = name
            txt = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", m_pct.group(1))).strip()
            m_div = re.search(r"股利所得占比\s*([\d.]+)\s*%", txt)
            if not m_div:
                continue
            m_int = re.search(r"利息所得占比\s*([\d.]+)\s*%", txt)
            m_eq = re.search(r"收益平準金占比\s*([\d.]+)\s*%", txt)
            m_cap = re.search(r"已實現資本利得占比\s*([\d.]+)\s*%", txt)
            m_oth = re.search(r"其他所得占比\s*([\d.]+)\s*%", txt)
            ex_iso = roc_to_iso(ex_raw)
            pay_iso = roc_to_iso(pay_raw)
            raw_by_code.setdefault(code, []).append({
                "exDate": ex_iso or ex_raw,
                "payDate": pay_iso or pay_raw,
                "amt": round(amt, 4) if amt is not None else None,
                "c54": round(float(m_div.group(1)), 2),
                "c5a": round(float(m_int.group(1)), 2) if m_int else 0.0,
                "eq": round(float(m_eq.group(1)), 2) if m_eq else 0.0,
                "cap": round(float(m_cap.group(1)), 2) if m_cap else 0.0,
                "other": round(float(m_oth.group(1)), 2) if m_oth else 0.0,
            })

        for code, rows in raw_by_code.items():
            # Deduplicate by exDate & sort newest first
            dedup = {}
            for r in rows:
                if r["exDate"] not in dedup:
                    dedup[r["exDate"]] = r
            ordered = sorted(dedup.values(), key=lambda x: x["exDate"], reverse=True)
            latest = ordered[0]
            # Trailing 12-month average (or all available within ~370d of latest)
            try:
                latest_dt = datetime.strptime(latest["exDate"], "%Y-%m-%d")
                cutoff = latest_dt - timedelta(days=370)
                recent = [r for r in ordered if len(r["exDate"]) == 10 and datetime.strptime(r["exDate"], "%Y-%m-%d") >= cutoff]
            except Exception:
                recent = ordered[:12]
            if not recent:
                recent = ordered[:1]

            c54_avg = round(sum(r["c54"] for r in recent) / len(recent), 2)
            c5a_avg = round(sum(r["c5a"] for r in recent) / len(recent), 2)
            eq_avg = round(sum(r["eq"] for r in recent) / len(recent), 2)
            cap_avg = round(sum(r["cap"] for r in recent) / len(recent), 2)
            oth_avg = round(sum(r["other"] for r in recent) / len(recent), 2)

            etf_map[code] = {
                "code": code,
                "name": names_by_code.get(code, code),
                "c54LatestPct": latest["c54"],
                "c54AvgPct": c54_avg,
                "c5aLatestPct": latest["c5a"],
                "c5aAvgPct": c5a_avg,
                "eqLatestPct": latest["eq"],
                "eqAvgPct": eq_avg,
                "capLatestPct": latest["cap"],
                "capAvgPct": cap_avg,
                "otherLatestPct": latest["other"],
                "otherAvgPct": oth_avg,
                "latestExDate": latest["exDate"],
                "count1y": len(recent),
                "source": "TWSE官方公告",
                "history": ordered[:12],
            }
        print(f"[TWSE 54C] parsed official 54C composition for {len(etf_map)} ETFs")
    except Exception as e:
        print(f"[TWSE 54C] error: {e}")
    return etf_map


def infer_payout_months(div_history):
    """Infer payout months carefully without clobbering newly-launched monthly ETFs."""
    if not div_history:
        return [], None, None
    latest_ex = datetime.strptime(div_history[0]["exDate"], "%Y-%m-%d")
    cutoff = latest_ex - timedelta(days=370)
    recent = []
    for r in div_history:
        try:
            dt = datetime.strptime(r["exDate"], "%Y-%m-%d")
            if dt >= cutoff:
                recent.append(r)
        except Exception:
            pass
    if not recent:
        recent = div_history[:1]

    latest_div = recent[0]["div"]
    avg_div = round(sum(r["div"] for r in recent) / len(recent), 4)

    # Check median interval between consecutive ex-dates to detect newly launched monthly ETFs!
    intervals = []
    for i in range(len(recent) - 1):
        try:
            d1 = datetime.strptime(recent[i]["exDate"], "%Y-%m-%d")
            d2 = datetime.strptime(recent[i + 1]["exDate"], "%Y-%m-%d")
            gap = abs((d1 - d2).days)
            if gap > 5:
                intervals.append(gap)
        except Exception:
            pass
    median_gap = sorted(intervals)[len(intervals) // 2] if intervals else 999

    months_set = set()
    for r in recent:
        dt_str = r.get("payDate") or r.get("exDate")
        if dt_str and len(dt_str) >= 7:
            try:
                months_set.add(int(dt_str[5:7]))
            except Exception:
                pass

    if len(recent) >= 9 or (len(recent) >= 3 and median_gap <= 40):
        months = list(range(1, 13))
    elif 3 <= len(recent) <= 5 and len(months_set) == 3:
        rems = {m % 3 for m in months_set}
        if len(rems) == 1:
            rem = next(iter(rems))
            months = sorted([(3 if rem == 0 else rem) + 3 * k for k in range(4)])
        else:
            months = sorted(months_set)
    else:
        months = sorted(months_set)

    return months, latest_div, avg_div


def fetch_cbc_data():
    """Fetch Central Bank of Taiwan (CBC) policy rates & monetary policy press releases."""
    history = []
    news = []
    try:
        html = http_get("https://www.cbc.gov.tw/tw/lp-640-1-1-20.html", timeout=12)
        rows = re.findall(r"<tr[^>]*>(.*?)</tr>", html, flags=re.S | re.I)
        seen_dates = set()
        for tr in rows:
            cells = [re.sub(r"<[^>]+>", "", c).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, flags=re.S | re.I)]
            cells = [re.sub(r"\s+", " ", c) for c in cells if c]
            if len(cells) < 2:
                continue
            date_iso = ""
            nums = []
            for c in cells:
                if not date_iso:
                    d_match = re.search(r"(\d{2,4})[/年.-](\d{1,2})[/月.-](\d{1,2})", c)
                    if d_match:
                        date_iso = roc_to_iso(d_match.group(0))
                        continue
                # Match integer or decimal rates like '2', '2.125', '4'
                c_clean = c.replace("%", "").strip()
                if re.match(r"^\d+(?:\.\d+)?$", c_clean):
                    v = float(c_clean)
                    if 0.1 <= v <= 15.0:
                        nums.append(v)
            if date_iso and nums and date_iso not in seen_dates:
                seen_dates.add(date_iso)
                history.append({
                    "date": date_iso,
                    "rate": round(nums[0], 3),
                    "collateralRate": round(nums[1], 3) if len(nums) > 1 else None,
                    "shortTermRate": round(nums[2], 3) if len(nums) > 2 else None,
                })
        history.sort(key=lambda x: x["date"], reverse=True)
        for i, item in enumerate(history):
            if i + 1 < len(history):
                diff = round(item["rate"] - history[i + 1]["rate"], 4)
                steps = round(diff / 0.25, 3)
                item["deltaPct"] = diff
                item["steps"] = steps
                if diff > 0:
                    item["note"] = f"升息 {abs(steps):g} 碼"
                elif diff < 0:
                    item["note"] = f"降息 {abs(steps):g} 碼"
                else:
                    item["note"] = "維持不變"
            else:
                item["deltaPct"] = 0
                item["steps"] = 0
                item["note"] = "歷史基準"
        history = history[:20]
        print(f"[CBC Rates] parsed {len(history)} records, latest={history[0] if history else 'N/A'}")
    except Exception as e:
        print(f"[CBC Rates] error: {e}")

    kw = re.compile(r"(理監事|重貼現率|政策利率|升息|降息|利率決議|貨幣政策|貼放利率)")
    seen_keys = set()
    for news_url in ("https://www.cbc.gov.tw/tw/lp-357-1.html", "https://www.cbc.gov.tw/tw/lp-302-1.html"):
        if len(news) >= 6:
            break
        try:
            html = http_get(news_url, timeout=12)
            # Match list items containing actual press release content pages (cp-*),
            # skipping static navigation/category links (np-*, lp-*).
            for li_html in re.findall(r"<li[^>]*>(.*?)</li>", html, flags=re.S | re.I):
                a_match = re.search(
                    r'<a[^>]+href=["\']([^"\']*cp-[^"\']+)["\'][^>]*>(.*?)</a>',
                    li_html,
                    flags=re.S | re.I,
                )
                if not a_match:
                    continue
                href, text_raw = a_match.group(1), a_match.group(2)
                title = re.sub(r"<[^>]+>", "", text_raw)
                title = re.sub(r"\s+", " ", title).strip()
                if not title or len(title) < 6 or not kw.search(title):
                    continue
                pub_date = ""
                time_match = re.search(r"<time[^>]*>([^<]+)</time>", li_html, flags=re.I)
                if time_match:
                    tm = re.search(r"(\d{2,4})[/年.-](\d{1,2})[/月.-](\d{1,2})", time_match.group(1).strip())
                    if tm:
                        pub_date = roc_to_iso(tm.group(0))
                if not pub_date:
                    dm = re.search(r"(\d{2,4})[/年.-](\d{1,2})[/月.-](\d{1,2})", title)
                    pub_date = roc_to_iso(dm.group(0)) if dm else ""
                dedup_key = (title, pub_date)
                if dedup_key in seen_keys:
                    continue
                seen_keys.add(dedup_key)
                full_url = urllib.parse.urljoin("https://www.cbc.gov.tw/tw/", href)
                news.append({
                    "title": title,
                    "url": full_url,
                    "date": pub_date,
                })
                if len(news) >= 6:
                    break
        except Exception as e:
            print(f"[CBC News] error on {news_url}: {e}")
    print(f"[CBC News] parsed {len(news)} policy press releases")

    return {"history": history, "latestNews": news, "sourceName": "中央銀行官網 (自動排程同步)"}


def build_c54_info_for_symbol(code, name, twse_54c_map, fm_divs):
    """Build authoritative 54C composition record for any Taiwan ETF or individual stock."""
    if code in twse_54c_map:
        return twse_54c_map[code]

    # Overseas bond ETFs (suffix B) or known US/global equity ETFs: overseas income = 0% 54C
    is_etf = code.startswith("00")
    if is_etf and (code.endswith("B") or any(k in (name or "") for k in ("美債", "公司債", "投等債", "非投等債", "美股", "NASDAQ", "FANG", "MAG7", "S&P", "美國", "日本", "全球"))):
        return {
            "code": code,
            "name": name,
            "c54LatestPct": 0.0,
            "c54AvgPct": 0.0,
            "c5aLatestPct": 0.0,
            "c5aAvgPct": 0.0,
            "eqLatestPct": 0.0,
            "eqAvgPct": 0.0,
            "capLatestPct": 0.0,
            "capAvgPct": 0.0,
            "otherLatestPct": 100.0,
            "otherAvgPct": 100.0,
            "latestExDate": fm_divs[0]["exDate"] if fm_divs else "",
            "count1y": len(fm_divs[:12]),
            "source": "海外所得(免54C/免二代健保)",
            "history": [],
        }

    # Individual Taiwan stocks: earnings distribution = 54C, capital surplus = 0% 54C
    if not is_etf and fm_divs:
        recent = fm_divs[:4]
        latest_pct = round(recent[0].get("earnPct", 100.0), 2)
        avg_pct = round(sum(r.get("earnPct", 100.0) for r in recent) / len(recent), 2)
        return {
            "code": code,
            "name": name,
            "c54LatestPct": latest_pct,
            "c54AvgPct": avg_pct,
            "c5aLatestPct": 0.0,
            "c5aAvgPct": 0.0,
            "eqLatestPct": 0.0,
            "eqAvgPct": 0.0,
            "capLatestPct": round(100.0 - latest_pct, 2),
            "capAvgPct": round(100.0 - avg_pct, 2),
            "otherLatestPct": 0.0,
            "otherAvgPct": 0.0,
            "latestExDate": recent[0]["exDate"],
            "count1y": len(recent),
            "source": "FinMind盈餘配息占比",
            "history": [
                {"exDate": r["exDate"], "payDate": r.get("payDate", ""), "amt": r["div"], "c54": r.get("earnPct", 100.0), "c5a": 0.0, "eq": 0.0, "cap": round(100.0 - r.get("earnPct", 100.0), 2), "other": 0.0}
                for r in recent
            ],
        }

    return None


def fetch_twse_etf_navs():
    """Fetch real-time estimated NAV & premium/discount % for all TWSE/TPEx ETFs via TWSE MIS."""
    nav_map = {}
    try:
        data = http_get_json("https://mis.twse.com.tw/stock/data/all_etf.txt", timeout=12)
        for grp in (data.get("a1") or []):
            for item in (grp.get("msgArray") or []):
                code = str(item.get("a") or "").strip().upper()
                if not code:
                    continue
                mkt_price = parse_float(item.get("e"))
                nav = parse_float(item.get("f")) or parse_float(item.get("h"))
                prem = parse_float(item.get("g"))
                if prem is None and mkt_price and nav and nav > 0:
                    prem = round(((mkt_price - nav) / nav) * 100, 2)
                if nav and nav > 0:
                    nav_map[code] = {
                        "nav": round(nav, 4),
                        "premiumDiscountPct": round(prem, 2) if prem is not None else 0.0,
                        "mktPrice": round(mkt_price, 4) if mkt_price else None,
                        "navDate": str(item.get("i") or "").strip(),
                        "navTime": str(item.get("j") or "").strip(),
                    }
        print(f"[TWSE ETF NAV] fetched {len(nav_map)} ETF real-time NAV & premium/discount records")
    except Exception as e:
        print(f"[TWSE ETF NAV] error: {e}")
    return nav_map


def fetch_yahoo_index(symbol, label, short_label):
    """Fetch an index quote (e.g., ^TWII, ^DJI, ^IXIC, ^GSPC, ^SOX) via Yahoo Finance v8 chart API."""
    try:
        q = urllib.parse.quote(symbol, safe="")
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{q}?range=5d&interval=1d"
        data = http_get_json(url, timeout=10)
        res = (data.get("chart") or {}).get("result") or []
        if not res:
            return None
        meta = res[0].get("meta") or {}
        closes = [
            parse_float(v)
            for v in (((res[0].get("indicators") or {}).get("quote") or [{}])[0].get("close") or [])
            if parse_float(v) is not None
        ]
        price = parse_float(meta.get("regularMarketPrice")) or (closes[-1] if closes else None)
        # Note: chartPreviousClose on range=5d is the close 5 trading days ago; use closes[-2] for true 1-day prevClose!
        prev_close = None
        if len(closes) >= 2:
            prev_close = closes[-2]
        if not prev_close:
            prev_close = parse_float(meta.get("previousClose")) or parse_float(meta.get("chartPreviousClose"))
        if not price:
            return None
        prev_close = prev_close or price
        chg = round(price - prev_close, 2)
        chg_pct = round((chg / prev_close) * 100, 2) if prev_close else 0.0
        ts = meta.get("regularMarketTime")
        t_str = datetime.fromtimestamp(ts, TZ_TAIPEI).strftime("%m/%d %H:%M") if ts else ""
        return {
            "symbol": symbol,
            "name": label,
            "shortName": short_label,
            "price": round(price, 2),
            "prevClose": round(prev_close, 2),
            "change": chg,
            "changePct": chg_pct,
            "time": t_str,
        }
    except Exception as e:
        print(f"[Index {symbol}] error: {e}")
        return None


def fetch_txf_futures():
    """Fetch Taiwan Index Futures front-month (台指期近一) via Yahoo TW Stock API, fallback TAIFEX OpenAPI."""
    try:
        url = "https://tw.stock.yahoo.com/_td-stock/api/resource/FinanceChartService.ApacLibraCharts;symbols=%5B%22WTX%26%22%5D;type=tick"
        data = http_get_json(url, timeout=10)
        if isinstance(data, list) and data:
            meta = (data[0].get("chart") or {}).get("meta") or {}
            price = parse_float(meta.get("regularMarketPrice"))
            prev_close = parse_float(meta.get("chartPreviousClose")) or parse_float(meta.get("previousClose")) or price
            if price and price > 0:
                chg = round(price - prev_close, 2) if prev_close else 0.0
                chg_pct = round((chg / prev_close) * 100, 2) if prev_close else 0.0
                ts = meta.get("regularMarketTime")
                t_str = datetime.fromtimestamp(ts, TZ_TAIPEI).strftime("%m/%d %H:%M") if ts else ""
                return {
                    "symbol": "WTX&",
                    "name": "台指期近一",
                    "shortName": "台指期",
                    "price": round(price, 2),
                    "prevClose": round(prev_close, 2),
                    "change": chg,
                    "changePct": chg_pct,
                    "time": t_str,
                }
    except Exception as e:
        print(f"[TXF Yahoo TW] error: {e}")

    # Fallback: TAIFEX OpenAPI DailyMarketReportFut
    try:
        rows = http_get_json("https://openapi.taifex.com.tw/v1/DailyMarketReportFut", timeout=12)
        tx_rows = [
            r for r in rows
            if str(r.get("Contract", "")).strip() == "TX"
            and "/" not in str(r.get("ContractMonth(Week)", ""))
            and parse_float(r.get("Last"))
        ]
        tx_rows.sort(key=lambda r: str(r.get("ContractMonth(Week)", "")))
        if tx_rows:
            r = tx_rows[0]
            price = parse_float(r.get("Last"))
            chg = parse_float(r.get("Change")) or 0.0
            prev_close = round(price - chg, 2)
            chg_pct = round((chg / prev_close) * 100, 2) if prev_close else 0.0
            return {
                "symbol": "TX",
                "name": f"台指期 ({r.get('ContractMonth(Week)', '').strip()})",
                "shortName": "台指期",
                "price": round(price, 2),
                "prevClose": prev_close,
                "change": round(chg, 2),
                "changePct": chg_pct,
                "time": str(r.get("Date") or ""),
            }
    except Exception as e:
        print(f"[TXF TAIFEX] error: {e}")
    return None


def fetch_market_indices(taiex_mis):
    """Build unified global market indices bundle: TAIEX, TXF, DJI, IXIC, GSPC, SOX."""
    taiex = None
    if taiex_mis and taiex_mis.get("price"):
        taiex = {
            "symbol": "^TWII",
            "name": "加權指數",
            "shortName": "加權指數",
            **taiex_mis,
        }
    else:
        taiex = fetch_yahoo_index("^TWII", "加權指數", "加權指數")

    txf = fetch_txf_futures()
    dji = fetch_yahoo_index("^DJI", "道瓊工業", "道瓊")
    ixic = fetch_yahoo_index("^IXIC", "那斯達克", "那斯達克")
    gspc = fetch_yahoo_index("^GSPC", "標普500", "標普500")
    sox = fetch_yahoo_index("^SOX", "費城半導體", "費半")

    bundle = {
        "taiex": taiex,
        "txf": txf,
        "dji": dji,
        "ixic": ixic,
        "gspc": gspc,
        "sox": sox,
    }
    ok_list = [k for k, v in bundle.items() if v]
    print(f"[Market Indices] fetched {len(ok_list)}/6 indices: {', '.join(ok_list)}")
    return bundle


def compute_fill_and_annual_div(series, merged_divs, current_price, today_str):
    """Compute trailing 12-month cash dividend per share and most recent ex-dividend fill status."""
    annual_div = 0.0
    try:
        today_dt = datetime.strptime(today_str, "%Y-%m-%d")
    except Exception:
        today_dt = NOW_TPE.replace(tzinfo=None)

    past_divs = []
    for d in (merged_divs or []):
        ex_d = str(d.get("exDate") or "")
        amt = parse_float(d.get("div")) or 0.0
        if len(ex_d) != 10 or amt <= 0:
            continue
        if ex_d <= today_str:
            past_divs.append((ex_d, amt))
            try:
                ex_dt = datetime.strptime(ex_d, "%Y-%m-%d")
                if 0 <= (today_dt - ex_dt).days <= 366:
                    annual_div += amt
            except Exception:
                pass

    annual_div_out = round(annual_div, 4) if annual_div > 0 else None

    if not past_divs or not series:
        return None, annual_div_out, None

    latest_ex, latest_amt = past_divs[0]
    pre_ex_close = None
    for d_str, close_v, _high_v in series:
        if d_str < latest_ex and close_v and close_v > 0:
            pre_ex_close = close_v
        elif d_str >= latest_ex:
            break

    if not pre_ex_close or pre_ex_close <= 0:
        return None, annual_div_out, None

    ex_ref_price = round(max(0.01, pre_ex_close - latest_amt), 4)
    post_bars = [(d_str, c_v, h_v) for (d_str, c_v, h_v) in series if d_str >= latest_ex]

    filled = False
    fill_date = ""
    fill_days = None
    post_ex_high = None

    for idx, (d_str, c_v, h_v) in enumerate(post_bars):
        bar_peak = max(c_v or 0.0, h_v or 0.0)
        if bar_peak > 0 and (post_ex_high is None or bar_peak > post_ex_high):
            post_ex_high = bar_peak
        if not filled and bar_peak >= pre_ex_close - 1e-6:
            filled = True
            fill_date = d_str
            fill_days = idx + 1

    if current_price and current_price > 0 and today_str >= latest_ex:
        if post_ex_high is None or current_price > post_ex_high:
            post_ex_high = current_price
        if not filled and current_price >= pre_ex_close - 1e-6:
            filled = True
            fill_date = today_str
            last_bar_date = post_bars[-1][0] if post_bars else ""
            fill_days = max(1, len(post_bars) + (0 if last_bar_date == today_str else 1))

    fill_status = {
        "exDate": latest_ex,
        "div": round(latest_amt, 4),
        "preExClose": round(pre_ex_close, 4),
        "exRefPrice": ex_ref_price,
        "filled": filled,
        "fillDate": fill_date,
        "fillDays": fill_days,
        "postExHigh": round(post_ex_high, 4) if post_ex_high else None,
    }
    return round(pre_ex_close, 4), annual_div_out, fill_status


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    data_dir = os.path.join(root, "data")
    os.makedirs(data_dir, exist_ok=True)

    all_quotes = fetch_twse_tpex_all()
    mis_map, taiex = fetch_twse_mis(TRACKED_SYMBOLS, all_quotes)
    etf_nav_map = fetch_twse_etf_navs()
    market_indices = fetch_market_indices(taiex)
    if not taiex and market_indices.get("taiex"):
        taiex = market_indices["taiex"]
    upcoming_divs = fetch_twse_upcoming_dividends()
    twse_54c_map = fetch_twse_etf_54c()
    cbc = fetch_cbc_data()
    today_str = NOW_TPE.strftime("%Y-%m-%d")

    symbols_data = {}
    for code in TRACKED_SYMBOLS:
        q = all_quotes.get(code)
        mis = mis_map.get(code)
        mkt = (mis or {}).get("market") or (q[1] if q else "上市")
        yh = fetch_yahoo_symbol(code, mkt)
        fm_divs = fetch_finmind_dividends(code)

        # Merge dividends: FinMind + TWSE upcoming + Yahoo fallback, dedup by exDate
        div_by_ex = {}
        for d in (yh.get("dividends", []) if yh else []):
            div_by_ex[d["exDate"]] = d
        for d in fm_divs:
            div_by_ex[d["exDate"]] = d  # FinMind has official payDate
        for d in upcoming_divs.get(code, []):
            div_by_ex[d["exDate"]] = d  # TWSE upcoming overrides
        merged_divs = sorted(div_by_ex.values(), key=lambda x: x["exDate"], reverse=True)

        months, latest_div, avg_div = infer_payout_months(merged_divs)

        price = (
            (mis["price"] if mis and mis.get("isLiveTrade") else None)
            or (q[2] if q else None)
            or (mis["price"] if mis else None)
            or (yh["price"] if yh else None)
        )
        prev_close = (
            (mis["prevClose"] if mis else None)
            or (q[3] if q else None)
            or (yh["prevClose"] if yh else None)
            or price
        )
        name = (mis["name"] if mis and mis.get("name") else None) or (q[0] if q else None) or (yh["enName"] if yh else code)
        final_mkt = (mis["market"] if mis else None) or (q[1] if q else None) or (yh["market"] if yh else "上市")
        ma20 = (yh["ma20"] if yh and yh.get("ma20") else None) or price
        ma60 = yh["ma60"] if yh and yh.get("ma60") else None
        ma240 = yh["ma240"] if yh and yh.get("ma240") else None
        high3m = (yh["high3m"] if yh and yh.get("high3m") else None) or price
        if price and high3m and price > high3m:
            high3m = price

        est_yield = None
        if price and price > 0 and latest_div and months:
            est_yield = round((latest_div * len(months) / price) * 100, 2)

        pre_ex_close, annual_div_ps, fill_status = compute_fill_and_annual_div(
            yh.get("series") if yh else [],
            merged_divs,
            price,
            today_str,
        )

        c54_info = build_c54_info_for_symbol(code, name, twse_54c_map, fm_divs)
        nav_info = etf_nav_map.get(code)
        nav_val = nav_info["nav"] if nav_info else None
        prem_pct = nav_info["premiumDiscountPct"] if nav_info else None
        if nav_val and price and prem_pct is None:
            prem_pct = round(((price - nav_val) / nav_val) * 100, 2)

        symbols_data[code] = {
            "code": code,
            "name": name,
            "market": final_mkt,
            "price": round(price, 4) if price else None,
            "prevClose": round(prev_close, 4) if prev_close else None,
            "ma20": round(ma20, 4) if ma20 else None,
            "ma60": round(ma60, 4) if ma60 else None,
            "ma240": round(ma240, 4) if ma240 else None,
            "high3m": round(high3m, 4) if high3m else None,
            "nav": nav_val,
            "premiumDiscountPct": prem_pct,
            "navTime": nav_info["navTime"] if nav_info else "",
            "splitRatio": yh["splitRatio"] if yh else 1.0,
            "splitDate": yh["splitDate"] if yh else "",
            "latestDiv": latest_div if latest_div is not None else 0,
            "avgDiv": avg_div if avg_div is not None else 0,
            "annualDivPerShare": annual_div_ps,
            "preExClose": pre_ex_close,
            "fillStatus": fill_status,
            "lastExDate": merged_divs[0]["exDate"] if merged_divs else "",
            "lastPayDate": merged_divs[0]["payDate"] if merged_divs else "",
            "payoutMonths": months,
            "estYieldPct": est_yield,
            "divHistory": merged_divs[:8],
            "c54": c54_info,
            "source": "TWSE即時" if (mis and mis.get("isLiveTrade")) else ("TWSE/TPEx收盤" if q else "Yahoo"),
        }

    # Compact ETF NAV directory for all 360+ Taiwan ETFs: code -> [nav, premDiscountPct, navTime]
    compact_etf_navs = {
        c: [v["nav"], v["premiumDiscountPct"], v["navTime"]]
        for c, v in etf_nav_map.items()
    }

    # Determine market status (Taiwan time Mon-Fri 09:00-13:30)
    wd = NOW_TPE.weekday()
    hhmm = NOW_TPE.hour * 100 + NOW_TPE.minute
    market_open = (wd < 5) and (900 <= hhmm <= 1335)

    snapshot = {
        "schemaVersion": 3,
        "updatedAt": NOW_TPE.isoformat(),
        "updatedAtDisplay": NOW_TPE.strftime("%Y/%m/%d %H:%M:%S"),
        "tradeDate": NOW_TPE.strftime("%Y-%m-%d"),
        "marketStatus": "盤中即時" if market_open else "盤後最新收盤",
        "taiex": taiex,
        "marketIndices": market_indices,
        "cbc": cbc,
        "symbols": symbols_data,
        "etfNavs": compact_etf_navs,
        "upcomingExDivs": upcoming_divs,
    }

    snap_path = os.path.join(data_dir, "live-snapshot.json")
    with open(snap_path, "w", encoding="utf-8") as f:
        json.dump(snapshot, f, ensure_ascii=False, separators=(",", ":"))

    all_path = os.path.join(data_dir, "tw-all-quotes.json")
    with open(all_path, "w", encoding="utf-8") as f:
        json.dump({
            "updatedAt": NOW_TPE.isoformat(),
            "count": len(all_quotes),
            "quotes": all_quotes,
        }, f, ensure_ascii=False, separators=(",", ":"))

    c54_path = os.path.join(data_dir, "tw-etf-54c.json")
    with open(c54_path, "w", encoding="utf-8") as f:
        json.dump({
            "updatedAt": NOW_TPE.isoformat(),
            "updatedAtDisplay": NOW_TPE.strftime("%Y/%m/%d %H:%M:%S"),
            "source": "TWSE e添富官方收益分配組成",
            "count": len(twse_54c_map),
            "etfs": twse_54c_map,
        }, f, ensure_ascii=False, separators=(",", ":"))

    print(
        f"Wrote {snap_path} ({os.path.getsize(snap_path)} bytes), "
        f"{all_path} ({os.path.getsize(all_path)} bytes), "
        f"{c54_path} ({os.path.getsize(c54_path)} bytes)"
    )


if __name__ == "__main__":
    main()
