#!/bin/bash
set -e
echo "[ApplicationStart] Pre-pulling new frontend image while existing container stays online..."

cd /var/www/hpms-frontend

# Load ECR image metadata generated during CodeBuild
if [ -f scripts/env.sh ]; then
    source scripts/env.sh
fi

AWS_REGION=${AWS_REGION:-ap-southeast-2}
IMAGE_TAG=${IMAGE_TAG:-latest}
TARGET_IMAGE="${REPOSITORY_URI}:${IMAGE_TAG}"
CONTAINER_NAME="hpms-frontend"

ENVIRONMENT=${ENVIRONMENT:-prod}
PROJECT_NAME=${PROJECT_NAME:-hpms}
SSM_PARAM_KEY="/${PROJECT_NAME}/${ENVIRONMENT}/frontend/backend_api_url"

# 1. Authenticate against Amazon ECR using the EC2 IAM Instance Profile (IMDSv2)
echo "[ApplicationStart] Logging in to Amazon ECR via EC2 Instance Profile..."
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REPOSITORY_URI"

# 2. Pre-pull the new image BEFORE stopping the running container
# If pull fails, `set -e` aborts here and the old container continues serving traffic uninterrupted.
echo "[ApplicationStart] Pre-pulling image: $TARGET_IMAGE ..."
docker pull "$TARGET_IMAGE"

# 3. Dynamic Backend URL resolution from AWS SSM Parameter Store
echo "[ApplicationStart] Fetching Backend URL from SSM Parameter Store: $SSM_PARAM_KEY ..."
DYNAMIC_BACKEND_URL=$(aws ssm get-parameter \
  --name "$SSM_PARAM_KEY" \
  --query "Parameter.Value" \
  --output text \
  --region "$AWS_REGION" 2>/dev/null || echo "")

BACKEND_API_URL=${DYNAMIC_BACKEND_URL:-http://hpms-backend:8080}
echo "[ApplicationStart] Target BACKEND_API_URL is $BACKEND_API_URL"

# 4. Fast back-to-back container swap (< 1s downtime for Nginx)
echo "[ApplicationStart] Image ready on disk. Swapping $CONTAINER_NAME container..."
if docker ps -q --filter "name=^/${CONTAINER_NAME}$" | grep -q .; then
    docker stop "$CONTAINER_NAME"
fi
if docker ps -aq --filter "name=^/${CONTAINER_NAME}$" | grep -q .; then
    docker rm "$CONTAINER_NAME"
fi

# Run container with host networking:
# --network host allows Nginx to bind directly to host port 80, resolve Tailscale MagicDNS
# (hpms-backend), and send traffic across tailscale0 with zero iptables or NAT configuration needed on the VM.
docker run -d \
  --name "$CONTAINER_NAME" \
  --restart unless-stopped \
  --network host \
  -e PORT=80 \
  -e BACKEND_API_URL="$BACKEND_API_URL" \
  "$TARGET_IMAGE"

# 5. Clean up unused old tagged images AFTER new container is running (prevents 8GB EC2 disk exhaustion)
docker image prune -af || true

echo "[ApplicationStart] Frontend container swapped and running on port 80 ($TARGET_IMAGE)."
