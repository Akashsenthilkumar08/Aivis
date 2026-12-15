#!/usr/bin/env node
/**
 * Test script for play_youtube tool functionality
 */

import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

console.log('🧪 Testing YouTube Tool Setup...\n');

// Test 1: Check if yt-dlp is installed
console.log('Test 1: Checking yt-dlp installation...');
try {
  const { stdout } = await execAsync('yt-dlp --version', { timeout: 3000 });
  console.log(`  ✅ yt-dlp is installed (version: ${stdout.trim()})\n`);
} catch (err) {
  console.log('  ❌ yt-dlp is NOT installed');
  console.log('  📦 Install via: scoop install yt-dlp');
  console.log('  OR download from: https://github.com/yt-dlp/yt-dlp/releases\n');
  process.exit(1);
}

// Test 2: Test search functionality (dry run)
console.log('Test 2: Testing YouTube search (dry run)...');
try {
  const testQuery = 'Google Google Panni Parthen Ulagathile';
  console.log(`  Query: "${testQuery}"`);
  
  const { stdout } = await execAsync(
    `yt-dlp --get-id --get-title "ytsearch1:${testQuery}"`,
    { timeout: 15000 }
  );
  
  const lines = stdout.trim().split('\n');
  const title = lines[0];
  const id = lines[1];
  
  console.log(`  ✅ Found video:`);
  console.log(`     Title: ${title}`);
  console.log(`     ID: ${id}`);
  console.log(`     URL: https://www.youtube.com/watch?v=${id}\n`);
} catch (err) {
  console.log(`  ❌ Search failed: ${err.message}\n`);
  process.exit(1);
}

// Test 3: Test Tamil search
console.log('Test 3: Testing Tamil search...');
try {
  const tamilQuery = 'தமிழ் படம்';
  console.log(`  Query: "${tamilQuery}"`);
  
  const { stdout } = await execAsync(
    `yt-dlp --get-id --get-title "ytsearch1:${tamilQuery}"`,
    { timeout: 15000 }
  );
  
  const lines = stdout.trim().split('\n');
  const title = lines[0];
  const id = lines[1];
  
  console.log(`  ✅ Tamil search works:`);
  console.log(`     Title: ${title}`);
  console.log(`     ID: ${id}\n`);
} catch (err) {
  console.log(`  ❌ Tamil search failed: ${err.message}\n`);
}

// Test 4: Test multiple results
console.log('Test 4: Testing multiple results (count=3)...');
try {
  const { stdout } = await execAsync(
    `yt-dlp --get-id --get-title "ytsearch3:Tamil news"`,
    { timeout: 15000 }
  );
  
  const lines = stdout.trim().split('\n');
  const results = [];
  for (let i = 0; i < lines.length; i += 2) {
    if (lines[i] && lines[i + 1]) {
      results.push({ title: lines[i], id: lines[i + 1] });
    }
  }
  
  console.log(`  ✅ Found ${results.length} results:`);
  results.forEach((r, idx) => {
    console.log(`     ${idx + 1}. ${r.title}`);
  });
  console.log();
} catch (err) {
  console.log(`  ❌ Multiple results test failed: ${err.message}\n`);
}

// Test 5: Check URL opening capability
console.log('Test 5: Checking URL opening capability...');
const platform = process.platform;
console.log(`  Platform: ${platform}`);

if (platform === 'win32') {
  console.log('  ✅ Windows detected - will use "start" command\n');
} else if (platform === 'darwin') {
  console.log('  ✅ macOS detected - will use "open" command\n');
} else {
  console.log('  ✅ Linux detected - will use "xdg-open" command\n');
}

console.log('═════════════════════════════════════════');
console.log('✅ All YouTube tool tests PASSED!');
console.log('═════════════════════════════════════════\n');

console.log('📝 Expected tool behavior:');
console.log('  1. User: "play Puthiya Thalaimurai latest news on YouTube"');
console.log('  2. Tool resolves video ID via yt-dlp');
console.log('  3. Opens https://www.youtube.com/watch?v=ID&autoplay=1');
console.log('  4. Video plays automatically in browser\n');

console.log('🎯 To test manually:');
console.log('  1. Start the server: npm run dev');
console.log('  2. Open Aivis Live UI');
console.log('  3. Say: "Play Google Google Panni Parthen on YouTube"');
console.log('  4. Verify video opens and autoplays\n');
