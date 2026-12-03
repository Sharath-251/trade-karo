import datetime
import json
import sys
import urllib.request


def fetch_bars(symbol, interval, range_str):
    url = f"https://query2.finance.yahoo.com/v8/finance/chart/{symbol}?interval={interval}&range={range_str}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=12) as resp:
        data = json.load(resp)["chart"]["result"][0]
    meta = data["meta"]
    q = data["indicators"]["quote"][0]
    ts = data.get("timestamp", [])
    bars = []
    for t, o, h, l, c, v in zip(ts, q["open"], q["high"], q["low"], q["close"], q["volume"]):
        if None not in (o, h, l, c):
            bars.append({
                "t": t,
                "o": round(float(o), 2),
                "h": round(float(h), 2),
                "l": round(float(l), 2),
                "c": round(float(c), 2),
                "v": int(v or 0),
            })
    return {
        "symbol": meta["symbol"],
        "price": round(float(meta.get("regularMarketPrice", bars[-1]["c"] if bars else 0)), 2),
        "prevClose": round(float(meta.get("chartPreviousClose", bars[0]["o"] if bars else 0)), 2),
        "bars": bars,
    }


def swing_levels(bars, lookback=2):
    highs = []
    lows = []
    n = len(bars)
    for i in range(lookback, n - lookback):
        h = bars[i]["h"]
        l = bars[i]["l"]
        if all(h >= bars[j]["h"] for j in range(i - lookback, i + lookback + 1) if j != i):
            highs.append({"price": h, "t": bars[i]["t"]})
        if all(l <= bars[j]["l"] for j in range(i - lookback, i + lookback + 1) if j != i):
            lows.append({"price": l, "t": bars[i]["t"]})
    return highs, lows


