# Documentación Técnica — UniNet Simulator

Este documento describe la arquitectura, el modelo matemático, la estructura de datos y los componentes de renderizado de **UniNet Simulator**.

---

## 1. Arquitectura general y stack

- **Tecnología**: HTML5, CSS3, JavaScript (ES6+ estándar sin *bundlers*, sin dependencias externas ni módulos ES `import/export`).
- **Compatibilidad de ejecución**: Todos los scripts se encapsulan mediante IIFE bajo el espacio de nombres global `window.UniNet`, lo que permite ejecutar la aplicación tanto mediante `file://` (doble clic en `index.html`) como desde cualquier servidor HTTP estático.

### Inventario de archivos

| Archivo | Responsabilidad |
| :--- | :--- |
| `index.html` | Estructura semántica de las tres zonas (barra superior, configuración/salón, dashboard inferior) y modal del modelo conceptual. |
| `styles.css` | Sistema de diseño minimalista claro basado en variables CSS (`--bg-page`, `--bg-surface`, `--ink`, etc.) y rejillas responsivas. |
| `simulation.js` | Motor de simulación discreta (`UniNetSimulation`), perfiles de actividad (`ACTIVITIES`), algoritmos de asignación (`allocateBandwidth`, `fairWaterFill`), escenarios (`TEST_SCENARIOS`, `PROPOSED_SCENARIOS`), supuestos (`MODEL_ASSUMPTIONS`), motor de réplicas (`runScenarioReplications`) y analizador de decisiones (`generateDecisionRecommendations`). |
| `labView.js` | Renderizador Canvas High-DPI (`LabRoomRenderer`) del plano del laboratorio adaptativo (`200` / `500` estaciones), enlaces animados e interacción por puntero. |
| `chartsView.js` | Renderizador Canvas High-DPI (`TechnicalChartsRenderer`) de las cuatro gráficas técnicas en tiempo real con *crosshair* y *tooltips*. |
| `app.js` | Controlador principal: sincronización de controles duales (*range* + *number*), ciclo temporal (`setInterval`), inspector contextual, tablas y modal. |

---

## 2. Modelo de datos y entidades (`simulation.js`)

### 2.1 Perfiles de actividad (`ACTIVITIES`)

Cada actividad define rango de demanda, tres niveles discretos (`baja`, `promedio`, `alta`), probabilidad por defecto (`defaultProb`) y rango de duración en segundos simulados (`durationRange`):

| Clave | Nombre | Color | Baja / Prom. / Alta (Mbps) | Duración (s) | Prob. Base |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `web` | Navegación web | `#0284c7` | `0.5` / `1.0` / `2.0` | `25 – 90` | `40%` |
| `streaming` | Streaming y video | `#7c3aed` | `2.0` / `5.0` / `8.0` | `40 – 140` | `25%` |
| `videoconf` | Videoconferencia | `#059669` | `1.0` / `2.5` / `4.0` | `45 – 160` | `20%` |
| `download` | Descarga de archivos | `#d97706` | `5.0` / `10.0` / `20.0` | `15 – 65` | `15%` |

En `pickDemandForActivity(activityId, demandScale, forceExactLevel)` se selecciona el nivel (`30%` baja, `45%` promedio, `25%` alta), se aplica una variación aleatoria de $\pm 12\%$ acotada a `[minMbps, maxMbps]` y se multiplica por `demandScale` (`0.5` a `3.0`).

### 2.2 Estructura de una entidad dispositivo

Cada usuario virtual tiene una relación 1 a 1 con su dispositivo dentro de `sim.devices`:

```js
{
  id: Number,                 // Identificador incremental
  code: "DEV-001",            // Código visible
  role: "Estudiante" | "Docente" | "Investigador",
  deviceType: "computadora" | "celular", // 70% PC / 30% Celular
  activity: "web" | "streaming" | "videoconf" | "download",
  levelLabel: "Baja" | "Promedio" | "Alta",
  detail: String,             // Ej. "Alta · 4K" o "Promedio"
  demand: Number,             // D_i en Mbps
  assigned: Number,           // Ancho de banda asignado en Mbps
  status: "transmitiendo" | "esperando",
  remainingDuration: Number,  // Segundos restantes de la actividad actual
  connectedAt: Number,        // Instante t de ingreso
  seatIndex: Number           // Índice de estación en el salón (0..499)
}
```

### 2.3 Parámetros configurables (`sim.config`)

