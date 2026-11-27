# Deploying Hearthvale 24/7 on a Google Cloud Free VPS (`e2-micro`)

Hearthvale runs a **24/7 server-authoritative world simulation** in `server.ts`, saving your living valley to `./data/hearthvale-world.json` and syncing in real time over WebSockets (`/ws`) to any browser you open (work, phone, or home).

Because the exact same codebase runs in AI Studio and on your VPS, you can keep evolving the app in AI Studio and pull updates onto your VPS without losing your survivor or settlement.

---

## 1. Prerequisites on Your VPS (Ubuntu / Debian)

SSH into your Google Cloud VM and install Node.js 20+:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs git
node -v
```

*(Recommended on a 1 GB RAM `e2-micro` VM)* Add a 1 GB swap file so `npm run build` never runs out of memory:

```bash
sudo fallocate -l 1G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

---

## 2. Copy or Clone Your Project & Configure `.env`

Export/push this project from AI Studio to your GitHub repository (`https://github.com/earthcoder/Hearthvale`), then clone it onto your VPS:

```bash
git clone https://github.com/earthcoder/Hearthvale.git ~/hearthvale
cd ~/hearthvale
npm install
npm run build
```

Create your private `.env` file on the VPS (never commit `.env` to Git):

```bash
cat <<'EOF' > .env
NODE_ENV=production
PORT=3000
DATA_DIR=./data
GOOGLE_MAPS_API_KEY=YOUR_GOOGLE_MAPS_API_KEY_HERE
# Optional: permanently lock the 24/7 valley to your home city/ZIP
HOME_LOCATION=""
EOF
```

---

## 3. Run 24/7 with `systemd` (Auto-Restart on Reboot)

Create `/etc/systemd/system/hearthvale.service` (replace `<YOUR_LINUX_USER>` with output of `whoami`):

```bash
sudo tee /etc/systemd/system/hearthvale.service > /dev/null <<EOF
[Unit]
Description=Hearthvale 24/7 Autonomous World Server
After=network.target

[Service]
Type=simple
User=$(whoami)
WorkingDirectory=$HOME/hearthvale
Environment=NODE_ENV=production
ExecStart=$(which npm) start
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now hearthvale
sudo systemctl status hearthvale
```

Verify the 24/7 world is alive:

```bash
curl http://localhost:3000/api/world/health
```

---

## 4. Enable HTTPS (Required for Browser GPS)

Browsers only allow `navigator.geolocation` (GPS) over HTTPS. Point a domain (or free subdomain like DuckDNS) to your VPS external IP, open ports `80` and `443` in Google Cloud VPC Firewall rules, and install Caddy for automatic HTTPS + WebSocket proxying:

```bash
sudo apt-get install -y caddy
sudo tee /etc/caddy/Caddyfile > /dev/null <<'EOF'
your-domain.example.com {
    reverse_proxy 127.0.0.1:3000
}
EOF
sudo systemctl reload caddy
```

---

## 5. Updating Your VPS After Editing in AI Studio

Your survivor's live save file lives in `data/hearthvale-world.json` (which is git-ignored). Whenever you add features in AI Studio and push to GitHub, update your VPS safely without resetting your world:

```bash
cd ~/hearthvale
git pull
npm install
npm run build
sudo systemctl restart hearthvale
```