def analyze_pdf_setup(m30_bars, h1_bars, m15_bars, pip_size=0.1):
    """
    Complete 23-page Gold M30/H1 Price Action PDF Analyzer:
    - Marks Previous H1 High/Low, Previous M30 High/Low, Previous M15 High/Low, and Swing S/R
    - Checks PDF Page 21-23 guards:
      * H1/H4 zone >= 40p clean range
      * Not 4th/5th consecutive motion candle
      * Wick retrace <= 50%
    - Matches exact PDF setup (Pages 1-20) and outputs Entry, SL, BE (+15p), TP (+25-30p), M.Risk
    """
    if len(m30_bars) < 6 or len(h1_bars) < 4:
        return None

    cur = m30_bars[-1]
    prev = m30_bars[-2]
    prev_h1 = h1_bars[-2]

    prev_m30_high = prev["h"]
    prev_m30_low = prev["l"]
    prev_h1_high = prev_h1["h"]
    prev_h1_low = prev_h1["l"]
    prev_m15_high = m15_bars[-2]["h"] if len(m15_bars) >= 2 else prev_m30_high
    prev_m15_low = m15_bars[-2]["l"] if len(m15_bars) >= 2 else prev_m30_low

    swing_h, swing_l = swing_levels(m30_bars[-40:], lookback=2)
    h1_swing_h, h1_swing_l = swing_levels(h1_bars[-48:], lookback=2)

    recent_swing_high = swing_h[-1]["price"] if swing_h else max(b["h"] for b in m30_bars[-12:-1])
    recent_swing_low = swing_l[-1]["price"] if swing_l else min(b["l"] for b in m30_bars[-12:-1])
    h1_major_res = max([x["price"] for x in h1_swing_h[-3:]] + [prev_h1_high])
    h1_major_sup = min([x["price"] for x in h1_swing_l[-3:]] + [prev_h1_low])

    # Session flow from last 8 M30 candles
    trend = "BULLISH" if cur["c"] >= m30_bars[-8]["c"] else "BEARISH"

    # Count consecutive motion candles in same direction (Page 22: 4th/5th motion candle = NO TRADE)
    motion_count = 1
    cur_bull = cur["c"] >= cur["o"]
    for b in reversed(m30_bars[:-1]):
        if (b["c"] >= b["o"]) == cur_bull:
            motion_count += 1
        else:
            break

    cur_range = max(cur["h"] - cur["l"], 0.01)
    cur_body = abs(cur["c"] - cur["o"])
    cur_upper_wick = cur["h"] - max(cur["o"], cur["c"])
    cur_lower_wick = min(cur["o"], cur["c"]) - cur["l"]

    prev_range = max(prev["h"] - prev["l"], 0.01)
    prev_body = abs(prev["c"] - prev["o"])
    prev_bull = prev["c"] >= prev["o"]

    # Nearest Resistance above & Support below
    res_candidates = sorted(set(
        [prev_m30_high, prev_h1_high, recent_swing_high, h1_major_res]
        + [x["price"] for x in h1_swing_h[-4:]]
    ))
    sup_candidates = sorted(set(
        [prev_m30_low, prev_h1_low, recent_swing_low, h1_major_sup]
        + [x["price"] for x in h1_swing_l[-4:]]
    ), reverse=True)

    next_res = next((r for r in res_candidates if r > cur["c"] + 0.3), h1_major_res)
    next_sup = next((s for s in sup_candidates if s < cur["c"] - 0.3), h1_major_sup)

    clean_up_pips = round((next_res - cur["c"]) / pip_size, 1)
    clean_down_pips = round((cur["c"] - next_sup) / pip_size, 1)

    setup_name = "WAIT / S&R CONSOLIDATION"
    pdf_page = "Pages 1-20"
    direction = "WAIT"
    entry_rule = "Wait for M30/H1 close above resistance or below support, or wick rejection at S/R."
    m_risk = "Entry candle reflip (75% off) / Own low-high break cut full."
    entry_price = cur["c"]
    sl_price = prev_m30_low if trend == "BULLISH" else prev_m30_high

    # Page 2, 4, 5, 15: Breakout setups above Prev H1 High / below Prev H1 Low
    if cur_bull and cur["c"] > prev_h1_high and prev["c"] <= prev_h1_high:
        direction = "BUY"
        if cur_body / cur_range >= 0.68:
            setup_name = "BREAKOUT BIGBODY (BUY)"
            pdf_page = "Page 15"
            entry_rule = "Enter on next candle flip after bottom wick formed; trail SL below entry candle."
        elif cur_body / cur_range <= 0.35:
            setup_name = "BREAKOUT SMALL BODY (BUY)"
            pdf_page = "Page 4"
            entry_rule = f"Enter on next candle break above prev candle high (${cur['h']:.2f}) after wick formed."
        elif cur_upper_wick > cur_body * 0.8:
            setup_name = "BREAKOUT WICKFILL (BUY)"
            pdf_page = "Page 5"
            entry_rule = "Enter on next candle flip after wick formed to fill upper wick with bullish trend."
        else:
            setup_name = "BREAKOUT A+ (BUY)"
            pdf_page = "Page 2"
            entry_rule = f"Wait weak bearish retest or enter on next candle break above ${cur['h']:.2f} after wick formed."
        entry_price = round(cur["h"] + 0.1, 2)
        sl_price = round(min(cur["l"], prev_m30_low), 2)

    elif not cur_bull and cur["c"] < prev_h1_low and prev["c"] >= prev_h1_low:
        direction = "SELL"
        if cur_body / cur_range >= 0.68:
            setup_name = "BREAKOUT BIGBODY (SELL)"
            pdf_page = "Page 15"
            entry_rule = "Enter on next candle flip after top wick formed; trail SL above entry candle."
        elif cur_body / cur_range <= 0.35:
            setup_name = "BREAKOUT SMALL BODY (SELL)"
            pdf_page = "Page 4"
            entry_rule = f"Enter on next candle break below prev candle low (${cur['l']:.2f}) after wick formed."
        elif cur_lower_wick > cur_body * 0.8:
            setup_name = "BREAKOUT WICKFILL (SELL)"
            pdf_page = "Page 5"
            entry_rule = "Enter on next candle flip after wick formed to fill lower wick with bearish trend."
        else:
            setup_name = "BREAKOUT A+ (SELL)"
            pdf_page = "Page 2"
            entry_rule = f"Wait weak bullish retest or enter on next candle break below ${cur['l']:.2f} after wick formed."
        entry_price = round(cur["l"] - 0.1, 2)
        sl_price = round(max(cur["h"], prev_m30_high), 2)

    # Page 2 & 16: A+ Retest (strong close followed by weak opposite close at S/R)
    elif prev_bull and prev_body / prev_range > 0.55 and not cur_bull and cur_body / cur_range < 0.35 and cur["c"] >= prev_h1_high:
        direction = "BUY"
        setup_name = "BREAKOUT A+ RETEST (BUY)"
        pdf_page = "Page 2 / 16"
        entry_rule = f"Weak bearish close above R: enter on next candle break above ${cur['h']:.2f} after wick formed."
        entry_price = round(cur["h"] + 0.1, 2)
        sl_price = round(min(cur["l"], prev_m30_low), 2)

    elif not prev_bull and prev_body / prev_range > 0.55 and cur_bull and cur_body / cur_range < 0.35 and cur["c"] <= prev_h1_low:
        direction = "SELL"
        setup_name = "BREAKOUT A+ RETEST (SELL)"
        pdf_page = "Page 2 / 16"
        entry_rule = f"Weak bullish close below S: enter on next candle break below ${cur['l']:.2f} after wick formed."
        entry_price = round(cur["l"] - 0.1, 2)
        sl_price = round(max(cur["h"], prev_m30_high), 2)

    # Page 6: Fakeout at S/R
    elif cur_bull and cur["l"] < recent_swing_low and cur["c"] > recent_swing_low:
        direction = "BUY"
        setup_name = "FAKEOUT AT SUPPORT (BUY)"
        pdf_page = "Page 6"
        entry_rule = f"Swept Support (${recent_swing_low:.2f}) & closed back inside range. Enter on next candle flip / break ${cur['h']:.2f}."
        entry_price = round(cur["h"] + 0.1, 2)
        sl_price = round(cur["l"], 2)

    elif not cur_bull and cur["h"] > recent_swing_high and cur["c"] < recent_swing_high:
        direction = "SELL"
        setup_name = "FAKEOUT AT RESISTANCE (SELL)"
        pdf_page = "Page 6"
        entry_rule = f"Swept Resistance (${recent_swing_high:.2f}) & closed back inside range. Enter on next candle flip / break ${cur['l']:.2f}."
        entry_price = round(cur["l"] - 0.1, 2)
        sl_price = round(cur["h"], 2)

    # Page 1, 7, 11, 12: S/R Buy/Sell & Wickfill
    elif cur_bull and abs(cur["l"] - next_sup) <= 2.5 and cur_lower_wick > cur_body * 0.5:
        direction = "BUY"
        setup_name = "S/R SUPPORT BUY / WICKFILL"
        pdf_page = "Page 1 / 11"
        entry_rule = "Support formed with rejection wick at M30/H1 zone. Enter on next candle flip after wick formed."
        entry_price = round(cur["h"] + 0.1, 2)
        sl_price = round(cur["l"], 2)

    elif not cur_bull and abs(cur["h"] - next_res) <= 2.5 and cur_upper_wick > cur_body * 0.5:
        direction = "SELL"
        setup_name = "S/R RESISTANCE SELL / WICKFILL"
        pdf_page = "Page 1 / 11"
        entry_rule = "Resistance formed with rejection wick at M30/H1 zone. Enter on next candle flip after wick formed."
        entry_price = round(cur["l"] - 0.1, 2)
        sl_price = round(cur["h"], 2)

    # Page 8, 9: Pullback Impulse
    elif trend == "BULLISH" and cur_bull and cur["c"] > prev["h"]:
        direction = "BUY"
        setup_name = "PULLBACK IMPULSE (BUY)"
        pdf_page = "Page 8 / 9"
        entry_rule = f"Bullish session flow breaking prev M30 high (${prev['h']:.2f}). Enter after bottom wick formed."
        entry_price = round(cur["c"], 2)
        sl_price = round(min(cur["l"], prev_m30_low), 2)

    elif trend == "BEARISH" and not cur_bull and cur["c"] < prev["l"]:
        direction = "SELL"
        setup_name = "PULLBACK IMPULSE (SELL)"
        pdf_page = "Page 8 / 9"
        entry_rule = f"Bearish session flow breaking prev M30 low (${prev['l']:.2f}). Enter after top wick formed."
        entry_price = round(cur["c"], 2)
        sl_price = round(max(cur["h"], prev_m30_high), 2)

    # Page 1: Wickfill in Range / Defended Range (always provide the active trend-aligned setup)
    else:
        if trend == "BULLISH":
            direction = "BUY"
            setup_name = "WICKFILL IN RANGE (BUY)"
            pdf_page = "Page 1"
            entry_price = round(max(cur["c"], prev_m15_high), 2)
            sl_price = round(min(cur["l"], prev_m30_low), 2)
            entry_rule = (
                f"Inside M30/H1 range (${prev_m30_low:.2f}-${prev_m30_high:.2f}) with BULLISH flow. "
                f"Enter BUY on next candle flip after bottom wick formed (or break above ${prev_m15_high:.2f})."
            )
        else:
            direction = "SELL"
            setup_name = "WICKFILL IN RANGE (SELL)"
            pdf_page = "Page 1"
            entry_price = round(min(cur["c"], prev_m15_low), 2)
            sl_price = round(max(cur["h"], prev_m30_high), 2)
            entry_rule = (
                f"Inside M30/H1 range (${prev_m30_low:.2f}-${prev_m30_high:.2f}) with BEARISH flow. "
                f"Enter SELL on next candle flip after top wick formed (or break below ${prev_m15_low:.2f})."
            )

    # User + PDF Risk & TP Rules:
    # - Max Loss (SL) = 25 pips ($2.50 on Gold where 1 pip = $0.10)
    # - BE at +15 pips ($1.50)
    # - TP1 secure 75-90% at +25-30 pips (+28p = $2.80)
    # - TP2 (Max TP) up to 40 pips ($4.00)
    max_sl_pips = 25.0
    raw_sl_pips = round(abs(entry_price - sl_price) / pip_size, 1)
    sl_capped = raw_sl_pips > max_sl_pips
    sl_pips = min(raw_sl_pips, max_sl_pips)

    if direction == "BUY":
        sl_price = round(entry_price - sl_pips * pip_size, 2)
        be_trigger = round(entry_price + 15 * pip_size, 2)
        tp1 = round(entry_price + 28 * pip_size, 2)
        tp2 = round(min(next_res, entry_price + 40 * pip_size), 2)
        if tp2 <= tp1:
            tp2 = round(entry_price + 40 * pip_size, 2)
        clean_range_pips = clean_up_pips
        wick_retrace_pct = round((cur_upper_wick / cur_range) * 100, 1)
    elif direction == "SELL":
        sl_price = round(entry_price + sl_pips * pip_size, 2)
        be_trigger = round(entry_price - 15 * pip_size, 2)
        tp1 = round(entry_price - 28 * pip_size, 2)
        tp2 = round(max(next_sup, entry_price - 40 * pip_size), 2)
        if tp2 >= tp1:
            tp2 = round(entry_price - 40 * pip_size, 2)
        clean_range_pips = clean_down_pips
        wick_retrace_pct = round((cur_lower_wick / cur_range) * 100, 1)
    else:
        be_trigger = None
        tp1 = None
        tp2 = None
        clean_range_pips = max(clean_up_pips, clean_down_pips)
        wick_retrace_pct = 0.0

    h1_zone_clear = clean_range_pips >= 40.0
    motion_ok = motion_count < 4
    wick_ok = wick_retrace_pct <= 50.0

    blockers = []
    if direction != "WAIT":
        if not h1_zone_clear:
            blockers.append(f"H1 zone only {clean_range_pips}p away (< 40p)")
        if not motion_ok:
            blockers.append(f"{motion_count}th consecutive motion candle (Page 22: NO TRADE)")
        if not wick_ok:
            blockers.append(f"Wick retrace {wick_retrace_pct}% > 50% (Page 22: NO TRADE)")

    if direction == "WAIT":
        verdict = "WAIT FOR SETUP CONFIRMATION"
    elif blockers:
        verdict = "CAUTION (" + "; ".join(blockers) + ")"
    else:
        verdict = f"{direction} TRADE VALID ({clean_range_pips}P CLEAN RANGE)"

    # Always build both Next BUY and Next SELL plans according to PDF (Max 25p SL, up to 40p TP)
    buy_entry = round(prev_m30_high + 0.1, 2) if cur["c"] < prev_m30_high else round(cur["h"] + 0.1, 2)
    buy_sl_raw = round(abs(buy_entry - prev_m30_low) / pip_size, 1)
    buy_sl_pips = min(buy_sl_raw, max_sl_pips)
    buy_plan = {
        "direction": "BUY",
        "trigger": f"M30/M15 close or flip above ${buy_entry:.2f}",
        "entry": buy_entry,
        "sl": round(buy_entry - buy_sl_pips * pip_size, 2),
        "slPips": buy_sl_pips,
        "beTrigger": round(buy_entry + 15 * pip_size, 2),
        "tp1": round(buy_entry + 28 * pip_size, 2),
        "tp2": round(buy_entry + 40 * pip_size, 2),
    }

    sell_entry = round(prev_m30_low - 0.1, 2) if cur["c"] > prev_m30_low else round(cur["l"] - 0.1, 2)
    sell_sl_raw = round(abs(prev_m30_high - sell_entry) / pip_size, 1)
    sell_sl_pips = min(sell_sl_raw, max_sl_pips)
    sell_plan = {
        "direction": "SELL",
        "trigger": f"M30/M15 close or flip below ${sell_entry:.2f}",
        "entry": sell_entry,
        "sl": round(sell_entry + sell_sl_pips * pip_size, 2),
        "slPips": sell_sl_pips,
        "beTrigger": round(sell_entry - 15 * pip_size, 2),
        "tp1": round(sell_entry - 28 * pip_size, 2),
        "tp2": round(sell_entry - 40 * pip_size, 2),
    }

    return {
        "trend": trend,
        "setup": setup_name,
        "pdfPage": pdf_page,
        "direction": direction,
        "verdict": verdict,
        "reason": entry_rule,
        "mRisk": m_risk,
        "h1ZoneClear": h1_zone_clear,
        "motionCount": motion_count,
        "motionOk": motion_ok,
        "wickRetracePct": wick_retrace_pct,
        "wickOk": wick_ok,
        "blockers": blockers,
        "cleanRangePips": clean_range_pips,
        "cleanUpPips": clean_up_pips,
        "cleanDownPips": clean_down_pips,
        "buyPlan": buy_plan,
        "sellPlan": sell_plan,
        "levels": {
            "prevH1High": prev_h1_high,
            "prevH1Low": prev_h1_low,
            "prevM30High": prev_m30_high,
            "prevM30Low": prev_m30_low,
            "prevM15High": prev_m15_high,
            "prevM15Low": prev_m15_low,
            "swingHigh": recent_swing_high,
            "swingLow": recent_swing_low,
            "h1MajorRes": h1_major_res,
            "h1MajorSup": h1_major_sup,
            "nextRes": next_res,
            "nextSup": next_sup,
        },
        "trade": {
            "entry": entry_price,
            "sl": sl_price,
            "slPips": sl_pips,
            "slCapped": sl_capped,
            "beTrigger": be_trigger,
            "tp1": tp1,
            "tp2": tp2,
            "tp2Pips": round(abs(entry_price - tp2) / pip_size, 1) if tp2 is not None else None,
        },
    }


