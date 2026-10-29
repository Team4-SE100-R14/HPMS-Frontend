#!/bin/bash
set -e
echo "[BeforeInstall] Preparing host environment for frontend container..."

# Ensure host Nginx is stopped and disabled so port 80 is not occupied
if systemctl is-active --quiet nginx; then
    echo "[BeforeInstall] Stopping host Nginx to free port 80..."
    systemctl stop nginx || true
    systemctl disable nginx || true
fi

# Ensure working directory exists and is clean
mkdir -p /var/www/hpms-frontend
rm -rf /var/www/hpms-frontend/scripts

# Clean dangling Docker images to preserve disk space
docker image prune -f || true

echo "[BeforeInstall] Preparation complete."
