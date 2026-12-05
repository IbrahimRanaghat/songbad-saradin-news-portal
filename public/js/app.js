(function () {
  "use strict";

  let homeData = null;

  const AREA_MAP = {
    "পশ্চিমবঙ্গ": {
      "কলকাতা": ["সল্টলেক", "ধর্মতলা", "এসপ্ল্যানেড", "ভবানীপুর", "টালিগঞ্জ", "গড়িয়াহাট", "যাদবপুর", "বেহালা"],
      "হাওড়া": ["হাওড়া সদর", "শিবপুর", "বালি", "উলুবেড়িয়া", "ডোমজুড়"],
      "উত্তর ২৪ পরগনা": ["বারাসত", "ব্যারাকপুর", "বসিরহাট", "বনগাঁ", "বিধাননগর"],
      "দক্ষিণ ২৪ পরগনা": ["আলিপুর", "বারুইপুর", "ডায়মন্ড হারবার", "ক্যানিং", "কাকদ্বীপ"],
      "হুগলি": ["চুঁচুড়া", "শ্রীরামপুর", "চন্দননগর", "আরামবাগ"],
      "নদিয়া": ["কৃষ্ণনগর", "কল্যাণী", "রানাঘাট", "তেহট্ট"],
      "পূর্ব বর্ধমান": ["বর্ধমান সদর", "কাটোয়া", "কালনা"],
      "পশ্চিম বর্ধমান": ["আসানসোল", "দুর্গাপুর", "রানীগঞ্জ"],
      "পূর্ব মেদিনীপুর": ["তমলুক", "হলদিয়া", "কাঁথি", "এগরা"],
      "পশ্চিম মেদিনীপুর": ["মেদিনীপুর সদর", "খড়গপুর", "ঘাটাল"],
      "ঝাড়গ্রাম": ["ঝাড়গ্রাম সদর", "গোপীবল্লভপুর"],
      "বাঁকুড়া": ["বাঁকুড়া সদর", "বিষ্ণুপুর", "খাতড়া"],
      "পুরুলিয়া": ["পুরুলিয়া সদর", "রঘুনাথপুর", "ঝালদা"],
      "বীরভূম": ["সিউড়ি", "বোলপুর", "রামপুরহাট"],
      "মুর্শিদাবাদ": ["বহরমপুর", "লালবাগ", "জঙ্গিপুর", "কান্দি"],
      "মালদা": ["ইংরেজ বাজার", "চাঁচল", "গাজোল"],
      "উত্তর দিনাজপুর": ["রায়গঞ্জ", "ইসলামপুর", "কালিয়াগঞ্জ"],
      "দক্ষিণ দিনাজপুর": ["বালুরঘাট", "গঙ্গারামপুর"],
      "দার্জিলিং": ["দার্জিলিং সদর", "শিলিগুড়ি", "কার্শিয়াং"],
      "কালিম্পং": ["কালিম্পং সদর", "গোরুবাথান"],
      "জলপাইগুড়ি": ["জলপাইগুড়ি সদর", "মালবাজার"],
      "আলিপুরদুয়ার": ["আলিপুরদুয়ার সদর", "ফালাকাটা"],
      "কোচবিহার": ["কোচবিহার সদর", "দিনহাটা", "তুফানগঞ্জ", "মাথাভাঙ্গা"]
    },
    "ত্রিপুরা": {
      "পশ্চিম ত্রিপুরা (আগরতলা)": ["আগরতলা", "মোহনপুর"],
      "উত্তর ত্রিপুরা": ["ধর্মনগর", "কৈলাশহর"]
    },
    "আসাম": {
      "কাছাড় (শিলচর)": ["শিলচর", "লক্ষীপুর"],
      "কামরূপ (গুয়াহাটি)": ["গুয়াহাটি", "দিসপুর"]
    },
    "দিল্লি": {
      "নয়াদিল্লি": ["নয়াদিল্লি", "কনট প্লেস", "সংসদ মার্গ"]
    },
    "মহারাষ্ট্র": {
      "মুম্বাই": ["বান্দ্রা", "আন্ধেরি", "দাদার"]
    },
    "কর্ণাটক": {
      "বেঙ্গালুরু": ["হোয়াইটফিল্ড", "ইন্দিরানগর", "কোরমঙ্গলা"]
    }
  };

  const ZODIAC_DATA = [
    { name: "মেষ", text: "আজ কর্মক্ষেত্রে নতুন সুযোগ আসতে পারে। ধৈর্য ও আত্মবিশ্বাসের সাথে সিদ্ধান্ত নিলে সাফল্য পাবেন।" },
    { name: "বৃষ", text: "আর্থিক বিষয়ে সতর্ক থাকুন। পরিবারের সদস্যদের সাথে আনন্দময় সময় কাটানোর সম্ভাবনা রয়েছে।" },
    { name: "মিথুন", text: "নতুন যোগাযোগ ও সৃজনশীল কাজে অগ্রগতি হবে। পুরনো কোনো বন্ধুর সাথে দেখা হতে পারে।" },
    { name: "কর্কট", text: "স্বাস্থ্যের প্রতি যত্নবান হোন। কর্মস্থলে আপনার পরিশ্রমের যথাযথ মূল্যায়ন পাবেন।" },
    { name: "সিংহ", text: "নেতৃত্বগুণে সবাইকে মুগ্ধ করবেন। আটকে থাকা কাজ আজ সম্পন্ন হওয়ার যোগ রয়েছে।" },
    { name: "কন্যা", text: "পরিকল্পনামাফিক কাজ করলে জটিলতা এড়াতে পারবেন। ভ্রমণের জন্য দিনটি শুভ।" },
    { name: "তুলা", text: "ব্যবসায়িক ও পেশাগত ক্ষেত্রে ইতিবাচক পরিবর্তন আসবে। সম্পর্কের ক্ষেত্রে বোঝাপড়া বাড়বে।" },
    { name: "বৃশ্চিক", text: "গুরুত্বপূর্ণ সিদ্ধান্ত নেওয়ার আগে অভিজ্ঞদের পরামর্শ নিন। মানসিক প্রশান্তি বজায় থাকবে।" },
    { name: "ধনু", text: "শিক্ষা ও গবেষণামূলক কাজে ভালো ফল পাবেন। অপ্রত্যাশিত অর্থপ্রাপ্তির সম্ভাবনা আছে।" },
    { name: "মকর", text: "দায়িত্বশীলতা আপনাকে এগিয়ে রাখবে। পারিবারিক বিষয়ে সুখবর পেতে পারেন।" },
    { name: "কুম্ভ", text: "নতুন কোনো উদ্যোগ শুরু করার জন্য উপযুক্ত সময়। সামাজিক মর্যাদা বৃদ্ধি পাবে।" },
    { name: "মীন", text: "সৃজনশীল প্রতিভার বিকাশ ঘটবে। প্রিয়জনের সহযোগিতায় কঠিন কাজ সহজ হবে।" }
  ];

  function setHeaderDate() {
    const el = document.getElementById("headerDate");
    if (!el) return;
    try {
      const now = new Date();
      el.textContent = now.toLocaleDateString("bn-BD", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      });
    } catch {
      el.textContent = new Date().toDateString();
    }
  }

  function articleUrl(a) {
    return "/article.html?id=" + encodeURIComponent(a.id);
  }

  function imgWithFallback(src, alt) {
    const img = document.createElement("img");
    img.src = src || "/assets/news-placeholder.svg";
    img.alt = alt || "সংবাদ";
    img.loading = "lazy";
    img.onerror = function () {
      this.src = "/assets/news-placeholder.svg";
    };
    return img;
  }

  function makeNewsCard(a) {
    const card = document.createElement("article");
    card.className = "news-card";
    const link = document.createElement("a");
    link.href = articleUrl(a);

    link.appendChild(imgWithFallback(a.imageUrl, a.title));
    const body = document.createElement("div");
    body.className = "news-card-body";

    const h3 = document.createElement("h3");
    h3.textContent = a.title;
    body.appendChild(h3);

    if (a.summary) {
      const p = document.createElement("p");
      p.textContent = a.summary;
      body.appendChild(p);
    }

    link.appendChild(body);
    card.appendChild(link);
    return card;
  }

  function makeCompactListItem(a) {
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = articleUrl(a);
    link.style.display = "flex";
    link.style.gap = "10px";
    link.style.width = "100%";

    link.appendChild(imgWithFallback(a.imageUrl, a.title));
    const h4 = document.createElement("h4");
    h4.textContent = a.title;
    link.appendChild(h4);

    li.appendChild(link);
    return li;
  }

  function renderGrid(containerId, list, limit) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.textContent = "";
    const items = (list || []).slice(0, limit);
    if (items.length === 0) {
      const p = document.createElement("p");
      p.style.color = "var(--text-muted)";
      p.textContent = "এই বিভাগে এখনো কোনো সংবাদ প্রকাশিত হয়নি।";
      el.appendChild(p);
      return;
    }
    items.forEach(a => el.appendChild(makeNewsCard(a)));
  }

  function renderCompactList(containerId, list, limit) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.textContent = "";
    const items = (list || []).slice(0, limit);
    if (items.length === 0) {
      const li = document.createElement("li");
      li.textContent = "কোনো সংবাদ নেই।";
      el.appendChild(li);
      return;
    }
    items.forEach(a => el.appendChild(makeCompactListItem(a)));
  }

  function renderHero(featured, latest) {
    const pool = (featured && featured.length >= 6) ? featured : (latest || []);
    const leftEl = document.getElementById("heroColLeft");
    const centerEl = document.getElementById("heroColCenter");
    const rightEl = document.getElementById("heroColRight");
    if (!leftEl || !centerEl || !rightEl) return;

    leftEl.textContent = "";
    centerEl.textContent = "";
    rightEl.textContent = "";

    const mainLead = pool[0];
    const leftTop = pool[1] || mainLead;
    const subLeads = [pool[2], pool[3]].filter(Boolean);
    const leftTexts = pool.slice(4, 8);
    const rightTexts = pool.slice(8, 12);

    // Left column: 1 thumb card + text items
    if (leftTop) {
      const card = document.createElement("div");
      card.className = "lead-thumb-card";
      const link = document.createElement("a");
      link.href = articleUrl(leftTop);
      link.appendChild(imgWithFallback(leftTop.imageUrl, leftTop.title));

      const cat = document.createElement("span");
      cat.className = "cat-label";
      cat.textContent = leftTop.category || "সংবাদ";

      const h3 = document.createElement("h3");
      h3.textContent = leftTop.title;

      link.append(cat, h3);
      card.appendChild(link);
      leftEl.appendChild(card);
    }

    (leftTexts.length ? leftTexts : pool.slice(1, 5)).forEach(a => {
      const item = document.createElement("div");
      item.className = "lead-text-item";
      const cat = document.createElement("span");
      cat.className = "cat-label";
      cat.textContent = a.category || "সংবাদ";
      const link = document.createElement("a");
      link.href = articleUrl(a);
      const h4 = document.createElement("h4");
      h4.textContent = a.title;
      link.appendChild(h4);
      item.append(cat, link);
      leftEl.appendChild(item);
    });

    // Center column: Crimson mainLeadItem + 2 sub-leads
    if (mainLead) {
      const leadBox = document.createElement("div");
      leadBox.className = "mainLeadItem";
      const link = document.createElement("a");
      link.href = articleUrl(mainLead);
      const h1 = document.createElement("h1");
      h1.textContent = mainLead.title;
      link.appendChild(h1);
      link.appendChild(imgWithFallback(mainLead.imageUrl, mainLead.title));
      leadBox.appendChild(link);
      centerEl.appendChild(leadBox);
    }

    const subGrid = document.createElement("div");
    subGrid.className = "main_lead_news_bt";
    subLeads.forEach(a => {
      const card = document.createElement("a");
      card.className = "sub-lead-card";
      card.href = articleUrl(a);
      card.appendChild(imgWithFallback(a.imageUrl, a.title));
      const wrap = document.createElement("div");
      const cat = document.createElement("span");
      cat.className = "cat-label";
      cat.textContent = a.category || "সংবাদ";
      const h4 = document.createElement("h4");
      h4.textContent = a.title;
      wrap.append(cat, h4);
      card.appendChild(wrap);
      subGrid.appendChild(card);
    });
    centerEl.appendChild(subGrid);

    // Right column: Promo banner + 4 text items
    const promo = document.createElement("div");
    promo.className = "promo-banner";
    const promoBrand = document.createElement("div");
    promoBrand.className = "promo-brand";
    promoBrand.innerHTML = "<span>সংবাদ</span> সারাদিন";
    const promoSub = document.createElement("p");
    promoSub.textContent = "বিজ্ঞাপন ও বিশেষ প্রতিবেদন — বাংলায় খবর - বাংলার খবর";
    promo.append(promoBrand, promoSub);
    rightEl.appendChild(promo);

    (rightTexts.length ? rightTexts : pool.slice(4, 8)).forEach(a => {
      const item = document.createElement("div");
      item.className = "lead-text-item";
      const cat = document.createElement("span");
      cat.className = "cat-label";
      cat.textContent = a.category || "সংবাদ";
      const link = document.createElement("a");
      link.href = articleUrl(a);
      const h4 = document.createElement("h4");
      h4.textContent = a.title;
      link.appendChild(h4);
      item.append(cat, link);
      rightEl.appendChild(item);
    });
  }

  function renderTicker(breaking) {
    const track = document.getElementById("tickerTrack");
    if (!track) return;
    track.textContent = "";
    (breaking || []).forEach(a => {
      const link = document.createElement("a");
      link.className = "ticker-item";
      link.href = articleUrl(a);
      const dot = document.createElement("span");
      dot.className = "ticker-dot";
      const text = document.createTextNode(a.title);
      link.append(dot, text);
      track.appendChild(link);
    });
  }

  function renderPoll(poll) {
    const qEl = document.getElementById("pollQuestion");
    const rEl = document.getElementById("pollResults");
    if (!qEl || !rEl || !poll) return;
    qEl.textContent = poll.question || "";

    const yes = Number(poll.yesCount || 0);
    const no = Number(poll.noCount || 0);
    const total = yes + no || 1;
    const yesPct = Math.round((yes / total) * 100);
    const noPct = 100 - yesPct;

    rEl.textContent = "";
    const yLabel = document.createElement("div");
    yLabel.textContent = `হ্যাঁ: ${yes} ভোট (${yesPct}%)`;
    const yBarWrap = document.createElement("div");
    yBarWrap.className = "poll-bar-wrap";
    const yFill = document.createElement("div");
    yFill.className = "poll-bar-fill";
    yFill.style.width = yesPct + "%";
    yBarWrap.appendChild(yFill);

    const nLabel = document.createElement("div");
    nLabel.textContent = `না: ${no} ভোট (${noPct}%)`;
    const nBarWrap = document.createElement("div");
    nBarWrap.className = "poll-bar-wrap";
    const nFill = document.createElement("div");
    nFill.className = "poll-bar-fill";
    nFill.style.width = noPct + "%";
    nFill.style.background = "var(--dark-slate)";
    nBarWrap.appendChild(nFill);

    rEl.append(yLabel, yBarWrap, nLabel, nBarWrap);
  }

  function initZodiac() {
    const pillsEl = document.getElementById("zodiacPills");
    const readEl = document.getElementById("zodiacReading");
    if (!pillsEl || !readEl) return;

    ZODIAC_DATA.forEach((z, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "zodiac-btn" + (idx === 0 ? " active" : "");
      btn.textContent = z.name;
      btn.addEventListener("click", () => {
        pillsEl.querySelectorAll(".zodiac-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        readEl.textContent = `${z.name} রাশি: ${z.text}`;
      });
      pillsEl.appendChild(btn);
    });
    readEl.textContent = `${ZODIAC_DATA[0].name} রাশি: ${ZODIAC_DATA[0].text}`;
  }

  function initAreaDropdowns() {
    const divSel = document.getElementById("divisionSelect");
    const distSel = document.getElementById("districtSelect");
    const upaSel = document.getElementById("upazilaSelect");
    if (!divSel || !distSel || !upaSel) return;

    divSel.addEventListener("change", () => {
      const div = divSel.value;
      distSel.innerHTML = '<option value="">-জেলা (District)-</option>';
      upaSel.innerHTML = '<option value="">-শহর / এলাকা-</option>';
      if (div && AREA_MAP[div]) {
        Object.keys(AREA_MAP[div]).forEach(d => {
          const opt = document.createElement("option");
          opt.value = d;
          opt.textContent = d;
          distSel.appendChild(opt);
        });
      }
    });

    distSel.addEventListener("change", () => {
      const div = divSel.value;
      const dist = distSel.value;
      upaSel.innerHTML = '<option value="">-শহর / এলাকা-</option>';
      if (div && dist && AREA_MAP[div] && AREA_MAP[div][dist]) {
        AREA_MAP[div][dist].forEach(u => {
          const opt = document.createElement("option");
          opt.value = u;
          opt.textContent = u;
          upaSel.appendChild(opt);
        });
      }
    });
  }

  async function showFilteredArticles(title, queryParams) {
    const filterView = document.getElementById("filterView");
    const homeSections = document.getElementById("homeSections");
    const filterTitle = document.getElementById("filterTitle");
    const filterGrid = document.getElementById("filterResultsGrid");

    filterTitle.textContent = title;
    filterGrid.textContent = "লোড হচ্ছে...";
    homeSections.style.display = "none";
    filterView.style.display = "block";
    window.scrollTo({ top: 0, behavior: "smooth" });

    try {
      const qs = new URLSearchParams(queryParams).toString();
      const res = await fetch("/api/articles?" + qs);
      const data = await res.json();
      renderGrid("filterResultsGrid", data.articles || [], 40);
    } catch {
      filterGrid.textContent = "সংবাদ লোড করতে সমস্যা হয়েছে।";
    }
  }

  function showHome() {
    document.getElementById("filterView").style.display = "none";
    document.getElementById("homeSections").style.display = "block";
  }

  async function loadHome() {
    try {
      const res = await fetch("/api/home");
      const data = await res.json();
      if (!data.ok) return;
      homeData = data;

      const byCat = data.byCategory || {};
      const latest = data.latest || [];

      renderHero(data.featured, latest);
      renderTicker(data.breaking);
      renderGrid("nationalGrid", byCat["জাতীয়"] || latest, 4);
      renderCompactList("tabNewsList", latest, 10);

      renderGrid("politicsGrid", byCat["রাজনীতি"] || latest, 4);
      renderGrid("internationalGrid", byCat["আন্তর্জাতিক"] || latest, 4);
      renderGrid("entertainmentGrid", byCat["বিনোদন"] || latest, 2);
      renderCompactList("economyList", byCat["অর্থনীতি"] || latest, 4);
      renderGrid("sportsGrid", byCat["খেলাধুলা"] || latest, 2);
      renderCompactList("lifestyleList", byCat["লাইফস্টাইল"] || latest, 4);
      renderGrid("countryGrid", byCat["সারাদেশ"] || latest, 4);
      renderGrid("techGrid", byCat["তথ্যপ্রযুক্তি"] || latest, 4);

      renderCompactList("eduList", byCat["শিক্ষা"], 4);
      renderCompactList("lawList", byCat["আইন-আদালত"], 4);
      renderCompactList("jobsList", byCat["চাকরি"], 4);
      renderCompactList("healthList", byCat["স্বাস্থ্য-চিকিৎসা"], 4);
      renderCompactList("probashList", byCat["প্রবাস"], 4);
      renderCompactList("religionList", byCat["ধর্ম"], 4);

      renderGrid("ourNewsGrid", byCat["আমাদের সংবাদ"] || latest, 2);
      renderCompactList("opinionList", byCat["মতামত"], 4);

      const videoArticles = (latest || []).filter(a => a.videoUrl && a.videoUrl.trim() !== "");
      if (videoArticles.length > 0) {
        document.getElementById("videoGallerySection").style.display = "block";
        renderGrid("videoGalleryGrid", videoArticles, 3);
      }

      renderPoll(data.poll);

      if (data.settings) {
        if (data.settings.editorName) document.getElementById("footerEditor").textContent = data.settings.editorName;
        if (data.settings.address) document.getElementById("footerAddress").textContent = data.settings.address;
        if (data.settings.email) document.getElementById("footerEmail").textContent = data.settings.email;
        if (data.settings.phone) document.getElementById("footerPhone").textContent = data.settings.phone;
        if (data.settings.copyright) document.getElementById("footerCopyright").textContent = data.settings.copyright;
      }
    } catch (err) {
      console.error("Failed to load home data:", err);
    }
  }

  function bindEvents() {
    // Drawer
    const drawer = document.getElementById("hamburgerDrawer");
    const backdrop = document.getElementById("drawerBackdrop");
    const openDrawer = () => { drawer.classList.add("open"); backdrop.classList.add("open"); };
    const closeDrawer = () => { drawer.classList.remove("open"); backdrop.classList.remove("open"); };

    document.getElementById("openDrawerBtn").addEventListener("click", openDrawer);
    document.getElementById("closeDrawerBtn").addEventListener("click", closeDrawer);
    backdrop.addEventListener("click", closeDrawer);

    // Dark mode toggle
    const darkBtn = document.getElementById("darkModeBtn");
    if (localStorage.getItem("ss_dark") === "1") {
      document.body.classList.add("dark-mode");
      if (darkBtn) darkBtn.textContent = "☀️";
    }
    if (darkBtn) {
      darkBtn.addEventListener("click", () => {
        const isDark = document.body.classList.toggle("dark-mode");
        darkBtn.textContent = isDark ? "☀️" : "🌙";
        localStorage.setItem("ss_dark", isDark ? "1" : "0");
      });
    }

    // Search toggle
    document.getElementById("toggleSearchBtn").addEventListener("click", () => {
      document.getElementById("searchDrawer").classList.toggle("open");
      document.getElementById("searchInput").focus();
    });

    document.getElementById("searchForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const q = document.getElementById("searchInput").value.trim();
      if (q) showFilteredArticles(`অনুসন্ধান: "${q}"`, { q });
    });

    // Category links
    document.querySelectorAll("[data-cat]").forEach(link => {
      link.addEventListener("click", (e) => {
        const cat = link.getAttribute("data-cat");
        if (cat === "") {
          e.preventDefault();
          showHome();
          closeDrawer();
          return;
        }
        e.preventDefault();
        closeDrawer();
        document.querySelectorAll(".nav-link").forEach(n => n.classList.remove("active"));
        if (link.classList.contains("nav-link")) link.classList.add("active");
        showFilteredArticles(`বিভাগ: ${cat}`, { category: cat });
      });
    });

    document.getElementById("backHomeBtn").addEventListener("click", showHome);
    document.getElementById("todayLatestBtn").addEventListener("click", () => {
      showFilteredArticles("আজকের সর্বশেষ সংবাদ", {});
    });

    // Latest / Most Read tabs
    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        if (!homeData) return;
        const tab = btn.getAttribute("data-tab");
        renderCompactList("tabNewsList", tab === "mostRead" ? homeData.mostRead : homeData.latest, 10);
      });
    });

    // Area search
    document.getElementById("areaSearchBtn").addEventListener("click", () => {
      const division = document.getElementById("divisionSelect").value;
      const district = document.getElementById("districtSelect").value;
      const upazila = document.getElementById("upazilaSelect").value;
      const label = [division, district, upazila].filter(Boolean).join(" > ") || "সকল এলাকা";
      showFilteredArticles(`এলাকার খবর: ${label}`, { division, district, upazila });
    });

    // Poll vote
    document.getElementById("votePollBtn").addEventListener("click", async () => {
      const selected = document.querySelector('input[name="pollVote"]:checked');
      if (!selected) return;
      try {
        const res = await fetch("/api/poll/vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ option: selected.value })
        });
        const data = await res.json();
        if (data.ok && data.poll) renderPoll(data.poll);
      } catch (err) {
        console.error(err);
      }
    });
  }

  setHeaderDate();
  initZodiac();
  initAreaDropdowns();
  bindEvents();
  loadHome();
})();
