(() => {
  const CARD_W = 1080;
  const CARD_H = 1350;
  const DEFAULT_MSG = "আমাদের এলাকার উন্নয়নে আমি আছি।";
  const MAX_MSG_CHARS = 100;

  const BRAND = {
    forestDark: "#0A3B28",
    emerald: "#0E543A",
    emeraldMid: "#115C3D",
    emeraldLight: "#187551",
    placeholder: "#DDE8E0",
    bgTop: "#FFFFFF",
    bgBot: "#EEF4F2",
    goldDark: "#A97B22",
    gold: "#D6A544",
    goldBright: "#F3D687",
    goldMid: "#C99634",
    white: "#FFFFFF",
    textDark: "#14221C",
  };

  // DOM Elements
  const cardCanvas = document.getElementById("cardCanvas");
  const cardCtx = cardCanvas.getContext("2d");
  const canvasWrapper = document.getElementById("canvasWrapper");
  const photoInput = document.getElementById("photoInput");
  const uploadBtn = document.getElementById("uploadBtn");
  const uploadBtnText = document.getElementById("uploadBtnText");
  const reeditBtn = document.getElementById("reeditBtn");
  const nameInput = document.getElementById("nameInput");
  const messageInput = document.getElementById("messageInput");
  const charCount = document.getElementById("charCount");
  const badgeRow = document.getElementById("badgeRow");
  const badgeLogoInput = document.getElementById("badgeLogoInput");
  const badgeUploadBtn = document.getElementById("badgeUploadBtn");
  const frameGrid = document.getElementById("frameGrid");
  const downloadBtn = document.getElementById("downloadBtn");
  const toastEl = document.getElementById("toast");

  // Crop Modal Elements
  const cropModal = document.getElementById("cropModal");
  const cropCanvas = document.getElementById("cropCanvas");
  const cropCtx = cropCanvas.getContext("2d");
  const cropStage = document.getElementById("cropStage");
  const zoomSlider = document.getElementById("zoomSlider");
  const modalPreviewCanvas = document.getElementById("modalPreviewCanvas");
  const modalPreviewCtx = modalPreviewCanvas.getContext("2d");
  const cropCloseBtn = document.getElementById("cropCloseBtn");
  const cropCancelBtn = document.getElementById("cropCancelBtn");
  const cropResetBtn = document.getElementById("cropResetBtn");
  const cropConfirmBtn = document.getElementById("cropConfirmBtn");

  // Info Modal Elements
  const infoBtn = document.getElementById("infoBtn");
  const infoModal = document.getElementById("infoModal");
  const infoCloseBtn = document.getElementById("infoCloseBtn");
  const infoOkBtn = document.getElementById("infoOkBtn");

  // App State
  const state = {
    frame: "circle", // circle | rounded | editorial
    name: "",
    message: DEFAULT_MSG,
    photoImg: null,
    crop: { zoom: 1, ox: 0, oy: 0 },
    badge: "community", // community | scale | paddy | blank | none | custom
    customBadgeImg: null,
  };

  let tempCrop = { zoom: 1, ox: 0, oy: 0 };
  let tempPhotoImg = null;
  let isDragging = false;
  let lastPointer = { x: 0, y: 0 };
  let pinchStartDist = null;
  let pinchStartZoom = 1;

  // Load Brand Logo (CORS-safe embedded data URI first, fallback to logo.png)
  const logoImg = new Image();
  let logoReady = false;
  logoImg.onload = () => {
    logoReady = true;
    renderAll();
  };
  if (window.EMBEDDED_LOGO_DATA_URL) {
    logoImg.src = window.EMBEDDED_LOGO_DATA_URL;
  } else {
    logoImg.crossOrigin = "anonymous";
    logoImg.src = "logo.png";
  }

  // Helpers
  function toBanglaDigits(str) {
    const map = { 0: "০", 1: "১", 2: "২", 3: "৩", 4: "৪", 5: "৫", 6: "৬", 7: "৭", 8: "৮", 9: "৯" };
    return String(str).replace(/[0-9]/g, (d) => map[d]);
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2400);
  }

  function makeGoldGrad(ctx, x1, y1, x2, y2) {
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, BRAND.goldDark);
    g.addColorStop(0.28, BRAND.gold);
    g.addColorStop(0.5, BRAND.goldBright);
    g.addColorStop(0.75, BRAND.goldMid);
    g.addColorStop(1, BRAND.goldDark);
    return g;
  }

  function makeEmeraldGrad(ctx, x1, y1, x2, y2) {
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, BRAND.forestDark);
    g.addColorStop(0.5, BRAND.emeraldMid);
    g.addColorStop(1, BRAND.forestDark);
    return g;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  // Smooth halftone dot cluster matching the reference cards
  function drawHalftoneCluster(ctx, cx, cy, maxR, step = 22, maxDot = 4.2, color = "rgba(14, 84, 58, 0.11)") {
    ctx.save();
    ctx.fillStyle = color;
    for (let y = cy - maxR; y <= cy + maxR; y += step) {
      for (let x = cx - maxR; x <= cx + maxR; x += step) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist > maxR) continue;
        const factor = 1 - dist / maxR;
        const r = Math.max(0.8, maxDot * factor * factor);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function wrapTextLines(ctx, text, maxWidth) {
    const clean = (text || "").trim();
    if (!clean) return [];
    const words = clean.split(/\s+/);
    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = current + " " + words[i];
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  }

  function drawCroppedPhoto(ctx, img, dx, dy, dw, dh, crop) {
    if (!img) return;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const baseScale = Math.max(dw / iw, dh / ih);
    const scale = baseScale * crop.zoom;
    const drawW = iw * scale;
    const drawH = ih * scale;

    const ox = crop.ox * dw;
    const oy = crop.oy * dh;

    const maxShiftX = Math.max(0, (drawW - dw) / 2);
    const maxShiftY = Math.max(0, (drawH - dh) / 2);
    const clampedX = Math.max(-maxShiftX, Math.min(maxShiftX, ox));
    const clampedY = Math.max(-maxShiftY, Math.min(maxShiftY, oy));

    const drawX = dx + (dw - drawW) / 2 + clampedX;
    const drawY = dy + (dh - drawH) / 2 + clampedY;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }

  function drawPlaceholder(ctx, cx, cy) {
    ctx.save();
    ctx.fillStyle = BRAND.placeholder;
    ctx.fillRect(cx - 460, cy - 460, 920, 920);

    // Subtle photo + upload arrow outline icon (matches reference)
    ctx.strokeStyle = "#7D8C85";
    ctx.lineWidth = 8;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    roundRectPath(ctx, cx - 72, cy - 84, 144, 106, 16);
    ctx.stroke();

    // Sun + Mountains
    ctx.beginPath();
    ctx.arc(cx - 28, cy - 50, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 60, cy + 12);
    ctx.lineTo(cx - 18, cy - 30);
    ctx.lineTo(cx + 12, cy - 2);
    ctx.lineTo(cx + 36, cy - 26);
    ctx.lineTo(cx + 62, cy + 12);
    ctx.stroke();

    // Small circular upload arrow overlapping bottom-right of icon
    ctx.fillStyle = BRAND.placeholder;
    ctx.beginPath();
    ctx.arc(cx + 62, cy + 18, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 62, cy + 31);
    ctx.lineTo(cx + 62, cy + 4);
    ctx.moveTo(cx + 50, cy + 16);
    ctx.lineTo(cx + 62, cy + 4);
    ctx.lineTo(cx + 74, cy + 16);
    ctx.stroke();

    ctx.fillStyle = "#485952";
    ctx.font = "600 40px 'Hind Siliguri', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ছবি আপলোড করুন", cx, cy + 84);
    ctx.restore();
  }

  // Draws the circular symbol / logo badge on bottom-right corner
  function drawCornerBadge(ctx, cx, cy, r, badgeType, customImg) {
    if (badgeType === "none") return;

    ctx.save();
    ctx.shadowColor = "rgba(10, 59, 40, 0.22)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = 7;
    ctx.strokeStyle = makeGoldGrad(ctx, cx - r, cy - r, cx + r, cy + r);
    ctx.stroke();

    // Subtle inner bevel ring
    ctx.beginPath();
    ctx.arc(cx, cy, r - 8, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(214, 165, 68, 0.35)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
    ctx.clip();

    if (badgeType === "custom" && customImg) {
      drawCroppedPhoto(ctx, customImg, cx - r + 7, cy - r + 7, (r - 7) * 2, (r - 7) * 2, { zoom: 1, ox: 0, oy: 0 });
    } else if (badgeType === "community" && logoReady) {
      ctx.drawImage(logoImg, cx - r + 5, cy - r + 5, (r - 5) * 2, (r - 5) * 2);
    } else if (badgeType === "scale") {
      // Gold balance scale (দাঁড়িপাল্লা) matching Card 1 in reference
      ctx.strokeStyle = "#C7922B";
      ctx.fillStyle = "#C7922B";
      ctx.lineWidth = 6.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.54);
      ctx.lineTo(cx, cy + r * 0.52);
      ctx.moveTo(cx - r * 0.36, cy + r * 0.52);
      ctx.lineTo(cx + r * 0.36, cy + r * 0.52);
      ctx.moveTo(cx - r * 0.58, cy - r * 0.32);
      ctx.lineTo(cx + r * 0.58, cy - r * 0.32);
      ctx.stroke();

      // Pans
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.56, cy - r * 0.32);
      ctx.lineTo(cx - r * 0.72, cy + r * 0.12);
      ctx.lineTo(cx - r * 0.4, cy + r * 0.12);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx + r * 0.56, cy - r * 0.32);
      ctx.lineTo(cx + r * 0.4, cy + r * 0.12);
      ctx.lineTo(cx + r * 0.72, cy + r * 0.12);
      ctx.closePath();
      ctx.stroke();
    } else if (badgeType === "paddy") {
      // Paddy sheaf (ধানের শীষ) matching Card 2 in reference
      ctx.lineCap = "round";
      ctx.strokeStyle = "#0F5C3C";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.06, cy + r * 0.65);
      ctx.quadraticCurveTo(cx + r * 0.06, cy + r * 0.08, cx + r * 0.38, cy - r * 0.5);
      ctx.stroke();

      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.06, cy + r * 0.65);
      ctx.quadraticCurveTo(cx - r * 0.18, cy + r * 0.12, cx - r * 0.4, cy - r * 0.34);
      ctx.stroke();

      // Leaves
      ctx.strokeStyle = "#187551";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.04, cy + r * 0.38);
      ctx.quadraticCurveTo(cx + r * 0.25, cy + r * 0.22, cx + r * 0.48, cy + r * 0.02);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.08, cy + r * 0.42);
      ctx.quadraticCurveTo(cx - r * 0.34, cy + r * 0.25, cx - r * 0.52, cy + r * 0.08);
      ctx.stroke();

      const grains = [
        [cx + r * 0.28, cy - r * 0.34, 0.52],
        [cx + r * 0.16, cy - r * 0.12, 0.46],
        [cx + r * 0.06, cy + r * 0.1, 0.38],
        [cx - r * 0.3, cy - r * 0.2, -0.52],
        [cx - r * 0.2, cy + r * 0.02, -0.44],
        [cx - r * 0.1, cy + r * 0.24, -0.34],
      ];
      ctx.fillStyle = "#D6A544";
      grains.forEach(([gx, gy, rot]) => {
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.11, r * 0.21, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }
    ctx.restore();
  }

  function drawMessageText(ctx, message, centerX, centerY, maxWidth, baseFontSize, color) {
    const clean = (message || "").trim();
    if (!clean) return;
    ctx.save();
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    let fontSize = baseFontSize;
    ctx.font = `600 ${fontSize}px 'Hind Siliguri', sans-serif`;
    let lines = wrapTextLines(ctx, clean, maxWidth);

    if (lines.length >= 3 || clean.length > 52) {
      fontSize = Math.round(baseFontSize * 0.8);
      ctx.font = `600 ${fontSize}px 'Hind Siliguri', sans-serif`;
      lines = wrapTextLines(ctx, clean, maxWidth);
    }
    if (lines.length > 3) {
      fontSize = Math.round(baseFontSize * 0.7);
      ctx.font = `600 ${fontSize}px 'Hind Siliguri', sans-serif`;
      lines = wrapTextLines(ctx, clean, maxWidth);
    }

    const lineH = Math.round(fontSize * 1.32);
    const drawLines = lines.slice(0, 3);
    const startY = centerY - ((drawLines.length - 1) * lineH) / 2;
    drawLines.forEach((line, idx) => {
      ctx.fillText(line, centerX, startY + idx * lineH);
    });
    ctx.restore();
  }

  // ==================== TEMPLATE 1: CIRCLE (গোল ফ্রেম — Exact Match) ====================
  function drawFrameCircle(ctx, opts) {
    const { photoImg, crop, name, message, badge, customBadgeImg, isThumb } = opts;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, CARD_H);
    bgGrad.addColorStop(0, BRAND.bgTop);
    bgGrad.addColorStop(1, BRAND.bgBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    // Subtle halftone dot clusters around frame edges
    drawHalftoneCluster(ctx, CARD_W * 0.88, CARD_H * 0.36, 320, 22, 4.2, "rgba(14, 84, 58, 0.11)");
    drawHalftoneCluster(ctx, CARD_W * 0.14, CARD_H * 0.64, 300, 22, 4.0, "rgba(14, 84, 58, 0.10)");

    // Top Layered Emerald Curved Sweeps (Left & Right Corners)
    ctx.save();
    // Outer soft emerald arch
    ctx.fillStyle = BRAND.emeraldLight;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(CARD_W, 0);
    ctx.lineTo(CARD_W, 270);
    ctx.quadraticCurveTo(CARD_W - 140, 120, CARD_W / 2, 108);
    ctx.quadraticCurveTo(140, 120, 0, 270);
    ctx.closePath();
    ctx.fill();

    // Inner deep forest corner wings
    ctx.fillStyle = BRAND.forestDark;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(CARD_W * 0.34, 0);
    ctx.quadraticCurveTo(110, 62, 0, 315);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(CARD_W, 0);
    ctx.lineTo(CARD_W * 0.66, 0);
    ctx.quadraticCurveTo(CARD_W - 110, 62, CARD_W, 315);
    ctx.closePath();
    ctx.fill();

    // Secondary emerald sweeping ribbon on right & left
    ctx.fillStyle = BRAND.emeraldMid;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(CARD_W * 0.25, 0);
    ctx.quadraticCurveTo(85, 92, 0, 260);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(CARD_W, 0);
    ctx.lineTo(CARD_W * 0.75, 0);
    ctx.quadraticCurveTo(CARD_W - 85, 92, CARD_W, 260);
    ctx.closePath();
    ctx.fill();

    // White central dome cut-in with glossy gold sweeping rim
    ctx.fillStyle = BRAND.bgTop;
    ctx.beginPath();
    ctx.moveTo(0, 340);
    ctx.quadraticCurveTo(CARD_W * 0.06, 86, CARD_W / 2, 74);
    ctx.quadraticCurveTo(CARD_W * 0.94, 86, CARD_W, 340);
    ctx.lineTo(CARD_W, 380);
    ctx.lineTo(0, 380);
    ctx.closePath();
    ctx.fill();

    // Crisp metallic gold curved rim stroke
    ctx.strokeStyle = makeGoldGrad(ctx, 0, 74, CARD_W, 330);
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, 326);
    ctx.quadraticCurveTo(CARD_W * 0.06, 84, CARD_W / 2, 72);
    ctx.quadraticCurveTo(CARD_W * 0.94, 84, CARD_W, 326);
    ctx.stroke();

    // Thin outer side gold curves
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 215);
    ctx.quadraticCurveTo(CARD_W * 0.14, 34, CARD_W * 0.34, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(CARD_W, 215);
    ctx.quadraticCurveTo(CARD_W * 0.86, 34, CARD_W * 0.66, 0);
    ctx.stroke();
    ctx.restore();

    // Top Metallic Gold Pill Banner
    if (!isThumb) {
      ctx.save();
      const pw = 690;
      const ph = 96;
      const px = (CARD_W - pw) / 2;
      const py = 54;
      ctx.shadowColor = "rgba(10, 59, 40, 0.22)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      roundRectPath(ctx, px, py, pw, ph, 48);
      ctx.fillStyle = makeGoldGrad(ctx, px, py, px + pw, py + ph);
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRectPath(ctx, (CARD_W - 690) / 2, 54, 690, 96, 48);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.stroke();

      ctx.fillStyle = "#FFFFFF";
      ctx.shadowColor = "rgba(80, 50, 0, 0.35)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      ctx.font = "700 40px 'Hind Siliguri', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("পার্বতীনগর–বঙ্গাখাঁ কমিউনিটি গ্রুপ", CARD_W / 2, 104);
      ctx.restore();
    }

    // Center Circular Photo Frame
    const cx = CARD_W / 2;
    const cy = 542;
    const r = 302;

    ctx.save();
    ctx.shadowColor = "rgba(10, 59, 40, 0.14)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 42, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();

    // Outer thin metallic gold ring
    ctx.beginPath();
    ctx.arc(cx, cy, r + 40, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = makeGoldGrad(ctx, cx - r, cy - r, cx + r, cy + r);
    ctx.stroke();

    // Thick deep green ring
    ctx.beginPath();
    ctx.arc(cx, cy, r + 18, 0, Math.PI * 2);
    ctx.lineWidth = 24;
    ctx.strokeStyle = makeEmeraldGrad(ctx, cx - r, cy - r, cx + r, cy + r);
    ctx.stroke();

    // Thin inner gold border
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = makeGoldGrad(ctx, cx, cy - r, cx, cy + r);
    ctx.stroke();

    // Clipped photo area
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    if (photoImg) {
      drawCroppedPhoto(ctx, photoImg, cx - r, cy - r, r * 2, r * 2, crop);
    } else if (!isThumb) {
      drawPlaceholder(ctx, cx, cy);
    } else {
      ctx.fillStyle = BRAND.placeholder;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.restore();

    // Bottom-right circular symbol/logo badge
    if (!isThumb) {
      drawCornerBadge(ctx, cx + r * 0.72, cy + r * 0.70, 98, badge, customBadgeImg);
    }

    // Name Pill + Message
    if (!isThumb) {
      const displayName = (name || "").trim() || "আপনার নাম";
      ctx.save();
      ctx.font = "700 48px 'Hind Siliguri', sans-serif";
      const pillW = Math.min(CARD_W - 140, Math.max(410, ctx.measureText(displayName).width + 110));
      roundRectPath(ctx, (CARD_W - pillW) / 2, 932, pillW, 96, 48);
      ctx.fillStyle = makeEmeraldGrad(ctx, 0, 932, 0, 1028);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(displayName, CARD_W / 2, 982, pillW - 60);
      ctx.restore();

      drawMessageText(ctx, message, CARD_W / 2, 1118, CARD_W - 150, 38, BRAND.textDark);
    }

    // Bottom Footer Strip
    ctx.fillStyle = makeGoldGrad(ctx, 0, CARD_H - 118, CARD_W, CARD_H - 108);
    ctx.fillRect(0, CARD_H - 118, CARD_W, 10);
    ctx.fillStyle = makeEmeraldGrad(ctx, 0, CARD_H - 108, 0, CARD_H);
    ctx.fillRect(0, CARD_H - 108, CARD_W, 108);

    if (!isThumb) {
      ctx.save();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "600 34px 'Hind Siliguri', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("যোগাযোগ • সহযোগিতা • উন্নয়ন", CARD_W / 2, CARD_H - 54);
      ctx.restore();
    }
  }

  // ==================== TEMPLATE 2: ROUNDED WAVE (রাউন্ডেড ফ্রেম — Exact Match) ====================
  function drawFrameRounded(ctx, opts) {
    const { photoImg, crop, name, message, badge, customBadgeImg, isThumb } = opts;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, CARD_H);
    bgGrad.addColorStop(0, "#FFFFFF");
    bgGrad.addColorStop(1, "#EEF4F2");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    // Subtle halftone dot clusters (top-right and bottom-left matching reference)
    drawHalftoneCluster(ctx, CARD_W * 0.9, 170, 340, 22, 4.4, "rgba(14, 84, 58, 0.11)");
    drawHalftoneCluster(ctx, CARD_W * 0.12, CARD_H - 280, 320, 22, 4.2, "rgba(14, 84, 58, 0.10)");

    // Flowing Multi-Layered Side Waves (Left)
    ctx.save();
    ctx.fillStyle = "rgba(14, 84, 58, 0.12)";
    ctx.beginPath();
    ctx.moveTo(0, 340);
    ctx.bezierCurveTo(220, 380, 290, 620, 0, 770);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = makeGoldGrad(ctx, 0, 410, 240, 640);
    ctx.beginPath();
    ctx.moveTo(0, 415);
    ctx.bezierCurveTo(190, 455, 250, 650, 0, 810);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = BRAND.emeraldMid;
    ctx.beginPath();
    ctx.moveTo(0, 455);
    ctx.bezierCurveTo(185, 500, 235, 675, 0, 795);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = BRAND.forestDark;
    ctx.beginPath();
    ctx.moveTo(0, 565);
    ctx.bezierCurveTo(170, 600, 210, 720, 0, 825);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = makeGoldGrad(ctx, 0, 700, 210, 860);
    ctx.beginPath();
    ctx.moveTo(0, 795);
    ctx.bezierCurveTo(130, 745, 220, 645, 260, 565);
    ctx.lineTo(280, 585);
    ctx.bezierCurveTo(225, 695, 130, 795, 0, 855);
    ctx.closePath();
    ctx.fill();

    // Flowing Multi-Layered Side Waves (Right)
    ctx.fillStyle = makeGoldGrad(ctx, CARD_W - 260, 280, CARD_W, 560);
    ctx.beginPath();
    ctx.moveTo(CARD_W, 295);
    ctx.bezierCurveTo(CARD_W - 220, 390, CARD_W - 270, 575, CARD_W, 710);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = BRAND.emeraldMid;
    ctx.beginPath();
    ctx.moveTo(CARD_W, 338);
    ctx.bezierCurveTo(CARD_W - 205, 435, CARD_W - 245, 605, CARD_W, 695);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = BRAND.forestDark;
    ctx.beginPath();
    ctx.moveTo(CARD_W, 430);
    ctx.bezierCurveTo(CARD_W - 180, 500, CARD_W - 210, 640, CARD_W, 735);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = makeGoldGrad(ctx, CARD_W - 260, 540, CARD_W, 720);
    ctx.beginPath();
    ctx.moveTo(CARD_W, 635);
    ctx.bezierCurveTo(CARD_W - 150, 595, CARD_W - 230, 520, CARD_W - 270, 445);
    ctx.lineTo(CARD_W - 250, 425);
    ctx.bezierCurveTo(CARD_W - 195, 515, CARD_W - 120, 565, CARD_W, 585);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Top Heading
    if (!isThumb) {
      ctx.save();
      ctx.fillStyle = BRAND.forestDark;
      ctx.font = "700 46px 'Hind Siliguri', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("পার্বতীনগর–বঙ্গাখাঁ কমিউনিটি গ্রুপ", CARD_W / 2, 114);
      ctx.restore();
    }

    // Center Tall Rounded Frame
    const pw = 668;
    const ph = 708;
    const px = (CARD_W - pw) / 2;
    const py = 188;

    ctx.save();
    ctx.shadowColor = "rgba(10, 59, 40, 0.14)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    roundRectPath(ctx, px - 14, py - 14, pw + 28, ph + 28, 60);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();

    // Outer emerald stroke
    roundRectPath(ctx, px - 12, py - 12, pw + 24, ph + 24, 58);
    ctx.lineWidth = 8;
    ctx.strokeStyle = makeEmeraldGrad(ctx, px, py, px + pw, py + ph);
    ctx.stroke();

    // Inner metallic gold stroke
    roundRectPath(ctx, px - 2, py - 2, pw + 4, ph + 4, 50);
    ctx.lineWidth = 5;
    ctx.strokeStyle = makeGoldGrad(ctx, px, py, px + pw, py + ph);
    ctx.stroke();

    // Clipped photo
    ctx.save();
    roundRectPath(ctx, px, py, pw, ph, 48);
    ctx.clip();
    if (photoImg) {
      drawCroppedPhoto(ctx, photoImg, px, py, pw, ph, crop);
    } else if (!isThumb) {
      drawPlaceholder(ctx, px + pw / 2, py + ph / 2);
    } else {
      ctx.fillStyle = BRAND.placeholder;
      ctx.fillRect(px, py, pw, ph);
    }
    ctx.restore();

    // Bottom-right circular symbol/logo badge
    if (!isThumb) {
      drawCornerBadge(ctx, px + pw - 22, py + ph - 38, 96, badge, customBadgeImg);
    }

    // Name Pill + Message
    if (!isThumb) {
      const displayName = (name || "").trim() || "আপনার নাম";
      ctx.save();
      ctx.font = "700 46px 'Hind Siliguri', sans-serif";
      const pillW = Math.min(CARD_W - 140, Math.max(410, ctx.measureText(displayName).width + 110));
      roundRectPath(ctx, (CARD_W - pillW) / 2, 946, pillW, 92, 46);
      ctx.fillStyle = makeEmeraldGrad(ctx, 0, 946, 0, 1038);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(displayName, CARD_W / 2, 994, pillW - 60);
      ctx.restore();

      drawMessageText(ctx, message, CARD_W / 2, 1124, CARD_W - 150, 38, BRAND.textDark);
    }

    // Bottom Footer Bar
    ctx.fillStyle = makeGoldGrad(ctx, 0, CARD_H - 118, CARD_W, CARD_H - 108);
    ctx.fillRect(0, CARD_H - 118, CARD_W, 10);
    ctx.fillStyle = makeEmeraldGrad(ctx, 0, CARD_H - 108, 0, CARD_H);
    ctx.fillRect(0, CARD_H - 108, CARD_W, 108);

    if (!isThumb) {
      ctx.save();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "600 34px 'Hind Siliguri', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("যোগাযোগ • সহযোগিতা • উন্নয়ন", CARD_W / 2, CARD_H - 54);
      ctx.restore();
    }
  }

  // ==================== TEMPLATE 3: EDITORIAL BORDER (বর্ডার ফ্রেম — Exact Match) ====================
  function drawFrameEditorial(ctx, opts) {
    const { photoImg, crop, name, message, badge, customBadgeImg, isThumb } = opts;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    // Outer solid emerald border
    ctx.strokeStyle = makeEmeraldGrad(ctx, 0, 0, CARD_W, CARD_H);
    ctx.lineWidth = 38;
    ctx.strokeRect(19, 19, CARD_W - 38, CARD_H - 38);

    // Crisp inner metallic gold double border
    ctx.strokeStyle = makeGoldGrad(ctx, 58, 58, CARD_W - 58, CARD_H - 58);
    ctx.lineWidth = 6;
    ctx.strokeRect(60, 60, CARD_W - 120, CARD_H - 120);

    // Diagonal metallic gold ribbon accents (top-right and bottom-left matching reference)
    ctx.save();
    ctx.fillStyle = makeGoldGrad(ctx, CARD_W - 250, 0, CARD_W, 250);
    ctx.beginPath();
    ctx.moveTo(CARD_W - 285, 0);
    ctx.lineTo(CARD_W - 215, 0);
    ctx.lineTo(CARD_W, 215);
    ctx.lineTo(CARD_W, 285);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = makeGoldGrad(ctx, 0, CARD_H - 250, 250, CARD_H);
    ctx.beginPath();
    ctx.moveTo(0, CARD_H - 285);
    ctx.lineTo(0, CARD_H - 215);
    ctx.lineTo(215, CARD_H);
    ctx.lineTo(285, CARD_H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Top Heading
    if (!isThumb) {
      ctx.save();
      ctx.fillStyle = BRAND.forestDark;
      ctx.font = "700 44px 'Hind Siliguri', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("পার্বতীনগর–বঙ্গাখাঁ কমিউনিটি গ্রুপ", CARD_W / 2, 152);
      ctx.restore();
    }

    // Center Square Double-Line Photo Frame
    const pw = 688;
    const ph = 668;
    const px = (CARD_W - pw) / 2;
    const py = 228;

    ctx.strokeStyle = BRAND.emeraldMid;
    ctx.lineWidth = 8;
    ctx.strokeRect(px - 18, py - 18, pw + 36, ph + 36);

    ctx.strokeStyle = makeGoldGrad(ctx, px, py, px + pw, py + ph);
    ctx.lineWidth = 5;
    ctx.strokeRect(px - 4, py - 4, pw + 8, ph + 8);

    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();
    if (photoImg) {
      drawCroppedPhoto(ctx, photoImg, px, py, pw, ph, crop);
    } else if (!isThumb) {
      drawPlaceholder(ctx, px + pw / 2, py + ph / 2);
    } else {
      ctx.fillStyle = BRAND.placeholder;
      ctx.fillRect(px, py, pw, ph);
    }
    ctx.restore();

    // Bottom-right circular symbol/logo badge
    if (!isThumb) {
      drawCornerBadge(ctx, px + pw - 16, py + ph - 32, 96, badge, customBadgeImg);
    }

    // Un-boxed Name, Delicate Gold Divider, and Message
    if (!isThumb) {
      const displayName = (name || "").trim() || "আপনার নাম";
      ctx.save();
      ctx.fillStyle = BRAND.forestDark;
      ctx.font = "700 54px 'Hind Siliguri', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(displayName, CARD_W / 2, 994, CARD_W - 180);
      ctx.restore();

      ctx.fillStyle = makeGoldGrad(ctx, CARD_W / 2 - 230, 0, CARD_W / 2 + 230, 0);
      ctx.fillRect(CARD_W / 2 - 230, 1044, 460, 4.5);

      drawMessageText(ctx, message, CARD_W / 2, 1126, CARD_W - 190, 38, BRAND.textDark);
    }

    // Bottom Trapezoid Footer Tab
    ctx.save();
    ctx.fillStyle = makeEmeraldGrad(ctx, 0, CARD_H - 96, 0, CARD_H);
    ctx.beginPath();
    ctx.moveTo(CARD_W / 2 - 355, CARD_H);
    ctx.lineTo(CARD_W / 2 - 305, CARD_H - 94);
    ctx.lineTo(CARD_W / 2 + 305, CARD_H - 94);
    ctx.lineTo(CARD_W / 2 + 355, CARD_H);
    ctx.closePath();
    ctx.fill();

    if (!isThumb) {
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "600 32px 'Hind Siliguri', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("যোগাযোগ • সহযোগিতা • উন্নয়ন", CARD_W / 2, CARD_H - 46);
    }
    ctx.restore();
  }

  function renderFrameToCanvas(ctx, width, height, frameKey, opts) {
    ctx.save();
    ctx.clearRect(0, 0, width, height);
    ctx.scale(width / CARD_W, height / CARD_H);

    if (frameKey === "rounded") {
      drawFrameRounded(ctx, opts);
    } else if (frameKey === "editorial") {
      drawFrameEditorial(ctx, opts);
    } else {
      drawFrameCircle(ctx, opts);
    }
    ctx.restore();
  }

  function renderMainCard() {
    renderFrameToCanvas(cardCtx, CARD_W, CARD_H, state.frame, {
      photoImg: state.photoImg,
      crop: state.crop,
      name: state.name,
      message: state.message,
      badge: state.badge,
      customBadgeImg: state.customBadgeImg,
      isThumb: false,
    });
  }

  function renderThumbnails() {
    const thumbs = frameGrid.querySelectorAll("canvas[data-thumb]");
    thumbs.forEach((cv) => {
      const key = cv.getAttribute("data-thumb");
      const tCtx = cv.getContext("2d");
      renderFrameToCanvas(tCtx, cv.width, cv.height, key, {
        photoImg: state.photoImg,
        crop: state.crop,
        name: "",
        message: "",
        badge: "none",
        customBadgeImg: null,
        isThumb: true,
      });
    });
  }

  function renderAll() {
    renderMainCard();
    renderThumbnails();
  }

  function updateCharCounter() {
    const len = messageInput.value.length;
    charCount.textContent = `${toBanglaDigits(len)}/${toBanglaDigits(MAX_MSG_CHARS)}`;
  }

  // ==================== CROP MODAL LOGIC ====================
  function renderCropStage() {
    const size = cropCanvas.width;
    cropCtx.clearRect(0, 0, size, size);
    cropCtx.fillStyle = "#16241D";
    cropCtx.fillRect(0, 0, size, size);

    if (tempPhotoImg) {
      drawCroppedPhoto(cropCtx, tempPhotoImg, 0, 0, size, size, tempCrop);
    }

    cropCtx.save();
    cropCtx.strokeStyle = "rgba(255,255,255,0.28)";
    cropCtx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      const pos = (size / 3) * i;
      cropCtx.beginPath();
      cropCtx.moveTo(pos, 0);
      cropCtx.lineTo(pos, size);
      cropCtx.stroke();
      cropCtx.beginPath();
      cropCtx.moveTo(0, pos);
      cropCtx.lineTo(size, pos);
      cropCtx.stroke();
    }
    cropCtx.restore();

    renderFrameToCanvas(
      modalPreviewCtx,
      modalPreviewCanvas.width,
      modalPreviewCanvas.height,
      state.frame,
      {
        photoImg: tempPhotoImg,
        crop: tempCrop,
        name: state.name,
        message: state.message,
        badge: state.badge,
        customBadgeImg: state.customBadgeImg,
        isThumb: false,
      }
    );
  }

  function clampTempCrop() {
    if (!tempPhotoImg) return;
    const iw = tempPhotoImg.naturalWidth || tempPhotoImg.width;
    const ih = tempPhotoImg.naturalHeight || tempPhotoImg.height;
    const baseScale = Math.max(1 / iw, 1 / ih);
    const drawW = iw * baseScale * tempCrop.zoom;
    const drawH = ih * baseScale * tempCrop.zoom;
    const maxOx = Math.max(0, (drawW - 1) / 2);
    const maxOy = Math.max(0, (drawH - 1) / 2);
    tempCrop.ox = Math.max(-maxOx, Math.min(maxOx, tempCrop.ox));
    tempCrop.oy = Math.max(-maxOy, Math.min(maxOy, tempCrop.oy));
  }

  function openCropModal(img, initialCrop) {
    tempPhotoImg = img;
    tempCrop = { ...initialCrop };
    zoomSlider.value = String(tempCrop.zoom);
    cropModal.hidden = false;
    document.body.style.overflow = "hidden";
    renderCropStage();
  }

  function closeCropModal() {
    cropModal.hidden = true;
    document.body.style.overflow = "";
    tempPhotoImg = null;
  }

  cropStage.addEventListener("mousedown", (e) => {
    isDragging = true;
    lastPointer = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener("mousemove", (e) => {
    if (!isDragging || cropModal.hidden) return;
    const rect = cropStage.getBoundingClientRect();
    const dx = (e.clientX - lastPointer.x) / rect.width;
    const dy = (e.clientY - lastPointer.y) / rect.height;
    lastPointer = { x: e.clientX, y: e.clientY };
    tempCrop.ox += dx;
    tempCrop.oy += dy;
    clampTempCrop();
    renderCropStage();
  });

  window.addEventListener("mouseup", () => {
    isDragging = false;
  });

  cropStage.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1) {
      isDragging = true;
      pinchStartDist = null;
      lastPointer = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    } else if (e.touches.length === 2) {
      isDragging = false;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDist = Math.hypot(dx, dy);
      pinchStartZoom = tempCrop.zoom;
    }
  }, { passive: false });

  cropStage.addEventListener("touchmove", (e) => {
    e.preventDefault();
    if (e.touches.length === 1 && isDragging) {
      const rect = cropStage.getBoundingClientRect();
      const dx = (e.touches[0].clientX - lastPointer.x) / rect.width;
      const dy = (e.touches[0].clientY - lastPointer.y) / rect.height;
      lastPointer = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      tempCrop.ox += dx;
      tempCrop.oy += dy;
      clampTempCrop();
      renderCropStage();
    } else if (e.touches.length === 2 && pinchStartDist) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const nextZoom = Math.max(1, Math.min(3.5, pinchStartZoom * (dist / pinchStartDist)));
      tempCrop.zoom = nextZoom;
      zoomSlider.value = String(nextZoom);
      clampTempCrop();
      renderCropStage();
    }
  }, { passive: false });

  cropStage.addEventListener("touchend", () => {
    isDragging = false;
    pinchStartDist = null;
  });

  zoomSlider.addEventListener("input", () => {
    tempCrop.zoom = parseFloat(zoomSlider.value);
    clampTempCrop();
    renderCropStage();
  });

  cropCloseBtn.addEventListener("click", closeCropModal);
  cropCancelBtn.addEventListener("click", closeCropModal);
  cropResetBtn.addEventListener("click", () => {
    tempCrop = { zoom: 1, ox: 0, oy: 0 };
    zoomSlider.value = "1";
    renderCropStage();
  });
  cropConfirmBtn.addEventListener("click", () => {
    if (tempPhotoImg) {
      state.photoImg = tempPhotoImg;
      state.crop = { ...tempCrop };
      uploadBtnText.textContent = "ছবি পরিবর্তন করুন";
      reeditBtn.hidden = false;
      renderAll();
      showToast("ছবি সুন্দরভাবে বসানো হয়েছে!");
    }
    closeCropModal();
  });

  // Info Modal
  infoBtn.addEventListener("click", () => {
    infoModal.hidden = false;
    document.body.style.overflow = "hidden";
  });
  const closeInfo = () => {
    infoModal.hidden = true;
    document.body.style.overflow = "";
  };
  infoCloseBtn.addEventListener("click", closeInfo);
  infoOkBtn.addEventListener("click", closeInfo);

  // ==================== EVENT LISTENERS ====================
  function triggerUpload() {
    photoInput.value = "";
    photoInput.click();
  }

  uploadBtn.addEventListener("click", triggerUpload);
  canvasWrapper.addEventListener("click", () => {
    if (state.photoImg) {
      openCropModal(state.photoImg, state.crop);
    } else {
      triggerUpload();
    }
  });

  reeditBtn.addEventListener("click", () => {
    if (state.photoImg) {
      openCropModal(state.photoImg, state.crop);
    }
  });

  photoInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("অনুগ্রহ করে একটি সঠিক ছবি সিলেক্ট করুন।");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        openCropModal(img, { zoom: 1, ox: 0, oy: 0 });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  nameInput.addEventListener("input", () => {
    state.name = nameInput.value;
    renderMainCard();
  });

  messageInput.addEventListener("input", () => {
    state.message = messageInput.value;
    updateCharCounter();
    renderMainCard();
  });

  function setActiveBadgeUI(badgeKey) {
    badgeRow.querySelectorAll(".badge-chip").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-badge") === badgeKey);
    });
    badgeUploadBtn.classList.toggle("active", badgeKey === "custom");
  }

  badgeRow.addEventListener("click", (e) => {
    const chip = e.target.closest(".badge-chip");
    if (!chip) return;
    const key = chip.getAttribute("data-badge");
    state.badge = key;
    setActiveBadgeUI(key);
    renderMainCard();
  });

  badgeUploadBtn.addEventListener("click", () => {
    badgeLogoInput.value = "";
    badgeLogoInput.click();
  });

  badgeLogoInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("সঠিক লোগো ছবি (PNG/JPG) সিলেক্ট করুন।");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        state.customBadgeImg = img;
        state.badge = "custom";
        setActiveBadgeUI("custom");
        badgeUploadBtn.querySelector("span").textContent = "✓ লোগো পরিবর্তন করুন";
        renderMainCard();
        showToast("কাস্টম লোগো যুক্ত হয়েছে!");
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  frameGrid.addEventListener("click", (e) => {
    const btn = e.target.closest(".frame-option");
    if (!btn) return;
    frameGrid.querySelectorAll(".frame-option").forEach((el) => el.classList.remove("active"));
    btn.classList.add("active");
    state.frame = btn.getAttribute("data-frame");
    renderMainCard();
  });

  downloadBtn.addEventListener("click", () => {
    renderMainCard();
    try {
      const dataUrl = cardCanvas.toDataURL("image/png", 1.0);
      const link = document.createElement("a");
      link.download = `parbatinagar-bongakha-${state.frame}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast("HD পোস্টার (১০৮০×১৩৫০) ডাউনলোড হয়েছে!");
    } catch (err) {
      showToast("ডাউনলোডে সমস্যা হয়েছে, আবার চেষ্টা করুন।");
    }
  });

  updateCharCounter();
  renderAll();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      renderAll();
    });
  }
})();
