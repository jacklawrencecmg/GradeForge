# Phase 19: GradeForge Production Deployment Guide

## Quick Start

### Local Development with Docker Compose

```bash
# Start all services locally
docker-compose up -d

# Check services
docker-compose ps

# View logs
docker-compose logs -f api
docker-compose logs -f web

# Stop all services
docker-compose down

# Rebuild images
docker-compose build --no-cache
```

**Access Points:**
- Web: http://localhost:3000
- API: http://localhost:5000
- Prometheus: http://localhost:9090
- Grafana: http://localhost:3001 (admin/admin)
- AlertManager: http://localhost:9093

---

## Production Deployment (GKE)

### Prerequisites

1. **GCP Project Setup**
   ```bash
   gcloud config set project gradeforge-prod
   gcloud auth login
   gcloud auth application-default login
   ```

2. **Create GKE Cluster**
   ```bash
   gcloud container clusters create gradeforge-prod \
     --region us-central1 \
     --num-nodes 3 \
     --machine-type n1-standard-2 \
     --enable-autoscaling \
     --min-nodes 3 \
     --max-nodes 10 \
     --enable-stackdriver-kubernetes \
     --addons HorizontalPodAutoscaling,HttpLoadBalancing,GcePersistentDiskCsiDriver \
     --workload-pool=gradeforge-prod.svc.id.goog
   ```

3. **Get Credentials**
   ```bash
   gcloud container clusters get-credentials gradeforge-prod \
     --region us-central1 \
     --project gradeforge-prod
   ```

4. **Create Artifact Registry**
   ```bash
   gcloud artifacts repositories create gradeforge \
     --repository-format=docker \
     --location=us-central1
   ```

### Manual Deployment

#### Step 1: Create Namespaces & RBAC

```bash
kubectl apply -f k8s/namespace.yaml
```

#### Step 2: Deploy Applications

```bash
# Deploy to staging first
kubectl apply -f k8s/deployments.yaml -n staging
kubectl apply -f k8s/services-ingress.yaml -n staging

# Wait for staging to be healthy
kubectl wait --for=condition=ready pod -l app=gradeforge -n staging --timeout=5m

# Deploy to production
kubectl apply -f k8s/deployments.yaml -n production
kubectl apply -f k8s/services-ingress.yaml -n production

# Wait for production to be healthy
kubectl wait --for=condition=ready pod -l app=gradeforge -n production --timeout=5m
```

#### Step 3: Deploy Monitoring

```bash
kubectl create namespace monitoring
kubectl apply -f monitoring/prometheus.yml -n monitoring
kubectl apply -f monitoring/grafana/ -n monitoring
```

### Health Checks & Verification

```bash
# Check web health
kubectl exec -it deployment/gradeforge-web -n production -- \
  curl http://localhost:3000/health

# Check API health
kubectl exec -it deployment/gradeforge-api -n production -- \
  curl http://localhost:5000/health

# View pod status
kubectl get pods -n production

# Check HPA status
kubectl get hpa -n production
```

---

## Success Metrics

**After Phase 19 Deployment:**

✅ **Availability:** 99.9% uptime
✅ **Latency:** P50 < 100ms, P95 < 500ms, P99 < 1s
✅ **Error Rate:** < 0.1%
✅ **Deployment Frequency:** 1-2x per day
✅ **MTTR:** < 15 minutes

---

For detailed deployment instructions, see the architecture document.
