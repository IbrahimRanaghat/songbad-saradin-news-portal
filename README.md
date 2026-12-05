# সংবাদ সারাদিন (Songbad Saradin) — News Portal & Backend

A full-stack Bengali news portal tailored for **India / West Bengal** with a **Login ID-based Admin & Reporter Backend** built with **C# (.NET Framework 4.x)**, **HTML5**, **CSS3**, and **Vanilla JavaScript**.

## Features
- **Public News Portal (`/`)**:
  - Brand identity (`#ff0006`, `#c20000`, `#f2f2f2`, `#282a36`) with vector SVG logo & app icon
  - 3-column Hero Lead Grid, 12+ news categories, Latest / Most Read tabs, Breaking News live ticker
  - **All 23 West Bengal Districts** + Indian States Area News Finder (`আপনার এলাকার খবর`)
  - Daily Horoscope (`আজকের রাশিফল`), Live Online Poll (`অনলাইন জরিপ`), Video Gallery (`ভিডিও গ্যালারি`), and Dark Mode (`🌙 / ☀️`)
- **Article Page (`/article.html?id=...`)**:
  - Dynamic Open Graph (`og:title`, `og:description`, `og:image`) meta tags for social sharing
  - Formatted Rich Text + responsive YouTube embed player
  - **1080×1080 Photo Card Generator & Share** (Download PNG, Copy Link, Web Share API, WhatsApp, Facebook)
- **Admin & Reporter Backend (`/admin.html`)**:
  - English UI with subtle Bengali hints
  - **Login ID** & Password authentication (SHA-256 salted hashing + persistent sessions)
  - Create, Edit, Delete, Preview, and Share Photo Card for articles
  - Rich Text formatting toolbar, Image Upload with live preview, and YouTube video support
  - User & Login ID Management (Admin only) and Poll / Site Settings

## Quick Start (Windows)
1. Double-click `start.bat` (automatically compiles `Server.cs` if `server.exe` is missing and opens `http://localhost:5000/`).
2. Open Admin Dashboard at `http://localhost:5000/admin.html`:
   - **Admin:** Login ID `admin` | Password `admin123`
   - **Reporter:** Login ID `reporter1` | Password `news123`
