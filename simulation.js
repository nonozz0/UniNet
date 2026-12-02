/**
 * UniNet Simulator - Motor de Simulación (Segunda revisión - Modelo Conceptual)
 * Implementa simulación discreta con intervalo de 1 segundo simulado,
 * entidades virtuales (usuario + dispositivo), 4 perfiles de actividad con 3 niveles,
 * reparto equitativo (Fair Sharing) y variables de entrada/salida/estado.
 */

(function (global) {
const UniNet = (global.UniNet = global.UniNet || {});

const ACTIVITIES = {
  web: {
    id: 'web',
    name: 'Navegación web',
    shortName: 'Navegación',
    description: 'Consulta de páginas, plataformas escolares y búsquedas',
    color: '#0284c7',
    bgSoft: 'rgba(2, 132, 199, 0.12)',
    levels: { baja: 0.5, promedio: 1.0, alta: 2.0 },
    minMbps: 0.5,
    maxMbps: 2.0,
    defaultProb: 40,
    durationRange: [25, 90],
  },
  streaming: {
    id: 'streaming',
    name: 'Streaming y video',
    shortName: 'Streaming',
    description: 'Reproducción de videos educativos y multimedia',
    color: '#7c3aed',
    bgSoft: 'rgba(124, 58, 237, 0.12)',
    levels: { baja: 2.0, promedio: 5.0, alta: 8.0 },
    minMbps: 2.0,
    maxMbps: 8.0,
    defaultProb: 25,
    durationRange: [40, 140],
    resolutions: [
      { label: '360p (YouTube)', mbps: 0.7 },
      { label: '480p (YouTube)', mbps: 1.1 },
      { label: '720p HD (YouTube/Netflix)', mbps: 2.5 },
      { label: '1080p Full HD', mbps: 5.0 },
      { label: '4K UHD (Streaming)', mbps: 8.0 },
    ],
  },
  videoconf: {
    id: 'videoconf',
    name: 'Videoconferencia',
    shortName: 'Videoconf.',
    description: 'Clases virtuales, llamadas y reuniones en línea',
    color: '#059669',
    bgSoft: 'rgba(5, 150, 105, 0.12)',
    levels: { baja: 1.0, promedio: 2.5, alta: 4.0 },
    minMbps: 1.0,
    maxMbps: 4.0,
    defaultProb: 20,
    durationRange: [45, 160],
  },
  download: {
    id: 'download',
    name: 'Descarga de archivos',
    shortName: 'Descargas',
    description: 'Descarga de documentos, software, paquetes y archivos',
    color: '#d97706',
    bgSoft: 'rgba(217, 119, 6, 0.12)',
    levels: { baja: 5.0, promedio: 10.0, alta: 20.0 },
    minMbps: 5.0,
    maxMbps: 20.0,
    defaultProb: 15,
    durationRange: [15, 65],
  },
};

const ACTIVITY_KEYS = ['web', 'streaming', 'videoconf', 'download'];

const PROBABILITY_PRESETS = {
  inicial: {
    label: 'Inicial / Mixto (40/25/20/15)',
    probs: { web: 40, streaming: 25, videoconf: 20, download: 15 },
    desc: 'Distribución hipotética base propuesta en el documento',
  },
  academico: {
    label: 'Escenario Académico',
    probs: { web: 45, streaming: 10, videoconf: 35, download: 10 },
    desc: 'Mayor navegación, plataformas educativas y videoconferencias',
  },
  descanso: {
    label: 'Escenario de Descanso',
    probs: { web: 25, streaming: 50, videoconf: 5, download: 20 },
    desc: 'Mayor consumo de contenido multimedia y descargas',
  },
  saturacion: {
    label: 'Escenario de Saturación',
    probs: { web: 10, streaming: 35, videoconf: 20, download: 35 },
    desc: 'Numerosos usuarios realizando actividades de alto consumo',
  },
};

const TEST_SCENARIOS = [
  {
    id: 'bajo',
    name: 'Bajo',
    users: 10,
    bandwidth: 100,
    objective: 'Observar una red con poca demanda',
    dynamic: true,
    lambda: 0.25,
    probs: { web: 40, streaming: 25, videoconf: 20, download: 15 },
  },
  {
    id: 'moderado',
    name: 'Moderado',
    users: 30,
    bandwidth: 100,
    objective: 'Analizar el comportamiento cotidiano',
    dynamic: true,
    lambda: 0.45,
    probs: { web: 40, streaming: 25, videoconf: 20, download: 15 },
  },
  {
    id: 'alto',
    name: 'Alto',
    users: 60,
    bandwidth: 100,
    objective: 'Observar el incremento de consumo',
    dynamic: true,
    lambda: 0.7,
    probs: { web: 40, streaming: 25, videoconf: 20, download: 15 },
  },
  {
    id: 'saturacion',
    name: 'Saturación',
    users: 100,
    bandwidth: 100,
    objective: 'Analizar una demanda considerable',
    dynamic: true,
    lambda: 0.9,
    probs: { web: 40, streaming: 25, videoconf: 20, download: 15 },
  },
  {
    id: 'critico',
    name: 'Crítico',
    category: 'Base (Pág. 7)',
    users: 150,
    bandwidth: 50,
    objective: 'Observar una condición de sobrecarga',
    dynamic: true,
    lambda: 1.2,
    policy: 'fair',
    probs: { web: 40, streaming: 25, videoconf: 20, download: 15 },
  },
];

/**
 * Escenarios experimentales adicionales propuestos para la fase 6
 * (diseño de escenarios y toma de decisiones).
 */
const PROPOSED_SCENARIOS = [
  {
    id: 'academico_pico',
    name: 'Académico Pico',
    category: 'Propuesto',
    users: 80,
    bandwidth: 100,
    objective: 'Horario de clases en línea (alta videoconferencia y navegación)',
    dynamic: true,
    lambda: 0.75,
    policy: 'fair',
    probs: { web: 45, streaming: 10, videoconf: 35, download: 10 },
  },
  {
    id: 'descanso_multimedia',
    name: 'Descanso Multimedia',
    category: 'Propuesto',
    users: 80,
    bandwidth: 100,
    objective: 'Horario libre con alto streaming y descargas',
    dynamic: true,
    lambda: 0.8,
    policy: 'fair',
    probs: { web: 25, streaming: 50, videoconf: 5, download: 20 },
  },
  {
    id: 'expansion_200m',
    name: 'Mitigación 200M',
    category: 'Propuesto',
    users: 100,
    bandwidth: 200,
    objective: 'Evaluar ampliación del enlace a 200 Mbps con 100 usuarios',
    dynamic: true,
    lambda: 0.9,
    policy: 'fair',
    probs: { web: 40, streaming: 25, videoconf: 20, download: 15 },
  },
  {
    id: 'saturacion_prio_vc',
    name: 'Saturación + Prio. VC',
    category: 'Propuesto',
    users: 100,
    bandwidth: 100,
    objective: 'Priorizar videoconferencias bajo demanda alta',
    dynamic: true,
    lambda: 0.9,
    policy: 'priority_videoconf',
    probs: { web: 40, streaming: 25, videoconf: 20, download: 15 },
  },
  {
    id: 'campus_500m',
    name: 'Campus 300 / 500M',
    category: 'Propuesto',
    users: 300,
    bandwidth: 500,
    objective: 'Validar escala masiva en Modo Campus',
    dynamic: true,
    lambda: 2.0,
    policy: 'fair',
    probs: { web: 40, streaming: 25, videoconf: 20, download: 15 },
  },
];

/**
 * Supuestos explícitos del modelo conceptual (Sección 7 - Registro técnico).
 */
const MODEL_ASSUMPTIONS = [
  'Relación 1 a 1 entre usuario virtual y dispositivo conectado (Computadora 70% / Celular 30%).',
  'Simulación discreta con paso temporal fijo Δt = 1 segundo simulado.',
  'Abstracción sin modelado de paquetes individuales ni protocolos de red (TCP/UDP, enrutamiento, DNS o colisiones Wi-Fi).',
  'Consumo individual estocástico en 3 niveles (Baja, Promedio, Alta) con variación ±12% acotada al rango de la actividad.',
  'Asignación por defecto mediante Fair Sharing (Water-filling) para distribuir capacidad de forma uniforme sin desperdiciar excedentes.',
  'Tiempo de respuesta y pérdida simulada modelados como funciones continuas de la razón D_total / B a partir de umbrales de carga.',
];

const USER_ROLES = ['Estudiante', 'Estudiante', 'Estudiante', 'Docente', 'Investigador'];

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function randInt(min, max) {
  return Math.floor(randRange(min, max + 1));
}

function pickWeightedActivity(probs) {
  const total = ACTIVITY_KEYS.reduce((acc, k) => acc + Math.max(0, probs[k] || 0), 0);
  if (total <= 0) return 'web';
  let r = Math.random() * total;
  for (const key of ACTIVITY_KEYS) {
    r -= Math.max(0, probs[key] || 0);
    if (r <= 0) return key;
  }
  return 'web';
}

function pickDemandForActivity(activityId, demandScale = 1, forceExactLevel = null) {
  const act = ACTIVITIES[activityId];
  const roll = Math.random();
  let levelKey = forceExactLevel;
  if (!levelKey) {
    levelKey = roll < 0.3 ? 'baja' : roll < 0.75 ? 'promedio' : 'alta';
  }
  const base = act.levels[levelKey];
  // Pequeña variación aleatoria dentro del rango de la actividad para evitar comportamiento idéntico
  const jitter = randRange(-0.12, 0.12) * base;
  const rawClamped = Math.max(act.minMbps, Math.min(act.maxMbps, base + jitter));
  const clamped = +(rawClamped * demandScale).toFixed(2);
  const levelLabel = levelKey === 'baja' ? 'Baja' : levelKey === 'promedio' ? 'Promedio' : 'Alta';

  let detail = levelLabel;
  if (activityId === 'streaming') {
    if (clamped <= 1.2) detail = `${levelLabel} · 480p`;
    else if (clamped <= 3.2) detail = `${levelLabel} · 720p HD`;
    else if (clamped <= 6.2) detail = `${levelLabel} · 1080p FHD`;
    else detail = `${levelLabel} · 4K`;
  }

  return { demand: clamped, levelLabel, detail };
}

/**
 * Reparto equitativo (Max-Min Fair Sharing):
 * Si D_total <= B, cada dispositivo recibe su demanda solicitada.
 * Si D_total > B, se distribuye la capacidad de manera uniforme entre los dispositivos activos,
 * sin asignar más de lo que solicita cada uno y redistribuyendo el excedente.
 */
function allocateBandwidth(devices, totalCapacity, policy = 'fair') {
  const n = devices.length;
  if (n === 0) return;

  const totalDemand = devices.reduce((sum, d) => sum + d.demand, 0);
  if (totalDemand <= totalCapacity + 1e-9) {
    for (const d of devices) {
      d.assigned = d.demand;
      d.status = 'transmitiendo';
    }
    return;
  }

  if (policy === 'priority_videoconf') {
    // Política opcional comparativa: priorizar videoconferencias antes de repartir el resto
    let remaining = totalCapacity;
    const priorityDevs = devices.filter((d) => d.activity === 'videoconf');
    const otherDevs = devices.filter((d) => d.activity !== 'videoconf');

    const prioDemand = priorityDevs.reduce((s, d) => s + d.demand, 0);
    if (prioDemand <= remaining) {
      for (const d of priorityDevs) {
        d.assigned = d.demand;
        d.status = 'transmitiendo';
      }
      remaining -= prioDemand;
    } else {
      fairWaterFill(priorityDevs, remaining);
      remaining = 0;
    }

    fairWaterFill(otherDevs, remaining);
    return;
  }

  // Política por defecto: Reparto equitativo (Fair Sharing)
  fairWaterFill(devices, totalCapacity);
}

function fairWaterFill(group, capacity) {
  if (group.length === 0) return;
  if (capacity <= 0) {
    for (const d of group) {
      d.assigned = 0;
      d.status = 'esperando';
    }
    return;
  }

  const sorted = [...group].sort((a, b) => a.demand - b.demand);
  let remainingCap = capacity;
  let remainingCount = sorted.length;

  for (let i = 0; i < sorted.length; i++) {
    const dev = sorted[i];
    const fairShare = remainingCap / remainingCount;
    if (dev.demand <= fairShare) {
      dev.assigned = +dev.demand.toFixed(3);
      dev.status = 'transmitiendo';
      remainingCap -= dev.assigned;
    } else {
      dev.assigned = +fairShare.toFixed(3);
      dev.status = dev.assigned < dev.demand - 0.01 ? 'esperando' : 'transmitiendo';
      remainingCap -= dev.assigned;
    }
    remainingCount--;
  }
}

class UniNetSimulation {
  constructor(initialConfig = {}) {
    this.maxUsers = 500; // Rango ampliado para experimentación (hasta 500 dispositivos)
    this.config = {
      bandwidth: initialConfig.bandwidth ?? 100, // B (Mbps): 1 - 1000
      initialUsers: initialConfig.initialUsers ?? 20, // N inicial: 1 - 500
      duration: initialConfig.duration ?? 300, // T (segundos simulados): 10 - 3600
      lambda: initialConfig.lambda ?? 0.35, // Frecuencia de llegada (usuarios/s): 0 - 10
      demandScale: initialConfig.demandScale ?? 1.0, // Factor experimental de demanda: 0.5x - 3.0x
      dynamicTraffic: initialConfig.dynamicTraffic ?? true,
      policy: initialConfig.policy ?? 'fair', // 'fair' | 'priority_videoconf'
      probs: { ...(initialConfig.probs ?? PROBABILITY_PRESETS.inicial.probs) },
    };

    this.nextId = 1;
    this.reset();
  }

  reset(customFixedDevices = null) {
    this.time = 0;
    this.isRunning = false;
    this.isFinished = false;
    this.devices = [];
    this.occupiedSeats = new Set();
    this.history = [];
    this.events = [];
    this.nextId = 1;
    this.arrivalAccumulator = 0;

    if (customFixedDevices) {
      customFixedDevices.forEach((spec, idx) => {
        const seat = this.allocateSeat(idx);
        this.devices.push({
          id: this.nextId++,
          code: `DEV-${String(idx + 1).padStart(3, '0')}`,
          role: spec.role ?? 'Estudiante',
          deviceType: spec.deviceType ?? (idx % 3 === 0 ? 'celular' : 'computadora'),
          activity: spec.activity ?? 'streaming',
          levelLabel: spec.levelLabel ?? 'Alta',
          detail: spec.detail ?? 'Fijo',
          demand: spec.demand,
          assigned: 0,
          status: 'conectado',
          remainingDuration: 9999,
          connectedAt: 0,
          seatIndex: seat,
        });
      });
    } else {
      const count = Math.min(this.maxUsers, Math.max(0, this.config.initialUsers));
      for (let i = 0; i < count; i++) {
        this.spawnDevice(0);
      }
    }

    this.evaluateAndRecord(`Simulación iniciada con ${this.devices.length} dispositivos (${this.config.bandwidth} Mbps)`);
  }

  allocateSeat(preferred = null) {
    if (preferred !== null && !this.occupiedSeats.has(preferred) && preferred < this.maxUsers) {
      this.occupiedSeats.add(preferred);
      return preferred;
    }
    const primaryLimit = 200;
    const freePrimary = [];
    for (let i = 0; i < primaryLimit; i++) {
      if (!this.occupiedSeats.has(i)) freePrimary.push(i);
    }
    if (freePrimary.length > 0) {
      const chosen = freePrimary[Math.floor(Math.random() * freePrimary.length)];
      this.occupiedSeats.add(chosen);
      return chosen;
    }
    const freeExt = [];
    for (let i = primaryLimit; i < this.maxUsers; i++) {
      if (!this.occupiedSeats.has(i)) freeExt.push(i);
    }
    if (freeExt.length === 0) return 0;
    const chosen = freeExt[Math.floor(Math.random() * freeExt.length)];
    this.occupiedSeats.add(chosen);
    return chosen;
  }

  spawnDevice(currentTime, activityOverride = null) {
    if (this.devices.length >= this.maxUsers) return null;
    const activity = activityOverride ?? pickWeightedActivity(this.config.probs);
    const actDef = ACTIVITIES[activity];
    const { demand, levelLabel, detail } = pickDemandForActivity(activity, this.config.demandScale);
    const duration = randInt(actDef.durationRange[0], actDef.durationRange[1]);
    const id = this.nextId++;
    const seatIndex = this.allocateSeat();
    // 70% computadoras (laboratorio), 30% celulares
    const deviceType = Math.random() < 0.7 ? 'computadora' : 'celular';
    const role = USER_ROLES[Math.floor(Math.random() * USER_ROLES.length)];

    const dev = {
      id,
      code: `DEV-${String(id).padStart(3, '0')}`,
      role,
      deviceType,
      activity,
      levelLabel,
      detail,
      demand,
      assigned: 0,
      status: 'conectado',
      remainingDuration: duration,
      connectedAt: currentTime,
      seatIndex,
    };

    this.devices.push(dev);
    return dev;
  }

  removeDevice(id) {
    const idx = this.devices.findIndex((d) => d.id === id);
    if (idx === -1) return false;
    const [removed] = this.devices.splice(idx, 1);
    this.occupiedSeats.delete(removed.seatIndex);
    this.logEvent(`Desconexión manual de ${removed.code} (${ACTIVITIES[removed.activity].shortName})`);
    this.recomputeCurrentSnapshot();
    return true;
  }

  setDeviceActivity(id, newActivity) {
    const dev = this.devices.find((d) => d.id === id);
    if (!dev || !ACTIVITIES[newActivity]) return false;
    const { demand, levelLabel, detail } = pickDemandForActivity(newActivity, this.config.demandScale);
    const actDef = ACTIVITIES[newActivity];
    dev.activity = newActivity;
    dev.demand = demand;
    dev.levelLabel = levelLabel;
    dev.detail = detail;
    dev.remainingDuration = randInt(actDef.durationRange[0], actDef.durationRange[1]);
    this.logEvent(`${dev.code} cambió a ${actDef.shortName} (${demand.toFixed(1)} Mbps)`);
    this.recomputeCurrentSnapshot();
    return true;
  }

  setTargetDeviceCount(newCount) {
    const clamped = Math.max(0, Math.min(this.maxUsers, newCount));
    this.config.initialUsers = clamped;
    while (this.devices.length < clamped) {
      this.spawnDevice(this.time);
    }
    while (this.devices.length > clamped) {
      const removed = this.devices.pop();
      this.occupiedSeats.delete(removed.seatIndex);
    }
    this.recomputeCurrentSnapshot();
  }

  setDemandScale(newScale) {
    const prev = this.config.demandScale || 1;
    this.config.demandScale = newScale;
    const ratio = newScale / prev;
    for (const d of this.devices) {
      d.demand = +(d.demand * ratio).toFixed(2);
    }
    this.recomputeCurrentSnapshot();
  }

  logEvent(message, type = 'info') {
    this.events.unshift({ time: this.time, message, type });
    if (this.events.length > 60) this.events.pop();
  }

  step() {
    if (this.time >= this.config.duration) {
      this.isRunning = false;
      this.isFinished = true;
      return false;
    }

    this.time += 1;
    let joined = 0;
    let left = 0;
    let switched = 0;

    if (this.config.dynamicTraffic) {
      // 1. Duración de actividad y desconexiones / cambios de actividad
      for (let i = this.devices.length - 1; i >= 0; i--) {
        const d = this.devices[i];
        d.remainingDuration -= 1;
        if (d.remainingDuration <= 0) {
          // 55% abandona la red, 45% inicia nueva actividad en el laboratorio
          if (Math.random() < 0.55) {
            this.occupiedSeats.delete(d.seatIndex);
            this.devices.splice(i, 1);
            left++;
          } else {
            const newAct = pickWeightedActivity(this.config.probs);
            const { demand, levelLabel, detail } = pickDemandForActivity(newAct, this.config.demandScale);
            d.activity = newAct;
            d.demand = demand;
            d.levelLabel = levelLabel;
            d.detail = detail;
            d.remainingDuration = randInt(
              ACTIVITIES[newAct].durationRange[0],
              ACTIVITIES[newAct].durationRange[1]
            );
            switched++;
          }
        }
      }

      // 2. Llegada de nuevos usuarios según λ (frecuencia de llegada) + tendencia suave hacia N objetivo
      const baseRate = Math.max(0, this.config.lambda);
      const targetDiff = this.config.initialUsers - this.devices.length;
      const adaptiveBias = Math.max(-0.25, Math.min(0.6, targetDiff * 0.04));
      const effectiveLambda = Math.max(0, baseRate + adaptiveBias);

      this.arrivalAccumulator += effectiveLambda;
      // Añadir componente estocástica tipo Poisson aproximado
      if (Math.random() < effectiveLambda * 0.35 && this.arrivalAccumulator < 1) {
        this.arrivalAccumulator += 1;
      }

      while (this.arrivalAccumulator >= 1 && this.devices.length < this.maxUsers) {
        this.arrivalAccumulator -= 1;
        this.spawnDevice(this.time);
        joined++;
      }
      if (this.devices.length >= this.maxUsers) {
        this.arrivalAccumulator = 0;
      }
    }

    let note = null;
    if (joined > 0 || left > 0) {
      const parts = [];
      if (joined > 0) parts.push(`+${joined} conectado(s)`);
      if (left > 0) parts.push(`-${left} desconectado(s)`);
      if (switched > 0) parts.push(`${switched} cambio(s) de actividad`);
      note = parts.join(', ');
    }

    this.evaluateAndRecord(note);

    if (this.time >= this.config.duration) {
      this.isRunning = false;
      this.isFinished = true;
      this.logEvent(`Simulación finalizada (T = ${this.config.duration}s)`, 'system');
    }

    return true;
  }

  computeMetrics() {
    const B = Math.max(1, this.config.bandwidth);
    allocateBandwidth(this.devices, B, this.config.policy);

    const totalDemand = +this.devices.reduce((s, d) => s + d.demand, 0).toFixed(2);
    const realConsumption = +this.devices.reduce((s, d) => s + d.assigned, 0).toFixed(2);
    const available = +Math.max(0, B - realConsumption).toFixed(2);
    const utilization = +((totalDemand / B) * 100).toFixed(1);
    const realUtilization = +Math.min(100, (realConsumption / B) * 100).toFixed(1);

    const affectedUsers = this.devices.filter((d) => d.assigned < d.demand - 0.05).length;
    const saturationExcess = +Math.max(0, utilization - 100).toFixed(1);

    // Estado del sistema (Pág. 4)
    let congestionState = 'Normal';
    let congestionLevel = 'normal';
    if (totalDemand > B + 0.01) {
      congestionState = 'Congestión';
      congestionLevel = 'critical';
    } else if (utilization >= 80) {
      congestionState = 'Degradación';
      congestionLevel = 'warning';
    }

    // Tiempo de respuesta simulado (ms) y pérdida simulada (%) (Pág. 3)
    const ratio = totalDemand / B;
    let responseTimeMs = 16;
    if (ratio > 0.5) {
      responseTimeMs += 22 * Math.pow(ratio - 0.5, 2);
    }
    if (ratio > 1.0) {
      responseTimeMs += 195 * Math.pow(ratio - 1.0, 1.3);
    }
    responseTimeMs = Math.round(responseTimeMs);

    const simulatedLoss =
      totalDemand > B ? +(((totalDemand - B) / totalDemand) * 100).toFixed(1) : 0;

    // Desglose por actividad
    const byActivity = {};
    for (const key of ACTIVITY_KEYS) {
      byActivity[key] = { count: 0, demand: 0, assigned: 0, affected: 0 };
    }
    for (const d of this.devices) {
      const bucket = byActivity[d.activity];
      bucket.count += 1;
      bucket.demand += d.demand;
      bucket.assigned += d.assigned;
      if (d.assigned < d.demand - 0.05) bucket.affected += 1;
    }
    for (const key of ACTIVITY_KEYS) {
      byActivity[key].demand = +byActivity[key].demand.toFixed(2);
      byActivity[key].assigned = +byActivity[key].assigned.toFixed(2);
    }

    return {
      time: this.time,
      capacity: B,
      activeDevices: this.devices.length,
      totalDemand,
      realConsumption,
      available,
      utilization,
      realUtilization,
      affectedUsers,
      saturationExcess,
      congestionState,
      congestionLevel,
      responseTimeMs,
      simulatedLoss,
      byActivity,
    };
  }

  recomputeCurrentSnapshot() {
    this.latest = this.computeMetrics();
    if (this.history.length > 0) {
      this.history[this.history.length - 1] = this.latest;
    } else {
      this.history.push(this.latest);
    }
  }

  evaluateAndRecord(note = null) {
    const prevState = this.latest?.congestionLevel;
    this.latest = this.computeMetrics();
    this.history.push(this.latest);

    if (prevState && prevState !== this.latest.congestionLevel) {
      if (this.latest.congestionLevel === 'critical') {
        this.logEvent(
          `¡Saturación detectada! Demanda ${this.latest.totalDemand} Mbps > ${this.latest.capacity} Mbps`,
          'critical'
        );
      } else if (this.latest.congestionLevel === 'warning') {
        this.logEvent(
          `Zona de degradación (${this.latest.utilization}% de uso)`,
          'warning'
        );
      } else {
        this.logEvent('Red estabilizada en estado Normal', 'success');
      }
    } else if (note) {
      this.logEvent(note, 'info');
    }
  }
}

/**
 * Ejecuta una evaluación comparativa rápida (promedio de 30 muestras)
 * para los escenarios de prueba propuestos en la página 7 del documento.
 */
function evaluateScenarioBenchmark(scenario, probs, policy = 'fair') {
  const runs = 25;
  let sumDemand = 0;
  let sumConsumed = 0;
  let sumUtil = 0;
  let sumAffected = 0;
  let sumLoss = 0;
  let sumLatency = 0;

  for (let r = 0; r < runs; r++) {
    const sim = new UniNetSimulation({
      bandwidth: scenario.bandwidth,
      initialUsers: scenario.users,
      dynamicTraffic: false,
      policy,
      probs: probs ?? scenario.probs,
    });
    const m = sim.latest;
    sumDemand += m.totalDemand;
    sumConsumed += m.realConsumption;
    sumUtil += m.utilization;
    sumAffected += m.affectedUsers;
    sumLoss += m.simulatedLoss;
    sumLatency += m.responseTimeMs;
  }

  const avgUtil = +(sumUtil / runs).toFixed(1);
  return {
    ...scenario,
    avgDemand: +(sumDemand / runs).toFixed(1),
    avgConsumed: +(sumConsumed / runs).toFixed(1),
    avgUtilization: avgUtil,
    avgAffected: +(sumAffected / runs).toFixed(1),
    avgLoss: +(sumLoss / runs).toFixed(1),
    avgLatency: Math.round(sumLatency / runs),
    state: avgUtil > 100 ? 'Congestión' : avgUtil >= 80 ? 'Degradación' : 'Normal',
  };
}

/**
 * Ejecuta R réplicas temporales completas de T segundos simulados para un escenario
 * y calcula estadísticas descriptivas (media, desviación estándar, mínimo, máximo e IC 95%).
 * @param {Object} scenario - Definición del escenario (users, bandwidth, lambda, probs, policy).
 * @param {Object} [options] - Opciones de réplica ({ replicas: 15, duration: 120, demandScale: 1 }).
 * @returns {Object} Resumen estadístico de las réplicas ejecutadas.
 */
function runScenarioReplications(scenario, options = {}) {
  const replicas = Math.max(1, Math.min(100, options.replicas ?? 15));
  const duration = Math.max(10, Math.min(3600, options.duration ?? 120));
  const demandScale = options.demandScale ?? scenario.demandScale ?? 1.0;
  const policy = scenario.policy ?? options.policy ?? 'fair';
  const probs = scenario.probs ?? PROBABILITY_PRESETS.inicial.probs;

  const repDemands = [];
  const repUtils = [];
  const repMaxUtils = [];
  const repCongestionPct = [];
  const repAffected = [];
  const repAffectedVc = [];
  const repLatency = [];
  const repLoss = [];

  for (let r = 0; r < replicas; r++) {
    const sim = new UniNetSimulation({
      bandwidth: scenario.bandwidth,
      initialUsers: scenario.users,
      duration,
      lambda: scenario.lambda ?? 0.5,
      demandScale,
      dynamicTraffic: scenario.dynamic ?? true,
      policy,
      probs,
    });

    for (let t = 0; t < duration; t++) {
      sim.step();
    }

    const h = sim.history;
    const len = h.length || 1;
    const meanDem = h.reduce((s, m) => s + m.totalDemand, 0) / len;
    const meanUtil = h.reduce((s, m) => s + m.utilization, 0) / len;
    const maxUtil = Math.max(...h.map((m) => m.utilization));
    const congTicks = h.filter((m) => m.congestionLevel === 'critical').length;
    const meanAff = h.reduce((s, m) => s + m.affectedUsers, 0) / len;
    const meanAffVc = h.reduce((s, m) => s + m.byActivity.videoconf.affected, 0) / len;
    const meanLat = h.reduce((s, m) => s + m.responseTimeMs, 0) / len;
    const meanLoss = h.reduce((s, m) => s + m.simulatedLoss, 0) / len;

    repDemands.push(meanDem);
    repUtils.push(meanUtil);
    repMaxUtils.push(maxUtil);
    repCongestionPct.push((congTicks / len) * 100);
    repAffected.push(meanAff);
    repAffectedVc.push(meanAffVc);
    repLatency.push(meanLat);
    repLoss.push(meanLoss);
  }

  const stats = (arr) => {
    const n = arr.length;
    const mean = arr.reduce((a, b) => a + b, 0) / n;
    const variance =
      n > 1 ? arr.reduce((s, x) => s + Math.pow(x - mean, 2), 0) / (n - 1) : 0;
    const std = Math.sqrt(variance);
    const ci95 = n > 1 ? 1.96 * (std / Math.sqrt(n)) : 0;
    return {
      mean,
      std,
      ci95,
      min: Math.min(...arr),
      max: Math.max(...arr),
    };
  };

  const sDem = stats(repDemands);
  const sUtil = stats(repUtils);
  const sMaxU = stats(repMaxUtils);
  const sCong = stats(repCongestionPct);
  const sAff = stats(repAffected);
  const sAffVc = stats(repAffectedVc);
  const sLat = stats(repLatency);
  const sLoss = stats(repLoss);

  const avgUtil = +sUtil.mean.toFixed(1);
  return {
    ...scenario,
    replicas,
    duration,
    policy,
    demandMean: +sDem.mean.toFixed(1),
    demandStd: +sDem.std.toFixed(1),
    utilMean: avgUtil,
    utilStd: +sUtil.std.toFixed(1),
    utilCi95: +sUtil.ci95.toFixed(1),
    utilPeak: +sMaxU.mean.toFixed(1),
    congestionPct: +sCong.mean.toFixed(1),
    affectedMean: +sAff.mean.toFixed(1),
    affectedVcMean: +sAffVc.mean.toFixed(1),
    latencyMean: Math.round(sLat.mean),
    latencyStd: Math.round(sLat.std),
    lossMean: +sLoss.mean.toFixed(1),
    state: avgUtil > 100 ? 'Congestión' : avgUtil >= 80 ? 'Degradación' : 'Normal',
  };
}

/**
 * Analiza los resultados de las réplicas para formular recomendaciones prácticas
 * de administración de red (Sección 6 - Toma de decisiones).
 * @param {Array<Object>} results - Lista de objetos devueltos por runScenarioReplications.
 * @returns {Array<Object>} Recomendaciones estructuradas con título, evidencia y acción.
 */
function generateDecisionRecommendations(results) {
  if (!results || results.length === 0) return [];
  const recs = [];

  const normalScenarios = results.filter((r) => r.utilMean < 80);
  const congestedScenarios = results.filter((r) => r.utilMean >= 100 || r.congestionPct > 25);
  const satFair = results.find((r) => r.id === 'saturacion');
  const satPrio = results.find((r) => r.id === 'saturacion_prio_vc');
  const exp200 = results.find((r) => r.id === 'expansion_200m');
  const acad = results.find((r) => r.id === 'academico_pico');
  const desc = results.find((r) => r.id === 'descanso_multimedia');

  if (normalScenarios.length > 0) {
    const maxSafe = normalScenarios.reduce((a, b) => (a.utilMean > b.utilMean ? a : b));
    recs.push({
      level: 'ok',
      title: '1. Zona operativa segura (< 80% de utilización)',
      metric: `${maxSafe.name}: U = ${maxSafe.utilMean}% ± ${maxSafe.utilStd}% · Latencia ${maxSafe.latencyMean} ms`,
      recommendation:
        'Mantener la utilización promedio por debajo del 80% evita pérdida de tráfico (0%) y conserva tiempos de respuesta cercanos a la línea base (16–22 ms). Es el umbral recomendado para dimensionar enlaces por salón o edificio.',
    });
  }

  if (satFair && exp200) {
    const lossDrop = +(satFair.lossMean - exp200.lossMean).toFixed(1);
    const latDrop = satFair.latencyMean - exp200.latencyMean;
    recs.push({
      level: 'info',
      title: '2. Ampliación de capacidad ante picos de 100 usuarios',
      metric: `100M (${satFair.utilMean}% uso, ${satFair.lossMean}% pérdida) → 200M (${exp200.utilMean}% uso, ${exp200.lossMean}% pérdida)`,
      recommendation: `Duplicar el enlace de 100 a 200 Mbps reduce la pérdida simulada en ${lossDrop} puntos porcentuales y disminuye la latencia promedio en ${latDrop} ms, eliminando la congestión sostenida (${satFair.congestionPct}% → ${exp200.congestionPct}% del tiempo).`,
    });
  }

  if (satFair && satPrio) {
    recs.push({
      level: 'warn',
      title: '3. Política de asignación y protección de clases en tiempo real',
      metric: `Afectados en Videoconferencia: Fair Sharing ${satFair.affectedVcMean} vs. Prioridad VC ${satPrio.affectedVcMean}`,
      recommendation:
        'Cuando no es posible ampliar el enlace de inmediato, habilitar QoS / prioridad para videoconferencias protege las clases virtuales y reuniones síncronas reduciendo a cero (o al mínimo) los usuarios de videoconferencia afectados, desplazando el recorte hacia descargas y streaming.',
    });
  }

  if (acad && desc) {
    recs.push({
      level: 'warn',
      title: '4. Gestión diferenciada por horario (Académico vs. Descanso)',
      metric: `Académico: ${acad.demandMean} Mbps (${acad.utilMean}%) · Descanso: ${desc.demandMean} Mbps (${desc.utilMean}%)`,
      recommendation:
        'En horarios de descanso el streaming multimedia eleva la demanda promedio respecto al horario académico con la misma cantidad de usuarios. Se recomienda aplicar límites por dispositivo o caché local/regulación a streaming 4K y descargas masivas durante las horas pico.',
    });
  }

  if (congestedScenarios.length > 0) {
    const worst = congestedScenarios.reduce((a, b) => (a.utilMean > b.utilMean ? a : b));
    recs.push({
      level: 'crit',
      title: '5. Alerta de saturación severa y umbral de intervención',
      metric: `${worst.name}: U = ${worst.utilMean}% · ${worst.affectedMean} disp. afectados · ${worst.lossMean}% pérdida`,
      recommendation:
        'En escenarios con utilización superior al 120%, las medidas de reparto equitativo ya no bastan para sostener la experiencia de usuario. Se requiere segmentación por subredes/VLAN, restricción de descargas pesadas y ampliación física del enlace troncal.',
    });
  }

  return recs;
}

UniNet.ACTIVITIES = ACTIVITIES;
UniNet.ACTIVITY_KEYS = ACTIVITY_KEYS;
UniNet.PROBABILITY_PRESETS = PROBABILITY_PRESETS;
UniNet.TEST_SCENARIOS = TEST_SCENARIOS;
UniNet.PROPOSED_SCENARIOS = PROPOSED_SCENARIOS;
UniNet.MODEL_ASSUMPTIONS = MODEL_ASSUMPTIONS;
UniNet.allocateBandwidth = allocateBandwidth;
UniNet.UniNetSimulation = UniNetSimulation;
UniNet.evaluateScenarioBenchmark = evaluateScenarioBenchmark;
UniNet.runScenarioReplications = runScenarioReplications;
UniNet.generateDecisionRecommendations = generateDecisionRecommendations;
})(window);
