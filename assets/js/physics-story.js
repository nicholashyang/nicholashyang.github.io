(() => {
  const story = document.querySelector(".physics-story");
  if (!story) return;

  const timeline = story.querySelector(".physics-chapters");
  const chapters = [...timeline.querySelectorAll(".physics-chapter")];
  const links = [...story.querySelectorAll(".physics-nav a")];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Fixed-mass, massless partonic approximation for virtual-photon exchange.
  const pairMass = 20;
  const maxPt = pairMass / 2;
  const binCount = 10;
  const examplePt = maxPt * Math.sqrt(1 - 0.6 ** 2);
  const sample = makeSample(160);
  const fullHistogram = histogram(sample.length);
  const maxCount = Math.ceil(Math.max(...fullHistogram) / 10) * 10;
  const histogramPlot = { left: 0.15, right: 0.9, top: 0.22, bottom: 0.78 };
  const trainingSample = makeTrainingSample(80);
  const model = trainClassifier(trainingSample);
  let selectedBin = 8;
  let signalThreshold = 0.5;

  function seededRandom(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function makeSample(size) {
    const random = seededRandom(151);
    const accepted = [];
    while (accepted.length < size) {
      const cosine = 2 * random() - 1;
      if (random() * 2 > 1 + cosine ** 2) continue;
      const pt = maxPt * Math.sqrt(1 - cosine ** 2);
      const bin = Math.min(binCount - 1, Math.floor(pt / maxPt * binCount));
      accepted.push({ cosine, bin });
    }
    return accepted;
  }

  function histogram(total) {
    const bins = Array(binCount).fill(0);
    for (let index = 0; index < total; index += 1) {
      bins[sample[index].bin] += Math.min(1, total - index);
    }
    return bins;
  }

  const clamp = (value) => Math.max(0, Math.min(1, value));
  const mix = (start, end, amount) => start + (end - start) * amount;

  function makeTrainingSample(size) {
    const random = seededRandom(281);
    const spread = () => 0.34 * (random() + random() + random() + random() - 2);
    return Array.from({ length: size }, (_, index) => {
      const signal = index % 2 === 0;
      const isolation = Math.min(0.98, Math.max(0.02, (signal ? 0.68 : 0.36) + spread()));
      const quality = Math.min(0.98, Math.max(0.02, (signal ? 0.67 : 0.40) + spread()));
      return { isolation, quality, signal };
    });
  }

  function trainClassifier(events) {
    let weightIsolation = 0;
    let weightQuality = 0;
    let bias = 0;
    for (let epoch = 0; epoch < 180; epoch += 1) {
      let isolationGradient = 0;
      let qualityGradient = 0;
      let biasGradient = 0;
      for (const { isolation, quality, signal } of events) {
        const x = isolation - 0.5;
        const y = quality - 0.5;
        const score = bias + weightIsolation * x + weightQuality * y;
        const error = Number(signal) - 1 / (1 + Math.exp(-score));
        biasGradient += error;
        isolationGradient += error * x;
        qualityGradient += error * y;
      }
      const learningRate = 0.7 / events.length;
      bias += learningRate * biasGradient;
      weightIsolation += learningRate * isolationGradient;
      weightQuality += learningRate * qualityGradient;
    }
    return { bias, weightIsolation, weightQuality };
  }

  function ease(value) {
    const fraction = clamp(value);
    return fraction * fraction * (3 - 2 * fraction);
  }

  function createPainter(canvas, context, index) {
    let width;
    let height;

    function text(label, x, y, color, size, align = "center") {
      context.fillStyle = color;
      context.font = '500 ' + size + 'px "IBM Plex Mono", monospace';
      context.textAlign = align;
      context.textBaseline = "middle";
      context.fillText(label, x * width, y * height);
    }

    function circle(x, y, radius, color, fill = false) {
      context.beginPath();
      context.arc(x * width, y * height, radius, 0, Math.PI * 2);
      if (fill) {
        context.fillStyle = color;
        context.fill();
      } else {
        context.strokeStyle = color;
        context.stroke();
      }
    }

    function line(x1, y1, x2, y2, color, weight = 1) {
      context.beginPath();
      context.moveTo(x1 * width, y1 * height);
      context.lineTo(x2 * width, y2 * height);
      context.strokeStyle = color;
      context.lineWidth = weight;
      context.stroke();
    }

    function fermionArrow(from, to, color) {
      const x = (from[0] + to[0]) * width / 2;
      const y = (from[1] + to[1]) * height / 2;
      const angle = Math.atan2((to[1] - from[1]) * height, (to[0] - from[0]) * width);
      context.save();
      context.translate(x, y);
      context.rotate(angle);
      context.beginPath();
      context.moveTo(5, 0);
      context.lineTo(-5, -4);
      context.lineTo(-5, 4);
      context.closePath();
      context.fillStyle = color;
      context.fill();
      context.restore();
    }

    function drawField(progress, opacity, labelSize, collapse = 0) {
      const span = Math.min(width * 0.35, height * 0.52);
      const rotation = mix(0.50, 0.31, progress);
      const cs = Math.cos(rotation);
      const sn = Math.sin(rotation);
      const centerX = mix(width * 0.52, width * 0.35, collapse);
      const centerY = height * 0.57;
      const zoom = mix(1, 0.42, collapse);
      const columns = 24;
      const rows = 18;

      function project(u, v, flat = false) {
        const wave = Math.sin(5 * u - 2.8 * progress + 1.6 * v)
          * Math.exp(-0.8 * (u ** 2 + v ** 2));
        const amplitude = flat ? 0 : wave * mix(0.44, 0.68, progress) * (1 - collapse);
        const x = u * cs - v * sn;
        const z = u * sn + v * cs;
        const perspective = 4.4 / (4.4 + z);
        return [
          centerX + x * perspective * span * zoom,
          centerY + (z * 0.42 - amplitude) * perspective * span * zoom,
        ];
      }

      const grid = Array.from({ length: rows + 1 }, (_, row) =>
        Array.from({ length: columns + 1 }, (_, column) =>
          project(mix(-1.15, 1.15, column / columns), mix(-0.88, 0.88, row / rows))));

      function trace(points, color, alpha, stroke = true) {
        context.beginPath();
        context.moveTo(...points[0]);
        for (let i = 1; i < points.length; i += 1) context.lineTo(...points[i]);
        context.globalAlpha = opacity * alpha;
        if (stroke) {
          context.strokeStyle = color;
          context.stroke();
        } else {
          context.closePath();
          context.fillStyle = color;
          context.fill();
        }
      }

      context.lineWidth = 1;
      trace([project(-1.3, -1.0, true), project(1.3, -1.0, true), project(1.3, 1.0, true),
        project(-1.3, 1.0, true), project(-1.3, -1.0, true)], palette.line, 0.64);
      for (let row = 0; row < rows; row += 1) {
        trace([...grid[row], ...grid[row + 1].slice().reverse()], palette.cool, 0.07, false);
        trace(grid[row], palette.cool, row % 3 === 0 ? 0.78 : 0.34);
      }
      for (let column = 0; column <= columns; column += 2) {
        trace(grid.map((row) => row[column]), palette.cool, 0.43);
      }
      context.lineWidth = 1.5;
      trace(grid[9], palette.warm, 0.92);

      context.globalAlpha = opacity * (1 - collapse);
      text("Field component · schematic", 0.52, 0.06, palette.muted, labelSize);
      text("q", 0.15, 0.68, palette.cool, labelSize + 3);
      text("q̄", 0.15, 0.81, palette.warm, labelSize + 3);
    }

    function drawDiagram(reveal, opacity, labelSize) {
      const left = mix(0.48, 0.35, ease(reveal));
      const right = 1 - left;
      const axis = 0.50;
      const armEnds = [
        [0.16, 0.27, "q"], [0.16, 0.73, "q̄"],
        [0.84, 0.27, "μ⁻"], [0.84, 0.73, "μ⁺"],
      ];

      armEnds.forEach(([x, y, label], index) => {
        const color = index % 2 === 0 ? palette.cool : palette.warm;
        const incoming = index < 2;
        const vertex = incoming ? left : right;
        const tip = ease((reveal - (incoming ? 0 : 0.34)) / (incoming ? 0.43 : 0.52));
        const start = incoming ? [x, y] : [vertex, axis];
        const end = incoming ? [vertex, axis] : [x, y];
        context.globalAlpha = opacity * ease(reveal * 5);
        line(...start, mix(start[0], end[0], tip), mix(start[1], end[1], tip), color, 1.8);
        context.globalAlpha = opacity * ease((tip - 0.50) * 2);
        if (index === 0 || index === 2) fermionArrow(start, end, color);
        else fermionArrow(end, start, color);
        circle(x, y, 3.2, color, true);
        text(label, x, y + (index % 2 === 0 ? -0.095 : 0.095), color, labelSize + 3);
      });

      const wave = ease((reveal - 0.20) / 0.58);
      context.globalAlpha = opacity * wave;
      context.beginPath();
      for (let point = 0; point <= 56; point += 1) {
        const fraction = (point / 56) * wave;
        const x = mix(left, right, fraction) * width;
        const y = axis * height + Math.sin(fraction * Math.PI * 14) * 5.5;
        if (point === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.strokeStyle = palette.text;
      context.lineWidth = 1.6;
      context.stroke();
      text("γ*  Virtual photon", 0.50, 0.20, palette.text, labelSize);

      context.globalAlpha = opacity * ease(reveal * 3);
      circle(left, axis, 4.2, palette.cool, true);
      context.globalAlpha = opacity * wave;
      circle(right, axis, 4.2, palette.warm, true);
    }

    function drawEventTracks(reveal, opacity) {
      const radius = Math.min(width * 0.31, height * 0.40);
      const originX = 0.5;
      const originY = 0.50;
      const events = sample.slice(0, 18);

      events.forEach(({ cosine }, index) => {
        const length = radius * ease(reveal * 1.45 - index / 30);
        const angle = Math.acos(cosine);
        const dx = Math.cos(angle) * length / width;
        const dy = Math.sin(angle) * length / height;
        context.globalAlpha = opacity * (index < 4 ? 0.64 : 0.22);
        line(originX - dx, originY - dy, originX, originY, palette.cool, 1.3);
        line(originX, originY, originX + dx, originY + dy, palette.warm, 1.3);
        circle(originX - dx, originY - dy, 2.2, palette.cool, true);
        circle(originX + dx, originY + dy, 2.2, palette.warm, true);
      });
      context.globalAlpha = opacity;
      circle(originX, originY, 4, palette.text, true);
    }

    function drawMonteCarlo(reveal, opacity, labelSize) {
      const { left, right, bottom, top } = histogramPlot;
      const sampleCount = sample.length * reveal;
      const bins = histogram(sampleCount);
      const binWidth = (right - left) / bins.length;
      const peakHeight = bottom - top;

      context.globalAlpha = opacity * 0.15;
      context.fillStyle = palette.warm;
      context.fillRect((left + selectedBin * binWidth) * width, top * height, binWidth * width, peakHeight * height);
      context.globalAlpha = opacity;
      text("Events", left, 0.12, palette.muted, labelSize, "left");
      text(String(Math.floor(sampleCount)) + " sampled", right, 0.12, palette.cool, labelSize, "right");
      line(left, top, left, bottom, palette.line);
      line(left, bottom, right, bottom, palette.line);
      line(left, top, right, top, palette.line);
      text(String(maxCount), left - 0.025, top, palette.muted, labelSize, "right");
      text("0", left, bottom + 0.065, palette.muted, labelSize);
      text(String(maxPt), right, bottom + 0.065, palette.muted, labelSize);
      text("Muon pₜ (GeV)", 0.52, 0.91, palette.text, labelSize);

      bins.forEach((entries, index) => {
        const x = left + binWidth * index;
        const barHeight = peakHeight * entries / maxCount * height;
        context.fillStyle = index === selectedBin ? palette.warm : palette.cool;
        context.globalAlpha = opacity * (index === selectedBin ? 0.95 : 0.76);
        context.fillRect(x * width + 1.5, bottom * height - barHeight, binWidth * width - 3, barHeight);
      });
    }

    function drawDetector(reveal, opacity, labelSize) {
      const x = 0.5;
      const y = 0.46;
      const radius = Math.min(width * 0.31, height * 0.365);
      const layers = [0.3, 0.5, 0.7, 0.89];
      context.globalAlpha = opacity;
      context.lineWidth = 1;
      circle(x, y, radius, palette.line);
      for (const layer of layers) circle(x, y, layer * radius, palette.line);
      context.setLineDash([2, 5]);
      circle(x, y, radius * 1.09, palette.line);
      context.setLineDash([]);
      line(x - radius / width, y, x + radius / width, y, palette.line);
      line(x, y - radius / height, x, y + radius / height, palette.line);
      circle(x, y, 4, palette.text, true);

      for (const [index, color] of [palette.cool, palette.warm].entries()) {
        const heading = -0.48 + index * Math.PI;
        const bend = index === 0 ? 0.83 : -0.83;
        const coordinates = (fraction) => {
          const angle = heading + bend * fraction;
          const distance = fraction * radius;
          return [x + Math.cos(angle) * distance / width, y + Math.sin(angle) * distance / height];
        };

        const length = ease(reveal * 1.18) * 0.96;
        context.beginPath();
        context.moveTo(x * width, y * height);
        for (let point = 1; point <= 40; point += 1) {
          const [trackX, trackY] = coordinates(length * point / 40);
          context.lineTo(trackX * width, trackY * height);
        }
        context.strokeStyle = color;
        context.lineWidth = 2;
        context.stroke();

        for (const layer of layers) {
          if (layer > length) break;
          context.globalAlpha = opacity * (1 - ease((length - layer) / 0.14)) * 0.72;
          circle(...coordinates(layer), 7.5, color);
          context.globalAlpha = opacity;
          circle(...coordinates(layer), 3.2, color, true);
        }
        const [endX, endY] = coordinates(length);
        circle(endX, endY, 3.7, color, true);
        context.globalAlpha = opacity * ease(reveal * 1.9);
        text(index === 0 ? "μ⁻" : "μ⁺", endX + (index === 0 ? 0.05 : -0.05), endY, color, labelSize + 2);
        context.globalAlpha = opacity;
      }
      text("Tracker hits", x, 0.09, palette.muted, labelSize);
      text("pₜ = " + examplePt.toFixed(1) + " GeV", 0.25, 0.92, palette.text, labelSize);
      text("mμμ = " + pairMass + " GeV", 0.75, 0.92, palette.text, labelSize);
    }

    function drawAnalysis(reveal, opacity, labelSize) {
      const left = 0.14;
      const right = 0.92;
      const top = 0.26;
      const bottom = 0.77;
      const plotX = (value) => mix(left, right, value);
      const plotY = (value) => mix(bottom, top, value);

      context.globalAlpha = opacity;
      text("Track quality", left, 0.16, palette.muted, labelSize, "left");
      text("Muon isolation score", 0.53, 0.87, palette.text, labelSize);
      line(left, top, left, bottom, palette.line);
      line(left, bottom, right, bottom, palette.line);

      trainingSample.forEach(({ isolation, quality, signal }, index) => {
        context.globalAlpha = opacity * clamp(reveal * trainingSample.length - index);
        const x = plotX(isolation);
        const y = plotY(quality);
        if (signal) circle(x, y, 2.8, palette.cool, true);
        else {
          const dx = 2.2 / width;
          const dy = 2.2 / height;
          line(x - dx, y - dy, x + dx, y + dy, palette.warm, 1.4);
          line(x + dx, y - dy, x - dx, y + dy, palette.warm, 1.4);
        }
      });

      const { bias, weightIsolation, weightQuality } = model;
      const logOdds = Math.log(signalThreshold / (1 - signalThreshold));
      const boundary = (isolation) => 0.5 + (logOdds - bias - weightIsolation * (isolation - 0.5)) / weightQuality;
      context.save();
      context.beginPath();
      context.rect(left * width, top * height, (right - left) * width, (bottom - top) * height);
      context.clip();
      context.globalAlpha = opacity * ease((reveal - 0.35) / 0.65);
      context.setLineDash([5, 5]);
      line(left, plotY(boundary(0)), plotX(reveal), plotY(boundary(reveal)), palette.text, 1.4);
      context.restore();

      context.globalAlpha = opacity;
      text("● Signal", right, 0.10, palette.cool, labelSize, "right");
      text("× Background", right, 0.195, palette.warm, labelSize, "right");
      text("Logistic regression · toy data", 0.53, 0.97, palette.muted, labelSize - 1);
    }

    const drawScene = [
      (progress, opacity, size) => drawField(progress, opacity * mix(0.45, 1, progress), size),
      (progress, opacity, size) => {
        const transition = ease(progress / 0.66);
        if (transition < 1) {
          drawDiagram(1, opacity * (1 - transition) * 0.27, size);
          const field = ease(progress * 3) * (1 - transition);
          if (field > 0) drawField(1, opacity * field * 0.62, size, mix(0.26, 1, transition));
        }
        drawDiagram(progress, opacity, size);
      },
      (progress, opacity, size) => {
        const diagramFade = 1 - ease(progress / 0.3);
        const tracks = ease(progress / 0.5);
        const distribution = ease((progress - 0.22) / 0.78);
        if (diagramFade > 0) drawDiagram(1, opacity * diagramFade * 0.35, size);
        if (tracks > 0 && distribution < 1) drawEventTracks(tracks, opacity * tracks * (1 - distribution));
        if (distribution > 0) drawMonteCarlo(distribution, opacity * ease(distribution * 4), size);
      },
      (progress, opacity, size) => {
        const arrival = 1 - ease(progress / 0.38);
        if (arrival > 0) drawEventTracks(1, opacity * arrival * 0.48);
        drawDetector(progress, opacity * mix(0.38, 1, progress), size);
      },
      (progress, opacity, size) => {
        const hits = 1 - ease(progress / 0.47);
        if (hits > 0) drawDetector(1, opacity * hits * 0.5, size);
        drawAnalysis(progress, opacity * ease(progress * 2), size);
      },
    ][index];

    function paint(position, handoff) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;

      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      context.clearRect(0, 0, width, height);
      context.lineCap = "round";
      context.lineJoin = "round";
      const labelSize = Math.max(13, Math.min(16, width / 30));
      drawScene(ease(position), mix(1, 0.5, ease(handoff)), labelSize);
      context.globalAlpha = 1;
    }

    return { paint };
  }

  const scenes = chapters.map((chapter, index) => {
    const figure = document.createElement("figure");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return null;

    figure.className = "physics-scene";
    canvas.className = "physics-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", chapter.dataset.graphic);
    figure.append(canvas);
    chapter.insertBefore(figure, chapter.querySelector(".physics-control"));
    return {
      chapter,
      figure,
      canvas,
      ...createPainter(canvas, context, index),
      visible: !("IntersectionObserver" in window),
      dirty: true,
      progress: null,
      handoff: null,
      target: 0,
      nextTarget: 0,
    };
  }).filter(Boolean);

  if (!scenes.length) return;
  let palette;
  let measure = true;
  let pending = 0;
  let lastFrame = null;
  let activeChapter = null;

  const binSlider = story.querySelector("#physics-bin");
  const thresholdSlider = story.querySelector("#physics-threshold");
  const monteCarlo = scenes.find(({ chapter }) => chapter.id === "physics-monte-carlo");
  const analysis = scenes.find(({ chapter }) => chapter.id === "physics-analysis");

  if (monteCarlo) {
    const { left, right, top, bottom } = histogramPlot;
    const readout = binSlider.parentElement.querySelector("output");
    const updateBin = () => {
      selectedBin = Number(binSlider.value);
      const step = maxPt / binCount;
      const description = selectedBin * step + "–" + (selectedBin + 1) * step + " GeV";
      readout.value = description + " · " + fullHistogram[selectedBin] + " / " + sample.length + " events";
      binSlider.setAttribute("aria-valuetext", description);
      monteCarlo.dirty = true;
      schedule();
    };
    binSlider.parentElement.hidden = false;
    binSlider.addEventListener("input", updateBin);
    monteCarlo.canvas.addEventListener("click", (event) => {
      const box = monteCarlo.canvas.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      if (x < left || x >= right || y < top || y > bottom) return;
      binSlider.value = Math.floor((x - left) / (right - left) * binCount);
      updateBin();
    });
    updateBin();
  }

  if (analysis) {
    const readout = thresholdSlider.parentElement.querySelector("output");
    const updateDecision = () => {
      signalThreshold = Number(thresholdSlider.value) / 100;
      const logOdds = Math.log(signalThreshold / (1 - signalThreshold));
      const accepted = trainingSample.filter(({ isolation, quality }) =>
        model.bias + model.weightIsolation * (isolation - 0.5) + model.weightQuality * (quality - 0.5) >= logOdds);
      readout.value = thresholdSlider.value + "% · " + accepted.length + " / " + trainingSample.length + " selected";
      thresholdSlider.setAttribute("aria-valuetext", thresholdSlider.value + " percent");
      analysis.dirty = true;
      schedule();
    };
    thresholdSlider.parentElement.hidden = false;
    thresholdSlider.addEventListener("input", updateDecision);
    updateDecision();
  }

  function getScrollTargets() {
    const viewport = window.innerHeight;
    const timelineBox = timeline.getBoundingClientRect();
    const readingLine = viewport * 0.58;
    const animationLine = Math.min(viewport * 0.78, 650);
    const distance = clamp((readingLine - timelineBox.top) / timelineBox.height);
    const passed = chapters.map((chapter) => chapter.getBoundingClientRect().top < readingLine);
    const reveals = scenes.map((scene) => {
      if (reducedMotion.matches) return 1;
      const box = scene.figure.getBoundingClientRect();
      const scrollDistance = Math.min(box.height * 0.94, viewport * 0.5);
      return scrollDistance ? clamp((animationLine - box.top) / scrollDistance) : 0;
    });

    for (const [index, scene] of scenes.entries()) {
      scene.target = reveals[index];
      scene.nextTarget = reducedMotion.matches ? 0 : reveals[index + 1] ?? 0;
    }

    timeline.style.setProperty("--journey-progress", distance * 100 + "%");
    chapters.forEach((chapter, index) => chapter.classList.toggle("is-passed", passed[index]));
    const nextChapter = links[passed.lastIndexOf(true)] ?? links[0];
    if (activeChapter !== nextChapter) {
      activeChapter?.removeAttribute("aria-current");
      nextChapter.setAttribute("aria-current", "location");
      activeChapter = nextChapter;
    }
  }

  function render(now) {
    pending = 0;
    if (measure) {
      getScrollTargets();
      measure = false;
    }

    const elapsed = lastFrame === null ? 1000 / 60 : Math.min(50, now - lastFrame);
    const response = 1 - Math.exp(-elapsed / 72);
    lastFrame = now;
    let moving = false;

    function advance(previous, target) {
      if (previous === null || reducedMotion.matches) return target;
      const next = mix(previous, target, response);
      return Math.abs(next - target) < 0.003 ? target : next;
    }

    for (const scene of scenes) {
      if (!scene.visible) continue;
      const position = advance(scene.progress, scene.target);
      const handoff = advance(scene.handoff, scene.nextTarget);
      if (scene.dirty || position !== scene.progress || handoff !== scene.handoff) {
        scene.paint(position, handoff);
        scene.dirty = false;
        scene.progress = position;
        scene.handoff = handoff;
      }
      if (position !== scene.target || handoff !== scene.nextTarget) moving = true;
    }

    if (moving) schedule();
    else lastFrame = null;
  }

  function schedule() {
    if (!pending && !document.hidden && scenes.some((scene) => scene.visible)) {
      pending = window.requestAnimationFrame(render);
    }
  }

  function onScroll() {
    measure = true;
    schedule();
  }

  function redraw() {
    for (const scene of scenes) scene.dirty = true;
    onScroll();
  }

  function refreshColors() {
    const style = getComputedStyle(story);
    palette = {
      cool: style.getPropertyValue("--track").trim(),
      warm: style.getPropertyValue("--track-warm").trim(),
      text: style.getPropertyValue("--text").trim(),
      muted: style.getPropertyValue("--quiet").trim(),
      line: style.getPropertyValue("--line-bright").trim(),
    };
    redraw();
  }

  if ("IntersectionObserver" in window) {
    const sceneByElement = new Map(scenes.map((scene) => [scene.figure, scene]));
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const scene = sceneByElement.get(entry.target);
        scene.visible = entry.isIntersecting;
        if (!scene.visible) {
          scene.progress = null;
          scene.handoff = null;
        }
      }
      onScroll();
    }, { rootMargin: "10% 0px" });
    for (const scene of scenes) observer.observe(scene.figure);
  }

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(redraw);
    for (const scene of scenes) observer.observe(scene.figure);
  }

  new MutationObserver(refreshColors).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  refreshColors();
  document.fonts?.ready.then(redraw);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", redraw);
  reducedMotion.addEventListener("change", redraw);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      window.cancelAnimationFrame(pending);
      pending = 0;
      lastFrame = null;
    } else redraw();
  });

  function alignChapterLink(behavior) {
    const chapter = chapters.find(({ id }) => "#" + id === location.hash);
    chapter?.scrollIntoView({ block: "start", behavior });
  }

  // Wait for the illustrations to establish the document height on a direct visit.
  if (location.hash) window.requestAnimationFrame(() => alignChapterLink("instant"));
  window.addEventListener("hashchange", () => alignChapterLink(reducedMotion.matches ? "instant" : "smooth"));
})();
