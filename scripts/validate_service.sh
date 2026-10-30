#!/bin/bash
echo "[ValidateService] Validating frontend health endpoint on port 80..."

MAX_RETRIES=12
COUNT=0

while [ $COUNT -lt $MAX_RETRIES ]; do
    HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost/healthz || echo "000")
    if [ "$HTTP_CODE" = "200" ]; then
        echo "[ValidateService] Frontend health check passed (HTTP 200 OK)."
        exit 0
    fi
    echo "[ValidateService] Waiting for Nginx to become healthy... (Attempt $((COUNT + 1))/$MAX_RETRIES, status: $HTTP_CODE)"
    COUNT=$((COUNT + 1))
    sleep 5
done

echo "[ValidateService] Health check failed after $MAX_RETRIES attempts."
docker logs --tail 50 hpms-frontend || true
exit 1

