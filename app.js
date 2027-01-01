// Ứng dụng Kệ Sách Lật Điện Tử Thơ Mầm Non 5–6 Tuổi
(function () {
  const books = window.BOOKS_DATA || [];

  const shelfView = document.getElementById("shelfView");
  const readerView = document.getElementById("readerView");
  const bookGrid = document.getElementById("bookGrid");
  const pageCard = document.getElementById("pageCard");
  const pageDots = document.getElementById("pageDots");
  const pageCounter = document.getElementById("pageCounter");
  const readerTopicBadge = document.getElementById("readerTopicBadge");
  const readerBookTitle = document.getElementById("readerBookTitle");
  const voiceAudio = document.getElementById("voiceAudio");
  const voiceBtnText = document.getElementById("voiceBtnText");

  const btnPrevPage = document.getElementById("btnPrevPage");
  const btnNextPage = document.getElementById("btnNextPage");
  const btnBackShelf = document.getElementById("btnBackShelf");
  const btnHomeLogo = document.getElementById("btnHomeLogo");
  const btnReplayVoice = document.getElementById("btnReplayVoice");
  const btnAutoPlay = document.getElementById("btnAutoPlay");
  const autoPlayLabel = document.getElementById("autoPlayLabel");
  const btnFontUp = document.getElementById("btnFontUp");
  const btnFontDown = document.getElementById("btnFontDown");
  const btnFullscreen = document.getElementById("btnFullscreen");
  const btnBgMusic = document.getElementById("btnBgMusic");

  const scriptModal = document.getElementById("scriptModal");
  const modalBookTabs = document.getElementById("modalBookTabs");
  const modalScriptContent = document.getElementById("modalScriptContent");
  const btnOpenScript = document.getElementById("btnOpenScript");
  const btnCloseModal = document.getElementById("btnCloseModal");
  const btnCloseModalBottom = document.getElementById("btnCloseModalBottom");

  let currentBook = null;
  let currentPageIdx = 0;
  let autoPlay = false;
  let autoTimer = null;
  let poemRem = 1.85;
  let activeScriptTab = 0;

  // Web Audio API cho tiếng lật giấy nhẹ, tiếng chuông khen thưởng & nhạc nền hộp nhạc êm dịu
  let audioCtx = null;
  let bgMusicOn = false;
  let bgMusicTimer = null;

  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playPageFlipSfx() {
    try {
      ensureAudioCtx();
      if (!audioCtx) return;
      const dur = 0.14;
      const bufferSize = audioCtx.sampleRate * dur;
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const env = Math.sin((i / bufferSize) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * 0.08;
      }
      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1300;
      noise.connect(filter);
      filter.connect(audioCtx.destination);
      noise.start();
    } catch (_) {}
  }

  function playChime(isCorrect) {
    try {
      ensureAudioCtx();
      if (!audioCtx) return;
      const notes = isCorrect ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 349.23];
      notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const t0 = audioCtx.currentTime + i * 0.09;
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.exponentialRampToValueAtTime(0.11, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.36);
      });
    } catch (_) {}
  }

  function toggleBgMusic() {
    bgMusicOn = !bgMusicOn;
    btnBgMusic.setAttribute("aria-pressed", String(bgMusicOn));
    btnBgMusic.innerHTML = bgMusicOn
      ? '<span>🎵</span> <span class="hide-sm">Nhạc nền: Bật</span>'
      : '<span>🎵</span> <span class="hide-sm">Nhạc nền: Tắt</span>';

    if (bgMusicTimer) {
      clearInterval(bgMusicTimer);
      bgMusicTimer = null;
    }
    if (!bgMusicOn) return;

    ensureAudioCtx();
    // Giai điệu ngũ cung êm dịu âm lượng thật nhỏ làm nền đọc thơ
    const melody = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440.0];
    let step = 0;
    const playTick = () => {
      if (!bgMusicOn || !audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.value = melody[step % melody.length];
      step++;
      const now = audioCtx.currentTime;
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.exponentialRampToValueAtTime(0.024, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.15);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 1.2);
    };
    playTick();
    bgMusicTimer = setInterval(playTick, 1250);
  }

  function stopVoice() {
    clearTimeout(autoTimer);
    voiceAudio.pause();
    voiceAudio.currentTime = 0;
    const box = document.querySelector(".poem-caption-box");
    if (box) box.classList.remove("speaking");
  }

  function playAudioSrc(src, onEndedCallback) {
    stopVoice();
    if (!src) return;
    voiceAudio.src = src;
    voiceAudio.playbackRate = 0.94;
    const box = document.querySelector(".poem-caption-box");
    if (box) box.classList.add("speaking");
    voiceBtnText.textContent = "Đang đọc... (Bấm để đọc lại)";
    voiceAudio.onended = () => {
      if (box) box.classList.remove("speaking");
      voiceBtnText.textContent = "Nghe cô đọc lại trang này";
      if (typeof onEndedCallback === "function") onEndedCallback();
    };
    voiceAudio.onerror = () => {
      if (box) box.classList.remove("speaking");
      voiceBtnText.textContent = "Nghe cô đọc trang này";
    };
    voiceAudio.play().catch(() => {
      voiceBtnText.textContent = "Bấm để nghe cô đọc";
    });
  }

  // Render kệ sách 5 bài thơ
  function renderShelf() {
    bookGrid.innerHTML = "";
    books.forEach((b, idx) => {
      const card = document.createElement("article");
      card.className = "book-shelf-card";
      const coverImg = `./assets/images/${b.id}_p1.jpg`;
      card.innerHTML = `
        <div class="book-cover-thumb">
          <div class="book-spine-accent"></div>
          <span class="shelf-topic-tag" style="background:${b.theme_color}">${b.topic_num}: ${b.topic_name}</span>
          <img src="${coverImg}" alt="Bìa sách bài thơ ${b.title}" loading="lazy" />
          <span class="shelf-pages-tag">📖 ${b.pages.length} trang</span>
        </div>
        <div class="book-card-body">
          <h3>Bài thơ: ${b.title}</h3>
          <div class="book-author">✍️ Tác giả: ${b.author}</div>
          <p class="book-landscape-desc">${b.landscape_summary}</p>
          <button class="open-book-btn" type="button" style="background:${b.theme_color}">
            🔊 Mở sách lật &amp; Nghe đọc
          </button>
        </div>
      `;
      card.addEventListener("click", () => openBook(idx));
      bookGrid.appendChild(card);
    });
  }

  function openBook(bookIdx) {
    currentBook = books[bookIdx];
    currentPageIdx = 0;
    document.documentElement.style.setProperty("--primary", currentBook.theme_color);
    document.documentElement.style.setProperty("--cream", currentBook.theme_bg);

    readerTopicBadge.textContent = `${currentBook.topic_num} • ${currentBook.topic_name}`;
    readerTopicBadge.style.background = currentBook.theme_color;
    readerBookTitle.textContent = `Bài thơ: ${currentBook.title} (${currentBook.author})`;

    shelfView.classList.add("hidden");
    readerView.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });

    renderPage("next", true);
  }

  function backToShelf() {
    stopVoice();
    setAutoPlay(false);
    readerView.classList.add("hidden");
    shelfView.classList.remove("hidden");
    document.documentElement.style.setProperty("--primary", "#e06d53");
  }

  function renderDots() {
    pageDots.innerHTML = "";
    currentBook.pages.forEach((p, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dot-btn" + (i === currentPageIdx ? " active" : "");
      btn.textContent = p.type === "quiz" ? "?" : p.page_no;
      btn.title = p.type === "quiz" ? "Câu hỏi tương tác" : `Trang ${p.page_no}`;
      btn.addEventListener("click", () => {
        if (i === currentPageIdx) return;
        const dir = i > currentPageIdx ? "next" : "prev";
        currentPageIdx = i;
        playPageFlipSfx();
        renderPage(dir, true);
      });
      pageDots.appendChild(btn);
    });
  }

  function renderPage(direction, autoSpeak) {
    if (!currentBook) return;
    const page = currentBook.pages[currentPageIdx];
    const total = currentBook.pages.length;

    btnPrevPage.disabled = currentPageIdx === 0;
    btnNextPage.disabled = currentPageIdx === total - 1;
    pageCounter.textContent = `Trang ${page.page_no} / ${total}`;
    renderDots();

    pageCard.classList.remove("flip-next", "flip-prev");
    void pageCard.offsetWidth;
    pageCard.classList.add(direction === "prev" ? "flip-prev" : "flip-next");

    if (page.type === "quiz") {
      renderQuizPage(page);
    } else {
      const imgPath = `./assets/images/${currentBook.id}_p${page.page_no}.jpg`;
      let captionHtml = "";
      if (page.type === "cover") {
        captionHtml = `
          <div class="poem-caption-box">
            <div class="cover-heading">${page.heading}</div>
            <div class="cover-subheading">${page.subheading}</div>
            <div class="cover-meta-line">${page.lines.join(" • ")}</div>
          </div>
        `;
      } else {
        const linesHtml = page.lines.map((l) => `<div class="poem-line">${l}</div>`).join("");
        captionHtml = `<div class="poem-caption-box">${linesHtml}</div>`;
      }

      pageCard.innerHTML = `
        <div class="art-box">
          <img src="${imgPath}" alt="Minh họa ${currentBook.title} - Trang ${page.page_no}" />
          <span class="page-badge-corner">${page.type === "cover" ? "✨ Trang Bìa" : `Trang ${page.page_no}`}</span>
        </div>
        ${captionHtml}
      `;
    }

    if (autoSpeak) {
      playAudioSrc(`./${page.audio_file}`, () => {
        if (autoPlay && currentPageIdx < total - 1) {
          autoTimer = setTimeout(() => {
            goNextPage();
          }, 1100);
        } else if (autoPlay && currentPageIdx === total - 1) {
          setAutoPlay(false);
        }
      });
    }
  }

  function renderQuizPage(page) {
    let html = `
      <div class="quiz-container">
        <div class="quiz-header-banner">
          <h3>🌟 ${page.heading} 🌟</h3>
          <p>Bấm nghe câu hỏi và chọn đáp án đúng cùng cô giáo nha!</p>
        </div>
    `;

    currentBook.questions.forEach((q, qIdx) => {
      const labels = ["A", "B", "C"];
      // Xáo trộn vị trí hiển thị cố định theo chỉ số câu hỏi để đáp án đúng không phải lúc nào cũng nằm dòng đầu
      const order = qIdx === 0 ? [0, 1, 2] : qIdx === 1 ? [1, 0, 2] : [2, 1, 0];
      const optsHtml = order
        .map((origIdx, dispIdx) => {
          return `<button type="button" class="quiz-opt-btn" data-q="${qIdx}" data-orig="${origIdx}">
            <strong>${labels[dispIdx]}.</strong> ${q.options[origIdx]}
          </button>`;
        })
        .join("");

      html += `
        <div class="quiz-card">
          <div class="quiz-q-top">
            <div class="quiz-q-title">Câu ${q.q_no}: ${q.question}</div>
            <button type="button" class="listen-q-btn" data-qaudio="./${q.question_audio}">
              🔊 Nghe câu hỏi
            </button>
          </div>
          <div class="quiz-options">${optsHtml}</div>
          <div class="quiz-feedback hidden" id="qfb_${qIdx}"></div>
        </div>
      `;
    });

    html += `</div>`;
    pageCard.innerHTML = html;

    pageCard.querySelectorAll(".listen-q-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        playAudioSrc(btn.getAttribute("data-qaudio"));
      });
    });

    pageCard.querySelectorAll(".quiz-opt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const qIdx = Number(btn.getAttribute("data-q"));
        const origIdx = Number(btn.getAttribute("data-orig"));
        const qObj = currentBook.questions[qIdx];
        const fb = document.getElementById(`qfb_${qIdx}`);
        const siblingBtns = pageCard.querySelectorAll(`.quiz-opt-btn[data-q="${qIdx}"]`);

        siblingBtns.forEach((b) => b.classList.remove("correct", "wrong"));

        if (origIdx === qObj.correct) {
          btn.classList.add("correct");
          fb.className = "quiz-feedback ok";
          fb.textContent = "🎉 " + qObj.praise;
          fb.classList.remove("hidden");
          playChime(true);
          playAudioSrc(`./${qObj.praise_audio}`);
        } else {
          btn.classList.add("wrong");
          fb.className = "quiz-feedback retry";
          fb.textContent = "💡 Chưa đúng rồi nè, con lắng nghe lại và chọn đáp án khác cùng cô nha!";
          fb.classList.remove("hidden");
          playChime(false);
        }
      });
    });
  }

  function goNextPage() {
    if (!currentBook || currentPageIdx >= currentBook.pages.length - 1) return;
    currentPageIdx++;
    playPageFlipSfx();
    renderPage("next", true);
  }

  function goPrevPage() {
    if (!currentBook || currentPageIdx <= 0) return;
    currentPageIdx--;
    playPageFlipSfx();
    renderPage("prev", true);
  }

  function setAutoPlay(state) {
    autoPlay = state;
    clearTimeout(autoTimer);
    btnAutoPlay.setAttribute("aria-pressed", String(autoPlay));
    autoPlayLabel.textContent = autoPlay ? "Đang tự lật" : "Tự động đọc";
  }

  // Modal kịch bản & Canva prompt
  function renderScriptModal(tabIdx) {
    activeScriptTab = tabIdx;
    modalBookTabs.innerHTML = "";
    books.forEach((b, i) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "tab-chip" + (i === activeScriptTab ? " active" : "");
      chip.textContent = `${i + 1}. ${b.title}`;
      chip.addEventListener("click", () => renderScriptModal(i));
      modalBookTabs.appendChild(chip);
    });

    const b = books[activeScriptTab];
    if (!b) return;

    const rowsHtml = b.pages
      .map((p) => {
        const textHtml =
          p.type === "cover"
            ? `<strong>${p.heading}</strong><br/><em>${p.subheading}</em><br/>${p.lines.join(" | ")}`
            : p.type === "quiz"
            ? `<strong>${p.heading}</strong><br/>${p.lines.join("<br/>")}`
            : `<strong>${p.lines.join("<br/>")}</strong>`;

        const escapedPrompt = p.canva_prompt.replace(/"/g, "&quot;");
        return `
          <tr>
            <td><strong>Trang ${p.page_no}</strong></td>
            <td>${textHtml}</td>
            <td>
              ${p.canva_prompt}<br/>
              <button type="button" class="copy-prompt-btn" data-prompt="${escapedPrompt}">📋 Sao chép gợi ý ảnh Canva</button>
            </td>
            <td>
              <strong>Giọng nữ miền Nam:</strong> <em>“${p.voice_text}”</em><br/>
              <small><strong>Hiệu ứng:</strong> ${p.sfx_note}</small>
            </td>
          </tr>
        `;
      })
      .join("");

    const qListHtml = b.questions
      .map(
        (q) => `
        <li style="margin-bottom:10px;">
          <strong>Câu ${q.q_no}:</strong> “${q.question}”<br/>
          <span>→ <em>Đáp án mong đợi:</em> ${q.options[0]}.</span><br/>
          <span>→ <em>Lời cô giáo khen &amp; giáo dục:</em> “${q.praise}”</span>
        </li>
      `
      )
      .join("");

    modalScriptContent.innerHTML = `
      <div class="script-summary-box">
        <div><strong>📌 ${b.topic_num} – ${b.topic_name}</strong> (${b.time_range}) • <strong>Bài thơ:</strong> ${b.title} – <em>${b.author}</em> (${b.pages.length} trang)</div>
        <div><strong>🎯 Mục tiêu giáo dục:</strong> ${b.educational_goal}</div>
        <div><strong>🎨 Phong cảnh riêng &amp; Bảng màu Canva:</strong> ${b.landscape_summary} <em>(${b.palette})</em></div>
        <div><strong>🔊 Định hướng âm thanh:</strong> ${b.music_cue}</div>
      </div>

      <table class="script-table">
        <thead>
          <tr>
            <th style="width:84px;">Trang</th>
            <th style="width:24%;">Lời thơ / Văn bản (Cỡ chữ to)</th>
            <th style="width:38%;">Gợi ý hình ảnh minh họa Canva</th>
            <th>Âm thanh sách lật (Giọng nữ miền Nam)</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="script-summary-box">
        <strong style="color:#b83b24;">💬 3 Câu hỏi tương tác cuối sách &amp; Bài học giáo dục:</strong>
        <ul style="margin-top:8px; padding-left:20px;">${qListHtml}</ul>
      </div>
    `;

    modalScriptContent.querySelectorAll(".copy-prompt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const text = btn.getAttribute("data-prompt");
        navigator.clipboard.writeText(text).then(() => {
          btn.textContent = "✅ Đã sao chép!";
          setTimeout(() => (btn.textContent = "📋 Sao chép gợi ý ảnh Canva"), 1500);
        });
      });
    });
  }

  // Gắn sự kiện
  btnNextPage.addEventListener("click", goNextPage);
  btnPrevPage.addEventListener("click", goPrevPage);
  btnBackShelf.addEventListener("click", backToShelf);
  btnHomeLogo.addEventListener("click", backToShelf);
  btnBgMusic.addEventListener("click", toggleBgMusic);

  btnReplayVoice.addEventListener("click", () => {
    if (!currentBook) return;
    const page = currentBook.pages[currentPageIdx];
    playAudioSrc(`./${page.audio_file}`);
  });

  btnAutoPlay.addEventListener("click", () => {
    setAutoPlay(!autoPlay);
    if (autoPlay && currentBook) {
      const page = currentBook.pages[currentPageIdx];
      playAudioSrc(`./${page.audio_file}`, () => {
        if (autoPlay && currentPageIdx < currentBook.pages.length - 1) {
          autoTimer = setTimeout(goNextPage, 1100);
        } else {
          setAutoPlay(false);
        }
      });
    }
  });

  btnFontUp.addEventListener("click", () => {
    poemRem = Math.min(2.6, poemRem + 0.15);
    document.documentElement.style.setProperty("--poem-size", `${poemRem}rem`);
  });

  btnFontDown.addEventListener("click", () => {
    poemRem = Math.max(1.35, poemRem - 0.15);
    document.documentElement.style.setProperty("--poem-size", `${poemRem}rem`);
  });

  btnFullscreen.addEventListener("click", () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  document.addEventListener("keydown", (e) => {
    if (!scriptModal.classList.contains("hidden")) {
      if (e.key === "Escape") scriptModal.classList.add("hidden");
      return;
    }
    if (readerView.classList.contains("hidden")) return;
    if (e.key === "ArrowRight") goNextPage();
    if (e.key === "ArrowLeft") goPrevPage();
  });

  btnOpenScript.addEventListener("click", () => {
    const startTab = currentBook ? books.findIndex((b) => b.id === currentBook.id) : 0;
    renderScriptModal(Math.max(0, startTab));
    scriptModal.classList.remove("hidden");
  });

  btnCloseModal.addEventListener("click", () => scriptModal.classList.add("hidden"));
  btnCloseModalBottom.addEventListener("click", () => scriptModal.classList.add("hidden"));
  scriptModal.addEventListener("click", (e) => {
    if (e.target === scriptModal) scriptModal.classList.add("hidden");
  });

  // Modal Mã QR chia sẻ
  const qrModal = document.getElementById("qrModal");
  const btnOpenQr = document.getElementById("btnOpenQr");
  const btnCloseQr = document.getElementById("btnCloseQr");
  const btnCloseQrBottom = document.getElementById("btnCloseQrBottom");
  const qrShowcaseGrid = document.getElementById("qrShowcaseGrid");

  function renderQrModal() {
    const items = [
      { key: "all", title: "Kệ Sách Tổng Hợp (5 Bài Thơ)", sub: "Toàn bộ kệ sách 5–6 tuổi" },
      ...books.map((b) => ({ key: b.id, title: `Thơ: ${b.title}`, sub: `${b.topic_num} – ${b.topic_name}` })),
    ];
    qrShowcaseGrid.innerHTML = items
      .map(
        (it) => `
        <div class="qr-item-card">
          <h4>${it.title}</h4>
          <small>${it.sub}</small>
          <img src="./assets/qr/qr_${it.key}.png" alt="Mã QR ${it.title}" />
          <a class="copy-prompt-btn" href="./assets/qr/qr_${it.key}.png" download="QR-${it.key}.png" style="text-decoration:none;">
            ⬇️ Tải mã QR này
          </a>
        </div>
      `
      )
      .join("");
  }

  if (btnOpenQr) {
    btnOpenQr.addEventListener("click", () => {
      renderQrModal();
      qrModal.classList.remove("hidden");
    });
    btnCloseQr.addEventListener("click", () => qrModal.classList.add("hidden"));
    btnCloseQrBottom.addEventListener("click", () => qrModal.classList.add("hidden"));
    qrModal.addEventListener("click", (e) => {
      if (e.target === qrModal) qrModal.classList.add("hidden");
    });
  }

  renderShelf();

  // Mở trực tiếp cuốn sách khi quét mã QR riêng (?book=b1..b5)
  const params = new URLSearchParams(window.location.search);
  const bookParam = params.get("book");
  if (bookParam) {
    const foundIdx = books.findIndex((b) => b.id === bookParam);
    if (foundIdx >= 0) {
      openBook(foundIdx);
    }
  }
})();