| Parámetro | Propiedad | Rango permitido | Valor inicial |
| :--- | :--- | :---: | :---: |
| Capacidad de Internet ($B$) | `bandwidth` | `1 – 1000 Mbps` | `100` |
| Dispositivos iniciales/objetivo ($N$) | `initialUsers` | `1 – 500` (`maxUsers = 500`) | `20` |
| Duración de simulación ($T$) | `duration` | `10 – 3600 s` | `300` |
| Frecuencia de llegada ($\lambda$) | `lambda` | `0 – 10 u/s` | `0.35` |
| Factor de escala de demanda | `demandScale` | `0.5 – 3.0 ×` | `1.0` |
| Dinámica de llegadas/salidas | `dynamicTraffic` | `true` / `false` | `true` |
| Política de asignación | `policy` | `'fair'` / `'priority_videoconf'` | `'fair'` |
| Probabilidades por actividad ($P_i$) | `probs` | `0 – 100%` (normalizado a 100) | `40/25/20/15` |

---

## 3. Motor de simulación y modelo matemático

### 3.1 Ciclo discreto (`UniNetSimulation.step()`)

Cada invocación de `step()` representa $\Delta t = 1\text{ s}$ simulado hasta alcanzar `time === config.duration`:

1. **Actualización de duraciones y salidas (`dynamicTraffic === true`)**:
   - Se decrementa `remainingDuration` en cada dispositivo.
   - Al llegar a `0`, con probabilidad `0.55` el dispositivo se desconecta y libera su asiento en `occupiedSeats`; con probabilidad `0.45` cambia a una nueva actividad sorteada según `probs`.
2. **Llegada de nuevos dispositivos ($\lambda$)**:
   - Se calcula una tasa efectiva que combina `config.lambda` con un sesgo suave hacia el objetivo `config.initialUsers`:
     $$\lambda_{\text{eff}} = \max\left(0,\; \lambda + \text{clamp}\big(0.04 \cdot (N_{\text{obj}} - N_{\text{actual}}),\; -0.25,\; 0.6\big)\right)$$
   - Se acumula en `arrivalAccumulator` (con componente estocástica adicional) e instancia nuevos dispositivos mediante `spawnDevice(time)` mientras `devices.length < maxUsers`.
3. **Asignación de capacidad (`allocateBandwidth`)**:
   - Si $D_{\text{total}} \le B$: cada dispositivo recibe `assigned = demand` y estado `'transmitiendo'`.
   - Si $D_{\text{total}} > B$:
     - **`'fair'` (Fair Sharing / Water-filling)**: La función `fairWaterFill(group, capacity)` ordena los dispositivos por demanda ascendente. Para cada dispositivo restante calcula $\text{cuota} = \text{capacidadRestante} / \text{restantes}$: si `demand <= cuota`, asigna su demanda exacta; si no, asigna `cuota` y marca `'esperando'` cuando `assigned < demand - 0.01`. Esto garantiza reparto uniforme sin desperdiciar excedentes de dispositivos de bajo consumo.
     - **`'priority_videoconf'`**: Satisface primero el grupo `activity === 'videoconf'` (aplicando `fairWaterFill` si ni ese grupo cabe en $B$) y distribuye la capacidad sobrante entre el resto mediante `fairWaterFill`.

### 3.2 Variables de salida (`computeMetrics()`)

- **Demanda total**: $D_{\text{total}} = \sum_{i=1}^{N} D_i$
- **Consumo real**: $C_{\text{real}} = \sum_{i=1}^{N} \text{assigned}_i$
- **Ancho de banda disponible**: $\text{Disponible} = \max(0,\; B - C_{\text{real}})$
- **Porcentaje de utilización**: $U = \left(\frac{D_{\text{total}}}{B}\right) \times 100$
- **Exceso de saturación**: $\max(0,\; U - 100)$
- **Usuarios afectados**: Conteo de dispositivos con $\text{assigned}_i < D_i - 0.05$
- **Estado del enlace**:
  - `Normal`: $U < 80\%$
  - `Degradación`: $80\% \le U \le 100\%$ y $D_{\text{total}} \le B$
  - `Congestión`: $D_{\text{total}} > B$
- **Tiempo de respuesta simulado (ms)**: Con $r = D_{\text{total}} / B$:
  $$\text{Latencia} = \text{round}\Big(16 + 22\cdot \max(0,\, r - 0.5)^2 + 195\cdot \max(0,\, r - 1.0)^{1.3}\Big)$$
- **Pérdida simulada (%)**:
  $$\text{Pérdida} = \begin{cases} 0 & \text{si } D_{\text{total}} \le B \\ \frac{D_{\text{total}} - B}{D_{\text{total}}} \times 100 & \text{si } D_{\text{total}} > B \end{cases}$$

