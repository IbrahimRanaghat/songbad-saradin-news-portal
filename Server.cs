using System;
using System.Collections;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace SongbadSaradinServer
{
    class HttpReq
    {
        public string Method;
        public string Path;
        public NameValueCollection Query = new NameValueCollection();
        public Dictionary<string, string> Headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, string> Cookies = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        public string Body = "";
    }

    class Program
    {
        private static readonly object DbLock = new object();
        private static string BaseDir;
        private static string PublicDir;
        private static string DataDir;
        private static string DbPath;
        private static string SessionsPath;
        private static string UploadsDir;
        private static readonly ConcurrentDictionary<string, Dictionary<string, object>> Sessions =
            new ConcurrentDictionary<string, Dictionary<string, object>>();

        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer
        {
            MaxJsonLength = int.MaxValue
        };

        static void Main(string[] args)
        {
            Console.OutputEncoding = Encoding.UTF8;
            BaseDir = AppDomain.CurrentDomain.BaseDirectory;
            if (!Directory.Exists(Path.Combine(BaseDir, "public")) && Directory.Exists(Path.Combine(Directory.GetCurrentDirectory(), "public")))
            {
                BaseDir = Directory.GetCurrentDirectory();
            }

            PublicDir = Path.Combine(BaseDir, "public");
            DataDir = Path.Combine(BaseDir, "data");
            DbPath = Path.Combine(DataDir, "db.json");
            SessionsPath = Path.Combine(DataDir, "sessions.json");
            UploadsDir = Path.Combine(PublicDir, "uploads");

            Directory.CreateDirectory(PublicDir);
            Directory.CreateDirectory(DataDir);
            Directory.CreateDirectory(UploadsDir);

            EnsureDatabase();
            LoadSessions();

            int port = 5000;
            int.TryParse(Environment.GetEnvironmentVariable("PORT") ?? "5000", out port);

            TcpListener listener = new TcpListener(IPAddress.Loopback, port);
            listener.Start();

            Console.WriteLine("=================================================");
            Console.WriteLine("  Songbad Saradin News Portal & Backend Server");
            Console.WriteLine("  Listening on: http://localhost:" + port + "/");
            Console.WriteLine("  Admin Panel:  http://localhost:" + port + "/admin.html");
            Console.WriteLine("  Press Ctrl+C to stop.");
            Console.WriteLine("=================================================");

            while (true)
            {
                try
                {
                    TcpClient client = listener.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(_ => HandleClient(client));
                }
                catch (Exception ex)
                {
                    Console.WriteLine("Listener error: " + ex.Message);
                    break;
                }
            }
        }

        private static void HandleClient(TcpClient client)
        {
            using (client)
            using (NetworkStream stream = client.GetStream())
            {
                try
                {
                    client.ReceiveTimeout = 15000;
                    client.SendTimeout = 15000;
                    HttpReq req = ReadHttpRequest(stream);
                    if (req == null) return;

                    if (req.Path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
                    {
                        HandleApi(req, stream);
                    }
                    else
                    {
                        ServeStatic(req, stream);
                    }
                }
                catch (Exception ex)
                {
                    try
                    {
                        SendJson(stream, 500, ErrorObj("Internal server error: " + ex.Message), null);
                    }
                    catch { }
                }
            }
        }

        private static HttpReq ReadHttpRequest(NetworkStream stream)
        {
            MemoryStream headerBuf = new MemoryStream();
            byte[] oneByte = new byte[1];
            int matchState = 0;
            while (headerBuf.Length < 65536)
            {
                int r = stream.Read(oneByte, 0, 1);
                if (r <= 0) return null;
                headerBuf.WriteByte(oneByte[0]);
                byte b = oneByte[0];
                if ((matchState == 0 || matchState == 2) && b == '\r') matchState++;
                else if ((matchState == 1 || matchState == 3) && b == '\n') matchState++;
                else if (b == '\r') matchState = 1;
                else matchState = 0;

                if (matchState == 4) break;
            }

            string headerText = Encoding.ASCII.GetString(headerBuf.ToArray());
            string[] lines = headerText.Split(new[] { "\r\n" }, StringSplitOptions.None);
            if (lines.Length == 0) return null;

            string[] parts = lines[0].Split(' ');
            if (parts.Length < 2) return null;

            HttpReq req = new HttpReq();
            req.Method = parts[0].ToUpperInvariant();
            string rawUrl = parts[1];
            int qIdx = rawUrl.IndexOf('?');
            if (qIdx >= 0)
            {
                req.Path = Uri.UnescapeDataString(rawUrl.Substring(0, qIdx));
                string qs = rawUrl.Substring(qIdx + 1);
                foreach (string pair in qs.Split('&'))
                {
                    if (string.IsNullOrEmpty(pair)) continue;
                    int eq = pair.IndexOf('=');
                    if (eq >= 0)
                        req.Query[Uri.UnescapeDataString(pair.Substring(0, eq))] = Uri.UnescapeDataString(pair.Substring(eq + 1).Replace('+', ' '));
                    else
                        req.Query[Uri.UnescapeDataString(pair)] = "";
                }
            }
            else
            {
                req.Path = Uri.UnescapeDataString(rawUrl);
            }

            for (int i = 1; i < lines.Length; i++)
            {
                string line = lines[i];
                if (string.IsNullOrEmpty(line)) break;
                int colon = line.IndexOf(':');
                if (colon > 0)
                {
                    string k = line.Substring(0, colon).Trim();
                    string v = line.Substring(colon + 1).Trim();
                    req.Headers[k] = v;
                }
            }

            if (req.Headers.ContainsKey("Cookie"))
            {
                foreach (string c in req.Headers["Cookie"].Split(';'))
                {
                    int eq = c.IndexOf('=');
                    if (eq > 0)
                    {
                        req.Cookies[c.Substring(0, eq).Trim()] = c.Substring(eq + 1).Trim();
                    }
                }
            }

            int contentLen = 0;
            if (req.Headers.ContainsKey("Content-Length"))
            {
                int.TryParse(req.Headers["Content-Length"], out contentLen);
            }
            if (contentLen > 0)
            {
                byte[] bodyBytes = new byte[contentLen];
                int read = 0;
                while (read < contentLen)
                {
                    int n = stream.Read(bodyBytes, read, contentLen - read);
                    if (n <= 0) break;
                    read += n;
                }
                req.Body = Encoding.UTF8.GetString(bodyBytes, 0, read);
            }

            return req;
        }

        private static void HandleApi(HttpReq req, NetworkStream stream)
        {
            string path = req.Path;
            string method = req.Method;

            if (method == "OPTIONS")
            {
                WriteResponse(stream, 204, "text/plain", new byte[0], null);
                return;
            }

            // Auth routes
            if (path == "/api/auth/login" && method == "POST")
            {
                var body = ParseJsonBody(req.Body);
                string loginId = GetStr(body, "loginId").Trim();
                string password = GetStr(body, "password");

                if (string.IsNullOrEmpty(loginId) || string.IsNullOrEmpty(password))
                {
                    SendJson(stream, 400, ErrorObj("Login ID এবং পাসওয়ার্ড দিন।"), null);
                    return;
                }

                Dictionary<string, object> matchedUser = null;
                lock (DbLock)
                {
                    var db = LoadDb();
                    foreach (Dictionary<string, object> u in GetList(db, "users"))
                    {
                        if (string.Equals(GetStr(u, "loginId"), loginId, StringComparison.OrdinalIgnoreCase))
                        {
                            matchedUser = u;
                            break;
                        }
                    }
                }

                if (matchedUser == null || !GetBool(matchedUser, "active", true))
                {
                    SendJson(stream, 401, ErrorObj("সঠিক Login ID বা পাসওয়ার্ড নয়।"), null);
                    return;
                }

                string salt = GetStr(matchedUser, "salt");
                string expectedHash = GetStr(matchedUser, "passwordHash");
                string actualHash = HashPassword(password, salt);

                if (!string.Equals(expectedHash, actualHash, StringComparison.OrdinalIgnoreCase))
                {
                    SendJson(stream, 401, ErrorObj("সঠিক Login ID বা পাসওয়ার্ড নয়।"), null);
                    return;
                }

                string token = GenerateToken();
                var userPublic = new Dictionary<string, object>
                {
                    { "id", GetStr(matchedUser, "id") },
                    { "loginId", GetStr(matchedUser, "loginId") },
                    { "name", GetStr(matchedUser, "name") },
                    { "role", GetStr(matchedUser, "role") }
                };
                Sessions[token] = new Dictionary<string, object>
                {
                    { "user", userPublic },
                    { "expiresAt", DateTime.UtcNow.AddHours(24).ToString("o") }
                };
                SaveSessions();

                var extraHeaders = new[] { "Set-Cookie: ss_token=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400" };
                SendJson(stream, 200, new Dictionary<string, object>
                {
                    { "ok", true },
                    { "token", token },
                    { "user", userPublic }
                }, extraHeaders);
                return;
            }

            if (path == "/api/auth/logout" && method == "POST")
            {
                string token = ExtractToken(req);
                if (!string.IsNullOrEmpty(token))
                {
                    Dictionary<string, object> removed;
                    Sessions.TryRemove(token, out removed);
                    SaveSessions();
                }
                var extraHeaders = new[] { "Set-Cookie: ss_token=; Path=/; HttpOnly; Max-Age=0" };
                SendJson(stream, 200, new Dictionary<string, object> { { "ok", true } }, extraHeaders);
                return;
            }

            if (path == "/api/auth/me" && method == "GET")
            {
                var user = GetAuthenticatedUser(req);
                if (user == null)
                {
                    SendJson(stream, 401, ErrorObj("অনুমোদিত নয়। অনুগ্রহ করে লগইন করুন।"), null);
                    return;
                }
                SendJson(stream, 200, new Dictionary<string, object> { { "ok", true }, { "user", user } }, null);
                return;
            }

            // Public home endpoint
            if (path == "/api/home" && method == "GET")
            {
                lock (DbLock)
                {
                    var db = LoadDb();
                    var allArticles = GetList(db, "articles")
                        .Cast<Dictionary<string, object>>()
                        .Where(a => GetStr(a, "status") == "published")
                        .OrderByDescending(a => GetStr(a, "createdAt"))
                        .ToList();

                    var breaking = allArticles.Where(a => GetBool(a, "isBreaking", false)).Take(12).ToList();
                    if (breaking.Count == 0) breaking = allArticles.Take(8).ToList();

                    var featured = allArticles.Where(a => GetBool(a, "isFeatured", false)).Take(12).ToList();
                    if (featured.Count == 0) featured = allArticles.Take(10).ToList();

                    var latest = allArticles.Take(12).ToList();
                    var mostRead = allArticles.OrderByDescending(a => GetInt(a, "views")).Take(10).ToList();

                    var byCategory = new Dictionary<string, object>();
                    foreach (var a in allArticles)
                    {
                        string cat = GetStr(a, "category");
                        if (string.IsNullOrEmpty(cat)) continue;
                        if (!byCategory.ContainsKey(cat)) byCategory[cat] = new ArrayList();
                        ((ArrayList)byCategory[cat]).Add(a);
                    }

                    SendJson(stream, 200, new Dictionary<string, object>
                    {
                        { "ok", true },
                        { "settings", db.ContainsKey("settings") ? db["settings"] : new Dictionary<string, object>() },
                        { "breaking", breaking },
                        { "featured", featured },
                        { "latest", latest },
                        { "mostRead", mostRead },
                        { "byCategory", byCategory },
                        { "poll", db.ContainsKey("poll") ? db["poll"] : new Dictionary<string, object>() }
                    }, null);
                }
                return;
            }

            // Public articles search/filter
            if (path == "/api/articles" && method == "GET")
            {
                string category = req.Query["category"] ?? "";
                string q = req.Query["q"] ?? "";
                string division = req.Query["division"] ?? "";
                string district = req.Query["district"] ?? "";
                string upazila = req.Query["upazila"] ?? "";

                lock (DbLock)
                {
                    var db = LoadDb();
                    var list = GetList(db, "articles")
                        .Cast<Dictionary<string, object>>()
                        .Where(a => GetStr(a, "status") == "published");

                    if (!string.IsNullOrEmpty(category))
                        list = list.Where(a => string.Equals(GetStr(a, "category"), category, StringComparison.OrdinalIgnoreCase));
                    if (!string.IsNullOrEmpty(division))
                        list = list.Where(a => string.Equals(GetStr(a, "division"), division, StringComparison.OrdinalIgnoreCase));
                    if (!string.IsNullOrEmpty(district))
                        list = list.Where(a => string.Equals(GetStr(a, "district"), district, StringComparison.OrdinalIgnoreCase));
                    if (!string.IsNullOrEmpty(upazila))
                        list = list.Where(a => string.Equals(GetStr(a, "upazila"), upazila, StringComparison.OrdinalIgnoreCase));
                    if (!string.IsNullOrEmpty(q))
                    {
                        list = list.Where(a =>
                            GetStr(a, "title").IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0 ||
                            GetStr(a, "summary").IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0 ||
                            GetStr(a, "content").IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0);
                    }

                    var result = list.OrderByDescending(a => GetStr(a, "createdAt")).ToList();
                    SendJson(stream, 200, new Dictionary<string, object> { { "ok", true }, { "articles", result } }, null);
                }
                return;
            }

            // Public single article + view increment
            if (path.StartsWith("/api/articles/", StringComparison.OrdinalIgnoreCase) && method == "GET")
            {
                string id = path.Substring("/api/articles/".Length).Trim('/');
                lock (DbLock)
                {
                    var db = LoadDb();
                    var articles = GetList(db, "articles");
                    Dictionary<string, object> target = null;
                    foreach (Dictionary<string, object> a in articles)
                    {
                        if (GetStr(a, "id") == id) { target = a; break; }
                    }
                    if (target == null)
                    {
                        SendJson(stream, 404, ErrorObj("সংবাদটি পাওয়া যায়নি।"), null);
                        return;
                    }
                    target["views"] = GetInt(target, "views") + 1;
                    SaveDb(db);

                    string cat = GetStr(target, "category");
                    var related = articles.Cast<Dictionary<string, object>>()
                        .Where(a => GetStr(a, "id") != id && GetStr(a, "status") == "published" && GetStr(a, "category") == cat)
                        .OrderByDescending(a => GetStr(a, "createdAt"))
                        .Take(6)
                        .ToList();

                    SendJson(stream, 200, new Dictionary<string, object>
                    {
                        { "ok", true },
                        { "article", target },
                        { "related", related }
                    }, null);
                }
                return;
            }

            // Poll vote
            if (path == "/api/poll/vote" && method == "POST")
            {
                var body = ParseJsonBody(req.Body);
                string option = GetStr(body, "option").ToLowerInvariant();
                if (option != "yes" && option != "no")
                {
                    SendJson(stream, 400, ErrorObj("Invalid poll option."), null);
                    return;
                }
                lock (DbLock)
                {
                    var db = LoadDb();
                    var poll = db.ContainsKey("poll") ? (Dictionary<string, object>)db["poll"] : new Dictionary<string, object>();
                    if (option == "yes") poll["yesCount"] = GetInt(poll, "yesCount") + 1;
                    else poll["noCount"] = GetInt(poll, "noCount") + 1;
                    db["poll"] = poll;
                    SaveDb(db);
                    SendJson(stream, 200, new Dictionary<string, object> { { "ok", true }, { "poll", poll } }, null);
                }
                return;
            }

            // Admin routes
            if (path.StartsWith("/api/admin/", StringComparison.OrdinalIgnoreCase))
            {
                var authUser = GetAuthenticatedUser(req);
                if (authUser == null)
                {
                    SendJson(stream, 401, ErrorObj("লগইন সেশন শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।"), null);
                    return;
                }
                string role = GetStr(authUser, "role");
                string loginId = GetStr(authUser, "loginId");

                if (path == "/api/admin/dashboard" && method == "GET")
                {
                    lock (DbLock)
                    {
                        var db = LoadDb();
                        var articles = GetList(db, "articles").Cast<Dictionary<string, object>>()
                            .OrderByDescending(a => GetStr(a, "createdAt")).ToList();
                        int totalViews = articles.Sum(a => GetInt(a, "views"));
                        int publishedCount = articles.Count(a => GetStr(a, "status") == "published");
                        int draftCount = articles.Count(a => GetStr(a, "status") != "published");

                        var safeUsers = new ArrayList();
                        if (role == "admin")
                        {
                            foreach (Dictionary<string, object> u in GetList(db, "users"))
                            {
                                safeUsers.Add(new Dictionary<string, object>
                                {
                                    { "id", GetStr(u, "id") },
                                    { "loginId", GetStr(u, "loginId") },
                                    { "name", GetStr(u, "name") },
                                    { "role", GetStr(u, "role") },
                                    { "active", GetBool(u, "active", true) },
                                    { "createdAt", GetStr(u, "createdAt") }
                                });
                            }
                        }

                        SendJson(stream, 200, new Dictionary<string, object>
                        {
                            { "ok", true },
                            { "user", authUser },
                            { "stats", new Dictionary<string, object> {
                                { "totalArticles", articles.Count },
                                { "publishedCount", publishedCount },
                                { "draftCount", draftCount },
                                { "totalViews", totalViews }
                            }},
                            { "articles", articles },
                            { "users", safeUsers },
                            { "poll", db.ContainsKey("poll") ? db["poll"] : new Dictionary<string, object>() },
                            { "settings", db.ContainsKey("settings") ? db["settings"] : new Dictionary<string, object>() }
                        }, null);
                    }
                    return;
                }

                if (path == "/api/admin/articles" && method == "POST")
                {
                    var body = ParseJsonBody(req.Body);
                    string title = GetStr(body, "title").Trim();
                    string category = GetStr(body, "category").Trim();
                    if (string.IsNullOrEmpty(title) || string.IsNullOrEmpty(category))
                    {
                        SendJson(stream, 400, ErrorObj("শিরোনাম এবং বিভাগ (Category) আবশ্যক।"), null);
                        return;
                    }

                    var article = new Dictionary<string, object>
                    {
                        { "id", "art_" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + "_" + new Random().Next(100, 999) },
                        { "title", title },
                        { "summary", GetStr(body, "summary").Trim() },
                        { "content", GetStr(body, "content").Trim() },
                        { "category", category },
                        { "division", GetStr(body, "division").Trim() },
                        { "district", GetStr(body, "district").Trim() },
                        { "upazila", GetStr(body, "upazila").Trim() },
                        { "imageUrl", GetStr(body, "imageUrl").Trim() },
                        { "videoUrl", GetStr(body, "videoUrl").Trim() },
                        { "authorName", string.IsNullOrEmpty(GetStr(body, "authorName").Trim()) ? GetStr(authUser, "name") : GetStr(body, "authorName").Trim() },
                        { "authorLoginId", loginId },
                        { "isFeatured", GetBool(body, "isFeatured", false) },
                        { "isBreaking", GetBool(body, "isBreaking", false) },
                        { "status", string.IsNullOrEmpty(GetStr(body, "status")) ? "published" : GetStr(body, "status") },
                        { "views", 0 },
                        { "createdAt", DateTime.UtcNow.ToString("o") },
                        { "updatedAt", DateTime.UtcNow.ToString("o") }
                    };

                    lock (DbLock)
                    {
                        var db = LoadDb();
                        GetList(db, "articles").Add(article);
                        SaveDb(db);
                    }
                    SendJson(stream, 201, new Dictionary<string, object> { { "ok", true }, { "article", article } }, null);
                    return;
                }

                if (path.StartsWith("/api/admin/articles/", StringComparison.OrdinalIgnoreCase) && method == "PUT")
                {
                    string id = path.Substring("/api/admin/articles/".Length).Trim('/');
                    var body = ParseJsonBody(req.Body);
                    lock (DbLock)
                    {
                        var db = LoadDb();
                        var articles = GetList(db, "articles");
                        Dictionary<string, object> target = null;
                        foreach (Dictionary<string, object> a in articles)
                        {
                            if (GetStr(a, "id") == id) { target = a; break; }
                        }
                        if (target == null) { SendJson(stream, 404, ErrorObj("সংবাদটি পাওয়া যায়নি।"), null); return; }
                        if (role != "admin" && GetStr(target, "authorLoginId") != loginId)
                        {
                            SendJson(stream, 403, ErrorObj("আপনি কেবল নিজের লেখা সংবাদ সম্পাদনা করতে পারবেন।"), null);
                            return;
                        }

                        if (body.ContainsKey("title")) target["title"] = GetStr(body, "title").Trim();
                        if (body.ContainsKey("summary")) target["summary"] = GetStr(body, "summary").Trim();
                        if (body.ContainsKey("content")) target["content"] = GetStr(body, "content").Trim();
                        if (body.ContainsKey("category")) target["category"] = GetStr(body, "category").Trim();
                        if (body.ContainsKey("division")) target["division"] = GetStr(body, "division").Trim();
                        if (body.ContainsKey("district")) target["district"] = GetStr(body, "district").Trim();
                        if (body.ContainsKey("upazila")) target["upazila"] = GetStr(body, "upazila").Trim();
                        if (body.ContainsKey("imageUrl")) target["imageUrl"] = GetStr(body, "imageUrl").Trim();
                        if (body.ContainsKey("videoUrl")) target["videoUrl"] = GetStr(body, "videoUrl").Trim();
                        if (body.ContainsKey("authorName")) target["authorName"] = GetStr(body, "authorName").Trim();
                        if (body.ContainsKey("isFeatured")) target["isFeatured"] = GetBool(body, "isFeatured", false);
                        if (body.ContainsKey("isBreaking")) target["isBreaking"] = GetBool(body, "isBreaking", false);
                        if (body.ContainsKey("status")) target["status"] = GetStr(body, "status");
                        target["updatedAt"] = DateTime.UtcNow.ToString("o");

                        SaveDb(db);
                        SendJson(stream, 200, new Dictionary<string, object> { { "ok", true }, { "article", target } }, null);
                    }
                    return;
                }

                if (path.StartsWith("/api/admin/articles/", StringComparison.OrdinalIgnoreCase) && method == "DELETE")
                {
                    string id = path.Substring("/api/admin/articles/".Length).Trim('/');
                    lock (DbLock)
                    {
                        var db = LoadDb();
                        var articles = GetList(db, "articles");
                        int idx = -1;
                        for (int i = 0; i < articles.Count; i++)
                        {
                            var a = (Dictionary<string, object>)articles[i];
                            if (GetStr(a, "id") == id)
                            {
                                if (role != "admin" && GetStr(a, "authorLoginId") != loginId)
                                {
                                    SendJson(stream, 403, ErrorObj("অনুমতি নেই।"), null);
                                    return;
                                }
                                idx = i;
                                break;
                            }
                        }
                        if (idx == -1) { SendJson(stream, 404, ErrorObj("সংবাদটি পাওয়া যায়নি।"), null); return; }
                        articles.RemoveAt(idx);
                        SaveDb(db);
                        SendJson(stream, 200, new Dictionary<string, object> { { "ok", true } }, null);
                    }
                    return;
                }

                if (path == "/api/admin/upload" && method == "POST")
                {
                    var body = ParseJsonBody(req.Body);
                    string filename = Path.GetFileName(GetStr(body, "filename"));
                    string base64 = GetStr(body, "base64");
                    if (string.IsNullOrEmpty(base64))
                    {
                        SendJson(stream, 400, ErrorObj("ছবির ডেটা পাওয়া যায়নি।"), null);
                        return;
                    }
                    int commaIdx = base64.IndexOf(',');
                    if (commaIdx >= 0) base64 = base64.Substring(commaIdx + 1);
                    byte[] bytes = Convert.FromBase64String(base64);
                    string ext = Path.GetExtension(filename);
                    if (string.IsNullOrEmpty(ext)) ext = ".png";
                    string safeName = "img_" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + ext.ToLowerInvariant();
                    File.WriteAllBytes(Path.Combine(UploadsDir, safeName), bytes);
                    SendJson(stream, 200, new Dictionary<string, object> { { "ok", true }, { "url", "/uploads/" + safeName } }, null);
                    return;
                }

                if (path == "/api/admin/users" && method == "POST")
                {
                    if (role != "admin") { SendJson(stream, 403, ErrorObj("শুধুমাত্র অ্যাডমিন নতুন Login ID তৈরি করতে পারবেন।"), null); return; }
                    var body = ParseJsonBody(req.Body);
                    string newLoginId = GetStr(body, "loginId").Trim();
                    string newName = GetStr(body, "name").Trim();
                    string newPassword = GetStr(body, "password");
                    string newRole = GetStr(body, "role").Trim();
                    if (string.IsNullOrEmpty(newRole)) newRole = "reporter";

                    if (string.IsNullOrEmpty(newLoginId) || string.IsNullOrEmpty(newName) || string.IsNullOrEmpty(newPassword))
                    {
                        SendJson(stream, 400, ErrorObj("Login ID, নাম এবং পাসওয়ার্ড দিন।"), null);
                        return;
                    }

                    lock (DbLock)
                    {
                        var db = LoadDb();
                        var users = GetList(db, "users");
                        foreach (Dictionary<string, object> u in users)
                        {
                            if (string.Equals(GetStr(u, "loginId"), newLoginId, StringComparison.OrdinalIgnoreCase))
                            {
                                SendJson(stream, 409, ErrorObj("এই Login ID ইতিমধ্যেই ব্যবহৃত হচ্ছে।"), null);
                                return;
                            }
                        }

                        string salt = GenerateSalt();
                        var newUser = new Dictionary<string, object>
                        {
                            { "id", "usr_" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() },
                            { "loginId", newLoginId },
                            { "name", newName },
                            { "role", newRole == "admin" ? "admin" : "reporter" },
                            { "salt", salt },
                            { "passwordHash", HashPassword(newPassword, salt) },
                            { "active", true },
                            { "createdAt", DateTime.UtcNow.ToString("o") }
                        };
                        users.Add(newUser);
                        SaveDb(db);
                        SendJson(stream, 201, new Dictionary<string, object> { { "ok", true } }, null);
                    }
                    return;
                }

                if (path.StartsWith("/api/admin/users/", StringComparison.OrdinalIgnoreCase) && method == "PUT")
                {
                    if (role != "admin") { SendJson(stream, 403, ErrorObj("অনুমতি নেই।"), null); return; }
                    string id = path.Substring("/api/admin/users/".Length).Trim('/');
                    var body = ParseJsonBody(req.Body);
                    lock (DbLock)
                    {
                        var db = LoadDb();
                        foreach (Dictionary<string, object> u in GetList(db, "users"))
                        {
                            if (GetStr(u, "id") == id)
                            {
                                if (body.ContainsKey("active")) u["active"] = GetBool(body, "active", true);
                                if (body.ContainsKey("name")) u["name"] = GetStr(body, "name").Trim();
                                if (body.ContainsKey("role")) u["role"] = GetStr(body, "role") == "admin" ? "admin" : "reporter";
                                string newPass = GetStr(body, "password");
                                if (!string.IsNullOrEmpty(newPass))
                                {
                                    string salt = GenerateSalt();
                                    u["salt"] = salt;
                                    u["passwordHash"] = HashPassword(newPass, salt);
                                }
                                SaveDb(db);
                                SendJson(stream, 200, new Dictionary<string, object> { { "ok", true } }, null);
                                return;
                            }
                        }
                    }
                    SendJson(stream, 404, ErrorObj("ব্যবহারকারী পাওয়া যায়নি।"), null);
                    return;
                }

                if (path == "/api/admin/poll" && method == "PUT")
                {
                    if (role != "admin") { SendJson(stream, 403, ErrorObj("অনুমতি নেই।"), null); return; }
                    var body = ParseJsonBody(req.Body);
                    lock (DbLock)
                    {
                        var db = LoadDb();
                        var poll = db.ContainsKey("poll") ? (Dictionary<string, object>)db["poll"] : new Dictionary<string, object>();
                        if (body.ContainsKey("question")) poll["question"] = GetStr(body, "question").Trim();
                        if (GetBool(body, "reset", false)) { poll["yesCount"] = 0; poll["noCount"] = 0; }
                        db["poll"] = poll;
                        SaveDb(db);
                        SendJson(stream, 200, new Dictionary<string, object> { { "ok", true }, { "poll", poll } }, null);
                    }
                    return;
                }

                if (path == "/api/admin/settings" && method == "PUT")
                {
                    if (role != "admin") { SendJson(stream, 403, ErrorObj("অনুমতি নেই।"), null); return; }
                    var body = ParseJsonBody(req.Body);
                    lock (DbLock)
                    {
                        var db = LoadDb();
                        var settings = db.ContainsKey("settings") ? (Dictionary<string, object>)db["settings"] : new Dictionary<string, object>();
                        foreach (var kv in body) settings[kv.Key] = kv.Value;
                        db["settings"] = settings;
                        SaveDb(db);
                        SendJson(stream, 200, new Dictionary<string, object> { { "ok", true }, { "settings", settings } }, null);
                    }
                    return;
                }
            }

            SendJson(stream, 404, ErrorObj("API endpoint not found."), null);
        }

        private static void ServeStatic(HttpReq req, NetworkStream stream)
        {
            string urlPath = req.Path;
            if (urlPath == "/" || string.IsNullOrEmpty(urlPath)) urlPath = "/index.html";
            string relPath = urlPath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            string fullPath = Path.GetFullPath(Path.Combine(PublicDir, relPath));

            if (!fullPath.StartsWith(Path.GetFullPath(PublicDir), StringComparison.OrdinalIgnoreCase))
            {
                WriteResponse(stream, 403, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("403 Forbidden"), null);
                return;
            }

            if (!File.Exists(fullPath))
            {
                WriteResponse(stream, 404, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("404 - Page Not Found"), null);
                return;
            }

            string ext = Path.GetExtension(fullPath).ToLowerInvariant();
            if (urlPath.Equals("/article.html", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrEmpty(req.Query["id"]))
            {
                string html = File.ReadAllText(fullPath, Encoding.UTF8);
                string id = req.Query["id"];
                Dictionary<string, object> art = null;
                lock (DbLock)
                {
                    var db = LoadDb();
                    foreach (Dictionary<string, object> a in GetList(db, "articles"))
                    {
                        if (GetStr(a, "id") == id) { art = a; break; }
                    }
                }
                if (art != null)
                {
                    string ogTitle = WebUtility.HtmlEncode(GetStr(art, "title") + " - সংবাদ সারাদিন");
                    string ogDesc = WebUtility.HtmlEncode(string.IsNullOrEmpty(GetStr(art, "summary")) ? GetStr(art, "title") : GetStr(art, "summary"));
                    string ogImg = WebUtility.HtmlEncode(string.IsNullOrEmpty(GetStr(art, "imageUrl")) ? "/assets/news-placeholder.svg" : GetStr(art, "imageUrl"));
                    string ogTags = "<meta property=\"og:type\" content=\"article\" />\n" +
                                    "  <meta property=\"og:title\" content=\"" + ogTitle + "\" />\n" +
                                    "  <meta property=\"og:description\" content=\"" + ogDesc + "\" />\n" +
                                    "  <meta property=\"og:image\" content=\"" + ogImg + "\" />\n" +
                                    "  <meta name=\"twitter:card\" content=\"summary_large_image\" />";
                    html = html.Replace("</head>", "  " + ogTags + "\n</head>");
                }
                WriteResponse(stream, 200, "text/html; charset=utf-8", Encoding.UTF8.GetBytes(html), null);
                return;
            }

            byte[] data = File.ReadAllBytes(fullPath);
            WriteResponse(stream, 200, GetMimeType(ext), data, null);
        }

        private static void WriteResponse(NetworkStream stream, int status, string contentType, byte[] body, string[] extraHeaders)
        {
            string statusText = status == 200 ? "OK" : status == 201 ? "Created" : status == 204 ? "No Content" : status == 400 ? "Bad Request" : status == 401 ? "Unauthorized" : status == 403 ? "Forbidden" : status == 404 ? "Not Found" : status == 409 ? "Conflict" : "Internal Server Error";
            var sb = new StringBuilder();
            sb.AppendFormat("HTTP/1.1 {0} {1}\r\n", status, statusText);
            sb.AppendFormat("Content-Type: {0}\r\n", contentType);
            sb.AppendFormat("Content-Length: {0}\r\n", body.Length);
            sb.Append("Connection: close\r\n");
            sb.Append("X-Content-Type-Options: nosniff\r\n");
            if (extraHeaders != null)
            {
                foreach (var h in extraHeaders) sb.Append(h).Append("\r\n");
            }
            sb.Append("\r\n");
            byte[] headBytes = Encoding.ASCII.GetBytes(sb.ToString());
            stream.Write(headBytes, 0, headBytes.Length);
            if (body.Length > 0) stream.Write(body, 0, body.Length);
        }

        private static string GetMimeType(string ext)
        {
            switch (ext)
            {
                case ".html": return "text/html; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".js": return "application/javascript; charset=utf-8";
                case ".json": return "application/json; charset=utf-8";
                case ".svg": return "image/svg+xml";
                case ".png": return "image/png";
                case ".jpg":
                case ".jpeg": return "image/jpeg";
                case ".gif": return "image/gif";
                case ".webp": return "image/webp";
                case ".ico": return "image/x-icon";
                default: return "application/octet-stream";
            }
        }

        private static void LoadSessions()
        {
            try
            {
                if (!File.Exists(SessionsPath)) return;
                string raw = File.ReadAllText(SessionsPath, Encoding.UTF8);
                var dict = Json.Deserialize<Dictionary<string, object>>(raw);
                if (dict == null) return;
                foreach (var kv in dict)
                {
                    var sess = kv.Value as Dictionary<string, object>;
                    if (sess != null) Sessions[kv.Key] = sess;
                }
            }
            catch { }
        }

        private static void SaveSessions()
        {
            try
            {
                var snapshot = new Dictionary<string, object>();
                foreach (var kv in Sessions) snapshot[kv.Key] = kv.Value;
                File.WriteAllText(SessionsPath, Json.Serialize(snapshot), new UTF8Encoding(false));
            }
            catch { }
        }

        private static void EnsureDatabase()
        {
            if (File.Exists(DbPath)) return;
            var emptyDb = new Dictionary<string, object>
            {
                { "settings", new Dictionary<string, object>() },
                { "users", new ArrayList() },
                { "articles", new ArrayList() },
                { "poll", new Dictionary<string, object> { { "question", "আপনি কি মনে করেন ডিজিটাল সংবাদমাধ্যম মানুষের তথ্যপ্রাপ্তি সহজ করেছে?" }, { "yesCount", 128 }, { "noCount", 24 } } }
            };
            SaveDb(emptyDb);
        }

        private static Dictionary<string, object> LoadDb()
        {
            string raw = File.ReadAllText(DbPath, Encoding.UTF8);
            return Json.Deserialize<Dictionary<string, object>>(raw) ?? new Dictionary<string, object>();
        }

        private static void SaveDb(Dictionary<string, object> db)
        {
            File.WriteAllText(DbPath, Json.Serialize(db), new UTF8Encoding(false));
        }

        private static Dictionary<string, object> ParseJsonBody(string raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return new Dictionary<string, object>();
            return Json.Deserialize<Dictionary<string, object>>(raw) ?? new Dictionary<string, object>();
        }

        private static void SendJson(NetworkStream stream, int status, object payload, string[] extraHeaders)
        {
            byte[] bytes = Encoding.UTF8.GetBytes(Json.Serialize(payload));
            WriteResponse(stream, status, "application/json; charset=utf-8", bytes, extraHeaders);
        }

        private static Dictionary<string, object> ErrorObj(string msg)
        {
            return new Dictionary<string, object> { { "ok", false }, { "error", msg } };
        }

        private static string ExtractToken(HttpReq req)
        {
            string auth;
            if (req.Headers.TryGetValue("Authorization", out auth) && auth.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                return auth.Substring(7).Trim();
            string tok;
            if (req.Cookies.TryGetValue("ss_token", out tok) && !string.IsNullOrEmpty(tok))
                return tok.Trim();
            return null;
        }

        private static Dictionary<string, object> GetAuthenticatedUser(HttpReq req)
        {
            string token = ExtractToken(req);
            if (string.IsNullOrEmpty(token)) return null;
            Dictionary<string, object> session;
            if (!Sessions.TryGetValue(token, out session)) return null;

            DateTime exp;
            if (DateTime.TryParse(GetStr(session, "expiresAt"), out exp) && exp.ToUniversalTime() < DateTime.UtcNow)
            {
                Dictionary<string, object> removed;
                Sessions.TryRemove(token, out removed);
                return null;
            }
            return (Dictionary<string, object>)session["user"];
        }

        private static string GenerateSalt()
        {
            byte[] bytes = new byte[16];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            return BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant();
        }

        private static string GenerateToken()
        {
            byte[] bytes = new byte[32];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            return BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant();
        }

        private static string HashPassword(string password, string salt)
        {
            using (var sha = SHA256.Create())
            {
                byte[] bytes = Encoding.UTF8.GetBytes(salt + ":" + password);
                return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant();
            }
        }

        private static string GetStr(Dictionary<string, object> d, string key)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return "";
            return d[key].ToString();
        }

        private static int GetInt(Dictionary<string, object> d, string key)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return 0;
            int val;
            int.TryParse(d[key].ToString(), out val);
            return val;
        }

        private static bool GetBool(Dictionary<string, object> d, string key, bool fallback)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return fallback;
            bool val;
            if (bool.TryParse(d[key].ToString(), out val)) return val;
            return fallback;
        }

        private static ArrayList GetList(Dictionary<string, object> d, string key)
        {
            if (!d.ContainsKey(key) || d[key] == null) d[key] = new ArrayList();
            return (ArrayList)d[key];
        }
    }
}
