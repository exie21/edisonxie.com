(() => {
  // 1. Scroll-spy for Table of Contents
  const tocLinks = document.querySelectorAll(".toc-link");
  const sections = Array.from(tocLinks)
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  if (sections.length) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = `#${entry.target.id}`;
            tocLinks.forEach((l) => {
              l.classList.toggle("active", l.getAttribute("href") === id);
            });
          }
        });
      },
      { rootMargin: "-20% 0px -65% 0px" }
    );
    sections.forEach((sec) => spy.observe(sec));
  }

  // 2. Interactive Data-Flow Diagram (Node Inspector)
  const dfInfoEl = document.getElementById("df-inspector");

  const nodeDetails = {
    globalroute: "High Planner — Global A* route waypoints streamed from the HD-map route planner.",
    loc: "Localization & Health — Local east-north origin, heading, vehicle speed, and GNSS localization confidence.",
    perc: "Object & Stop-Line Detections — Classified road users, obstacles, and stop-bar distance estimates.",
    lanes: "Lane Perception — Detected left/right lane boundaries projected onto the upcoming route.",
    selector: "Route Tracker & Projection — Converts geographic waypoints to local east-north coordinates and tracks route progress.",
    scene: "Scene Encoder & Memory — Evaluates corridor thresholds, persists detections across sensor dropouts, and enforces stop holds.",
    bounds: "Lane Boundary Manager — Fuses visual lane detections with trusted corridor bounds and vehicle clearance margins.",
    constraints: "Behavior Constraints — Combines stop targets, posted speed-limit caps, lateral lane bounds, and adaptive cruise control.",
    search: "Candidate Search — Evaluates longitudinal speed and lateral offset candidates across a 3.0 s lookahead horizon.",
    curve: "Curve-Speed Cap & Rate Limiter — Previews upcoming route curvature under a lateral acceleration limit before ramping speed.",
    builder: "Trajectory Builder — Generates smooth continuous-curvature path and speed samples for downstream control.",
    mpc: "Low-Level MPC Controller — Tracks the planner's reference trajectory and outputs throttle, brake, and steering commands."
  };

  document.querySelectorAll(".df-node").forEach((node) => {
    node.addEventListener("click", () => {
      document.querySelectorAll(".df-node").forEach((n) => n.setAttribute("data-selected", "false"));
      node.setAttribute("data-selected", "true");
      const key = node.dataset.node;
      if (dfInfoEl && nodeDetails[key]) {
        dfInfoEl.textContent = nodeDetails[key];
      }
    });
  });

  // 3. Interactive Second Figure: Top-Down Barrel Avoidance + Curve Speed Plot
  const barrelSlider = document.getElementById("barrel-offset-slider");
  const barrelReadout = document.getElementById("barrel-readout");
  const barrelSvg = document.getElementById("barrel-svg");

  const radiusSlider = document.getElementById("curve-radius-slider");
  const radiusReadout = document.getElementById("curve-readout");
  const curveSvg = document.getElementById("curve-svg");

  function renderBarrelFigure() {
    if (!barrelSvg || !barrelSlider) return;
    // Barrel y offset relative to centerline in meters (-1.0 right to +1.2 left)
    const obsMeters = parseFloat(barrelSlider.value);
    // Map meters to SVG y (centerline y = 130, 1m = 38px; positive left = up in SVG)
    const cy = 130;
    const scale = 38;
    const dMinM = -1.1; // right bound
    const dMaxM = 1.1;  // left bound
    const cMinM = 0.85; // clearance threshold

    const yMinBound = cy - dMaxM * scale; // top line (left bound)
    const yMaxBound = cy - dMinM * scale; // bottom line (right bound)
    const obsX = 240;
    const obsY = cy - obsMeters * scale;

    // Choose feasible candidate: try nudging away from barrel, check bounds & cMin
    const candLeftM = obsMeters + cMinM + 0.12;
    const candRightM = obsMeters - cMinM - 0.12;

    let selectedM = null;
    if (candLeftM <= dMaxM && candRightM >= dMinM) {
      selectedM = Math.abs(candLeftM) <= Math.abs(candRightM) ? candLeftM : candRightM;
    } else if (candLeftM <= dMaxM) {
      selectedM = candLeftM;
    } else if (candRightM >= dMinM) {
      selectedM = candRightM;
    }

    const feasible = selectedM !== null;
    const rejectedM = feasible ? (selectedM > 0 ? Math.min(dMaxM + 0.35, obsMeters - 0.35) : Math.max(dMinM - 0.35, obsMeters + 0.35)) : 0;

    if (barrelReadout) {
      barrelReadout.textContent = feasible
        ? `Obstacle d_obs=${obsMeters.toFixed(2)}m · Selected d*=${selectedM.toFixed(2)}m`
        : `Obstacle d_obs=${obsMeters.toFixed(2)}m · No feasible offset → Stop fallback`;
    }

    // Build cubic smoothstep trajectory from x=50 to x=250 (L_shift = 8m -> 200px)
    const shiftStartX = 50;
    const shiftEndX = 260;
    let pathD = `M 20 ${cy} L ${shiftStartX} ${cy}`;
    const targetY = feasible ? cy - selectedM * scale : cy;
    for (let i = 1; i <= 24; i++) {
      const u = i / 24;
      const smooth = 3 * u * u - 2 * u * u * u;
      const px = shiftStartX + u * (shiftEndX - shiftStartX);
      const py = cy + (targetY - cy) * smooth;
      pathD += ` L ${px.toFixed(1)} ${py.toFixed(1)}`;
    }
    pathD += ` L 410 ${targetY.toFixed(1)}`;

    const stopX = obsX - 58;
    const rejY = cy - rejectedM * scale;

    barrelSvg.innerHTML = `
      <!-- Lane Corridor -->
      <rect x="20" y="${yMinBound}" width="390" height="${yMaxBound - yMinBound}" fill="rgba(125,211,252,0.04)" />
      <!-- Left & Right Lane Boundaries -->
      <line x1="20" y1="${yMinBound}" x2="410" y2="${yMinBound}" stroke="rgba(243,245,248,0.4)" stroke-width="1.5"/>
      <line x1="20" y1="${yMaxBound}" x2="410" y2="${yMaxBound}" stroke="rgba(243,245,248,0.4)" stroke-width="1.5"/>
      <!-- Centerline -->
      <line x1="20" y1="${cy}" x2="410" y2="${cy}" stroke="rgba(255,255,255,0.2)" stroke-dasharray="5 5" stroke-width="1"/>

      <!-- Labels d_max & d_min -->
      <text x="26" y="${yMinBound - 7}" fill="#8B94A5" font-family="JetBrains Mono, monospace" font-size="10">d_max (+1.10 m left bound)</text>
      <text x="26" y="${yMaxBound + 14}" fill="#8B94A5" font-family="JetBrains Mono, monospace" font-size="10">d_min (-1.10 m right bound)</text>

      <!-- L_shift span bracket -->
      <line x1="${shiftStartX}" y1="226" x2="${shiftEndX}" y2="226" stroke="#7DD3FC" stroke-width="1"/>
      <line x1="${shiftStartX}" y1="221" x2="${shiftStartX}" y2="231" stroke="#7DD3FC" stroke-width="1"/>
      <line x1="${shiftEndX}" y1="221" x2="${shiftEndX}" y2="231" stroke="#7DD3FC" stroke-width="1"/>
      <text x="${(shiftStartX + shiftEndX) / 2}" y="242" text-anchor="middle" fill="#7DD3FC" font-family="JetBrains Mono, monospace" font-size="10">L_shift = 8.0 m (cubic smoothstep)</text>

      <!-- Clearance c_min zone around barrel -->
      <circle cx="${obsX}" cy="${obsY}" r="${cMinM * scale}" fill="rgba(220,38,38,0.09)" stroke="rgba(220,38,38,0.5)" stroke-dasharray="3 3"/>
      <line x1="${obsX}" y1="${obsY}" x2="${obsX}" y2="${obsY - cMinM * scale}" stroke="rgba(220,38,38,0.8)" stroke-width="1"/>
      <text x="${obsX + 6}" y="${obsY - (cMinM * scale) / 2}" fill="#FCA5A5" font-family="JetBrains Mono, monospace" font-size="9.5">c_min</text>

      <!-- Rejected Candidate Offset -->
      <line x1="${shiftStartX}" y1="${cy}" x2="${obsX}" y2="${rejY}" stroke="rgba(220,38,38,0.5)" stroke-dasharray="3 3" stroke-width="1.2"/>
      <circle cx="${obsX}" cy="${rejY}" r="3.5" fill="#DC2626"/>
      <text x="${obsX + 8}" y="${rejY + 3}" fill="#FCA5A5" font-family="JetBrains Mono, monospace" font-size="9.5">Rejected candidate</text>

      <!-- Barrel / Cone Obstacle -->
      <rect x="${obsX - 9}" y="${obsY - 9}" width="18" height="18" fill="#DC2626" stroke="#F3F5F8" stroke-width="1"/>
      <text x="${obsX}" y="${obsY + 22}" text-anchor="middle" fill="#F3F5F8" font-family="JetBrains Mono, monospace" font-size="9.5">BARREL</text>

      <!-- Selected Smooth Trajectory or Stop Fallback -->
      ${
        feasible
          ? `<path d="${pathD}" fill="none" stroke="#7DD3FC" stroke-width="2.5"/>
             <circle cx="${shiftEndX}" cy="${targetY}" r="3.5" fill="#7DD3FC"/>`
          : `<line x1="20" y1="${cy}" x2="${stopX}" y2="${cy}" stroke="#DC2626" stroke-width="2.5"/>
             <line x1="${stopX}" y1="${cy - 18}" x2="${stopX}" y2="${cy + 18}" stroke="#DC2626" stroke-width="2"/>
             <text x="${stopX - 6}" y="${cy - 22}" text-anchor="end" fill="#FCA5A5" font-family="JetBrains Mono, monospace" font-size="10">STOP FALLBACK</text>`
      }

      <!-- Ego Vehicle -->
      <rect x="26" y="${cy - 11}" width="32" height="22" fill="#0B0D12" stroke="#F3F5F8" stroke-width="1.5"/>
      <text x="42" y="${cy + 3.5}" text-anchor="middle" fill="#F3F5F8" font-family="JetBrains Mono, monospace" font-size="9">EGO</text>
    `;
  }

  function renderCurveFigure() {
    if (!curveSvg || !radiusSlider) return;
    const radius = parseFloat(radiusSlider.value); // meters (e.g. 6 to 25)
    const ayMax = 1.4; // m/s^2 configured lateral accel limit
    const vCap = Math.min(11.0, Math.sqrt(ayMax * radius));
    const vCruise = 8.94; // ~20 mph cruise target
    const vRefPeak = Math.min(vCruise, vCap);

    if (radiusReadout) {
      const mph = (vCap * 2.23694).toFixed(1);
      radiusReadout.textContent = `R = ${radius.toFixed(0)} m · ay_max = 1.4 m/s² → Curve cap = ${vCap.toFixed(2)} m/s (${mph} mph)`;
    }

    // Plot coordinates: x in [52, 405], y in [28, 200] representing 0..10 m/s
    const x0 = 52;
    const x1 = 405;
    const yBottom = 200;
    const yTop = 28;
    const maxV = 10.0;
    const vToY = (v) => yBottom - (Math.min(maxV, Math.max(0, v)) / maxV) * (yBottom - yTop);

    // Build curve cap profile across preview distance (dip in middle where curve peaks)
    const capPts = [];
    const refPts = [];
    const egoPts = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      const px = x0 + t * (x1 - x0);
      // Gaussian curvature zone centered at t = 0.52
      const bend = Math.exp(-Math.pow((t - 0.52) / 0.22, 2));
      const localCap = vCruise - (vCruise - vCap) * bend;
      const clampedCap = Math.min(vCruise, localCap);
      const refV = Math.min(vCruise, clampedCap + 0.15 * (1 - bend));
      // Ego tracks smoothly with slight lag
      const egoBend = Math.exp(-Math.pow((t - 0.56) / 0.24, 2));
      const egoV = Math.min(vCruise - 0.2, vCruise - (vCruise - vRefPeak) * egoBend + 0.25);

      capPts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${vToY(clampedCap).toFixed(1)}`);
      refPts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${vToY(refV).toFixed(1)}`);
      egoPts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${vToY(egoV).toFixed(1)}`);
    }

    const yCapPeak = vToY(vCap);

    curveSvg.innerHTML = `
      <!-- Horizontal speed grid lines (0, 5, 10 m/s) -->
      <line x1="${x0}" y1="${yTop}" x2="${x1}" y2="${yTop}" stroke="rgba(255,255,255,0.08)"/>
      <line x1="${x0}" y1="${vToY(5)}" x2="${x1}" y2="${vToY(5)}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 3"/>
      <line x1="${x0}" y1="${yBottom}" x2="${x1}" y2="${yBottom}" stroke="rgba(255,255,255,0.22)"/>
      <line x1="${x0}" y1="${yTop}" x2="${x0}" y2="${yBottom}" stroke="rgba(255,255,255,0.22)"/>

      <text x="${x0 - 8}" y="${yTop + 4}" text-anchor="end" fill="#8B94A5" font-family="JetBrains Mono, monospace" font-size="9.5">10</text>
      <text x="${x0 - 8}" y="${vToY(5) + 4}" text-anchor="end" fill="#8B94A5" font-family="JetBrains Mono, monospace" font-size="9.5">5</text>
      <text x="${x0 - 8}" y="${yBottom + 4}" text-anchor="end" fill="#8B94A5" font-family="JetBrains Mono, monospace" font-size="9.5">0 m/s</text>

      <!-- Peak cap reference line -->
      <line x1="${x0}" y1="${yCapPeak.toFixed(1)}" x2="${x1}" y2="${yCapPeak.toFixed(1)}" stroke="rgba(220,38,38,0.4)" stroke-dasharray="4 4"/>

      <!-- Computed curve cap -->
      <path d="${capPts.join(" ")}" fill="none" stroke="#DC2626" stroke-width="1.8" stroke-dasharray="5 3"/>
      <!-- Planner reference speed -->
      <path d="${refPts.join(" ")}" fill="none" stroke="#7DD3FC" stroke-width="2.4"/>
      <!-- Ego speed -->
      <path d="${egoPts.join(" ")}" fill="none" stroke="#F3F5F8" stroke-width="1.8"/>

      <!-- Legend -->
      <g font-family="JetBrains Mono, monospace" font-size="9.5">
        <line x1="66" y1="226" x2="84" y2="226" stroke="#7DD3FC" stroke-width="2.4"/>
        <text x="89" y="229" fill="#F3F5F8">Planner Ref Speed</text>

        <line x1="204" y1="226" x2="222" y2="226" stroke="#F3F5F8" stroke-width="1.8"/>
        <text x="227" y="229" fill="#8B94A5">Ego Speed</text>

        <line x1="302" y1="226" x2="320" y2="226" stroke="#DC2626" stroke-width="1.8" stroke-dasharray="4 2"/>
        <text x="325" y="229" fill="#FCA5A5">Curve Cap</text>
      </g>
    `;
  }

  if (barrelSlider) {
    barrelSlider.addEventListener("input", renderBarrelFigure);
    renderBarrelFigure();
  }
  if (radiusSlider) {
    radiusSlider.addEventListener("input", renderCurveFigure);
    renderCurveFigure();
  }
})();
