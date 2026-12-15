#!/usr/bin/env node

/**
 * Test OpenRouter model discovery without needing a real API key
 * Just verifies that the models appear when OPENROUTER_API_KEY is set
 */

import { spawn } from 'child_process';
import fetch from 'node-fetch';

// Start server with OPENROUTER_API_KEY set to a dummy value
const env = { ...process.env, OPENROUTER_API_KEY: 'sk-or-test-key-123' };

console.log('Starting server with OPENROUTER_API_KEY set...');
const serverProcess = spawn('node', ['server.js'], { 
  cwd: process.cwd(),
  env,
  stdio: 'pipe'
});

// Wait for server to start
await new Promise(r => setTimeout(r, 4000));

try {
  console.log('\nFetching models from /api/models...');
  const res = await fetch('http://localhost:9000/api/models', { timeout: 5000 });
  
  if (!res.ok) {
    console.error(`✗ HTTP ${res.status}`);
    process.exit(1);
  }
  
  const data = await res.json();
  
  console.log(`\nTotal models found: ${data.models.length}`);
  
  // Look for OpenRouter models
  const openRouterModels = data.models.filter(m => m.source === 'openrouter');
  const nvidiaModels = data.models.filter(m => m.provider === 'NVIDIA' || m.id.includes('nemotron'));
  
  console.log(`\nOpenRouter source models: ${openRouterModels.length}`);
  openRouterModels.forEach(m => {
    console.log(`  ✓ ${m.id}`);
    console.log(`    Name: ${m.name}`);
    console.log(`    Provider: ${m.provider}`);
    console.log(`    Reasoning: ${m.capabilities?.reasoning || false}`);
  });
  
  console.log(`\nNVIDIA provider models: ${nvidiaModels.length}`);
  nvidiaModels.forEach(m => {
    console.log(`  ✓ ${m.id}`);
    console.log(`    Source: ${m.source}`);
  });
  
  if (openRouterModels.length > 0 && nvidiaModels.length > 0) {
    console.log('\n✓ SUCCESS: OpenRouter models are properly registered');
    process.exit(0);
  } else {
    console.log('\n✗ FAIL: OpenRouter models not found');
    process.exit(1);
  }
} catch (err) {
  console.error('✗ Error:', err.message);
  process.exit(1);
} finally {
  serverProcess.kill();
}
