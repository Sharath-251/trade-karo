import React, { useMemo, useState } from 'react';

export default function TimeMachineChart({ timemachine }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const chartData = useMemo(() => {
    const mc = timemachine?.mc;
    const plan = timemachine?.plan;
    if (!mc?.bands?.length || !plan) return null;

    const bands = mc.bands; // [p5, p25, p50, p75, p95]
    const times = mc.band_times || [];
    const target = Number(plan.target);
    const stop = Number(plan.stop);
    const entry = Number(plan.entry);

    let minVal = Math.min(stop, entry);
    let maxVal = Math.max(target, entry);
    for (const row of bands) {
      if (row[0] < minVal) minVal = row[0];
      if (row[4] > maxVal) maxVal = row[4];
    }

    const pad = Math.max((maxVal - minVal) * 0.08, 0.5);
    const yMin = minVal - pad;
    const yMax = maxVal + pad;

    const W = 840;
    const H = 340;
    const M = { top: 20, right: 108, bottom: 36, left: 64 };
    const plotW = W - M.left - M.right;
    const plotH = H - M.top - M.bottom;

    const xAt = (i) => M.left + (bands.length === 1 ? 0 : (i / (bands.length - 1)) * plotW);
    const yAt = (v) => M.top + ((yMax - v) / (yMax - yMin)) * plotH;

    const buildArea = (lowIdx, highIdx) => {
      const topPts = bands.map((b, i) => `${xAt(i).toFixed(1)},${yAt(b[highIdx]).toFixed(1)}`);
      const botPts = bands
        .slice()
        .reverse()
        .map((b, revI) => {
          const i = bands.length - 1 - revI;
          return `${xAt(i).toFixed(1)},${yAt(b[lowIdx]).toFixed(1)}`;
        });
      return `M ${topPts.join(' L ')} L ${botPts.join(' L ')} Z`;
    };

    const medianLine = bands
      .map((b, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)},${yAt(b[2]).toFixed(1)}`)
      .join(' ');

    const yTicks = [];
    const steps = 5;
    for (let s = 0; s <= steps; s++) {
      const val = yMin + ((yMax - yMin) * s) / steps;
      yTicks.push({ val, y: yAt(val) });
    }

    const xTicks = [];
    const xStep = Math.max(1, Math.floor((bands.length - 1) / 5));
    for (let i = 0; i < bands.length; i += xStep) {
      xTicks.push({ i, x: xAt(i), label: times[i] || `Bar ${i}` });
    }
    if (xTicks[xTicks.length - 1]?.i !== bands.length - 1) {
      const last = bands.length - 1;
      xTicks.push({ i: last, x: xAt(last), label: times[last] || `Bar ${last}` });
    }

    return {
      W,
      H,
      M,
      plotW,
      plotH,
      bands,
      times,
      target,
      stop,
      entry,
      xAt,
      yAt,
      outerArea: buildArea(0, 4),
      innerArea: buildArea(1, 3),
      medianLine,
      yTicks,
      xTicks,
    };
  }, [timemachine]);

  if (!chartData) {
    return (
      <div style={{ padding: '24px', color: 'var(--text-muted)', textAlign: 'center' }}>
        No Time Machine simulation data loaded.
      </div>
    );
  }

  const {
    W,
    H,
    M,
    plotW,
    plotH,
    bands,
    times,
    target,
    stop,
    entry,
    xAt,
    yAt,
    outerArea,
    innerArea,
    medianLine,
    yTicks,
    xTicks,
  } = chartData;

  const activeBar = hoverIdx !== null ? bands[hoverIdx] : bands[bands.length - 1];
  const activeTime = hoverIdx !== null ? times[hoverIdx] || `Step ${hoverIdx}` : times[times.length - 1] || '16:00';

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const clamped = Math.max(M.left, Math.min(M.left + plotW, relX));
    const idx = Math.round(((clamped - M.left) / plotW) * (bands.length - 1));
    setHoverIdx(idx);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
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
        <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="mono" style={{ fontWeight: 700, color: 'var(--text)' }}>
            {activeTime} ET
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            P50: <strong className="mono" style={{ color: 'var(--cyan)' }}>${activeBar[2].toFixed(2)}</strong>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            P25-P75:{' '}
            <strong className="mono" style={{ color: 'var(--text)' }}>
              ${activeBar[1].toFixed(2)} - ${activeBar[3].toFixed(2)}
            </strong>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            P5-P95:{' '}
            <strong className="mono" style={{ color: 'var(--text)' }}>
              ${activeBar[0].toFixed(2)} - ${activeBar[4].toFixed(2)}
            </strong>
          </span>
        </div>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '11px', color: 'var(--text-muted)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: 'rgba(56, 189, 248, 0.18)' }} />
            5th-95th
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: 'rgba(56, 189, 248, 0.36)' }} />
            25th-75th
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: 12, height: 2, background: '#38bdf8' }} />
            Median
          </span>
        </div>
      </div>

      <div style={{ width: '100%', overflowX: 'auto' }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: '100%', minWidth: '540px', height: 'auto', display: 'block' }}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Horizontal grid & Y-axis labels */}
          {yTicks.map((t, idx) => (
            <g key={idx}>
              <line
                x1={M.left}
                y1={t.y}
                x2={M.left + plotW}
                y2={t.y}
                stroke="#1f2937"
                strokeDasharray="3 3"
              />
              <text
                x={M.left - 10}
                y={t.y + 4}
                textAnchor="end"
                fill="#94a3b8"
                fontSize="11"
                fontFamily="monospace"
              >
                ${t.val.toFixed(2)}
              </text>
            </g>
          ))}

          {/* X-axis labels */}
          {xTicks.map((t) => (
            <text
              key={t.i}
              x={t.x}
              y={H - 10}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="11"
              fontFamily="monospace"
            >
              {t.label}
            </text>
          ))}

          {/* Fan bands */}
          <path d={outerArea} fill="rgba(56, 189, 248, 0.14)" />
          <path d={innerArea} fill="rgba(56, 189, 248, 0.28)" />
          <path d={medianLine} fill="none" stroke="#38bdf8" strokeWidth="2.2" />

          {/* Target, Entry, Stop reference lines */}
          {[
            { label: `Target $${target.toFixed(2)}`, val: target, color: '#10b981', dash: '5 4' },
            { label: `Entry $${entry.toFixed(2)}`, val: entry, color: '#94a3b8', dash: '2 4' },
            { label: `Stop $${stop.toFixed(2)}`, val: stop, color: '#f43f5e', dash: '5 4' },
          ].map((ref) => {
            const y = yAt(ref.val);
            return (
              <g key={ref.label}>
                <line
                  x1={M.left}
                  y1={y}
                  x2={M.left + plotW}
                  y2={y}
                  stroke={ref.color}
                  strokeWidth="1.4"
                  strokeDasharray={ref.dash}
                />
                <rect
                  x={M.left + plotW + 6}
                  y={y - 10}
                  width="96"
                  height="20"
                  rx="4"
                  fill="#0b111e"
                  stroke={ref.color}
                  strokeWidth="1"
                />
                <text
                  x={M.left + plotW + 54}
                  y={y + 4}
                  textAnchor="middle"
                  fill={ref.color}
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {ref.label}
                </text>
              </g>
            );
          })}

          {/* Hover crosshair */}
          {hoverIdx !== null && (
            <g>
              <line
                x1={xAt(hoverIdx)}
                y1={M.top}
                x2={xAt(hoverIdx)}
                y2={M.top + plotH}
                stroke="#e2e8f0"
                strokeWidth="1"
                strokeOpacity="0.45"
              />
              <circle
                cx={xAt(hoverIdx)}
                cy={yAt(bands[hoverIdx][2])}
                r="4.5"
                fill="#38bdf8"
                stroke="#0a0e17"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
