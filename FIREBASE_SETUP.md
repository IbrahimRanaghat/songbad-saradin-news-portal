# Firebase Authentication & Firestore Setup Guide

Follow these steps to connect your live **Google Firebase** project to **সংবাদ সারাদিন (Songbad Saradin)**:

---

## Step 1: Create a Firebase Project & Web App
1. Go to the [Firebase Console](https://console.firebase.google.com/).
2. Click **Add project** (e.g., `songbad-saradin`) and complete the setup.
3. Inside your project, click the **Web (`</>`)** icon to register a Web App.
4. Copy the `firebaseConfig` object shown and paste it into:
   - `public/js/firebase-config.js`

> **Security Note:** Only paste the public Web App `firebaseConfig` (`apiKey`, `authDomain`, `projectId`, etc.). Never put Service Account private keys in frontend code.

---

## Step 2: Enable Authentication Providers
1. In Firebase Console, open **Authentication → Sign-in method**.
2. Enable **Google**:
   - Select a Project support email and click **Save**.
3. Enable **Phone**:
   - Toggle **Phone** to **Enabled** and click **Save**.
   - *(Optional for testing)*: Under **Phone numbers for testing**, you can add a test number like `+91 9876543210` with OTP `123456` so you can test without consuming SMS quota.

---

## Step 3: Configure Authorized Domains
1. Go to **Authentication → Settings → Authorized domains**.
2. Ensure `localhost` is listed (do **not** include `http://` or `:5000`).
3. When you deploy to your live domain (e.g., `songbadsaradin.in`), add it here as well.

---

## Step 4: Create Cloud Firestore & Deploy Security Rules
1. In Firebase Console, open **Firestore Database → Create database**.
2. Choose **Standard edition**, select your nearest region (e.g., `asia-south1` Mumbai), and start in **Production mode**.
3. Open **Firestore Database → Rules** and paste the contents of `firestore.rules` from this project, then click **Publish** (or deploy via CLI: `firebase deploy --only firestore:rules`).

---

## Step 5: Promote Your First Admin User
1. Sign in once on `/login.html` using your Google account or `+91` phone number.
2. In Firebase Console → **Firestore Database → Data → `users`**, open your user document (`{uid}`).
3. Change the `role` field from `"user"` to `"admin"` and click **Update**.
4. Now you can open `/admin.html` → **🔥 Registered Users (Firebase)** to view all registered users.

---

## Step 6: Test Both Login Methods
- **Desktop & Mobile:**
  1. Open `http://localhost:5000/login.html` (or your live HTTPS domain).
  2. Click **Continue with Google** → verify redirect to `/dashboard.html` and user record in Firestore `users/{uid}`.
  3. Sign out, then click **Continue with Phone Number (+91 OTP)** → enter a 10-digit Indian mobile number, complete reCAPTCHA, enter the 6-digit OTP → verify redirect to `/dashboard.html`.
  4. On `/dashboard.html`, test **Link Google Account** or **Link Phone Number** to connect both sign-in methods to the same UID.
