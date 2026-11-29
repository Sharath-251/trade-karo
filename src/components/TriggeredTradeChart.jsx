import React, { useEffect, useRef, useState } from 'react';
import { CandlestickSeries, LineStyle, createChart } from 'lightweight-charts';

export default function TriggeredTradeChart({ entry, plan }) {
  const containerRef = useRef(null);
  const [bars, setBars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hoverBar, setHoverBar] = useState(null);

  const symbol = entry?.symbol || plan?.symbol || 'TSLA';
  const interval = plan?.interval || entry?.interval || '5m';

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/ticker-chart?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}`);
        if (res.ok) {
          const json = await res.json();
          if (!cancelled && json?.bars?.length) {
            setBars(json.bars);
            setLoading(false);
            return;
          }
        }
      } catch {
        // Fallback to static snapshot
      }
      try {
        const res = await fetch('/data/triggered-chart.json');
        if (res.ok) {
          const json = await res.json();
          if (!cancelled && json?.bars?.length) {
            setBars(json.bars);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [symbol, interval]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !bars.length) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: 400,
      layout: {
        background: { color: '#0b0f17' },
        textColor: '#94a3b8',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#162032' },
        horzLines: { color: '#1b273b' },
      },
      rightPriceScale: {
        borderColor: '#1f2937',
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        borderColor: '#1f2937',
        timeVisible: true,
        secondsVisible: false,
      },
      localization: {
        priceFormatter: (p) => `$${p.toFixed(2)}`,
      },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#f43f5e',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#f43f5e',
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

    series.setData(sorted);

    if (plan?.opening_range) {
      series.createPriceLine({
        price: plan.opening_range.high,
        color: '#f59e0b',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'OR High',
      });
      series.createPriceLine({
        price: plan.opening_range.low,
        color: '#f59e0b',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'OR Low',
      });
    }

    if (plan?.entry) {
      series.createPriceLine({
        price: plan.entry,
        color: '#38bdf8',
        lineWidth: 2,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: `Triggered Entry (${entry?.time || ''})`,
      });
    }

    if (plan?.stop) {
      series.createPriceLine({
        price: plan.stop,
        color: '#f43f5e',
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'Stop Loss',
      });
    }

    if (plan?.target) {
      series.createPriceLine({
        price: plan.target,
        color: '#10b981',
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `Target (${plan.target_r || 1}R)`,
      });
    }

    chart.timeScale().fitContent();

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoverBar(null);
        return;
      }
      const d = param.seriesData.get(series);
      if (d) setHoverBar(d);
    });

    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        if (e.contentRect.width > 0) {
          chart.applyOptions({ width: e.contentRect.width });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [bars, entry, plan]);

  const latest = bars.length ? bars[bars.length - 1] : null;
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
            <span className="mono" style={{ fontWeight: 700, color: 'var(--cyan)' }}>
              {symbol} ({interval})
            </span>
            <span className="mono">O: ${shown.o.toFixed(2)}</span>
            <span className="mono" style={{ color: 'var(--emerald)' }}>H: ${shown.h.toFixed(2)}</span>
            <span className="mono" style={{ color: 'var(--rose)' }}>L: ${shown.l.toFixed(2)}</span>
            <span className="mono" style={{ fontWeight: 700 }}>C: ${shown.c.toFixed(2)}</span>
          </div>
        ) : (
          <span>{loading ? `Loading ${symbol} chart...` : 'No chart bars available.'}</span>
        )}
        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
          Amber = OR High/Low | Cyan = Entry | Rose = Stop | Emerald = Target
        </span>
      </div>

      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '400px',
          borderRadius: '10px',
          overflow: 'hidden',
          border: '1px solid var(--border)',
          background: '#0b0f17',
        }}
      />
    </div>
  );
}
