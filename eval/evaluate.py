#!/usr/bin/env python3
"""
Evaluation script for ModelFoundry semantic search.
Computes Recall@K and MRR@K metrics.
"""

import json
import os
import sys
import requests
from typing import List, Dict, Any

API_URL = os.getenv("API_URL", "http://localhost:3000")


def load_test_queries(path: str = "eval/test_queries.json") -> List[Dict[str, str]]:
    """Load test queries from JSON file."""
    with open(path, "r") as f:
        return json.load(f)


def search(query: str, top_k: int = 10) -> List[Dict[str, Any]]:
    """Execute search query against the API."""
    response = requests.post(
        f"{API_URL}/search",
        json={"query": query, "topK": top_k},
        headers={"Content-Type": "application/json"}
    )
    response.raise_for_status()
    return response.json()["results"]


def compute_recall_at_k(results: List[Dict], relevant_doc: str, k: int) -> float:
    """
    Compute Recall@K - whether the relevant doc appears in top K results.
    Returns 1 if found, 0 otherwise.
    """
    top_k_titles = [r["title"] for r in results[:k]]
    return 1.0 if relevant_doc in top_k_titles else 0.0


def compute_reciprocal_rank(results: List[Dict], relevant_doc: str, k: int) -> float:
    """
    Compute reciprocal rank - 1/rank of the relevant doc (up to K).
    Returns 0 if not found in top K.
    """
    for i, result in enumerate(results[:k]):
        if result["title"] == relevant_doc:
            return 1.0 / (i + 1)
    return 0.0


def evaluate(test_queries: List[Dict[str, str]], k_values: List[int] = [1, 5, 10]) -> Dict[str, float]:
    """
    Evaluate search performance on test queries.

    Args:
        test_queries: List of {query, relevant_doc} pairs
        k_values: List of K values for Recall@K and MRR@K

    Returns:
        Dictionary of metrics
    """
    max_k = max(k_values)

    # Initialize accumulators
    recall_sums = {k: 0.0 for k in k_values}
    mrr_sums = {k: 0.0 for k in k_values}

    total = len(test_queries)
    successful = 0

    print(f"Evaluating {total} test queries...")
    print("-" * 50)

    for i, test_case in enumerate(test_queries):
        query = test_case["query"]
        relevant_doc = test_case["relevant_doc"]

        try:
            results = search(query, max_k)
            successful += 1

            for k in k_values:
                recall_sums[k] += compute_recall_at_k(results, relevant_doc, k)
                mrr_sums[k] += compute_reciprocal_rank(results, relevant_doc, k)

            # Show progress
            if (i + 1) % 10 == 0:
                print(f"Processed {i + 1}/{total} queries...")

        except Exception as e:
            print(f"Error on query '{query}': {e}")

    if successful == 0:
        print("No successful queries!")
        return {}

    # Compute final metrics
    metrics = {}
    for k in k_values:
        metrics[f"recall@{k}"] = recall_sums[k] / successful
        metrics[f"mrr@{k}"] = mrr_sums[k] / successful

    metrics["total_queries"] = total
    metrics["successful_queries"] = successful

    return metrics


def main():
    """Run evaluation and save results."""
    # Check if API is accessible
    try:
        response = requests.get(f"{API_URL}/health", timeout=5)
        if response.status_code != 200:
            print(f"Warning: API health check returned {response.status_code}")
    except requests.exceptions.RequestException as e:
        print(f"Error: Cannot connect to API at {API_URL}")
        print(f"Details: {e}")
        print("\nMake sure the services are running with 'make up' and data is ingested with 'make ingest'")
        sys.exit(1)

    # Load test queries
    try:
        test_queries = load_test_queries()
    except FileNotFoundError:
        print("Error: test_queries.json not found")
        sys.exit(1)

    # Run evaluation
    metrics = evaluate(test_queries)

    if not metrics:
        sys.exit(1)

    # Print results
    print("\n" + "=" * 50)
    print("EVALUATION RESULTS")
    print("=" * 50)
    print(f"\nQueries evaluated: {metrics['successful_queries']}/{metrics['total_queries']}")
    print("\nRetrieval Metrics:")
    print("-" * 30)

    for k in [1, 5, 10]:
        recall = metrics.get(f"recall@{k}", 0)
        mrr = metrics.get(f"mrr@{k}", 0)
        print(f"Recall@{k}:  {recall:.4f} ({recall * 100:.1f}%)")
        print(f"MRR@{k}:     {mrr:.4f}")
        print()

    # Save results
    output_path = "docs/eval_results.json"
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    with open(output_path, "w") as f:
        json.dump(metrics, f, indent=2)

    print(f"Results saved to {output_path}")

    return metrics


if __name__ == "__main__":
    main()
