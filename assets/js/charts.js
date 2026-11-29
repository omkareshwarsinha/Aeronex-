/* AERONEX — canvas charts.
 *
 * Small hand-written renderers instead of a charting dependency: the app needs one
 * gauge and one time series, and shipping a full library would cost more bytes than
 * the whole page. Both renderers are DPR-aware, redraw on resize, respect
 * prefers-reduced-motion and expose a pointer read-out.
 */
(function () {
  "use strict";

  var registry = new Map();

  function palette() {
    var light = document.documentElement.getAttribute("data-theme") === "light";
    return light ? {
      track: "rgba(15, 42, 68, 0.10)",
      inner: "rgba(15, 42, 68, 0.14)",
      tickMajor: "rgba(15, 42, 68, 0.46)",
      tickMinor: "rgba(15, 42, 68, 0.24)",
      end: "#0b1c2e",
      scale: "rgba(71, 85, 105, 0.85)",
      label: "rgba(71, 85, 105, 0.92)",
      faint: "rgba(100, 116, 139, 0.9)",
      emptyText: "rgba(71, 85, 105, 0.95)",
      grid: "rgba(15, 42, 68, 0.10)",
      gridLabel: "rgba(71, 85, 105, 0.85)",
      bg: "#ffffff"
    } : {
      track: "rgba(255, 255, 255, 0.075)",
      inner: "rgba(255, 255, 255, 0.10)",
      tickMajor: "rgba(234, 244, 255, 0.38)",
      tickMinor: "rgba(234, 244, 255, 0.16)",
      end: "#f2fbff",
      scale: "rgba(168, 188, 209, 0.72)",
      label: "rgba(168, 188, 209, 0.78)",
      faint: "rgba(112, 137, 163, 0.9)",
      emptyText: "rgba(112, 137, 163, 0.9)",
      grid: "rgba(255, 255, 255, 0.07)",
      gridLabel: "rgba(168, 188, 209, 0.62)",
      bg: "#050a12"
    };
  }

  function prefersReducedMotion() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (error) {
      return false;
    }
  }

  function prepare(canvas, fixedHeight) {
    var rect = canvas.getBoundingClientRect();
    var width = Math.max(1, Math.round(rect.width));
    var height = fixedHeight || Math.max(1, Math.round(rect.height));
    if (!fixedHeight && rect.height < 2) height = 200;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.height = height + "px";
    }
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx: ctx, width: width, height: height };
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function drawGaugeFrame(ctx, width, height, options) {
    var p = palette();
    var cx = width / 2;
    var cy = height / 2 + 8;
    var radius = Math.min(width, height) / 2 - 20;
    var start = Math.PI * 0.75;
    var sweep = Math.PI * 1.5;
    var max = options.max || 500;
    var value = options.value;
    var fraction = value === null || value === undefined ? 0 : Math.min(1, Math.max(0, value / max));
    var color = options.color || "#22d3ee";

    ctx.save();

    // Outer halo
    var halo = ctx.createRadialGradient(cx, cy, radius * 0.25, cx, cy, radius * 1.1);
    halo.addColorStop(0, "rgba(34, 211, 238, 0.10)");
    halo.addColorStop(0.6, "rgba(34, 211, 238, 0.035)");
    halo.addColorStop(1, "rgba(34, 211, 238, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Track
    ctx.lineCap = "round";
    ctx.lineWidth = 16;
    ctx.strokeStyle = p.track;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, start, start + sweep);
    ctx.stroke();

    // Thin inner tick ring
    ctx.lineWidth = 1;
    ctx.strokeStyle = p.inner;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 16, start, start + sweep);
    ctx.stroke();

    // Tick marks at 0, 25, 50, 75, 100%
    for (var tick = 0; tick <= 8; tick += 1) {
      var angle = start + sweep * (tick / 8);
      var inner = radius - 22;
      var outer = radius - 13;
      ctx.strokeStyle = tick % 2 === 0 ? p.tickMajor : p.tickMinor;
      ctx.lineWidth = tick % 2 === 0 ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }

    // Value arc
    if (value !== null && value !== undefined) {
      var gradient = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, "rgba(34, 211, 238, 0.65)");
      ctx.lineWidth = 16;
      ctx.strokeStyle = gradient;
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, start, start + sweep * fraction);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // End cap
      var endAngle = start + sweep * fraction;
      ctx.fillStyle = p.end;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(endAngle) * radius, cy + Math.sin(endAngle) * radius, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Scale labels
    ctx.fillStyle = p.scale;
    ctx.font = "500 10px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    [0, 0.5, 1].forEach(function (fractionPoint) {
      var angle = start + sweep * fractionPoint;
      var label = Math.round(max * fractionPoint);
      ctx.fillText(String(label), cx + Math.cos(angle) * (radius + 1), cy + Math.sin(angle) * (radius + 1));
    });

    ctx.restore();
    return { cx: cx, cy: cy, radius: radius, start: start, sweep: sweep, fraction: fraction };
  }

  function drawGauge(canvas, options) {
    var target = options.value;
    var max = options.max || 500;
    var color = options.color || "#22d3ee";
    var reduced = prefersReducedMotion();
    var current = reduced || target === null || target === undefined ? target || 0 : 0;
    var startTime = null;
    var duration = 700;

    function frame(timestamp) {
      if (startTime === null) startTime = timestamp;
      var progress = reduced ? 1 : Math.min(1, (timestamp - startTime) / duration);
      var animated = target === null || target === undefined
        ? null
        : current + (target - current) * easeOutCubic(progress);
      var fit = prepare(canvas);
      drawGaugeFrame(fit.ctx, fit.width, fit.height, {
        value: animated,
        max: max,
        color: color
      });
      if (progress < 1 && !reduced) window.requestAnimationFrame(frame);
    }

    if (canvas._gaugeFrame) window.cancelAnimationFrame(canvas._gaugeFrame);
    canvas._gaugeOptions = { value: target, max: max, color: color };
    canvas._gaugeFrame = window.requestAnimationFrame(frame);
  }

  function drawLine(canvas, options) {
    var p = palette();
    var points = options.points || [];
    var unit = options.unit || "";
    var color = options.color || "#22d3ee";
    var showArea = options.area !== false;
    var fixedHeight = options.height || 220;
    var fit = prepare(canvas, fixedHeight);
    var ctx = fit.ctx;
    var width = fit.width;
    var height = fit.height;
    var pad = { top: 16, right: 12, bottom: 26, left: 38 };

    ctx.save();
    ctx.fillStyle = p.label;
    ctx.font = "500 10px ui-sans-serif, system-ui, sans-serif";

    var usable = points.filter(function (point) {
      return point.value !== null && point.value !== undefined && isFinite(point.value);
    });

    if (!usable.length) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = p.emptyText;
      ctx.font = "500 13px ui-sans-serif, system-ui, sans-serif";
      ctx.fillText("No values available for this series", width / 2, height / 2 - 4);
      ctx.font = "400 11px ui-sans-serif, system-ui, sans-serif";
      ctx.fillText("Missing data is shown as missing, never as zero.", width / 2, height / 2 + 16);
      ctx.restore();
      return;
    }

    var values = usable.map(function (point) { return point.value; });
    var min = Math.min.apply(null, values);
    var max = Math.max.apply(null, values);
    if (min === max) {
      min = Math.max(0, min - 5);
      max = max + 5;
    }
    var span = max - min;
    min = Math.max(0, min - span * 0.15);
    max = max + span * 0.15;

    var plotW = width - pad.left - pad.right;
    var plotH = height - pad.top - pad.bottom;
    var count = Math.max(1, points.length - 1);
    function xAt(index) { return pad.left + (index / count) * plotW; }
    function yAt(value) { return pad.top + (1 - (value - min) / (max - min)) * plotH; }

    // Grid + y labels
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (var line = 0; line <= 4; line += 1) {
      var value = min + (max - min) * (line / 4);
      var y = yAt(value);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      ctx.fillStyle = p.gridLabel;
      ctx.fillText(Math.abs(value) >= 100 ? Math.round(value) : value.toFixed(1), pad.left - 8, y);
    }

    // X labels
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    var labelIndexes = [0, Math.floor(points.length / 2), points.length - 1];
    labelIndexes.forEach(function (index) {
      if (index < 0 || index >= points.length) return;
      var point = points[index];
      if (!point.label) return;
      ctx.fillStyle = p.emptyText;
      ctx.fillText(point.label, xAt(index), height - pad.bottom + 7);
    });

    // Build a path that breaks on missing values instead of bridging them.
    var segments = [];
    var current = [];
    points.forEach(function (point, index) {
      if (point.value === null || point.value === undefined || !isFinite(point.value)) {
        if (current.length) segments.push(current);
        current = [];
      } else {
        current.push({ x: xAt(index), y: yAt(point.value), value: point.value, index: index });
      }
    });
    if (current.length) segments.push(current);

    segments.forEach(function (segment) {
      if (segment.length === 1) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(segment[0].x, segment[0].y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      if (showArea) {
        var gradient = ctx.createLinearGradient(0, pad.top, 0, height - pad.bottom);
        gradient.addColorStop(0, "rgba(34, 211, 238, 0.26)");
        gradient.addColorStop(1, "rgba(34, 211, 238, 0.01)");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(segment[0].x, height - pad.bottom);
        segment.forEach(function (point) { ctx.lineTo(point.x, point.y); });
        ctx.lineTo(segment[segment.length - 1].x, height - pad.bottom);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      segment.forEach(function (point, index) {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.stroke();
    });

    // Highlight every 6th point to keep the chart quiet.
    ctx.fillStyle = color;
    points.forEach(function (point, index) {
      if (point.value === null || point.value === undefined || !isFinite(point.value)) return;
      if (index % 6 !== 0 && index !== points.length - 1) return;
      ctx.beginPath();
      ctx.arc(xAt(index), yAt(point.value), 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Unit label
    if (unit) {
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = p.faint;
      ctx.fillText(unit, pad.left, 1);
    }

    ctx.restore();

    canvas._lineState = {
      points: points,
      min: min,
      max: max,
      xAt: xAt,
      yAt: yAt,
      pad: pad,
      width: width,
      height: height,
      color: color,
      unit: unit,
      heightCss: fixedHeight,
      selected: null
    };
  }

  function overlay(canvas, fixedHeight) {
    var rect = canvas.getBoundingClientRect();
    var width = Math.max(1, Math.round(rect.width));
    var height = fixedHeight || Math.max(1, Math.round(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, width: width, height: height };
  }

  function drawSelection(canvas, index) {
    var p = palette();
    var state = canvas._lineState;
    if (!state) return;
    var point = state.points[index];
    if (!point || point.value === null || point.value === undefined) return;
    var fit = overlay(canvas, state.heightCss);
    var ctx = fit.ctx;
    var x = state.xAt(index);
    var y = state.yAt(point.value);

    ctx.save();
    ctx.strokeStyle = "rgba(234, 244, 255, 0.22)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, state.pad.top);
    ctx.lineTo(x, state.height - state.pad.bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = state.color;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.bg;
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (typeof canvas._onSelect === "function") {
      canvas._onSelect(point);
    }
  }

  function attachPointer(canvas) {
    if (canvas._pointerAttached) return;
    canvas._pointerAttached = true;
    canvas.addEventListener("pointermove", function (event) {
      var state = canvas._lineState;
      if (!state) return;
      var rect = canvas.getBoundingClientRect();
      var x = event.clientX - rect.left;
      var plotW = state.width - state.pad.left - state.pad.right;
      var ratio = (x - state.pad.left) / plotW;
      var index = Math.round(ratio * (state.points.length - 1));
      index = Math.max(0, Math.min(state.points.length - 1, index));
      if (canvas._lastIndex === index) return;
      canvas._lastIndex = index;
      drawLine(canvas, {
        points: state.points,
        unit: state.unit,
        color: state.color,
        height: state.heightCss
      });
      drawSelection(canvas, index);
    });
    canvas.addEventListener("pointerleave", function () {
      var state = canvas._lineState;
      if (!state) return;
      canvas._lastIndex = -1;
      drawLine(canvas, {
        points: state.points,
        unit: state.unit,
        color: state.color,
        height: state.heightCss
      });
      if (typeof canvas._onLeave === "function") canvas._onLeave();
    });
  }

  function line(canvas, options) {
    drawLine(canvas, options);
    attachPointer(canvas);
    canvas._onSelect = options.onSelect || null;
    canvas._onLeave = options.onLeave || null;
  }

  function observe(canvas, redraw) {
    if (canvas._resizeObserver || typeof ResizeObserver === "undefined") return;
    var scheduled = null;
    canvas._resizeObserver = new ResizeObserver(function () {
      if (scheduled) window.cancelAnimationFrame(scheduled);
      scheduled = window.requestAnimationFrame(function () {
        scheduled = null;
        redraw();
      });
    });
    canvas._resizeObserver.observe(canvas.parentElement || canvas);
  }

  function gauge(canvas, options) {
    if (!canvas) return;
    drawGauge(canvas, options);
    observe(canvas, function () {
      if (canvas._gaugeOptions) drawGauge(canvas, canvas._gaugeOptions);
    });
  }

  function trend(canvas, options) {
    if (!canvas) return;
    line(canvas, options);
    observe(canvas, function () {
      if (!canvas._lineState) return;
      line(canvas, {
        points: canvas._lineState.points,
        unit: canvas._lineState.unit,
        color: canvas._lineState.color,
        height: canvas._lineState.heightCss,
        onSelect: canvas._onSelect,
        onLeave: canvas._onLeave
      });
    });
  }

  window.Aeronex = window.Aeronex || {};
  function refreshTheme() {
    document.querySelectorAll("canvas").forEach(function (canvas) {
      if (canvas._gaugeOptions) drawGauge(canvas, canvas._gaugeOptions);
      if (canvas._lineState) {
        line(canvas, {
          points: canvas._lineState.points,
          unit: canvas._lineState.unit,
          color: canvas._lineState.color,
          height: canvas._lineState.heightCss,
          onSelect: canvas._onSelect,
          onLeave: canvas._onLeave
        });
      }
    });
  }

  window.Aeronex.charts = {
    gauge: gauge,
    refreshTheme: refreshTheme,
    trend: trend,
    redraw: function (canvas) {
      if (canvas && canvas._lineState) {
        line(canvas, {
          points: canvas._lineState.points,
          unit: canvas._lineState.unit,
          color: canvas._lineState.color,
          height: canvas._lineState.heightCss
        });
      }
    }
  };
})();
