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

# 1. Authenticate against Amazon ECR using the EC2 IAM Instance Profile (IMDSv2)
echo "[ApplicationStart] Logging in to Amazon ECR via EC2 Instance Profile..."
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REPOSITORY_URI"

# 2. Pre-pull the new image BEFORE stopping the running container
# If pull fails, `set -e` aborts here and the old container continues serving traffic uninterrupted.
echo "[ApplicationStart] Pre-pulling image: $TARGET_IMAGE ..."
docker pull "$TARGET_IMAGE"

# 3. Fast back-to-back container swap (< 1s downtime for Nginx)
echo "[ApplicationStart] Image ready on disk. Swapping $CONTAINER_NAME container..."
if docker ps -q --filter "name=^/${CONTAINER_NAME}$" | grep -q .; then
    docker stop "$CONTAINER_NAME"
fi
if docker ps -aq --filter "name=^/${CONTAINER_NAME}$" | grep -q .; then
    docker rm "$CONTAINER_NAME"
fi

# BACKEND_API_URL points to the internal private IP of the Backend EC2 instance (10.0.1.186:8080)
docker run -d \
  --name "$CONTAINER_NAME" \
  --restart unless-stopped \
  -p 80:80 \
  -e BACKEND_API_URL="http://10.0.1.186:8080" \
  "$TARGET_IMAGE"

# 4. Clean up old dangling images AFTER new container is running (preserves layer cache during pull)
docker image prune -f || true

echo "[ApplicationStart] Frontend container swapped and running on port 80 ($TARGET_IMAGE)."
