#!/bin/bash
set -e
echo "[ApplicationStart] Pulling and running frontend container from Amazon ECR..."

cd /var/www/hpms-frontend

# Load ECR image metadata from build stage
if [ -f scripts/env.sh ]; then
    source scripts/env.sh
fi

AWS_REGION=${AWS_REGION:-ap-southeast-2}

# Authenticate Docker against Amazon ECR using the EC2 IAM Instance Profile
echo "[ApplicationStart] Logging in to Amazon ECR..."
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REPOSITORY_URI"

# Pull the fresh production container directly from Amazon ECR
echo "[ApplicationStart] Pulling image: $REPOSITORY_URI:latest ..."
docker pull "$REPOSITORY_URI:latest"

# Run the container with restart policy and port 80 mapping
# BACKEND_API_URL points to the internal private IP of the Backend EC2 instance (10.0.1.186:8080)
echo "[ApplicationStart] Starting hpms-frontend container..."
docker run -d \
  --name hpms-frontend \
  --restart unless-stopped \
  -p 80:80 \
  -e BACKEND_API_URL="http://10.0.1.186:8080" \
  "$REPOSITORY_URI:latest"

echo "[ApplicationStart] Frontend container launched successfully on port 80."
