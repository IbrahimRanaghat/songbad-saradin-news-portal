(function (global) {
  "use strict";

  const STORAGE_KEY = "ss_static_db_v1";
  const SESSION_KEY = "ss_static_user_v1";
  let modePromise = null;

  async function detectBackend() {
    if (modePromise) return modePromise;
    modePromise = (async () => {
      if (window.location.hostname.endsWith("github.io")) return "static";
      try {
        const res = await fetch("./api/home", { method: "GET" });
        const ct = res.headers.get("content-type") || "";
        if (res.ok && ct.includes("application/json")) return "server";
      } catch {}
      return "static";
    })();
    return modePromise;
  }

  async function loadStaticDb() {
    const cached = localStorage.getItem(STORAGE_KEY);
    if (cached) {
      try { return JSON.parse(cached); } catch {}
    }
    const res = await fetch("./data/db.json");
    const db = await res.json();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    return db;
  }

  function saveStaticDb(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  async function getHome() {
    if ((await detectBackend()) === "server") {
      return await (await fetch("./api/home")).json();
    }
    const db = await loadStaticDb();
    const published = (db.articles || [])
      .filter(a => a.status === "published")
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const breaking = published.filter(a => a.isBreaking).slice(0, 12);
    const featured = published.filter(a => a.isFeatured).slice(0, 12);
    const byCategory = {};
    published.forEach(a => {
      if (!a.category) return;
      if (!byCategory[a.category]) byCategory[a.category] = [];
      byCategory[a.category].push(a);
    });
    return {
      ok: true,
      settings: db.settings || {},
      breaking: breaking.length ? breaking : published.slice(0, 8),
      featured: featured.length ? featured : published.slice(0, 10),
      latest: published.slice(0, 12),
      mostRead: [...published].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 10),
      byCategory,
      poll: db.poll || {}
    };
  }

  async function getArticles(params) {
    const qs = new URLSearchParams(params || {}).toString();
    if ((await detectBackend()) === "server") {
      return await (await fetch("./api/articles?" + qs)).json();
    }
    const db = await loadStaticDb();
    let list = (db.articles || []).filter(a => a.status === "published");
    if (params.category) list = list.filter(a => a.category === params.category);
    if (params.division) list = list.filter(a => a.division === params.division);
    if (params.district) list = list.filter(a => a.district === params.district);
    if (params.upazila) list = list.filter(a => a.upazila === params.upazila);
    if (params.q) {
      const q = params.q.toLowerCase();
      list = list.filter(a =>
        (a.title || "").toLowerCase().includes(q) ||
        (a.summary || "").toLowerCase().includes(q) ||
        (a.content || "").toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return { ok: true, articles: list };
  }

  async function getArticleById(id) {
    if ((await detectBackend()) === "server") {
      return await (await fetch("./api/articles/" + encodeURIComponent(id))).json();
    }
    const db = await loadStaticDb();
    const art = (db.articles || []).find(a => a.id === id);
    if (!art) return { ok: false, error: "সংবাদটি পাওয়া যায়নি।" };
    art.views = (art.views || 0) + 1;
    saveStaticDb(db);
    const related = (db.articles || [])
      .filter(a => a.id !== id && a.status === "published" && a.category === art.category)
      .slice(0, 6);
    return { ok: true, article: art, related };
  }

  async function votePoll(option) {
    if ((await detectBackend()) === "server") {
      const res = await fetch("./api/poll/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ option })
      });
      return await res.json();
    }
    const db = await loadStaticDb();
    if (!db.poll) db.poll = { question: "", yesCount: 0, noCount: 0 };
    if (option === "yes") db.poll.yesCount = (db.poll.yesCount || 0) + 1;
    else db.poll.noCount = (db.poll.noCount || 0) + 1;
    saveStaticDb(db);
    return { ok: true, poll: db.poll };
  }

  async function adminRequest(path, method, body) {
    if ((await detectBackend()) === "server") {
      const opts = { method: method || "GET", headers: {} };
      if (body !== undefined) {
        opts.headers["Content-Type"] = "application/json";
        opts.body = JSON.stringify(body);
      }
      const res = await fetch("." + path, opts);
      return await res.json();
    }

    // Static GitHub Pages Admin handler
    if (path === "/api/auth/login" && method === "POST") {
      const id = (body.loginId || "").trim().toLowerCase();
      const pw = body.password || "";
      const accounts = {
        admin: { id: "usr_admin_1", loginId: "admin", name: "Anirban Chatterjee (Chief Editor)", role: "admin", pass: "admin123" },
        reporter1: { id: "usr_rep_1", loginId: "reporter1", name: "Subhajit Sen (Senior Reporter)", role: "reporter", pass: "news123" }
      };
      const acc = accounts[id];
      if (!acc || acc.pass !== pw) return { ok: false, error: "Invalid Login ID or password." };
      const user = { id: acc.id, loginId: acc.loginId, name: acc.name, role: acc.role };
      localStorage.setItem(SESSION_KEY, JSON.stringify(user));
      return { ok: true, user };
    }

    if (path === "/api/auth/logout") {
      localStorage.removeItem(SESSION_KEY);
      return { ok: true };
    }

    const rawUser = localStorage.getItem(SESSION_KEY);
    const authUser = rawUser ? JSON.parse(rawUser) : null;

    if (path === "/api/auth/me") {
      return authUser ? { ok: true, user: authUser } : { ok: false, error: "Unauthorized" };
    }

    if (!authUser) return { ok: false, error: "Please login first." };
    const db = await loadStaticDb();

    if (path === "/api/admin/dashboard") {
      const arts = (db.articles || []).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return {
        ok: true,
        user: authUser,
        stats: {
          totalArticles: arts.length,
          publishedCount: arts.filter(a => a.status === "published").length,
          draftCount: arts.filter(a => a.status !== "published").length,
          totalViews: arts.reduce((s, a) => s + (a.views || 0), 0)
        },
        articles: arts,
        users: [
          { id: "usr_admin_1", loginId: "admin", name: "Anirban Chatterjee (Chief Editor)", role: "admin", active: true },
          { id: "usr_rep_1", loginId: "reporter1", name: "Subhajit Sen (Senior Reporter)", role: "reporter", active: true }
        ],
        poll: db.poll || {},
        settings: db.settings || {}
      };
    }

    if (path === "/api/admin/upload" && method === "POST") {
      return { ok: true, url: body.base64 };
    }

    if (path === "/api/admin/articles" && method === "POST") {
      const art = {
        id: "art_" + Date.now(),
        title: body.title,
        summary: body.summary || "",
        content: body.content || "",
        category: body.category || "জাতীয়",
        division: body.division || "",
        district: body.district || "",
        upazila: body.upazila || "",
        imageUrl: body.imageUrl || "./assets/news-placeholder.svg",
        videoUrl: body.videoUrl || "",
        authorName: body.authorName || authUser.name,
        authorLoginId: authUser.loginId,
        isFeatured: !!body.isFeatured,
        isBreaking: !!body.isBreaking,
        status: body.status || "published",
        views: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      db.articles.unshift(art);
      saveStaticDb(db);
      return { ok: true, article: art };
    }

    if (path.startsWith("/api/admin/articles/") && method === "PUT") {
      const id = decodeURIComponent(path.split("/").pop());
      const art = (db.articles || []).find(a => a.id === id);
      if (!art) return { ok: false, error: "Article not found." };
      Object.assign(art, body, { updatedAt: new Date().toISOString() });
      saveStaticDb(db);
      return { ok: true, article: art };
    }

    if (path.startsWith("/api/admin/articles/") && method === "DELETE") {
      const id = decodeURIComponent(path.split("/").pop());
      db.articles = (db.articles || []).filter(a => a.id !== id);
      saveStaticDb(db);
      return { ok: true };
    }

    if (path === "/api/admin/poll" && method === "PUT") {
      if (!db.poll) db.poll = { question: "", yesCount: 0, noCount: 0 };
      if (body.question) db.poll.question = body.question;
      if (body.reset) { db.poll.yesCount = 0; db.poll.noCount = 0; }
      saveStaticDb(db);
      return { ok: true, poll: db.poll };
    }

    if (path === "/api/admin/settings" && method === "PUT") {
      db.settings = Object.assign(db.settings || {}, body);
      saveStaticDb(db);
      return { ok: true, settings: db.settings };
    }

    return { ok: false, error: "Action not supported in static mode." };
  }

  global.SongbadApi = {
    getHome,
    getArticles,
    getArticleById,
    votePoll,
    adminRequest
  };
})(window);