### 3.3 Motor de réplicas estadísticas y toma de decisiones (`runScenarioReplications`, `generateDecisionRecommendations`)

`runScenarioReplications(scenario, { replicas, duration, demandScale })` ejecuta $R$ réplicas temporales independientes de $T$ segundos simulados (`dynamicTraffic: true` por defecto), registrando por cada réplica el promedio temporal de demanda, utilización ($U$), porcentaje de tiempo en congestión (`congestionLevel === 'critical'`), usuarios afectados totales y en videoconferencia, latencia y pérdida. Posteriormente calcula media, desviación estándar muestral ($s$) e intervalo de confianza al 95% ($\pm 1.96\, s / \sqrt{R}$).

`generateDecisionRecommendations(results)` analiza dichos estadísticos para emitir recomendaciones operativas sobre umbral seguro ($U < 80\%$), ampliación de enlace, prioridad QoS para videoconferencias y control de tráfico multimedia en horarios de descanso.

### 3.4 Supuestos del modelo (`MODEL_ASSUMPTIONS`)

- Relación 1 a 1 entre usuario virtual y dispositivo conectado (`Computadora` 70% / `Celular` 30%).
- Simulación discreta con paso temporal fijo $\Delta t = 1\text{ s}$.
- Abstracción sin modelado de paquetes individuales ni protocolos de red (TCP/UDP, enrutamiento, DNS o colisiones Wi-Fi).
- Consumo individual estocástico en 3 niveles (Baja, Promedio, Alta) con variación $\pm 12\%$ acotada al rango de la actividad.
- Asignación por defecto mediante *Fair Sharing* (*Water-filling*).
- Tiempo de respuesta y pérdida simulada modelados como funciones continuas de $D_{\text{total}} / B$.

---

## 4. Renderizado del Salón y Gráficos

### 4.1 `LabRoomRenderer` (`labView.js`)

- **Resolución lógica**: `1040 × 560` escalada automáticamente por `Math.min(window.devicePixelRatio || 1, 2)`.
- **Malla adaptativa de estaciones**:
  - `allocateSeat()` prioriza los primeros `200` asientos (`0..199`) antes de usar los índices `200..499`.
  - Cuando `devices.length <= 200` (y ningún asiento supera `199`), se dibuja la distribución estándar de **200 puestos** (`4 zonas × 5 filas × 10 columnas`).
  - Cuando hay más de 200 dispositivos, cambia automáticamente a **Modo Campus (`500` puestos)** (`4 zonas × 10 filas × 13 columnas`, acotado a `500`), reduciendo la escala de íconos a `0.68×`.
- **Detección de eventos (`deviceHitboxes`)**: En cada cuadro se almacenan círculos de colisión `(x, y, r)` en coordenadas lógicas para resolver `mousemove` (tooltip) y `click` (selección en el inspector).
- **Animación**: Ciclo `requestAnimationFrame` independiente del reloj de simulación de `1s`, que anima partículas sobre el enlace troncal Internet–Router y a lo largo de curvas Bézier cúbicas hacia los dispositivos activos.

### 4.2 `TechnicalChartsRenderer` (`chartsView.js`)

Renderiza cuatro lienzos de `640 × 265` (High-DPI `<= 2x`):
1. `drawDemandTimeSeries`: Series `totalDemand` y `realConsumption` frente a la línea constante `config.bandwidth`, sombreando la región entre `totalDemand` y `capacity` cuando hay saturación.
2. `drawUtilizationLatencySeries`: Doble eje Y; eje izquierdo `%` (`utilization`, `simulatedLoss`, umbral `100%`) y eje derecho `ms` (`responseTimeMs`).
3. `drawPerDeviceAllocation`: Ordena dispositivos por demanda descendente (top 40), dibuja demanda solicitada (contorno) vs. asignado (sólido) y la línea de cuota base $B / N$.
4. `drawActivityBreakdown`: Barras horizontales por cada clave de `ACTIVITY_KEYS` comparando demanda agregada contra ancho de banda asignado.

---

## 5. Extensión y mantenimiento

- **Agregar una nueva actividad**: Añadir su definición en `ACTIVITIES` y su clave en `ACTIVITY_KEYS` dentro de `simulation.js`, incluir su deslizador en `index.html` y añadir su referencia en `els.probSliders` / `els.probVals` y contadores de leyenda en `app.js`.
- **Agregar nuevas políticas de reparto**: Añadir una rama en `allocateBandwidth(devices, totalCapacity, policy)` en `simulation.js` y agregar la `<option>` correspondiente en `#inputPolicy` de `index.html`.
