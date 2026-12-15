#!/usr/bin/env node

/**
 * Test that OpenRouter usage tier is properly tracked
 */

import { spawn } from 'child_process';
import fetch from 'node-fetch';

const env = { ...process.env, OPENROUTER_API_KEY: 'sk-or-test-key-123' };

console.log('Starting server with OpenRouter API key...\n');
const serverProcess = spawn('node', ['server.js'], { 
  cwd: process.cwd(),
  env,
  stdio: 'pipe'
});

await new Promise(r => setTimeout(r, 4000));

try {
  console.log('=== TEST: Usage Tier Configuration ===\n');
  
  // Test 1: Check /api/usage endpoint
  console.log('1. Checking /api/usage endpoint...');
  const usageRes = await fetch('http://localhost:9000/api/usage', { 
    headers: { 'x-aivis-user': 'test-user-1' },
    timeout: 5000 
  });
  
  if (!usageRes.ok) {
    console.error(`✗ HTTP ${usageRes.status}`);
    process.exit(1);
  }
  
  const usageData = await usageRes.json();
  console.log('✓ Usage endpoint responds\n');
  
  // Check that openrouter tier exists
  console.log('2. Verifying openrouter tier is present...');
  if (!usageData.tiers || !usageData.tiers.openrouter) {
    console.error('✗ openrouter tier not found in usage data');
    console.error('Available tiers:', Object.keys(usageData.tiers || {}));
    process.exit(1);
  }
  
  const openrouterTier = usageData.tiers.openrouter;
  console.log('✓ openrouter tier found\n');
  
  // Verify tier structure
  console.log('3. Verifying tier structure...');
  console.log(`   Label: ${openrouterTier.label}`);
  console.log(`   5-hour limit: ${openrouterTier.limit5h}`);
  console.log(`   Daily limit: ${openrouterTier.limitDaily}`);
  console.log(`   Used (5h): ${openrouterTier.used5h}/${openrouterTier.limit5h}`);
  console.log(`   Used (daily): ${openrouterTier.usedDaily}/${openrouterTier.limitDaily}`);
  console.log(`   Remaining (5h): ${openrouterTier.remaining5h}`);
  console.log(`   Remaining (daily): ${openrouterTier.remainingDaily}`);
  
  // Validate expectations
  const checks = [
    { name: 'Label', value: openrouterTier.label, expected: 'OpenRouter (Free)' },
    { name: '5h Limit', value: openrouterTier.limit5h, expected: 30 },
    { name: 'Daily Limit', value: openrouterTier.limitDaily, expected: 100 },
    { name: 'Initial Used (5h)', value: openrouterTier.used5h, expected: 0 },
    { name: 'Initial Used (daily)', value: openrouterTier.usedDaily, expected: 0 },
  ];
  
  console.log('\n4. Validating configuration...');
  let allValid = true;
  for (const check of checks) {
    const valid = check.value === check.expected;
    console.log(`   ${valid ? '✓' : '✗'} ${check.name}: ${check.value} ${valid ? '==' : '!='} ${check.expected}`);
    allValid = allValid && valid;
  }
  
  if (!allValid) {
    console.error('\n✗ Configuration validation failed');
    process.exit(1);
  }
  
  // Check that openrouter models are available
  console.log('\n5. Verifying OpenRouter models are available...');
  const modelsRes = await fetch('http://localhost:9000/api/models', { timeout: 5000 });
  const modelsData = await modelsRes.json();
  
  const openrouterModels = modelsData.models.filter(m => m.source === 'openrouter');
  if (openrouterModels.length === 0) {
    console.error('✗ No OpenRouter models found');
    process.exit(1);
  }
  
  console.log(`✓ Found ${openrouterModels.length} OpenRouter models`);
  for (const m of openrouterModels) {
    console.log(`   - ${m.id} (provider: ${m.provider})`);
  }
  
  console.log('\n=== ALL TESTS PASSED ===\n');
  console.log('✓ OpenRouter tier is properly configured');
  console.log('✓ Usage limits are set correctly');
  console.log('✓ Models are discoverable');
  console.log('\nReady to use OpenRouter models!');
  
  process.exit(0);
} catch (err) {
  console.error('✗ Error:', err.message);
  process.exit(1);
} finally {
  serverProcess.kill();
}
