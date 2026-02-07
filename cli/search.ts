#!/usr/bin/env ts-node
/**
 * CLI for ModelFoundry semantic search
 *
 * Usage: npx ts-node cli/search.ts "what is machine learning" --topK=5
 */

import axios from 'axios';
import { program } from 'commander';
import chalk from 'chalk';

const API_URL = process.env.API_URL || 'http://localhost:3000';

interface SearchResult {
  id: string;
  title: string;
  body: string;
  metadata: Record<string, any>;
  score: number;
  snippet: string;
}

interface SearchResponse {
  query: string;
  results: SearchResult[];
  total: number;
}

async function search(
  query: string,
  options: { topK: number; category?: string; hybrid: number }
): Promise<void> {
  console.log(chalk.blue('\n🔍 Searching for:'), chalk.white(query));
  console.log(chalk.gray('─'.repeat(60)));

  try {
    const response = await axios.post<SearchResponse>(`${API_URL}/search`, {
      query,
      topK: options.topK,
      hybridWeight: options.hybrid,
      filters: options.category ? { category: options.category } : undefined,
    });

    const { results, total } = response.data;

    if (total === 0) {
      console.log(chalk.yellow('\nNo results found.'));
      return;
    }

    console.log(chalk.green(`\n✓ Found ${total} results:\n`));

    results.forEach((result, index) => {
      const rank = index + 1;
      const scorePercent = (result.score * 100).toFixed(1);
      const scoreColor = result.score > 0.7 ? chalk.green : result.score > 0.5 ? chalk.yellow : chalk.red;

      console.log(
        chalk.bold(`${rank}. ${result.title}`),
        scoreColor(`[${scorePercent}%]`)
      );

      // Show category if available
      if (result.metadata?.category) {
        console.log(chalk.gray(`   Category: ${result.metadata.category}`));
      }

      // Show snippet
      console.log(chalk.white(`   ${result.snippet}`));

      // Show tags if available
      if (result.metadata?.tags && result.metadata.tags.length > 0) {
        const tags = result.metadata.tags.map((t: string) => chalk.cyan(`#${t}`)).join(' ');
        console.log(`   ${tags}`);
      }

      console.log();
    });

  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.code === 'ECONNREFUSED') {
        console.error(chalk.red('\n✗ Error: Cannot connect to API'));
        console.error(chalk.gray('  Make sure services are running with: make up'));
      } else if (error.response) {
        console.error(chalk.red(`\n✗ Error: ${error.response.data.error || error.message}`));
      } else {
        console.error(chalk.red(`\n✗ Error: ${error.message}`));
      }
    } else {
      console.error(chalk.red('\n✗ Unexpected error:'), error);
    }
    process.exit(1);
  }
}

async function healthCheck(): Promise<void> {
  console.log(chalk.blue('\n🏥 Health Check'));
  console.log(chalk.gray('─'.repeat(40)));

  try {
    const response = await axios.get(`${API_URL}/health`);
    const { status, services } = response.data;

    console.log(chalk.white('API Status:'), status === 'healthy' ? chalk.green('✓ healthy') : chalk.yellow('⚠ degraded'));
    console.log(chalk.white('Database:  '), services.database === 'up' ? chalk.green('✓ up') : chalk.red('✗ down'));
    console.log(chalk.white('Embedder:  '), services.embedder === 'up' ? chalk.green('✓ up') : chalk.red('✗ down'));
    console.log();

  } catch (error) {
    console.error(chalk.red('✗ Cannot connect to API'));
    process.exit(1);
  }
}

async function ingest(): Promise<void> {
  console.log(chalk.blue('\n📥 Triggering corpus ingestion...'));

  try {
    const response = await axios.post(`${API_URL}/ingest`, {
      clearExisting: true,
    });

    const { documents_inserted, embeddings_generated } = response.data;
    console.log(chalk.green(`\n✓ Ingestion complete!`));
    console.log(chalk.white(`  Documents: ${documents_inserted}`));
    console.log(chalk.white(`  Embeddings: ${embeddings_generated}`));
    console.log();

  } catch (error) {
    if (axios.isAxiosError(error)) {
      console.error(chalk.red(`\n✗ Error: ${error.response?.data?.error || error.message}`));
    } else {
      console.error(chalk.red('\n✗ Unexpected error:'), error);
    }
    process.exit(1);
  }
}

// CLI setup
program
  .name('modelfoundry')
  .description('CLI for ModelFoundry semantic search')
  .version('1.0.0');

program
  .command('search <query>')
  .description('Search the document corpus')
  .option('-k, --topK <number>', 'Number of results to return', '5')
  .option('-c, --category <string>', 'Filter by category')
  .option('--hybrid <number>', 'Hybrid search weight (0-1)', '0')
  .action((query, options) => {
    search(query, {
      topK: parseInt(options.topK),
      category: options.category,
      hybrid: parseFloat(options.hybrid),
    });
  });

program
  .command('health')
  .description('Check API health status')
  .action(healthCheck);

program
  .command('ingest')
  .description('Trigger corpus ingestion')
  .action(ingest);

// Default command: search
program
  .argument('[query]', 'Search query')
  .option('-k, --topK <number>', 'Number of results to return', '5')
  .option('-c, --category <string>', 'Filter by category')
  .option('--hybrid <number>', 'Hybrid search weight (0-1)', '0')
  .action((query, options) => {
    if (query) {
      search(query, {
        topK: parseInt(options.topK),
        category: options.category,
        hybrid: parseFloat(options.hybrid),
      });
    } else {
      program.help();
    }
  });

program.parse();
