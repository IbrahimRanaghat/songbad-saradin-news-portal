(function (global) {
  "use strict";

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = src;
    });
  }

  function wrapText(ctx, text, maxWidth) {
    const words = (text || "").trim().split(/\s+/);
    const lines = [];
    let current = "";
    for (let i = 0; i < words.length; i++) {
      const test = current ? current + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = words[i];
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  async function renderPhotoCard(canvas, article) {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const W = 1080;
    const H = 1080;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // White background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // Top-left Bengali Date
    let dateStr = "";
    try {
      dateStr = new Date(article.createdAt || Date.now()).toLocaleDateString("bn-BD", {
        day: "numeric",
        month: "long",
        year: "numeric"
      });
    } catch {
      dateStr = new Date().toLocaleDateString();
    }
    ctx.fillStyle = "#282a36";
    ctx.font = "700 30px 'Noto Sans Bengali', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(dateStr, 48, 68);

    // Top-right Brand Logo
    try {
      const logo = await loadImage("./assets/logo.svg");
      const logoH = 68;
      const logoW = (logo.width / logo.height) * logoH || 300;
      ctx.drawImage(logo, W - 48 - logoW, 34, logoW, logoH);
    } catch {
      ctx.fillStyle = "#c20000";
      ctx.font = "800 34px 'Noto Serif Bengali', serif";
      ctx.textAlign = "right";
      ctx.fillText("সংবাদ সারাদিন", W - 48, 68);
    }

    // Center News Photo (cover crop)
    const imgY = 130;
    const imgH = 570;
    let photo = null;
    try {
      photo = await loadImage(article.imageUrl || "./assets/news-placeholder.svg");
    } catch {
      try {
        photo = await loadImage("./assets/news-placeholder.svg");
      } catch {
        photo = null;
      }
    }

    if (photo) {
      const scale = Math.max(W / photo.width, imgH / photo.height);
      const drawW = photo.width * scale;
      const drawH = photo.height * scale;
      const offsetX = (W - drawW) / 2;
      const offsetY = imgY + (imgH - drawH) / 2;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, imgY, W, imgH);
      ctx.clip();
      ctx.drawImage(photo, offsetX, offsetY, drawW, drawH);
      ctx.restore();
    } else {
      ctx.fillStyle = "#f2f2f2";
      ctx.fillRect(0, imgY, W, imgH);
    }

    // Headline below photo
    ctx.fillStyle = "#282a36";
    ctx.font = "700 42px 'Noto Serif Bengali', 'Noto Sans Bengali', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const lines = wrapText(ctx, article.title || "", W - 110).slice(0, 3);
    const lineHeight = 60;
    const totalTextH = lines.length * lineHeight;
    let startY = 735 + Math.max(0, (210 - totalTextH) / 2);

    lines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, startY + idx * lineHeight);
    });

    // Divider line
    ctx.strokeStyle = "#e2e5e9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 975);
    ctx.lineTo(W - 40, 975);
    ctx.stroke();

    // Bottom Callout
    ctx.fillStyle = "#282a36";
    ctx.font = "700 30px 'Noto Sans Bengali', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("« « বিস্তারিত কমেন্টে » »", W / 2, 1028);
  }

  function getArticleShareUrl(articleId) {
    return new URL("./article.html?id=" + encodeURIComponent(articleId), window.location.href).href;
  }

  function downloadCanvasPng(canvas, filename) {
    const link = document.createElement("a");
    link.download = filename || "songbad-saradin-card.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  async function shareWithPhotoCard(canvas, article, onStatus) {
    const url = getArticleShareUrl(article.id);
    const text = `${article.title}\n\nবিস্তারিত পড়ুন: ${url}`;

    if (navigator.share) {
      try {
        const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
        const file = new File([blob], "songbad-saradin-news.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: article.title,
            text: text,
            url: url,
            files: [file]
          });
          if (onStatus) onStatus("Shared with Photo Card!");
          return;
        }
        await navigator.share({ title: article.title, text: text, url: url });
        if (onStatus) onStatus("Link shared!");
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      if (onStatus) onStatus("লিংক কপি হয়েছে! ফটোকার্ডসহ শেয়ার করতে Download বাটন ব্যবহার করুন।");
    } catch {
      if (onStatus) onStatus("লিংক: " + url);
    }
  }

  global.SongbadPhotoCard = {
    renderPhotoCard,
    getArticleShareUrl,
    downloadCanvasPng,
    shareWithPhotoCard
  };
})(window);
