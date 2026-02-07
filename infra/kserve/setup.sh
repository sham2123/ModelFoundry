#!/bin/bash
# KServe installation script for kind cluster
set -e

echo "=== Installing KServe on kind cluster ==="

# Check prerequisites
command -v kubectl >/dev/null 2>&1 || { echo "kubectl is required but not installed. Aborting." >&2; exit 1; }
command -v kind >/dev/null 2>&1 || { echo "kind is required but not installed. Aborting." >&2; exit 1; }

# Set kubeconfig to use kind cluster
kubectl config use-context kind-modelfoundry

# Install Istio
echo "Installing Istio..."
kubectl apply -f https://github.com/knative/net-istio/releases/download/knative-v1.12.0/istio.yaml
kubectl wait --for=condition=Ready pods -n istio-system --all --timeout=300s

# Install Knative Serving
echo "Installing Knative Serving..."
kubectl apply -f https://github.com/knative/serving/releases/download/knative-v1.12.0/serving-crds.yaml
kubectl apply -f https://github.com/knative/serving/releases/download/knative-v1.12.0/serving-core.yaml
kubectl wait --for=condition=Ready pods -n knative-serving --all --timeout=300s

# Install Knative Istio controller
echo "Installing Knative Istio controller..."
kubectl apply -f https://github.com/knative/net-istio/releases/download/knative-v1.12.0/net-istio.yaml
kubectl wait --for=condition=Ready pods -n knative-serving --all --timeout=300s

# Configure DNS for kind
echo "Configuring DNS..."
kubectl patch configmap/config-domain \
  --namespace knative-serving \
  --type merge \
  --patch '{"data":{"127.0.0.1.nip.io":""}}'

# Install Cert Manager
echo "Installing Cert Manager..."
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.3/cert-manager.yaml
kubectl wait --for=condition=Ready pods -n cert-manager --all --timeout=300s

# Install KServe
echo "Installing KServe..."
kubectl apply -f https://github.com/kserve/kserve/releases/download/v0.12.0/kserve.yaml
kubectl wait --for=condition=Ready pods -n kserve --all --timeout=300s

# Install KServe runtime
echo "Installing KServe runtime..."
kubectl apply -f https://github.com/kserve/kserve/releases/download/v0.12.0/kserve-runtimes.yaml

# Create namespace for models
kubectl create namespace modelfoundry-models --dry-run=client -o yaml | kubectl apply -f -

echo ""
echo "=== KServe installation complete! ==="
echo ""
echo "To deploy the embedding model, run:"
echo "  kubectl apply -f infra/kserve/inference-service.yaml"
echo ""
echo "To check the InferenceService status:"
echo "  kubectl get inferenceservices -n modelfoundry-models"
