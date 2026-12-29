# 🔒 CRM Dashboard - Nginx Auth & Local Network Hosting Guide

This guide explains how to host the CRM Dashboard on your local machine so colleagues on the same Wi-Fi network can securely access it using **Nginx Basic Authentication**.

---

## ⚡ Quick Start (1-Minute Launch)

### Step 1: Set a login (required)
There is no default password, and the server won't start without a login. Run this again to add or change users:
```bash
npm run setup:auth
```
> This is basic protection for a trusted network. Traffic isn't encrypted, so don't put it on the public internet without HTTPS, and don't reuse a password from elsewhere.

---

### Step 2: Build & Start Authenticated Local Hosting

Run the single command:
```bash
npm run host
```

This will automatically:
1. Build the production React app (`dist/`).
2. Detect your computer's local Wi-Fi IP address (e.g. `192.168.1.50`).
3. Start the authenticated HTTP Basic Auth server on port `8080` listening on `0.0.0.0`.

---

## 🌐 Share With Team Members

Share your local Wi-Fi URL with team members:
```
http://<YOUR_LOCAL_IP>:8080
```
*(Example: `http://192.168.1.50:8080`)*

When team members open the URL, their browser will display a password popup requesting the username and password before granting access to the CRM Dashboard.

---

## 🛠️ Nginx Native Hosting (For macOS / Linux Nginx Installations)

If you have Nginx installed on your system via Homebrew (`brew install nginx`) or native package manager:

```bash
# 1. Build production dist bundle
npm run build

# 2. Run Nginx with CRM Dashboard config
nginx -c $(pwd)/nginx/nginx.conf
```

---

## 🔍 How to Find Your Local IP Address

- **macOS / Linux**: Open Terminal and run `ipconfig getifaddr en0` or `ifconfig`
- **Windows**: Open Command Prompt and run `ipconfig`
