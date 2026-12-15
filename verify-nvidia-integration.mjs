#!/usr/bin/env node

/**
 * Comprehensive verification script for NVIDIA Nemotron integration
 * Checks all components are properly configured
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

console.log('╔════════════════════════════════════════════════════════════╗');
console.log('║  NVIDIA Nemotron Integration - Verification Script         ║');
console.log('╚════════════════════════════════════════════════════════════╝\n');

let totalChecks = 0;
let passedChecks = 0;

function check(name, condition, details = '') {
  totalChecks++;
  const symbol = condition ? '✓' : '✗';
  const color = condition ? '\x1b[32m' : '\x1b[31m';
  const reset = '\x1b[0m';
  
  console.log(`${color}${symbol} ${reset}${name}`);
  if (details && !condition) {
    console.log(`  └─ ${details}`);
  }
  
  if (condition) passedChecks++;
}

console.log('=== FILE STRUCTURE ===\n');

// Check source files exist
check('server.ts exists', fs.existsSync(path.join(__dirname, 'server.ts')));
check('src/types/models.ts exists', fs.existsSync(path.join(__dirname, 'src/types/models.ts')));
check('.env exists', fs.existsSync(path.join(__dirname, '.env')));
check('.gitignore exists', fs.existsSync(path.join(__dirname, '.gitignore')));

console.log('\n=== BUILD ARTIFACTS ===\n');

// Check build output
check('server.js built', fs.existsSync(path.join(__dirname, 'server.js')));
check('dist directory exists', fs.existsSync(path.join(__dirname, 'dist')));
check('node_modules exists', fs.existsSync(path.join(__dirname, 'node_modules')));

console.log('\n=== SOURCE CODE CONTENT ===\n');

// Check server.ts content
const serverTs = fs.readFileSync(path.join(__dirname, 'server.ts'), 'utf8');

check('KNOWN_MODEL_LABELS includes nvidia/nemotron', 
  serverTs.includes('nvidia/nemotron-3-ultra-550b-a55b:free'),
  'Model not found in registry'
);

check('NVIDIA provider in mapPrefixToProvider', 
  serverTs.includes("if (prefix === 'nvidia') return 'NVIDIA'"),
  'Provider mapping missing'
);

check('callOpenRouterChat function exists', 
  serverTs.includes('const callOpenRouterChat = async'),
  'Chat handler not implemented'
);

check('OpenRouter source dispatch exists',
  serverTs.includes("resolvedModelInfo.source === 'openrouter'"),
  'Routing logic missing'
);

check('openrouter tier in USAGE_TIER_CONFIG',
  serverTs.includes("openrouter: { label: 'OpenRouter (Free)'"),
  'Usage tier not configured'
);

check('OpenRouter models registration block',
  serverTs.includes('// OpenRouter models (when OPENROUTER_API_KEY is configured)'),
  'Model registration missing'
);

check('Reasoning parameter handling',
  serverTs.includes('if (effort === \'High\')') && serverTs.includes('reasoning:'),
  'Reasoning support not implemented'
);

check('Fallback chain implemented',
  serverTs.includes('google/gemma-4-31b:free') && serverTs.includes('openrouter/auto'),
  'Fallback models missing'
);

console.log('\n=== TYPE DEFINITIONS ===\n');

const modelsTs = fs.readFileSync(path.join(__dirname, 'src/types/models.ts'), 'utf8');

check('NVIDIA in ProviderName type',
  modelsTs.includes('| "NVIDIA"'),
  'Provider type missing'
);

check('openrouter in UsageTier type',
  modelsTs.includes('"gzd" | "claude" | "groq" | "openrouter"'),
  'Usage tier type missing'
);

check('openrouter in ModelInfo.source',
  modelsTs.includes('"genzdealz" | "anthropic" | "groq" | "huggingface" | "ollama" | "openrouter"'),
  'Source type not updated'
);

check('NVIDIA color defined',
  modelsTs.includes('#76b900') && modelsTs.includes('NVIDIA:'),
  'NVIDIA color not configured'
);

check('NVIDIA inference in inferProviderFromModel',
  modelsTs.includes("nvidia") && modelsTs.includes("nemotron") && modelsTs.includes("return \"NVIDIA\""),
  'Provider inference missing'
);

console.log('\n=== ENVIRONMENT CONFIGURATION ===\n');

const envContent = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');

check('OPENROUTER_API_KEY in .env',
  envContent.includes('OPENROUTER_API_KEY'),
  'API key placeholder missing'
);

const gitignoreContent = fs.readFileSync(path.join(__dirname, '.gitignore'), 'utf8');

check('.env* in .gitignore',
  gitignoreContent.includes('.env'),
  'API key may be exposed!'
);

console.log('\n=== DOCUMENTATION ===\n');

check('NVIDIA_NEMOTRON_INTEGRATION.md exists',
  fs.existsSync(path.join(__dirname, 'NVIDIA_NEMOTRON_INTEGRATION.md')),
  'Integration docs missing'
);

check('NVIDIA_IMPLEMENTATION_CHECKLIST.md exists',
  fs.existsSync(path.join(__dirname, 'NVIDIA_IMPLEMENTATION_CHECKLIST.md')),
  'Checklist missing'
);

check('NVIDIA_INTEGRATION_SUMMARY.md exists',
  fs.existsSync(path.join(__dirname, 'NVIDIA_INTEGRATION_SUMMARY.md')),
  'Summary missing'
);

check('NVIDIA_QUICKSTART.md exists',
  fs.existsSync(path.join(__dirname, 'NVIDIA_QUICKSTART.md')),
  'Quick start guide missing'
);

console.log('\n=== TEST FILES ===\n');

check('test-openrouter-discovery.mjs exists',
  fs.existsSync(path.join(__dirname, 'test-openrouter-discovery.mjs')),
  'Discovery test missing'
);

check('test-usage-tier.mjs exists',
  fs.existsSync(path.join(__dirname, 'test-usage-tier.mjs')),
  'Usage tier test missing'
);

check('test-openrouter.mjs exists',
  fs.existsSync(path.join(__dirname, 'test-openrouter.mjs')),
  'Integration test missing'
);

console.log('\n╔════════════════════════════════════════════════════════════╗');
console.log(`║  Checks Passed: ${passedChecks}/${totalChecks}${' '.repeat(45 - String(passedChecks).length - String(totalChecks).length)}║`);
console.log('╚════════════════════════════════════════════════════════════╝\n');

if (passedChecks === totalChecks) {
  console.log('✓ All checks passed! Integration is complete.\n');
  console.log('Next steps:');
  console.log('1. Set OPENROUTER_API_KEY in .env');
  console.log('2. Run: npm run build');
  console.log('3. Run: node server.js');
  console.log('4. Visit: http://localhost:9000');
  console.log('5. Select "Nemotron 3 Ultra (Free)" from models\n');
  process.exit(0);
} else {
  console.log(`✗ ${totalChecks - passedChecks} check(s) failed. See details above.\n`);
  process.exit(1);
}
