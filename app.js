/**
 * UniNet Simulator - Controlador Principal (Diseño Minimalista y Dashboard en Tiempo Real)
 */
(function (global) {
  const {
    ACTIVITIES,
    ACTIVITY_KEYS,
    PROBABILITY_PRESETS,
    TEST_SCENARIOS,
    PROPOSED_SCENARIOS,
    MODEL_ASSUMPTIONS,
    UniNetSimulation,
    runScenarioReplications,
    generateDecisionRecommendations,
    LabRoomRenderer,
    TechnicalChartsRenderer,
  } = global.UniNet;

  const sim = new UniNetSimulation({
    bandwidth: 100,
    initialUsers: 20,
    duration: 300,
    lambda: 0.35,
    demandScale: 1.0,
    dynamicTraffic: true,
    policy: 'fair',
  });

  let selectedDeviceId = null;
  let timerHandle = null;
  let speedMultiplier = 2;
  let customScenarios = [];
  let lastExperimentResults = [];

  const els = {
    clockDisplay: document.getElementById('clockDisplay'),
    btnPlayPause: document.getElementById('btnPlayPause'),
    btnStep: document.getElementById('btnStep'),
    btnReset: document.getElementById('btnReset'),
    speedSelect: document.getElementById('speedSelect'),

    // Modal
    btnOpenModel: document.getElementById('btnOpenModel'),
    btnCloseModel: document.getElementById('btnCloseModel'),
    modelModal: document.getElementById('modelModal'),
    btnRecalcBenchmarks: document.getElementById('btnRecalcBenchmarks'),
    btnAddCustomScenario: document.getElementById('btnAddCustomScenario'),
    btnExportCsv: document.getElementById('btnExportCsv'),
    expReplicasSelect: document.getElementById('expReplicasSelect'),
    expDurationSelect: document.getElementById('expDurationSelect'),
    expSummaryNote: document.getElementById('expSummaryNote'),
    benchmarkTableBody: document.getElementById('benchmarkTableBody'),
    recommendationsGrid: document.getElementById('recommendationsGrid'),
    assumptionsList: document.getElementById('assumptionsList'),
    modalTabs: document.querySelectorAll('.modal-tab'),
    modalPanes: document.querySelectorAll('.modal-pane'),

    // Results strip
    kpiDemand: document.getElementById('kpiDemand'),
    kpiDevicesLine: document.getElementById('kpiDevicesLine'),
    kpiConsumed: document.getElementById('kpiConsumed'),
    kpiAvailable: document.getElementById('kpiAvailable'),
    kpiUtil: document.getElementById('kpiUtil'),
    kpiStateBadge: document.getElementById('kpiStateBadge'),
    kpiSaturation: document.getElementById('kpiSaturation'),
    kpiLatency: document.getElementById('kpiLatency'),
    kpiImpactSub: document.getElementById('kpiImpactSub'),

    // Sliders & numeric inputs
    inputBandwidth: document.getElementById('inputBandwidth'),
    numBandwidth: document.getElementById('numBandwidth'),
    inputUsers: document.getElementById('inputUsers'),
    numUsers: document.getElementById('numUsers'),
    inputDuration: document.getElementById('inputDuration'),
    numDuration: document.getElementById('numDuration'),
    inputDemandScale: document.getElementById('inputDemandScale'),
    numDemandScale: document.getElementById('numDemandScale'),
    inputDynamic: document.getElementById('inputDynamic'),
    inputLambda: document.getElementById('inputLambda'),
    numLambda: document.getElementById('numLambda'),
    lambdaGroup: document.getElementById('lambdaGroup'),
    inputPolicy: document.getElementById('inputPolicy'),

    // Probabilities
    probSliders: {
      web: document.getElementById('probWeb'),
      streaming: document.getElementById('probStreaming'),
      videoconf: document.getElementById('probVideoconf'),
      download: document.getElementById('probDownload'),
    },
    probVals: {
      web: document.getElementById('valProbWeb'),
      streaming: document.getElementById('valProbStreaming'),
      videoconf: document.getElementById('valProbVideoconf'),
      download: document.getElementById('valProbDownload'),
    },

    // Lab controls & legend
    cntWeb: document.getElementById('cntWeb'),
    cntStreaming: document.getElementById('cntStreaming'),
    cntVideoconf: document.getElementById('cntVideoconf'),
    cntDownload: document.getElementById('cntDownload'),
    cntAffected: document.getElementById('cntAffected'),
    toggleLinks: document.getElementById('toggleLinks'),
    toggleLabels: document.getElementById('toggleLabels'),
    btnAdd10: document.getElementById('btnAdd10'),
    btnRemove10: document.getElementById('btnRemove10'),

    // Inline Inspector
    labTooltip: document.getElementById('labTooltip'),
    inlineInspector: document.getElementById('inlineInspector'),
    insCode: document.getElementById('insCode'),
    insRoleType: document.getElementById('insRoleType'),
    insDemand: document.getElementById('insDemand'),
    insAssigned: document.getElementById('insAssigned'),
    insStatus: document.getElementById('insStatus'),
    insChangeActivity: document.getElementById('insChangeActivity'),
    insDisconnect: document.getElementById('insDisconnect'),
    insClose: document.getElementById('insClose'),

    // Tables & log
    devicesTableBody: document.getElementById('devicesTableBody'),
    tableCountBadge: document.getElementById('tableCountBadge'),
    eventsFeed: document.getElementById('eventsFeed'),
  };

  // Renderizador del Salón / Laboratorio
  const labRenderer = new LabRoomRenderer(
    document.getElementById('labCanvas'),
    (device) => {
      selectedDeviceId = device ? device.id : null;
      updateInspector();
    },
    (device, clientX, clientY) => {
      if (!device) {
        els.labTooltip.style.display = 'none';
        return;
      }
      const act = ACTIVITIES[device.activity];
      const throttled = device.assigned < device.demand - 0.05;
      els.labTooltip.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">
          <span class="dot" style="background:${act.color};"></span>
          <strong>${device.code}</strong>
          <span style="color:#cbd5e1;">(${device.deviceType === 'computadora' ? 'PC' : 'Celular'})</span>
        </div>
        <div>${act.name}</div>
        <div class="mono" style="font-size:11px;margin-top:3px;color:${throttled ? '#fca5a5' : '#6ee7b7'};">
          ${device.assigned.toFixed(2)} / ${device.demand.toFixed(2)} Mbps
        </div>
      `;
      els.labTooltip.style.left = `${Math.min(window.innerWidth - 200, clientX + 14)}px`;
      els.labTooltip.style.top = `${Math.min(window.innerHeight - 95, clientY + 14)}px`;
      els.labTooltip.style.display = 'block';
    }
  );

  // Renderizador del Dashboard Técnico (siempre visible en la parte baja)
  const chartsRenderer = new TechnicalChartsRenderer({
    demandChart: document.getElementById('demandChart'),
    latencyChart: document.getElementById('latencyChart'),
    fairShareChart: document.getElementById('fairShareChart'),
    activityChart: document.getElementById('activityChart'),
  });

  // Playback
  function startLoop() {
    if (sim.isFinished) sim.reset();
    sim.isRunning = true;
    updatePlayButton();
    clearInterval(timerHandle);
    const intervalMs = Math.max(40, Math.round(1000 / speedMultiplier));
    timerHandle = setInterval(() => {
      if (!sim.isRunning) return;
      const cont = sim.step();
      updateAllUI();
      if (!cont) pauseLoop();
    }, intervalMs);
  }

  function pauseLoop() {
    sim.isRunning = false;
    clearInterval(timerHandle);
    timerHandle = null;
    updatePlayButton();
  }

  function updatePlayButton() {
    if (sim.isRunning) {
      els.btnPlayPause.textContent = '⏸ Pausar';
      els.btnPlayPause.className = 'btn btn-running';
    } else {
      els.btnPlayPause.textContent = sim.isFinished ? '▶ Repetir' : '▶ Iniciar';
      els.btnPlayPause.className = 'btn btn-primary';
    }
  }

  els.btnPlayPause.addEventListener('click', () => {
    if (sim.isRunning) pauseLoop();
    else startLoop();
  });

  els.btnStep.addEventListener('click', () => {
    if (sim.isRunning) pauseLoop();
    sim.step();
    updateAllUI();
  });

  els.btnReset.addEventListener('click', () => {
    pauseLoop();
    sim.reset();
    selectedDeviceId = null;
    updateAllUI();
  });

  els.speedSelect.addEventListener('change', (e) => {
    speedMultiplier = Number(e.target.value) || 1;
    if (sim.isRunning) startLoop();
  });

  // Helper para sincronizar slider + input numérico
  function bindDualNumeric(rangeEl, numEl, min, max, onApply) {
    const sync = (rawVal) => {
      const val = Math.max(min, Math.min(max, Number(rawVal) || min));
      rangeEl.value = val;
      numEl.value = val;
      onApply(val);
    };
    rangeEl.addEventListener('input', (e) => sync(e.target.value));
    numEl.addEventListener('change', (e) => sync(e.target.value));
  }

  bindDualNumeric(els.inputBandwidth, els.numBandwidth, 1, 1000, (bw) => {
    sim.config.bandwidth = bw;
    document.querySelectorAll('.bw-chip').forEach((c) => {
      c.classList.toggle('active', Number(c.dataset.bw) === bw);
    });
    sim.recomputeCurrentSnapshot();
    updateAllUI();
  });

  document.querySelectorAll('.bw-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bw = Number(btn.dataset.bw);
      els.inputBandwidth.value = bw;
      els.numBandwidth.value = bw;
      els.inputBandwidth.dispatchEvent(new Event('input'));
    });
  });

  bindDualNumeric(els.inputUsers, els.numUsers, 1, 500, (n) => {
    const intN = Math.round(n);
    els.inputUsers.value = intN;
    els.numUsers.value = intN;
    sim.setTargetDeviceCount(intN);
    updateAllUI();
  });

  bindDualNumeric(els.inputDuration, els.numDuration, 10, 3600, (t) => {
    const intT = Math.round(t);
    sim.config.duration = intT;
    updateAllUI();
  });

  bindDualNumeric(els.inputDemandScale, els.numDemandScale, 0.5, 3, (scale) => {
    const clean = +scale.toFixed(1);
    els.inputDemandScale.value = clean;
    els.numDemandScale.value = clean;
    sim.setDemandScale(clean);
    updateAllUI();
  });

  bindDualNumeric(els.inputLambda, els.numLambda, 0, 10, (lam) => {
    sim.config.lambda = +lam.toFixed(2);
  });

  els.inputDynamic.addEventListener('change', (e) => {
    sim.config.dynamicTraffic = e.target.checked;
    els.lambdaGroup.style.opacity = e.target.checked ? '1' : '0.45';
  });

  els.inputPolicy.addEventListener('change', (e) => {
    sim.config.policy = e.target.value;
    sim.recomputeCurrentSnapshot();
    updateAllUI();
  });

  // Probabilidades
  function syncProbSlidersUI() {
    for (const k of ACTIVITY_KEYS) {
      const val = Math.round(sim.config.probs[k]);
      els.probSliders[k].value = val;
      els.probVals[k].textContent = `${val}%`;
    }
  }

  ACTIVITY_KEYS.forEach((changedKey) => {
    els.probSliders[changedKey].addEventListener('input', (e) => {
      const newVal = Math.max(0, Math.min(100, Number(e.target.value)));
      const others = ACTIVITY_KEYS.filter((k) => k !== changedKey);
      const remaining = 100 - newVal;
      const sumOthers = others.reduce((s, k) => s + sim.config.probs[k], 0);

      sim.config.probs[changedKey] = newVal;
      if (sumOthers <= 0) {
        const each = Math.floor(remaining / others.length);
        others.forEach((k, idx) => {
          sim.config.probs[k] = idx === 0 ? remaining - each * (others.length - 1) : each;
        });
      } else {
        let assigned = 0;
        others.forEach((k, idx) => {
          if (idx === others.length - 1) {
            sim.config.probs[k] = Math.max(0, remaining - assigned);
          } else {
            const share = Math.round((sim.config.probs[k] / sumOthers) * remaining);
            sim.config.probs[k] = share;
            assigned += share;
          }
        });
      }

      document.querySelectorAll('#probPresets .chip').forEach((b) => b.classList.remove('active'));
      syncProbSlidersUI();
    });
  });

  document.querySelectorAll('#probPresets .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = PROBABILITY_PRESETS[btn.dataset.prob];
      if (!preset) return;
      sim.config.probs = { ...preset.probs };
      document.querySelectorAll('#probPresets .chip').forEach((b) => b.classList.toggle('active', b === btn));
      syncProbSlidersUI();
      sim.logEvent(`Perfil aplicado: ${preset.label}`);
      updateAllUI();
    });
  });

  // Escenarios
  function applyScenarioById(id) {
    pauseLoop();
    document.querySelectorAll('#scenarioPresets .chip').forEach((b) =>
      b.classList.toggle('active', b.dataset.scenario === id)
    );

    if (id === 'ejemplo_p4') {
      sim.config.bandwidth = 20;
      sim.config.initialUsers = 5;
      sim.config.dynamicTraffic = false;
      sim.config.policy = 'fair';
      els.inputBandwidth.value = 20;
      els.numBandwidth.value = 20;
      els.inputUsers.value = 5;
      els.numUsers.value = 5;
      els.inputDynamic.checked = false;
      els.lambdaGroup.style.opacity = '0.45';
      els.inputPolicy.value = 'fair';

      const fixed = Array.from({ length: 5 }, (_, i) => ({
        role: 'Estudiante',
        deviceType: i % 2 === 0 ? 'computadora' : 'celular',
        activity: 'streaming',
        levelLabel: 'Alta',
        detail: 'Ejemplo Pág. 4 (8 Mbps)',
        demand: 8.0,
      }));
      sim.reset(fixed);
      selectedDeviceId = null;
      updateAllUI();
      return;
    }

    const sc = TEST_SCENARIOS.find((s) => s.id === id);
    if (!sc) return;

    sim.config.bandwidth = sc.bandwidth;
    sim.config.initialUsers = sc.users;
    sim.config.dynamicTraffic = sc.dynamic;
    sim.config.lambda = sc.lambda;

    els.inputBandwidth.value = sc.bandwidth;
    els.numBandwidth.value = sc.bandwidth;
    els.inputUsers.value = sc.users;
    els.numUsers.value = sc.users;
    els.inputDynamic.checked = sc.dynamic;
    els.lambdaGroup.style.opacity = sc.dynamic ? '1' : '0.45';
    els.inputLambda.value = sc.lambda;
    els.numLambda.value = sc.lambda;

    document.querySelectorAll('.bw-chip').forEach((c) => {
      c.classList.toggle('active', Number(c.dataset.bw) === sc.bandwidth);
    });

    sim.reset();
    sim.logEvent(`Escenario "${sc.name}" (${sc.users} disp., ${sc.bandwidth} Mbps)`);
    selectedDeviceId = null;
    updateAllUI();
  }

  document.querySelectorAll('#scenarioPresets .chip').forEach((btn) => {
    btn.addEventListener('click', () => applyScenarioById(btn.dataset.scenario));
  });

  // Lab quick controls
  els.toggleLinks.addEventListener('change', (e) => {
    labRenderer.showLinks = e.target.checked;
  });
  els.toggleLabels.addEventListener('change', (e) => {
    labRenderer.showLabels = e.target.checked;
  });

  els.btnAdd10.addEventListener('click', () => {
    const next = Math.min(500, sim.devices.length + 10);
    els.inputUsers.value = next;
    els.numUsers.value = next;
    sim.setTargetDeviceCount(next);
    updateAllUI();
  });

  els.btnRemove10.addEventListener('click', () => {
    const next = Math.max(0, sim.devices.length - 10);
    els.inputUsers.value = next;
    els.numUsers.value = next;
    sim.setTargetDeviceCount(next);
    updateAllUI();
  });

  // Inline Inspector
  els.insChangeActivity.addEventListener('change', (e) => {
    if (selectedDeviceId == null) return;
    sim.setDeviceActivity(selectedDeviceId, e.target.value);
    updateAllUI();
  });

  els.insDisconnect.addEventListener('click', () => {
    if (selectedDeviceId == null) return;
    sim.removeDevice(selectedDeviceId);
    selectedDeviceId = null;
    els.inputUsers.value = sim.devices.length;
    els.numUsers.value = sim.devices.length;
    updateAllUI();
  });

  els.insClose.addEventListener('click', () => {
    selectedDeviceId = null;
    labRenderer.selectedDeviceId = null;
    updateInspector();
  });

  function updateInspector() {
    const dev = sim.devices.find((d) => d.id === selectedDeviceId);
    if (!dev) {
      els.inlineInspector.classList.remove('visible');
      return;
    }
    els.inlineInspector.classList.add('visible');
    els.insCode.textContent = dev.code;
    els.insRoleType.textContent = `${dev.role} · ${dev.deviceType === 'computadora' ? 'PC' : 'Celular'}`;
    els.insDemand.textContent = `${dev.demand.toFixed(2)} Mbps`;
    els.insAssigned.textContent = `${dev.assigned.toFixed(2)} Mbps`;
    els.insAssigned.style.color = dev.assigned < dev.demand - 0.05 ? '#dc2626' : '#059669';
    els.insStatus.textContent = dev.status === 'esperando' ? 'Degradado' : 'Normal';
    els.insStatus.style.color = dev.status === 'esperando' ? '#dc2626' : '#059669';
    els.insChangeActivity.value = dev.activity;
  }

  // Modal Experimentación, Toma de Decisiones y Registro Técnico
  els.modalTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.modalTab;
      els.modalTabs.forEach((t) => t.classList.toggle('active', t === tab));
      els.modalPanes.forEach((p) =>
        p.classList.toggle('active', p.id === `modal-pane-${target}`)
      );
    });
  });

  function renderAssumptions() {
    if (!els.assumptionsList) return;
    els.assumptionsList.innerHTML = MODEL_ASSUMPTIONS.map(
      (txt, idx) => `<li><strong>Supuesto ${idx + 1}:</strong> ${txt}</li>`
    ).join('');
  }

  function applyScenarioConfig(sc) {
    pauseLoop();
    sim.config.bandwidth = sc.bandwidth;
    sim.config.initialUsers = sc.users;
    sim.config.dynamicTraffic = sc.dynamic ?? true;
    sim.config.lambda = sc.lambda ?? 0.5;
    sim.config.policy = sc.policy ?? 'fair';
    sim.config.demandScale = sc.demandScale ?? 1.0;
    if (sc.probs) {
      sim.config.probs = { ...sc.probs };
      syncProbSlidersUI();
    }

    els.inputBandwidth.value = sc.bandwidth;
    els.numBandwidth.value = sc.bandwidth;
    els.inputUsers.value = sc.users;
    els.numUsers.value = sc.users;
    els.inputDynamic.checked = sim.config.dynamicTraffic;
    els.lambdaGroup.style.opacity = sim.config.dynamicTraffic ? '1' : '0.45';
    els.inputLambda.value = sim.config.lambda;
    els.numLambda.value = sim.config.lambda;
    els.inputPolicy.value = sim.config.policy;
    els.inputDemandScale.value = sim.config.demandScale;
    els.numDemandScale.value = sim.config.demandScale;

    document.querySelectorAll('.bw-chip').forEach((c) => {
      c.classList.toggle('active', Number(c.dataset.bw) === sc.bandwidth);
    });

    sim.reset();
    sim.logEvent(`Escenario "${sc.name}" cargado (${sc.users} disp., ${sc.bandwidth} Mbps)`);
    selectedDeviceId = null;
    updateAllUI();
  }

  els.btnOpenModel.addEventListener('click', () => {
    renderAssumptions();
    if (lastExperimentResults.length === 0) {
      renderBenchmarks();
    }
    els.modelModal.classList.add('open');
  });
  els.btnCloseModel.addEventListener('click', () => {
    els.modelModal.classList.remove('open');
  });
  els.modelModal.addEventListener('click', (e) => {
    if (e.target === els.modelModal) els.modelModal.classList.remove('open');
  });
  els.btnRecalcBenchmarks.addEventListener('click', renderBenchmarks);

  els.btnAddCustomScenario.addEventListener('click', () => {
    const idx = customScenarios.length + 1;
    customScenarios.push({
      id: `custom_${idx}`,
      name: `Propuesto #${idx}`,
      category: 'Usuario',
      users: sim.config.initialUsers,
      bandwidth: sim.config.bandwidth,
      objective: 'Escenario propuesto desde configuración actual',
      dynamic: sim.config.dynamicTraffic,
      lambda: sim.config.lambda,
      demandScale: sim.config.demandScale,
      policy: sim.config.policy,
      probs: { ...sim.config.probs },
    });
    renderBenchmarks();
  });

  els.btnExportCsv.addEventListener('click', () => {
    if (lastExperimentResults.length === 0) return;
    const headers = [
      'Escenario',
      'Categoria',
      'Replicas',
      'Duracion_s',
      'Usuarios_N',
      'Capacidad_Mbps',
      'Politica',
      'Demanda_Media_Mbps',
      'Demanda_DE_Mbps',
      'Utilizacion_Media_Pct',
      'Utilizacion_DE_Pct',
      'Tiempo_Congestion_Pct',
      'Afectados_Prom',
      'Latencia_ms',
      'Perdida_Pct',
      'Estado',
    ];
    const lines = [headers.join(',')];
    for (const r of lastExperimentResults) {
      lines.push(
        [
          `"${r.name}"`,
          `"${r.category || 'Base'}"`,
          r.replicas,
          r.duration,
          r.users,
          r.bandwidth,
          r.policy,
          r.demandMean,
          r.demandStd,
          r.utilMean,
          r.utilStd,
          r.congestionPct,
          r.affectedMean,
          r.latencyMean,
          r.lossMean,
          r.state,
        ].join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'uninet_experimentos_replicas.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  function renderBenchmarks() {
    const replicas = Number(els.expReplicasSelect?.value || 15);
    const duration = Number(els.expDurationSelect?.value || 120);
    const allScenarios = [...TEST_SCENARIOS, ...PROPOSED_SCENARIOS, ...customScenarios];

    lastExperimentResults = allScenarios.map((sc) =>
      runScenarioReplications(sc, { replicas, duration })
    );

    if (els.expSummaryNote) {
      els.expSummaryNote.textContent = `Resultados estadísticos calculados sobre ${replicas} réplicas independientes de ${duration}s simulados cada una (${allScenarios.length} escenarios evaluados).`;
    }

    const rows = lastExperimentResults
      .map((res) => {
        const badgeCls =
          res.state === 'Congestión'
            ? 'pill-critical'
            : res.state === 'Degradación'
            ? 'pill-warning'
            : 'pill-normal';
        return `
        <tr>
          <td><strong>${res.name}</strong><div style="font-size:11px;color:var(--ink-soft);">${res.objective}</div></td>
          <td><span style="font-size:11px;color:var(--ink-muted);">${res.category || 'Base'}</span></td>
          <td class="mono">${res.users} / ${res.bandwidth}M</td>
          <td class="mono">${res.demandMean} ± ${res.demandStd} M</td>
          <td class="mono">${res.utilMean}% ± ${res.utilStd}%</td>
          <td class="mono">${res.congestionPct}%</td>
          <td class="mono">${res.affectedMean}</td>
          <td class="mono">${res.latencyMean} ms / ${res.lossMean}%</td>
          <td><span class="pill-status ${badgeCls}">${res.state}</span></td>
          <td><button class="btn btn-sm load-sc-btn" data-sc="${res.id}">Cargar</button></td>
        </tr>
      `;
      })
      .join('');
    els.benchmarkTableBody.innerHTML = rows;

    els.benchmarkTableBody.querySelectorAll('.load-sc-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const scObj = allScenarios.find((s) => s.id === btn.dataset.sc);
        if (scObj) applyScenarioConfig(scObj);
        els.modelModal.classList.remove('open');
      });
    });

    // Actualizar pestaña 6.2 Toma de Decisiones
    const recs = generateDecisionRecommendations(lastExperimentResults);
    if (els.recommendationsGrid) {
      els.recommendationsGrid.innerHTML = recs
        .map(
          (r) => `
          <div class="rec-card ${r.level}">
            <h4>${r.title}</h4>
            <div class="rec-metric">${r.metric}</div>
            <p>${r.recommendation}</p>
          </div>
        `
        )
        .join('');
    }
  }

  function updateKPIs() {
    const m = sim.latest;
    els.clockDisplay.textContent = `t = ${m.time}s / ${sim.config.duration}s`;
    els.kpiDemand.textContent = `${m.totalDemand.toFixed(1)} Mbps`;
    els.kpiDevicesLine.textContent = `${m.activeDevices} dispositivos · B = ${m.capacity} Mbps`;
    els.kpiConsumed.textContent = `${m.realConsumption.toFixed(1)} Mbps`;
    els.kpiAvailable.textContent = `Disponible: ${m.available.toFixed(1)} Mbps`;
    els.kpiUtil.textContent = `${m.utilization.toFixed(1)}%`;
    els.kpiSaturation.textContent = `Exceso saturación: ${m.saturationExcess.toFixed(1)}%`;

    els.kpiStateBadge.textContent = m.congestionState;
    els.kpiStateBadge.className = `pill-status pill-${m.congestionLevel}`;
    els.kpiLatency.textContent = `${m.responseTimeMs} ms`;
    els.kpiImpactSub.textContent = `${m.affectedUsers} afectados · ${m.simulatedLoss.toFixed(1)}% pérdida`;

    els.cntWeb.textContent = m.byActivity.web.count;
    els.cntStreaming.textContent = m.byActivity.streaming.count;
    els.cntVideoconf.textContent = m.byActivity.videoconf.count;
    els.cntDownload.textContent = m.byActivity.download.count;
    els.cntAffected.textContent = m.affectedUsers;
  }

  function updateDevicesTableAndLogs() {
    els.tableCountBadge.textContent = `${sim.devices.length} dispositivos`;
    const rows = [...sim.devices]
      .sort((a, b) => b.demand - a.demand)
      .slice(0, 60)
      .map((d) => {
        const act = ACTIVITIES[d.activity];
        const throttled = d.assigned < d.demand - 0.05;
        return `
          <tr>
            <td class="mono">${d.code}</td>
            <td>${d.deviceType === 'computadora' ? 'PC' : 'Celular'}</td>
            <td><span class="dot" style="background:${act.color};margin-right:6px;"></span>${act.shortName}</td>
            <td class="mono">${d.demand.toFixed(2)} Mbps</td>
            <td class="mono" style="color:${throttled ? 'var(--crit)' : 'var(--ok)'};">${d.assigned.toFixed(2)} Mbps</td>
            <td><span class="pill-status ${throttled ? 'pill-critical' : 'pill-normal'}">${throttled ? 'Degradado' : 'Normal'}</span></td>
          </tr>
        `;
      })
      .join('');
    els.devicesTableBody.innerHTML = rows;

    els.eventsFeed.innerHTML = sim.events
      .slice(0, 25)
      .map(
        (ev) => `
        <div class="event-row ${ev.type || ''}">
          <span class="mono" style="color:var(--ink-soft);font-weight:700;">t=${ev.time}s</span>
          <span>${ev.message}</span>
        </div>`
      )
      .join('');
  }

  function updateAllUI() {
    updateKPIs();
    labRenderer.update(sim.devices, sim.latest);
    chartsRenderer.render(sim);
    updateInspector();
    updateDevicesTableAndLogs();
  }

  syncProbSlidersUI();
  updateAllUI();
})(window);
