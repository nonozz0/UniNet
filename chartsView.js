/**
 * UniNet Simulator - Gráficos del Dashboard Técnico (Estética Minimalista Clara)
 */
(function (global) {
  const UniNet = (global.UniNet = global.UniNet || {});
  const ACTIVITIES = UniNet.ACTIVITIES;
  const ACTIVITY_KEYS = UniNet.ACTIVITY_KEYS;

  class TechnicalChartsRenderer {
    constructor(canvases) {
      this.canvases = canvases;
      this.hoverStates = {
        demandChart: null,
        latencyChart: null,
        fairShareChart: null,
      };
      this.lastSim = null;
      this.bindHoverEvents();
    }

    bindHoverEvents() {
      const attach = (key, canvas) => {
        if (!canvas) return;
        canvas.addEventListener('mousemove', (e) => {
          const rect = canvas.getBoundingClientRect();
          this.hoverStates[key] = {
            normX: (e.clientX - rect.left) / rect.width,
            normY: (e.clientY - rect.top) / rect.height,
          };
          if (this.lastSim) this.render(this.lastSim);
        });
        canvas.addEventListener('mouseleave', () => {
          this.hoverStates[key] = null;
          if (this.lastSim) this.render(this.lastSim);
        });
      };

      attach('demandChart', this.canvases.demandChart);
      attach('latencyChart', this.canvases.latencyChart);
      attach('fairShareChart', this.canvases.fairShareChart);
    }

    render(sim) {
      this.lastSim = sim;
      this.drawDemandTimeSeries(this.canvases.demandChart, sim);
      this.drawUtilizationLatencySeries(this.canvases.latencyChart, sim);
      this.drawPerDeviceAllocation(this.canvases.fairShareChart, sim);
      this.drawActivityBreakdown(this.canvases.activityChart, sim);
    }

    prepareCanvas(canvas, logicalW = 640, logicalH = 265) {
      if (!canvas) return null;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = logicalW * dpr;
      const h = logicalH * dpr;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, logicalW, logicalH);
      return { ctx, w: logicalW, h: logicalH };
    }

    drawDemandTimeSeries(canvas, sim) {
      const prep = this.prepareCanvas(canvas, 640, 265);
      if (!prep) return;
      const { ctx, w, h } = prep;
      const history = sim.history;

      const pad = { top: 28, right: 20, bottom: 34, left: 54 };
      const plotW = w - pad.left - pad.right;
      const plotH = h - pad.top - pad.bottom;

      const maxSeries = Math.max(
        sim.config.bandwidth * 1.2,
        ...history.map((p) => p.totalDemand),
        10
      );
      const yMax = niceCeiling(maxSeries);

      drawGridY(ctx, pad, plotW, plotH, 4, yMax, 'M');

      if (history.length > 0) {
        const xMax = Math.max(30, history[history.length - 1].time, history.length - 1);
        drawGridXTime(ctx, pad, plotW, plotH, xMax);

        const getX = (t) => pad.left + (t / xMax) * plotW;
        const getY = (v) => pad.top + plotH - (v / yMax) * plotH;

        // Área sombreada de saturación cuando Demanda > Capacidad
        ctx.save();
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < history.length; i++) {
          const pt = history[i];
          const x = getX(pt.time);
          const yDem = getY(pt.totalDemand);
          if (!started) {
            ctx.moveTo(x, getY(Math.min(pt.totalDemand, pt.capacity)));
            started = true;
          }
          ctx.lineTo(x, Math.min(yDem, getY(pt.capacity)));
        }
        for (let i = history.length - 1; i >= 0; i--) {
          const pt = history[i];
          ctx.lineTo(getX(pt.time), getY(pt.capacity));
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(220, 38, 38, 0.12)';
        ctx.fill();
        ctx.restore();

        // Área bajo Consumo Real
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(getX(history[0].time), pad.top + plotH);
        for (const pt of history) {
          ctx.lineTo(getX(pt.time), getY(pt.realConsumption));
        }
        ctx.lineTo(getX(history[history.length - 1].time), pad.top + plotH);
        ctx.closePath();
        ctx.fillStyle = 'rgba(5, 150, 105, 0.1)';
        ctx.fill();
        ctx.restore();

        // Línea de Capacidad B
        ctx.save();
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        const capY = getY(sim.config.bandwidth);
        ctx.beginPath();
        ctx.moveTo(pad.left, capY);
        ctx.lineTo(pad.left + plotW, capY);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#b45309';
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`B = ${sim.config.bandwidth} Mbps`, pad.left + plotW - 4, capY - 5);

        drawLine(ctx, history, getX, (p) => getY(p.realConsumption), '#059669', 2.2);
        drawLine(ctx, history, getX, (p) => getY(p.totalDemand), '#0284c7', 2.2);

        const hover = this.hoverStates.demandChart;
        if (hover && history.length > 0) {
          const targetT = ((hover.normX * w - pad.left) / plotW) * xMax;
          const nearest = findNearestByTime(history, targetT);
          if (nearest) {
            const hx = getX(nearest.time);
            drawCrosshair(ctx, hx, pad, plotH);
            drawChartTooltip(ctx, hx, pad.top + 6, w, [
              `t = ${nearest.time}s (${nearest.activeDevices} disp.)`,
              `Demanda: ${nearest.totalDemand.toFixed(1)} Mbps`,
              `Consumo: ${nearest.realConsumption.toFixed(1)} Mbps`,
              `Disponible: ${nearest.available.toFixed(1)} Mbps`,
            ]);
          }
        }
      }

      drawLegendRow(ctx, pad.left, 13, [
        { label: 'Demanda Total', color: '#0284c7' },
        { label: 'Consumo Real', color: '#059669' },
        { label: 'Capacidad B', color: '#d97706' },
        { label: 'Saturación', color: '#dc2626' },
      ]);

      ctx.restore();
    }

    drawUtilizationLatencySeries(canvas, sim) {
      const prep = this.prepareCanvas(canvas, 640, 265);
      if (!prep) return;
      const { ctx, w, h } = prep;
      const history = sim.history;

      const pad = { top: 28, right: 52, bottom: 34, left: 48 };
      const plotW = w - pad.left - pad.right;
      const plotH = h - pad.top - pad.bottom;

      const maxUtil = Math.max(120, ...history.map((p) => p.utilization));
      const yLeftMax = niceCeiling(maxUtil);
      const maxLat = Math.max(100, ...history.map((p) => p.responseTimeMs));
      const yRightMax = niceCeiling(maxLat);

      drawGridY(ctx, pad, plotW, plotH, 4, yLeftMax, '%');
      drawRightAxisY(ctx, pad, plotW, plotH, 4, yRightMax, 'ms');

      if (history.length > 0) {
        const xMax = Math.max(30, history[history.length - 1].time, history.length - 1);
        drawGridXTime(ctx, pad, plotW, plotH, xMax);

        const getX = (t) => pad.left + (t / xMax) * plotW;
        const getYLeft = (v) => pad.top + plotH - (v / yLeftMax) * plotH;
        const getYRight = (v) => pad.top + plotH - (v / yRightMax) * plotH;

        const y100 = getYLeft(100);
        if (y100 >= pad.top && y100 <= pad.top + plotH) {
          ctx.save();
          ctx.strokeStyle = 'rgba(220, 38, 38, 0.5)';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(pad.left, y100);
          ctx.lineTo(pad.left + plotW, y100);
          ctx.stroke();
          ctx.fillStyle = '#dc2626';
          ctx.font = '600 9.5px ui-monospace, monospace';
          ctx.textAlign = 'left';
          ctx.fillText('100% umbral', pad.left + 6, y100 - 4);
          ctx.restore();
        }

        drawLine(ctx, history, getX, (p) => getYLeft(p.simulatedLoss), '#dc2626', 1.8);
        drawLine(ctx, history, getX, (p) => getYLeft(p.utilization), '#7c3aed', 2.2);
        drawLine(ctx, history, getX, (p) => getYRight(p.responseTimeMs), '#d97706', 1.9);

        const hover = this.hoverStates.latencyChart;
        if (hover && history.length > 0) {
          const targetT = ((hover.normX * w - pad.left) / plotW) * xMax;
          const nearest = findNearestByTime(history, targetT);
          if (nearest) {
            const hx = getX(nearest.time);
            drawCrosshair(ctx, hx, pad, plotH);
            drawChartTooltip(ctx, hx, pad.top + 6, w, [
              `t = ${nearest.time}s`,
              `Utilización U: ${nearest.utilization}%`,
              `Pérdida sim.: ${nearest.simulatedLoss}%`,
              `Respuesta: ${nearest.responseTimeMs} ms`,
            ]);
          }
        }
      }

      drawLegendRow(ctx, pad.left, 13, [
        { label: 'Utilización U (%)', color: '#7c3aed' },
        { label: 'Pérdida (%)', color: '#dc2626' },
        { label: 'Respuesta (ms)', color: '#d97706' },
      ]);

      ctx.restore();
    }

    drawPerDeviceAllocation(canvas, sim) {
      const prep = this.prepareCanvas(canvas, 640, 265);
      if (!prep) return;
      const { ctx, w, h } = prep;

      const pad = { top: 28, right: 18, bottom: 34, left: 48 };
      const plotW = w - pad.left - pad.right;
      const plotH = h - pad.top - pad.bottom;

      const sorted = [...sim.devices].sort((a, b) => b.demand - a.demand);
      const slice = sorted.slice(0, 40);

      const maxD = Math.max(10, ...slice.map((d) => d.demand));
      const yMax = niceCeiling(maxD);

      drawGridY(ctx, pad, plotW, plotH, 4, yMax, 'M');

      if (slice.length > 0) {
        const barStep = plotW / slice.length;
        const barW = Math.max(3, barStep * 0.68);
        const getY = (v) => pad.top + plotH - (v / yMax) * plotH;

        const avgCap = sim.config.bandwidth / Math.max(1, sim.devices.length);
        if (avgCap <= yMax) {
          const yCap = getY(avgCap);
          ctx.save();
          ctx.strokeStyle = '#0284c7';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(pad.left, yCap);
          ctx.lineTo(pad.left + plotW, yCap);
          ctx.stroke();
          ctx.fillStyle = '#0369a1';
          ctx.font = '600 9.5px ui-monospace, monospace';
          ctx.textAlign = 'right';
          ctx.fillText(`B/N = ${avgCap.toFixed(2)} Mbps`, pad.left + plotW - 4, yCap - 4);
          ctx.restore();
        }

        slice.forEach((dev, i) => {
          const act = ACTIVITIES[dev.activity];
          const bx = pad.left + i * barStep + (barStep - barW) / 2;
          const yReq = getY(dev.demand);
          const yAsg = getY(dev.assigned);
          const base = pad.top + plotH;

          // Demanda solicitada (contorno suave)
          ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1;
          ctx.fillRect(bx, yReq, barW, base - yReq);
          ctx.strokeRect(bx, yReq, barW, base - yReq);

          // Asignado (color actividad)
          ctx.fillStyle = act.color;
          ctx.fillRect(bx, yAsg, barW, base - yAsg);

          if (slice.length <= 20 || i % Math.ceil(slice.length / 10) === 0) {
            ctx.fillStyle = '#64748b';
            ctx.font = '600 9px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`#${dev.id}`, bx + barW / 2, base + 13);
          }
        });

        const hover = this.hoverStates.fairShareChart;
        if (hover) {
          const idx = Math.floor(((hover.normX * w - pad.left) / plotW) * slice.length);
          if (idx >= 0 && idx < slice.length) {
            const dev = slice[idx];
            const hx = pad.left + idx * barStep + barStep / 2;
            drawCrosshair(ctx, hx, pad, plotH);
            drawChartTooltip(ctx, hx, pad.top + 6, w, [
              `${dev.code} · ${ACTIVITIES[dev.activity].shortName}`,
              `Solicitado: ${dev.demand.toFixed(2)} Mbps`,
              `Asignado: ${dev.assigned.toFixed(2)} Mbps`,
              `Estado: ${dev.status}`,
            ]);
          }
        }
      }

      ctx.fillStyle = '#64748b';
      ctx.font = '500 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      const note =
        sim.devices.length > 40
          ? `Top 40 dispositivos por demanda (de ${sim.devices.length} activos)`
          : `${sim.devices.length} dispositivos activos ordenados por demanda`;
      ctx.fillText(note, pad.left + plotW / 2, h - 6);

      drawLegendRow(ctx, pad.left, 13, [
        { label: 'Solicitado (Dᵢ)', color: '#94a3b8' },
        { label: 'Asignado real', color: '#059669' },
        { label: 'Cuota B / N', color: '#0284c7' },
      ]);

      ctx.restore();
    }

    drawActivityBreakdown(canvas, sim) {
      const prep = this.prepareCanvas(canvas, 640, 265);
      if (!prep) return;
      const { ctx, w, h } = prep;
      const byAct = sim.latest.byActivity;

      const pad = { top: 30, right: 24, bottom: 30, left: 118 };
      const plotW = w - pad.left - pad.right;
      const plotH = h - pad.top - pad.bottom;

      const maxActMbps = Math.max(10, ...ACTIVITY_KEYS.map((k) => byAct[k].demand));
      const xMax = niceCeiling(maxActMbps);

      ctx.font = '600 9.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i <= 4; i++) {
        const val = (xMax / 4) * i;
        const x = pad.left + (val / xMax) * plotW;
        ctx.strokeStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(x, pad.top);
        ctx.lineTo(x, pad.top + plotH);
        ctx.stroke();
        ctx.fillStyle = '#64748b';
        ctx.fillText(`${val.toFixed(0)}M`, x, pad.top + plotH + 15);
      }

      const rowH = plotH / ACTIVITY_KEYS.length;
      ACTIVITY_KEYS.forEach((key, idx) => {
        const act = ACTIVITIES[key];
        const stats = byAct[key];
        const cy = pad.top + idx * rowH + rowH / 2;

        ctx.textAlign = 'right';
        ctx.fillStyle = '#0f172a';
        ctx.font = '600 11.5px Inter, system-ui, sans-serif';
        ctx.fillText(act.shortName, pad.left - 12, cy - 2);

        ctx.fillStyle = '#64748b';
        ctx.font = '600 10px ui-monospace, monospace';
        const sharePct =
          sim.latest.activeDevices > 0
            ? Math.round((stats.count / sim.latest.activeDevices) * 100)
            : 0;
        ctx.fillText(`${stats.count} (${sharePct}%)`, pad.left - 12, cy + 12);

        const wDem = (stats.demand / xMax) * plotW;
        const wAsg = (stats.assigned / xMax) * plotW;

        ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.strokeStyle = act.color;
        ctx.lineWidth = 1.2;
        ctx.fillRect(pad.left, cy - 13, wDem, 11);
        ctx.strokeRect(pad.left, cy - 13, wDem, 11);

        ctx.fillStyle = act.color;
        ctx.fillRect(pad.left, cy + 1, wAsg, 12);

        const textX = pad.left + Math.max(wDem, wAsg) + 8;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#334155';
        ctx.font = '600 10px ui-monospace, monospace';
        if (textX < w - 85) {
          ctx.fillText(
            `${stats.assigned.toFixed(1)} / ${stats.demand.toFixed(1)} M`,
            textX,
            cy + 4
          );
        }
      });

      drawLegendRow(ctx, pad.left, 14, [
        { label: 'Contorno: Demanda (Mbps)', color: '#94a3b8' },
        { label: 'Sólido: Asignado (Mbps)', color: '#0284c7' },
      ]);

      ctx.restore();
    }
  }

  function niceCeiling(v) {
    if (v <= 10) return 10;
    const pow = Math.pow(10, Math.floor(Math.log10(v)));
    const norm = v / pow;
    if (norm <= 1.2) return 1.2 * pow;
    if (norm <= 1.5) return 1.5 * pow;
    if (norm <= 2) return 2 * pow;
    if (norm <= 3) return 3 * pow;
    if (norm <= 5) return 5 * pow;
    if (norm <= 8) return 8 * pow;
    return 10 * pow;
  }

  function drawGridY(ctx, pad, plotW, plotH, steps, yMax, unit) {
    ctx.font = '600 9.5px ui-monospace, monospace';
    ctx.textAlign = 'right';
    for (let i = 0; i <= steps; i++) {
      const val = (yMax / steps) * i;
      const y = pad.top + plotH - (i / steps) * plotH;
      ctx.strokeStyle = i === 0 ? '#cbd5e1' : '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.fillText(`${Math.round(val)}${unit}`, pad.left - 8, y + 3);
    }
  }

  function drawRightAxisY(ctx, pad, plotW, plotH, steps, yMax, unit) {
    ctx.font = '600 9.5px ui-monospace, monospace';
    ctx.textAlign = 'left';
    for (let i = 0; i <= steps; i++) {
      const val = (yMax / steps) * i;
      const y = pad.top + plotH - (i / steps) * plotH;
      ctx.fillStyle = '#b45309';
      ctx.fillText(`${Math.round(val)}${unit}`, pad.left + plotW + 6, y + 3);
    }
  }

  function drawGridXTime(ctx, pad, plotW, plotH, xMax) {
    ctx.font = '600 9.5px ui-monospace, monospace';
    ctx.textAlign = 'center';
    const ticks = 6;
    for (let i = 0; i <= ticks; i++) {
      const t = Math.round((xMax / ticks) * i);
      const x = pad.left + (i / ticks) * plotW;
      ctx.strokeStyle = i === 0 ? '#cbd5e1' : '#f1f5f9';
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.fillText(`${t}s`, x, pad.top + plotH + 15);
    }
  }

  function drawLine(ctx, history, getX, getY, color, width) {
    if (history.length === 0) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    history.forEach((pt, idx) => {
      const x = getX(pt.time);
      const y = getY(pt);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    if (history.length === 1) {
      const pt = history[0];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(getX(pt.time), getY(pt), width + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLegendRow(ctx, startX, y, items) {
    let x = startX;
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    for (const item of items) {
      ctx.fillStyle = item.color;
      ctx.fillRect(x, y - 6, 9, 9);
      ctx.fillStyle = '#334155';
      ctx.fillText(item.label, x + 13, y + 2);
      x += ctx.measureText(item.label).width + 26;
    }
  }

  function findNearestByTime(history, t) {
    let best = history[0];
    let bestDist = Infinity;
    for (const pt of history) {
      const d = Math.abs(pt.time - t);
      if (d < bestDist) {
        bestDist = d;
        best = pt;
      }
    }
    return best;
  }

  function drawCrosshair(ctx, x, pad, plotH) {
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + plotH);
    ctx.stroke();
    ctx.restore();
  }

  function drawChartTooltip(ctx, x, y, canvasW, lines) {
    ctx.save();
    ctx.font = '600 10px ui-monospace, monospace';
    const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const boxW = maxW + 18;
    const boxH = lines.length * 15 + 10;
    const boxX = x + 12 + boxW > canvasW - 10 ? x - boxW - 12 : x + 12;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(boxX, y, boxW, boxH);

    ctx.textAlign = 'left';
    lines.forEach((line, i) => {
      ctx.fillStyle = i === 0 ? '#7dd3fc' : '#f8fafc';
      ctx.fillText(line, boxX + 9, y + 16 + i * 15);
    });
    ctx.restore();
  }

  UniNet.TechnicalChartsRenderer = TechnicalChartsRenderer;
})(window);
