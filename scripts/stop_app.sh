#!/bin/bash
echo "[ApplicationStop] Stopping any existing hpms-frontend container..."

if [ "$(docker ps -q -f name=hpms-frontend)" ]; then
    echo "[ApplicationStop] Stopping running container hpms-frontend..."
    docker stop hpms-frontend || true
fi

if [ "$(docker ps -aq -f name=hpms-frontend)" ]; then
    echo "[ApplicationStop] Removing container hpms-frontend..."
    docker rm hpms-frontend || true
fi

echo "[ApplicationStop] Cleaned up prior frontend container."
