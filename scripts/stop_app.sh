#!/bin/bash
# Manual helper script to stop hpms-frontend if needed by an administrator.
# Note: Intentionally NOT wired to CodeDeploy's ApplicationStop hook in appspec.yml
# so the old container keeps serving traffic while start_app.sh pre-pulls the new ECR image.
echo "[ManualStop] Stopping hpms-frontend container if running..."

if docker ps -q --filter "name=^/hpms-frontend$" | grep -q .; then
    docker stop hpms-frontend || true
fi

if docker ps -aq --filter "name=^/hpms-frontend$" | grep -q .; then
    docker rm hpms-frontend || true
fi

echo "[ManualStop] Cleaned up hpms-frontend container."
