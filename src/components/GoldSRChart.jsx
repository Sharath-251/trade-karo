import React, { useEffect, useRef, useState } from 'react';
import {
  CandlestickSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
} from 'lightweight-charts';

function computeEma(sortedBars, period = 9) {
  if (!sortedBars.length) return [];
  const k = 2 / (period + 1);
  let ema = sortedBars[0].close;
  return sortedBars.map((b, i) => {
    ema = i === 0 ? b.close : b.close * k + ema * (1 - k);
    return { time: b.time, value: Number(ema.toFixed(2)) };
  });
}

export default function GoldSRChart({ bars, analysis, timeframeLabel = 'XAUUSD M15' }) {
  const containerRef = useRef(null);
  const [hoverBar, setHoverBar] = useState(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !bars?.length) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: 560,
      layout: {
        background: { color: '#05070c' },
        textColor: '#e2e8f0',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: 12,
      },
      grid: {
        vertLines: { color: '#111827' },
        horzLines: { color: '#162032' },
      },
      crosshair: {
        mode: 0,
        vertLine: { color: '#475569', width: 1, style: LineStyle.Dashed },
        horzLine: { color: '#475569', width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: '#334155',
        scaleMargins: { top: 0.14, bottom: 0.14 },
        entireTextOnly: true,
      },
      timeScale: {
        borderColor: '#334155',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 8,
        barSpacing: 12,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: true,
      },
      kineticScroll: {
        mouse: true,
        touch: true,
      },
      localization: {
        priceFormatter: (p) => `$${p.toFixed(2)}`,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#ffffff',
      downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#ffffff',
      wickDownColor: '#ef4444',
      priceFormat: {
        type: 'price',
        precision: 2,
        minMove: 0.1,
      },
    });

    const sorted = [...bars]
      .sort((a, b) => a.t - b.t)
      .filter((b, i, arr) => i === 0 || b.t > arr[i - 1].t)
      .map((b) => ({
        time: b.t,
        open: b.o,
        high: b.h,
        low: b.l,
        close: b.c,
      }));

    candleSeries.setData(sorted);

    // 1. Trend Line (9-EMA Session Flow Trend Indicator)
    const emaData = computeEma(sorted, 9);
    const trendColor = analysis?.trend === 'BEARISH' ? '#fb7185' : '#38bdf8';
    const trendSeries = chart.addSeries(LineSeries, {
      color: trendColor,
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      title: `${analysis?.trend || ''} TREND`,
    });
    trendSeries.setData(emaData);

    // 2. Mark Swing Highs (R), Swing Lows (S), and PDF Signal Arrow on Candles
    const markers = [];
    for (let i = 2; i < sorted.length - 2; i++) {
      const b = sorted[i];
      const isSwingH =
        b.high >= sorted[i - 1].high &&
        b.high >= sorted[i - 2].high &&
        b.high >= sorted[i + 1].high &&
        b.high >= sorted[i + 2].high;
      const isSwingL =
        b.low <= sorted[i - 1].low &&
        b.low <= sorted[i - 2].low &&
        b.low <= sorted[i + 1].low &&
        b.low <= sorted[i + 2].low;
      if (isSwingH) {
        markers.push({
          time: b.time,
          position: 'aboveBar',
          color: '#fb7185',
          shape: 'arrowDown',
          text: 'R',
        });
      } else if (isSwingL) {
        markers.push({
          time: b.time,
          position: 'belowBar',
          color: '#34d399',
          shape: 'arrowUp',
          text: 'S',
        });
      }
    }

    if (sorted.length && analysis?.direction && analysis.direction !== 'WAIT') {
      const last = sorted[sorted.length - 1];
      markers.push({
        time: last.time,
        position: analysis.direction === 'BUY' ? 'belowBar' : 'aboveBar',
        color: analysis.direction === 'BUY' ? '#10b981' : '#f43f5e',
        shape: analysis.direction === 'BUY' ? 'arrowUp' : 'arrowDown',
        text: analysis.direction,
      });
    }

    markers.sort((a, b) => a.time - b.time);
    createSeriesMarkers(candleSeries, markers);

    // 3. Mark S/R & Trade Plan Price Lines without overlapping axis badges
    const levels = analysis?.levels;
    const trade = analysis?.trade;
    const direction = analysis?.direction;

    const linesToAdd = [];
    if (levels) {
      linesToAdd.push(
        { price: levels.prevH1High, color: '#f59e0b', lineWidth: 2, lineStyle: LineStyle.Solid, title: 'Prev H1 R' },
        { price: levels.prevH1Low, color: '#f59e0b', lineWidth: 2, lineStyle: LineStyle.Solid, title: 'Prev H1 S' },
      );
    }
    if (direction && direction !== 'WAIT' && trade?.entry) {
      linesToAdd.push({ price: trade.entry, color: '#38bdf8', lineWidth: 2, lineStyle: LineStyle.Dotted, title: `Entry` });
      if (trade.sl) {
        linesToAdd.push({ price: trade.sl, color: '#f43f5e', lineWidth: 2, lineStyle: LineStyle.Dashed, title: `SL (${trade.slPips}p)` });
      }
      if (trade.tp1) {
        linesToAdd.push({ price: trade.tp1, color: '#10b981', lineWidth: 2, lineStyle: LineStyle.Dashed, title: `TP1 (+28p)` });
      }
      if (trade.tp2) {
        linesToAdd.push({ price: trade.tp2, color: '#22c55e', lineWidth: 1, lineStyle: LineStyle.Dotted, title: `TP2 (${trade.tp2Pips ?? 40}p)` });
      }
    }

    // Only show axisLabelVisible when >= $1.80 apart from previously shown axis labels
    const shownAxisPrices = [];
    for (const line of linesToAdd) {
      const tooClose = shownAxisPrices.some((p) => Math.abs(p - line.price) < 1.8);
      if (!tooClose) shownAxisPrices.push(line.price);
      candleSeries.createPriceLine({
        ...line,
        axisLabelVisible: !tooClose,
      });
    }

    chart.timeScale().fitContent();

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoverBar(null);
        return;
      }
      const d = param.seriesData.get(candleSeries);
      if (d) setHoverBar(d);
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: entry.contentRect.width });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [bars, analysis]);

  const latest = bars?.length ? bars[bars.length - 1] : null;
  const shown = hoverBar
    ? { o: hoverBar.open, h: hoverBar.high, l: hoverBar.low, c: hoverBar.close }
    : latest;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          padding: '8px 12px',
          borderRadius: '8px',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          fontSize: '12px',
        }}
      >
        {shown ? (
          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="mono" style={{ fontWeight: 700, color: '#fbbf24' }}>
              {timeframeLabel}
            </span>
            <span className="mono">O: ${shown.o.toFixed(2)}</span>
            <span className="mono" style={{ color: 'var(--emerald)' }}>H: ${shown.h.toFixed(2)}</span>
            <span className="mono" style={{ color: 'var(--rose)' }}>L: ${shown.l.toFixed(2)}</span>
            <span className="mono" style={{ fontWeight: 700 }}>C: ${shown.c.toFixed(2)}</span>
          </div>
        ) : (
          <span>Loading...</span>
        )}
        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
          Line = Trend EMA | R/S Arrows = Swing High/Low | Amber = Prev H1 S/R | Drag/Scroll to Zoom
        </span>
      </div>

      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '560px',
          borderRadius: '10px',
          overflow: 'hidden',
          border: '1px solid var(--border-strong)',
          background: '#05070c',
        }}
      />
    </div>
  );
}
