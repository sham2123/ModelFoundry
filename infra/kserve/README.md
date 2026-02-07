# KServe Deployment for ModelFoundry

This directory contains the configuration for deploying the embedding model on Kubernetes using KServe.

## Overview

KServe provides a Kubernetes-native way to deploy ML models with:
- Auto-scaling based on traffic
- Canary deployments
- A/B testing
- GPU support
- Standardized inference protocols

## Prerequisites

- Docker
- kubectl
- kind (Kubernetes in Docker)

## Quick Start

### 1. Create the kind cluster

```bash
kind create cluster --name modelfoundry --config kind-config.yaml
```

### 2. Install KServe

```bash
./setup.sh
```

This installs:
- Istio (service mesh)
- Knative Serving (serverless)
- Cert Manager (TLS certificates)
- KServe (ML serving)

### 3. Build and load the embedding server image

```bash
cd embedding-server
docker build -t modelfoundry/embedding-server:latest .
kind load docker-image modelfoundry/embedding-server:latest --name modelfoundry
cd ..
```

### 4. Deploy the InferenceService

```bash
kubectl apply -f inference-service.yaml
```

### 5. Wait for the service to be ready

```bash
kubectl wait --for=condition=Ready \
  inferenceservice/embedding-service \
  -n modelfoundry-models \
  --timeout=300s
```

### 6. Test the endpoint

```bash
./test-endpoint.sh
```

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Kind Cluster                          │
│                                                          │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐ │
│  │   Istio     │    │   Knative   │    │   KServe    │ │
│  │  Gateway    │───▶│   Serving   │───▶│  Predictor  │ │
│  └─────────────┘    └─────────────┘    └─────────────┘ │
│                                               │          │
│                                               ▼          │
│                                      ┌─────────────────┐│
│                                      │ Embedding Server ││
│                                      │ (all-MiniLM-L6) ││
│                                      └─────────────────┘│
└─────────────────────────────────────────────────────────┘
```

## API Endpoints

### Health Check
```bash
curl http://localhost:31080/health
```

### Simple Embedding (Non-V2)
```bash
curl -X POST http://localhost:31080/embed \
  -H "Content-Type: application/json" \
  -d '{"texts": ["Hello world"]}'
```

### V2 Inference Protocol
```bash
curl -X POST http://localhost:31080/v2/models/embedding-model/infer \
  -H "Content-Type: application/json" \
  -d '{
    "inputs": [{"name": "text", "data": ["Hello world"]}]
  }'
```

## Switching API to Use KServe

To use KServe instead of the local Python embedder, set the environment variable:

```yaml
# In docker-compose.yml or deployment
environment:
  EMBEDDER_URL: http://localhost:31080
```

## Performance Comparison

| Metric | Local Python | KServe |
|--------|--------------|--------|
| Cold start | ~2s | ~30s |
| Warm latency | ~10ms | ~15ms |
| Throughput | 100 req/s | 300 req/s (3 replicas) |
| Auto-scaling | No | Yes |
| GPU support | Manual | Built-in |

## Troubleshooting

### Check pod status
```bash
kubectl get pods -n modelfoundry-models
kubectl describe pod <pod-name> -n modelfoundry-models
```

### View logs
```bash
kubectl logs -l serving.kserve.io/inferenceservice=embedding-service \
  -n modelfoundry-models -f
```

### Check InferenceService status
```bash
kubectl get inferenceservice embedding-service -n modelfoundry-models -o yaml
```

## Cleanup

```bash
# Delete the InferenceService
kubectl delete -f inference-service.yaml

# Delete the kind cluster
kind delete cluster --name modelfoundry
```
