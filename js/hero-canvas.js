(() => {
  const canvas = document.getElementById("hero-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const azmEl = document.getElementById("hud-azm");
  const elvEl = document.getElementById("hud-elv");
  const scanEl = document.getElementById("hud-scan");

  let width = 0;
  let height = 0;
  let time = 0;
  let targetNx = 0.15;
  let targetNy = 0;
  let smoothNx = 0.15;
  let smoothNy = 0;
  let scrollRatio = 0;

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Deterministic 3D LiDAR point cloud on ground + mid-plane
  const cloudPoints = [];
  for (let ring = 2; ring <= 14; ring++) {
    const count = 24 + ring * 3;
    for (let i = 0; i < count; i++) {
      const theta = (i / count) * Math.PI * 2;
      const r = ring * 0.95;
      const yOffset = ((ring * 7 + i * 13) % 10) * 0.015;
      cloudPoints.push({
        x: Math.cos(theta) * r,
        z: Math.sin(theta) * r,
        y: -0.9 + yOffset,
        ring
      });
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.parentElement.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("pointermove", (e) => {
    targetNx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
    targetNy = e.clientY / Math.max(1, window.innerHeight) - 0.5;
  }, { passive: true });

  window.addEventListener("scroll", () => {
    const heroH = Math.max(1, canvas.parentElement.offsetHeight);
    scrollRatio = Math.min(1, Math.max(0, window.scrollY / heroH));
  }, { passive: true });

  function project(x, y, z, camYaw, camPitch, fov, cx, cy) {
    // Rotate around Y (yaw)
    const cosY = Math.cos(camYaw);
    const sinY = Math.sin(camYaw);
    const rx = x * cosY - z * sinY;
    const rz = x * sinY + z * cosY;

    // Rotate around X (pitch)
    const cosP = Math.cos(camPitch);
    const sinP = Math.sin(camPitch);
    const ry = y * cosP - rz * sinP;
    const fz = y * sinP + rz * cosP + 11.5;

    if (fz <= 0.6) return null;
    const scale = fov / fz;
    return {
      x: cx + rx * scale,
      y: cy - ry * scale,
      depth: fz,
      scale
    };
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);

    smoothNx += (targetNx - smoothNx) * 0.06;
    smoothNy += (targetNy - smoothNy) * 0.06;

    const cx = width * (width < 768 ? 0.55 : 0.72) + smoothNx * 48;
    const cy = height * 0.52 + smoothNy * 24 - scrollRatio * 80;
    const fov = Math.min(width, 1200) * 0.62;
    const camYaw = smoothNx * 0.42 + time * 0.06;
    const camPitch = 0.24 + smoothNy * 0.14 + scrollRatio * 0.12;

    if (azmEl) azmEl.textContent = `${(smoothNx * 45).toFixed(1)}°`;
    if (elvEl) elvEl.textContent = `${(camPitch * 57.3).toFixed(1)}°`;
    if (scanEl) scanEl.textContent = `${Math.round(((time * 40) % 360)).toString().padStart(3, "0")}°`;

    // 1. Perspective horizon lane rays
    ctx.lineWidth = 1;
    for (let lane = -4; lane <= 4; lane++) {
      const p1 = project(lane * 1.4, -0.95, -6, camYaw * 0.35, camPitch, fov, cx, cy);
      const p2 = project(lane * 1.4, -0.95, 16, camYaw * 0.35, camPitch, fov, cx, cy);
      if (!p1 || !p2) continue;
      ctx.strokeStyle = lane === 0 ? "rgba(125, 211, 252, 0.18)" : "rgba(255, 255, 255, 0.05)";
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    // 2. Sweeping distance contour arcs
    for (let w = 0; w < 6; w++) {
      const phase = (time * 0.28 + w / 6) % 1;
      const zPos = 16 - phase * 22;
      const left = project(-7.5, -0.95, zPos, camYaw * 0.35, camPitch, fov, cx, cy);
      const right = project(7.5, -0.95, zPos, camYaw * 0.35, camPitch, fov, cx, cy);
      if (!left || !right) continue;
      ctx.strokeStyle = `rgba(243, 245, 248, ${(1 - phase) * 0.14})`;
      ctx.beginPath();
      ctx.moveTo(left.x, left.y);
      ctx.lineTo(right.x, right.y);
      ctx.stroke();
    }

    // 3. 3D LiDAR point cloud with rotating laser sweep
    const beamAngle = (time * 1.35) % (Math.PI * 2);
    for (const pt of cloudPoints) {
      const p = project(pt.x, pt.y, pt.z, camYaw, camPitch, fov, cx, cy);
      if (!p || p.x < -10 || p.x > width + 10 || p.y < -10 || p.y > height + 10) continue;

      const angle = Math.atan2(pt.z, pt.x) + Math.PI;
      const diff = Math.abs(((angle - beamAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const inBeam = diff < 0.42;

      if (inBeam) {
        ctx.fillStyle = `rgba(125, 211, 252, ${Math.max(0.15, 0.85 - pt.ring * 0.045)})`;
        ctx.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4);
      } else {
        ctx.fillStyle = `rgba(243, 245, 248, ${Math.max(0.04, 0.24 - pt.ring * 0.012)})`;
        ctx.fillRect(p.x - 0.75, p.y - 0.75, 1.5, 1.5);
      }
    }

    // 4. Planned ego-vehicle trajectory spline
    ctx.strokeStyle = "rgba(125, 211, 252, 0.52)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let started = false;
    for (let s = 0; s <= 20; s++) {
      const frac = s / 20;
      const x = Math.sin(frac * 1.4 + smoothNx * 1.8) * 1.1;
      const z = -2.5 + frac * 11.5;
      const p = project(x, -0.88, z, camYaw * 0.5, camPitch, fov, cx, cy);
      if (!p) continue;
      if (!started) {
        ctx.moveTo(p.x, p.y);
        started = true;
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.stroke();

    // 5. Target perception reticle (subtle 3D bounding marker)
    const targetP = project(1.8 + smoothNx * 1.2, -0.35, 3.8, camYaw * 0.65, camPitch, fov, cx, cy);
    if (targetP) {
      const boxW = Math.max(26, 2.8 * targetP.scale * 0.16);
      const boxH = Math.max(18, 1.6 * targetP.scale * 0.16);
      const bx = targetP.x - boxW / 2;
      const by = targetP.y - boxH / 2;

      ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, boxW, boxH);

      // Crimson corner tick
      ctx.fillStyle = "rgba(220, 38, 38, 0.85)";
      ctx.fillRect(bx - 1, by - 1, 4, 4);
    }

    if (!prefersReducedMotion) {
      time += 0.016;
      requestAnimationFrame(draw);
    }
  }

  window.addEventListener("resize", resize);
  resize();
  draw();
})();