def fetch_xauusd_spot():
    url = "https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=8) as resp:
        data = json.load(resp)
    p = data[0]["spreadProfilePrices"][0]
    bid = round(float(p["bid"]), 2)
    ask = round(float(p["ask"]), 2)
    mid = round((bid + ask) / 2.0, 2)
    return {"bid": bid, "ask": ask, "mid": mid}


def shift_bars(bars, delta):
    if abs(delta) < 1e-6:
        return bars
    return [
        {
            "t": b["t"],
            "o": round(b["o"] + delta, 2),
            "h": round(b["h"] + delta, 2),
            "l": round(b["l"] + delta, 2),
            "c": round(b["c"] + delta, 2),
            "v": b["v"],
        }
        for b in bars
    ]


def main():
    sym = sys.argv[1] if len(sys.argv) > 1 else "XAUUSD"
    if sym not in ("XAUUSD", "GC=F", "GLD", "IAU"):
        sym = "XAUUSD"

    yahoo_sym = "GC=F" if sym == "XAUUSD" else sym
    pip_size = 0.1 if sym in ("XAUUSD", "GC=F") else 0.01

    spot_m30 = fetch_bars(yahoo_sym, "30m", "5d")
    spot_h1 = fetch_bars(yahoo_sym, "1h", "1mo")
    spot_m15 = fetch_bars(yahoo_sym, "15m", "5d")
    etf_m30 = fetch_bars("GLD", "30m", "5d") if yahoo_sym != "GLD" else spot_m30

    xau_quote = None
    if sym == "XAUUSD":
        try:
            xau_quote = fetch_xauusd_spot()
            basis = round(xau_quote["mid"] - spot_m30["price"], 2)
            spot_m30["price"] = xau_quote["mid"]
            spot_m30["prevClose"] = round(spot_m30["prevClose"] + basis, 2)
            spot_m30["bars"] = shift_bars(spot_m30["bars"], basis)
            spot_m15["bars"] = shift_bars(spot_m15["bars"], basis)
            spot_h1["bars"] = shift_bars(spot_h1["bars"], basis)
            spot_m30["symbol"] = "XAU/USD"
        except Exception:
            pass

    analysis = analyze_pdf_setup(
        spot_m30["bars"],
        spot_h1["bars"],
        spot_m15["bars"],
        pip_size=pip_size,
    )

    payload = {
        "updatedAt": datetime.datetime.utcnow().isoformat() + "Z",
        "spot": {
            "symbol": spot_m30["symbol"],
            "price": spot_m30["price"],
            "prevClose": spot_m30["prevClose"],
            "bid": xau_quote["bid"] if xau_quote else None,
            "ask": xau_quote["ask"] if xau_quote else None,
            "bars": spot_m30["bars"][-64:],
            "m15Bars": spot_m15["bars"][-64:],
            "h1Bars": spot_h1["bars"][-64:],
        },
        "etf": {
            "symbol": etf_m30["symbol"],
            "price": etf_m30["price"],
            "prevClose": etf_m30["prevClose"],
            "bars": etf_m30["bars"][-48:],
        },
        "analysis": analysis,
    }
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
