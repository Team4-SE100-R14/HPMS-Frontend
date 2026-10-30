#!/bin/bash
set -e
echo "[BeforeInstall] Preparing host environment for frontend container..."

# Ensure Docker daemon is running
systemctl is-active --quiet docker || systemctl start docker

# Ensure host OS Nginx (if installed) is stopped so port 80 stays dedicated to Docker
if systemctl is-active --quiet nginx; then
    echo "[BeforeInstall] Stopping host OS Nginx to keep port 80 free for Docker..."
    systemctl stop nginx || true
    systemctl disable nginx || true
fi

# Prepare target directory without touching the currently running hpms-frontend container
mkdir -p /var/www/hpms-frontend
rm -rf /var/www/hpms-frontend/scripts

echo "[BeforeInstall] Preparation complete (existing container kept alive during pull)."
