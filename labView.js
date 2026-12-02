/**
 * UniNet Simulator - Plano Arquitectónico Minimalista del Salón / Laboratorio
 * Estética clara y limpia con jerarquía visual nítida.
 * Soporta de forma adaptativa 200 estaciones (estándar) y hasta 500 estaciones (escala campus).
 */
(function (global) {
  const UniNet = (global.UniNet = global.UniNet || {});
  const ACTIVITIES = UniNet.ACTIVITIES;

  const LOGICAL_W = 1040;
  const LOGICAL_H = 560;

  class LabRoomRenderer {
    constructor(canvas, onSelectDevice, onHoverDevice) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.onSelectDevice = onSelectDevice;
      this.onHoverDevice = onHoverDevice;

      this.selectedDeviceId = null;
      this.hoveredDeviceId = null;
      this.showLinks = true;
      this.showLabels = true;
      this.animPhase = 0;

      this.seats200 = this.buildSeatGrid(200);
      this.seats500 = this.buildSeatGrid(500);
      this.deviceHitboxes = [];
      this.lastMetrics = null;
      this.lastDevices = [];

      this.bindEvents();
      this.startAnimLoop();
    }

    buildSeatGrid(capacity) {
      const seats = [];
      const marginX = 36;
      const aisleX = 48;
      const halfW = (LOGICAL_W - marginX * 2 - aisleX) / 2;
      const startY = 114;
      const aisleY = 30;
      const availH = LOGICAL_H - startY - 26 - aisleY;

      const colsPerQuad = capacity <= 200 ? 10 : 13;
      const rowsPerQuad = capacity <= 200 ? 5 : 10; // 4*13*10 = 520 slots (>=500)
      const colPitch = halfW / colsPerQuad;
      const rowPitch = availH / (rowsPerQuad * 2);

      for (let q = 0; q < 4; q++) {
        const qCol = q % 2;
        const qRow = Math.floor(q / 2);
        const baseX = marginX + qCol * (halfW + aisleX);
        const baseY = startY + qRow * (rowsPerQuad * rowPitch + aisleY);

        for (let r = 0; r < rowsPerQuad; r++) {
          for (let c = 0; c < colsPerQuad; c++) {
            if (seats.length >= capacity) break;
            seats.push({
              index: seats.length,
              quadrant: q,
              row: r,
              col: c,
              x: baseX + c * colPitch + colPitch / 2,
              y: baseY + r * rowPitch + rowPitch / 2,
              w: colPitch,
              h: rowPitch,
              colsPerQuad,
              rowsPerQuad,
            });
          }
        }
      }
      return seats;
    }

    bindEvents() {
      const getLogicalCoords = (evt) => {
        const rect = this.canvas.getBoundingClientRect();
        return {
          x: ((evt.clientX - rect.left) / rect.width) * LOGICAL_W,
          y: ((evt.clientY - rect.top) / rect.height) * LOGICAL_H,
        };
      };

      this.canvas.addEventListener('mousemove', (evt) => {
        const { x, y } = getLogicalCoords(evt);
        const hit = this.findHit(x, y);
        const nextHover = hit ? hit.device.id : null;
        if (nextHover !== this.hoveredDeviceId) {
          this.hoveredDeviceId = nextHover;
        }
        this.canvas.style.cursor = hit ? 'pointer' : 'default';
        if (this.onHoverDevice) {
          this.onHoverDevice(hit ? hit.device : null, evt.clientX, evt.clientY);
        }
      });

      this.canvas.addEventListener('mouseleave', () => {
        this.hoveredDeviceId = null;
        this.canvas.style.cursor = 'default';
        if (this.onHoverDevice) this.onHoverDevice(null, 0, 0);
      });

      this.canvas.addEventListener('click', (evt) => {
        const { x, y } = getLogicalCoords(evt);
        const hit = this.findHit(x, y);
        this.selectedDeviceId = hit ? hit.device.id : null;
        if (this.onSelectDevice) {
          this.onSelectDevice(hit ? hit.device : null);
        }
      });
    }

    findHit(x, y) {
      for (let i = this.deviceHitboxes.length - 1; i >= 0; i--) {
        const hb = this.deviceHitboxes[i];
        if (Math.hypot(x - hb.x, y - hb.y) <= hb.r) {
          return hb;
        }
      }
      return null;
    }

    update(devices, metrics) {
      this.lastDevices = devices;
      this.lastMetrics = metrics;
    }

    startAnimLoop() {
      const tick = () => {
        this.animPhase = (this.animPhase + 0.022) % 1000;
        if (this.lastMetrics) {
          this.draw(this.lastDevices, this.lastMetrics);
        }
        this._raf = requestAnimationFrame(tick);
      };
      this._raf = requestAnimationFrame(tick);
    }

    resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = LOGICAL_W * dpr;
      const targetH = LOGICAL_H * dpr;
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
    }

    draw(devices, metrics) {
      this.resizeCanvas();
      const ctx = this.ctx;
      const dpr = this.canvas.width / LOGICAL_W;
      ctx.save();
      ctx.scale(dpr, dpr);

      const use500 = devices.length > 200 || devices.some((d) => d.seatIndex >= 200);
      const seats = use500 ? this.seats500 : this.seats200;

      this.drawMinimalFloor(ctx, metrics, use500);
      this.drawDesks(ctx, seats, use500);

      const routerPos = { x: LOGICAL_W / 2, y: 50 };
      const internetPos = { x: 205, y: 50 };
      this.drawTopInfrastructure(ctx, internetPos, routerPos, metrics);

      if (this.showLinks) {
        this.drawNetworkLinks(ctx, devices, seats, routerPos, metrics);
      }

      this.drawStationsAndDevices(ctx, devices, seats, use500);

      ctx.restore();
    }

    drawMinimalFloor(ctx, metrics, use500) {
      // Fondo limpio tipo plano arquitectónico
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Cuadrícula sutil de estudio
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 20; x < LOGICAL_W - 20; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 16);
        ctx.lineTo(x, LOGICAL_H - 16);
        ctx.stroke();
      }
      for (let y = 16; y < LOGICAL_H - 16; y += 40) {
        ctx.beginPath();
        ctx.moveTo(20, y);
        ctx.lineTo(LOGICAL_W - 20, y);
        ctx.stroke();
      }

      // Perímetro minimalista del salón
      const borderColor =
        metrics.congestionLevel === 'critical'
          ? 'rgba(220, 38, 38, 0.45)'
          : metrics.congestionLevel === 'warning'
          ? 'rgba(217, 119, 6, 0.35)'
          : '#cbd5e1';

      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 2;
      roundRect(ctx, 16, 14, LOGICAL_W - 32, LOGICAL_H - 28, 14);
      ctx.stroke();

      // Pasillos sutiles
      ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.fillRect(LOGICAL_W / 2 - 18, 102, 36, LOGICAL_H - 128);
      ctx.fillRect(32, 314, LOGICAL_W - 64, 22);

      // Etiquetas limpias de zonas
      ctx.font = '600 9.5px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'center';
      const capLabel = use500 ? 'MODO CAMPUS (500)' : 'SALÓN LABORATORIO';
      ctx.fillText(`ZONA A · ${capLabel}`, 265, 105);
      ctx.fillText('ZONA B', 775, 105);
      ctx.fillText('ZONA C', 265, 329);
      ctx.fillText('ZONA D', 775, 329);

      // Puerta de acceso minimalista abajo
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(LOGICAL_W / 2 - 34, LOGICAL_H - 16, 68, 6);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 9px Inter, system-ui, sans-serif';
      ctx.fillText('ACCESO', LOGICAL_W / 2, LOGICAL_H - 20);
    }

    drawDesks(ctx, seats, use500) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;

      const rowsPerQuad = use500 ? 10 : 5;
      const colsPerQuad = use500 ? 13 : 10;
      const deskH = use500 ? 15 : 26;

      for (let q = 0; q < 4; q++) {
        for (let r = 0; r < rowsPerQuad; r++) {
          const firstIdx = q * rowsPerQuad * colsPerQuad + r * colsPerQuad;
          if (firstIdx >= seats.length) break;
          const lastIdx = Math.min(seats.length - 1, firstIdx + colsPerQuad - 1);
          const sFirst = seats[firstIdx];
          const sLast = seats[lastIdx];
          if (!sFirst || !sLast || sLast.quadrant !== q || sLast.row !== r) continue;
          const x = sFirst.x - sFirst.w * 0.44;
          const w = sLast.x - sFirst.x + sFirst.w * 0.88;
          const y = sFirst.y - deskH / 2;
          roundRect(ctx, x, y, w, deskH, 5);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    drawTopInfrastructure(ctx, internetPos, routerPos, metrics) {
      const stateColor =
        metrics.congestionLevel === 'critical'
          ? '#dc2626'
          : metrics.congestionLevel === 'warning'
          ? '#d97706'
          : '#0284c7';

      // Línea troncal Internet -> Router
      ctx.strokeStyle = stateColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(internetPos.x + 86, internetPos.y);
      ctx.lineTo(routerPos.x - 52, routerPos.y);
      ctx.stroke();

      // Puntos discretos de flujo en el enlace troncal
      if (metrics.activeDevices > 0) {
        for (let i = 0; i < 4; i++) {
          const t = (this.animPhase * 1.4 + i / 4) % 1;
          const px = internetPos.x + 90 + t * (routerPos.x - internetPos.x - 146);
          ctx.fillStyle = stateColor;
          ctx.beginPath();
          ctx.arc(px, routerPos.y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Pastilla 1: Enlace a Internet
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      roundRect(ctx, internetPos.x - 110, internetPos.y - 20, 196, 40, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = stateColor;
      ctx.beginPath();
      ctx.arc(internetPos.x - 90, internetPos.y, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.fillText('Enlace Internet', internetPos.x - 75, internetPos.y - 3);
      ctx.fillStyle = '#64748b';
      ctx.font = '600 10.5px ui-monospace, monospace';
      ctx.fillText(`B = ${metrics.capacity} Mbps`, internetPos.x - 75, internetPos.y + 12);

      // Pastilla 2: Router / Nodo Central
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = stateColor;
      ctx.lineWidth = 2;
      roundRect(ctx, routerPos.x - 52, routerPos.y - 22, 104, 44, 11);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 10.5px Inter, system-ui, sans-serif';
      ctx.fillText('ROUTER / NODO', routerPos.x, routerPos.y - 4);
      ctx.fillStyle = stateColor;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText(`${Math.round(metrics.utilization)}% carga`, routerPos.x, routerPos.y + 12);

      // Pastilla 3: Resumen limpio a la derecha del Router
      const cardX = routerPos.x + 86;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      roundRect(ctx, cardX, routerPos.y - 20, 310, 40, 10);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = stateColor;
      ctx.font = '700 11.5px Inter, system-ui, sans-serif';
      const label =
        metrics.congestionLevel === 'critical'
          ? `Congestión · ${metrics.affectedUsers} afectados`
          : metrics.congestionLevel === 'warning'
          ? 'Degradación moderada'
          : 'Flujo normal';
      ctx.fillText(label, cardX + 14, routerPos.y + 4);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText(
        `${metrics.realConsumption.toFixed(1)} / ${metrics.capacity} Mbps`,
        cardX + 296,
        routerPos.y + 4
      );
    }

    drawNetworkLinks(ctx, devices, seats, routerPos, metrics) {
      const dense = devices.length > 120;
      for (const dev of devices) {
        const seat = seats[dev.seatIndex];
        if (!seat) continue;
        const act = ACTIVITIES[dev.activity];
        const isSelected = dev.id === this.selectedDeviceId || dev.id === this.hoveredDeviceId;
        const isThrottled = dev.assigned < dev.demand - 0.05;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(routerPos.x, routerPos.y + 22);
        const midY = (routerPos.y + 22 + seat.y) * 0.44;
        ctx.bezierCurveTo(routerPos.x, midY, seat.x, midY, seat.x, seat.y - 6);

        if (isSelected) {
          ctx.strokeStyle = act.color;
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.9;
        } else if (isThrottled) {
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 0.85;
          ctx.setLineDash([3, 3]);
          ctx.globalAlpha = dense ? 0.16 : 0.34;
        } else {
          ctx.strokeStyle = act.color;
          ctx.lineWidth = 0.75;
          ctx.globalAlpha = dense ? 0.11 : 0.24;
        }
        ctx.stroke();

        // Pulso minimalista en enlaces (solo subconjunto si hay muchos)
        if (isSelected || devices.length <= 70 || dev.id % 3 === 0) {
          const speed = isThrottled ? 0.35 : 0.85;
          const t = (this.animPhase * speed + dev.id * 0.17) % 1;
          const p = cubicBezierPoint(
            { x: routerPos.x, y: routerPos.y + 22 },
            { x: routerPos.x, y: midY },
            { x: seat.x, y: midY },
            { x: seat.x, y: seat.y - 6 },
            t
          );
          ctx.setLineDash([]);
          ctx.globalAlpha = isSelected ? 1 : 0.65;
          ctx.fillStyle = isThrottled ? '#dc2626' : act.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, isSelected ? 3 : 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    drawStationsAndDevices(ctx, devices, seats, use500) {
      this.deviceHitboxes = [];
      const bySeat = new Map();
      for (const d of devices) {
        bySeat.set(d.seatIndex, d);
      }

      const scale = use500 ? 0.68 : 1;

      for (const seat of seats) {
        const dev = bySeat.get(seat.index);
        if (!dev) {
          // Estación libre minimalista
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.arc(seat.x, seat.y, use500 ? 2.2 : 3.2, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        const act = ACTIVITIES[dev.activity];
        const isSelected = dev.id === this.selectedDeviceId;
        const isHovered = dev.id === this.hoveredDeviceId;
        const isThrottled = dev.assigned < dev.demand - 0.05;

        // Halo suave de actividad
        if (isSelected || isHovered || !use500) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(seat.x, seat.y, (isSelected ? 17 : 13) * scale, 0, Math.PI * 2);
          ctx.fillStyle = act.color;
          ctx.globalAlpha = isSelected || isHovered ? 0.25 : 0.12;
          ctx.fill();
          ctx.restore();
        }

        // Anillo rojo si está degradado/esperando
        if (isThrottled) {
          ctx.save();
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(seat.x, seat.y, 12.5 * scale, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (isSelected || isHovered) {
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(seat.x, seat.y, 15 * scale, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Ícono limpio coloreado según la actividad
        if (dev.deviceType === 'computadora') {
          const w = 17 * scale;
          const h = 12 * scale;
          ctx.fillStyle = act.color;
          roundRect(ctx, seat.x - w / 2, seat.y - h / 2 - 1, w, h, 2.5 * scale);
          ctx.fill();

          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.fillRect(seat.x - w * 0.34, seat.y - h * 0.32 - 1, w * 0.68, h * 0.56);

          // Pequeña base
          ctx.fillStyle = '#475569';
          ctx.fillRect(seat.x - 2.5 * scale, seat.y + h / 2 - 0.5, 5 * scale, 2 * scale);
        } else {
          const w = 10 * scale;
          const h = 15 * scale;
          ctx.fillStyle = act.color;
          roundRect(ctx, seat.x - w / 2, seat.y - h / 2, w, h, 2.5 * scale);
          ctx.fill();

          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.fillRect(seat.x - w * 0.32, seat.y - h * 0.32, w * 0.64, h * 0.62);
        }

        // Etiqueta compacta Mbps si hay espacio
        if (this.showLabels && (!use500 && (devices.length <= 75 || isSelected || isHovered))) {
          ctx.fillStyle = isThrottled ? '#dc2626' : '#334155';
          ctx.font = '600 8px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${dev.assigned.toFixed(1)}M`, seat.x, seat.y + 17);
        }

        this.deviceHitboxes.push({
          device: dev,
          x: seat.x,
          y: seat.y,
          r: 15 * scale,
        });
      }
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function cubicBezierPoint(p0, p1, p2, p3, t) {
    const mt = 1 - t;
    return {
      x:
        mt * mt * mt * p0.x +
        3 * mt * mt * t * p1.x +
        3 * mt * t * t * p2.x +
        t * t * t * p3.x,
      y:
        mt * mt * mt * p0.y +
        3 * mt * mt * t * p1.y +
        3 * mt * t * t * p2.y +
        t * t * t * p3.y,
    };
  }

  UniNet.LabRoomRenderer = LabRoomRenderer;
})(window);
