#!/bin/bash
# Test KServe embedding endpoint

set -e

# Get the InferenceService URL
SERVICE_URL=$(kubectl get inferenceservice embedding-service -n modelfoundry-models -o jsonpath='{.status.url}')

if [ -z "$SERVICE_URL" ]; then
    echo "InferenceService not ready. Using NodePort fallback..."
    SERVICE_URL="http://localhost:31080"
fi

echo "Testing embedding service at: $SERVICE_URL"
echo ""

# Test health endpoint
echo "1. Health check:"
curl -s "$SERVICE_URL/health" | python3 -m json.tool
echo ""

# Test simple embed endpoint
echo "2. Simple embed endpoint:"
curl -s -X POST "$SERVICE_URL/embed" \
    -H "Content-Type: application/json" \
    -d '{"texts": ["Hello world", "Machine learning is great"]}' | python3 -c "
import sys, json
data = json.load(sys.stdin)
print(f'Model: {data[\"model\"]}')
print(f'Dimension: {data[\"dimension\"]}')
print(f'Number of embeddings: {len(data[\"embeddings\"])}')
print(f'First embedding (truncated): {data[\"embeddings\"][0][:5]}...')
"
echo ""

# Test V2 inference endpoint
echo "3. V2 inference endpoint:"
curl -s -X POST "$SERVICE_URL/v2/models/embedding-model/infer" \
    -H "Content-Type: application/json" \
    -d '{
        "inputs": [
            {"name": "text", "data": ["Test query for semantic search"]}
        ]
    }' | python3 -c "
import sys, json
data = json.load(sys.stdin)
print(f'Model: {data[\"model_name\"]}')
print(f'Output shape: {data[\"outputs\"][0][\"shape\"]}')
print(f'Embedding (truncated): {data[\"outputs\"][0][\"data\"][0][:5]}...')
"
echo ""

echo "All tests passed!"
