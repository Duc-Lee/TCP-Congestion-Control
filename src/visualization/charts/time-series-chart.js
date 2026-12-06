/**
 * Minimal multi-series line chart on <canvas> (no libraries).
 * OWNER: feature/visualization
 *
 * Starter quality: axes, grid, auto-scaling, legend, HiDPI.
 * TODO(visualization): hover tooltip, markers for loss events, pause-time zoom.
 */
const MARGIN = { top: 22, right: 12, bottom: 26, left: 52 };

export class TimeSeriesChart {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{yLabel?: string, yMin?: number, yMax?: number|null, timeWindowMs?: number|null,
   *          formatY?: (v:number)=>string, maxPoints?: number}} [options]
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.options = { yLabel: '', yMin: 0, yMax: null, timeWindowMs: null, formatY: (v) => v.toFixed(1), maxPoints: 4000, ...options };
    /** @type {Map<string, {label:string, color:string, dashed:boolean, points:{t:number,v:number}[]}>} */
    this.series = new Map();
  }

  ensureSeries(id, { label = id, color = '#555', dashed = false } = {}) {
    if (!this.series.has(id)) this.series.set(id, { label, color, dashed, points: [] });
    return this.series.get(id);
  }

  addPoint(id, t, v) {
    const s = this.ensureSeries(id);
    if (!Number.isFinite(v)) return;
    const last = s.points[s.points.length - 1];
    if (last && t <= last.t) last.v = v;
    else s.points.push({ t, v });
    if (s.points.length > this.options.maxPoints) s.points = s.points.filter((_, i) => i % 2 === 0); // cheap decimation
  }

  clear() {
    this.series.clear();
  }

  draw() {
    const { canvas } = this;
    const dpr = globalThis.devicePixelRatio ?? 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr);
    if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const all = [...this.series.values()].flatMap((s) => s.points);
    const plotW = width - MARGIN.left - MARGIN.right;
    const plotH = height - MARGIN.top - MARGIN.bottom;
    const tMax = all.length ? Math.max(...all.map((p) => p.t)) : 1000;
    const tMin = this.options.timeWindowMs ? Math.max(0, tMax - this.options.timeWindowMs) : 0;
    const visible = all.filter((p) => p.t >= tMin);
    const dataMax = visible.length ? Math.max(...visible.map((p) => p.v)) : 1;
    const yMin = this.options.yMin;
    const yMax = this.options.yMax ?? niceCeil(Math.max(dataMax * 1.1, yMin + 1e-9));
    const x = (t) => MARGIN.left + ((t - tMin) / Math.max(1, tMax - tMin)) * plotW;
    const y = (v) => MARGIN.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

    // grid + axis labels
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#6b7280';
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const v = yMin + ((yMax - yMin) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(MARGIN.left, y(v));
      ctx.lineTo(width - MARGIN.right, y(v));
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(this.options.formatY(v), MARGIN.left - 6, y(v) + 4);
    }
    ctx.textAlign = 'center';
    for (let i = 0; i <= 4; i++) {
      const t = tMin + ((tMax - tMin) * i) / 4;
      ctx.fillText(`${(t / 1000).toFixed(1)}s`, x(t), height - 8);
    }
    ctx.textAlign = 'left';
    ctx.fillText(this.options.yLabel, 4, 12);

    // lines
    ctx.save();
    ctx.beginPath();
    ctx.rect(MARGIN.left, MARGIN.top, plotW, plotH);
    ctx.clip();
    for (const s of this.series.values()) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.6;
      ctx.setLineDash(s.dashed ? [4, 3] : []);
      ctx.beginPath();
      let started = false;
      for (const p of s.points) {
        if (p.t < tMin) continue;
        if (started) ctx.lineTo(x(p.t), y(p.v));
        else ctx.moveTo(x(p.t), y(p.v));
        started = true;
      }
      ctx.stroke();
    }
    ctx.restore();

    // legend
    let lx = MARGIN.left + 6;
    for (const s of this.series.values()) {
      ctx.fillStyle = s.color;
      ctx.fillRect(lx, 6, 10, 3);
      ctx.fillStyle = '#374151';
      ctx.fillText(s.label, lx + 14, 11);
      lx += ctx.measureText(s.label).width + 28;
    }
  }
}

function niceCeil(v) {
  const magnitude = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((c) => c >= v) ?? 10 * magnitude;
}
