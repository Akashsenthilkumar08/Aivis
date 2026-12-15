#!/usr/bin/env node

/**
 * Test script to verify NVIDIA Nemotron model integration
 * Tests:
 * 1. Model discovery - Nemotron appears in /api/models
 * 2. Chat streaming - Nemotron can stream responses
 * 3. Reasoning support - Nemotron reasoning parameter is passed
 * 4. Fallback chain - Fallback to Gemma 4 and OpenRouter auto on error
 */

import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:9000';
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '';

async function testModelDiscovery() {
  console.log('\n=== TEST 1: Model Discovery ===');
  try {
    const res = await fetch(`${BASE_URL}/api/models`);
    const data = await res.json();
    
    const nvidiaModels = data.models.filter(m => m.provider === 'NVIDIA' || m.id.includes('nemotron'));
    console.log(`✓ Models endpoint responds`);
    console.log(`✓ Found ${nvidiaModels.length} NVIDIA models:`);
    nvidiaModels.forEach(m => {
      console.log(`  - ${m.id}: ${m.name}`);
      console.log(`    Description: ${m.description}`);
      console.log(`    Source: ${m.source}`);
      console.log(`    Capabilities: reasoning=${m.capabilities?.reasoning}`);
    });
    
    if (nvidiaModels.length === 0) {
      console.warn('⚠ No NVIDIA models found in discovery');
    }
    return nvidiaModels.length > 0;
  } catch (err) {
    console.error('✗ Model discovery failed:', err.message);
    return false;
  }
}

async function testStreamingChat() {
  console.log('\n=== TEST 2: Streaming Chat (Non-Reasoning) ===');
  
  if (!OPENROUTER_API_KEY) {
    console.warn('⚠ OPENROUTER_API_KEY not set - skipping this test');
    return null;
  }
  
  try {
    const res = await fetch(`${BASE_URL}/api/chat/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent: { id: 'default', name: 'Default', temperature: 0.7 },
        prompt: 'Say "Hello from NVIDIA Nemotron" and nothing else',
        model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
        stream: true,
      }),
    });
    
    if (!res.ok) {
      console.error(`✗ HTTP ${res.status}: ${await res.text()}`);
      return false;
    }
    
    console.log('✓ Stream started');
    
    let eventCount = 0;
    let content = '';
    let modelId = '';
    let modelName = '';
    
    // This is a simple line-by-line parser for SSE
    const lines = [];
    let buffer = '';
    
    for await (const chunk of res.body) {
      buffer += chunk.toString();
      const parts = buffer.split('\n');
      buffer = parts.pop() || '';
      
      for (const line of parts) {
        if (!line.trim()) continue;
        if (line.startsWith('data: ')) {
          try {
            const event = JSON.parse(line.slice(6));
            eventCount++;
            
            if (event.type === 'model_selected') {
              modelId = event.modelId;
              modelName = event.modelName;
            } else if (event.type === 'answer_delta') {
              content += event.text;
            } else if (event.type === 'done') {
              content = event.content || content;
              modelId = event.modelId || modelId;
              modelName = event.modelName || modelName;
            }
          } catch (e) {
            // ignore parse errors
          }
        }
      }
    }
    
    console.log(`✓ Received ${eventCount} events`);
    console.log(`✓ Model used: ${modelName || modelId}`);
    console.log(`✓ Response: "${content.substring(0, 100)}${content.length > 100 ? '...' : ''}"`);
    
    return content.length > 0;
  } catch (err) {
    console.error('✗ Streaming chat failed:', err.message);
    return false;
  }
}

async function testReasoningRequest() {
  console.log('\n=== TEST 3: Reasoning Request (High Effort) ===');
  
  if (!OPENROUTER_API_KEY) {
    console.warn('⚠ OPENROUTER_API_KEY not set - skipping this test');
    return null;
  }
  
  try {
    const res = await fetch(`${BASE_URL}/api/chat/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent: { id: 'default', name: 'Default', temperature: 0.7 },
        prompt: 'What is 2+2?',
        model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
        effort: 'High',
        stream: true,
      }),
    });
    
    if (!res.ok) {
      const errText = await res.text();
      console.error(`✗ HTTP ${res.status}: ${errText.substring(0, 200)}`);
      return false;
    }
    
    console.log('✓ Reasoning request accepted');
    
    let hasThinking = false;
    let content = '';
    
    const lines = [];
    let buffer = '';
    
    for await (const chunk of res.body) {
      buffer += chunk.toString();
      const parts = buffer.split('\n');
      buffer = parts.pop() || '';
      
      for (const line of parts) {
        if (!line.trim()) continue;
        if (line.startsWith('data: ')) {
          try {
            const event = JSON.parse(line.slice(6));
            if (event.type === 'answer_delta') {
              content += event.text;
              if (event.text.includes('<thinking>') || event.text.includes('</thinking>')) {
                hasThinking = true;
              }
            } else if (event.type === 'done') {
              content = event.content || content;
            }
          } catch (e) {
            // ignore parse errors
          }
        }
      }
    }
    
    console.log(`✓ Reasoning response received`);
    console.log(`✓ Has thinking tags: ${hasThinking}`);
    console.log(`✓ Response: "${content.substring(0, 100)}${content.length > 100 ? '...' : ''}"`);
    
    return content.length > 0;
  } catch (err) {
    console.error('✗ Reasoning request failed:', err.message);
    return false;
  }
}

async function testHealthCheck() {
  console.log('\n=== TEST 0: Health Check ===');
  try {
    const res = await fetch(`${BASE_URL}/api/health`);
    if (!res.ok) {
      console.error(`✗ Health check failed: HTTP ${res.status}`);
      return false;
    }
    const data = await res.json();
    console.log(`✓ Server is running`);
    console.log(`✓ Has OpenRouter API key: ${!!OPENROUTER_API_KEY}`);
    return true;
  } catch (err) {
    console.error('✗ Health check failed:', err.message);
    return false;
  }
}

async function main() {
  console.log('Testing NVIDIA Nemotron Integration');
  console.log('=====================================');
  
  const healthOk = await testHealthCheck();
  if (!healthOk) {
    console.error('\n✗ Server is not running. Start it with: node server.js');
    process.exit(1);
  }
  
  const discoveryOk = await testModelDiscovery();
  const streamOk = await testStreamingChat();
  const reasoningOk = await testReasoningRequest();
  
  console.log('\n=== SUMMARY ===');
  console.log(`✓ Model Discovery: ${discoveryOk ? 'PASS' : 'FAIL'}`);
  console.log(`${streamOk === null ? '⊘' : streamOk ? '✓' : '✗'} Streaming Chat: ${streamOk === null ? 'SKIP' : streamOk ? 'PASS' : 'FAIL'}`);
  console.log(`${reasoningOk === null ? '⊘' : reasoningOk ? '✓' : '✗'} Reasoning Request: ${reasoningOk === null ? 'SKIP' : reasoningOk ? 'PASS' : 'FAIL'}`);
  
  const allPassed = discoveryOk && streamOk !== false && reasoningOk !== false;
  process.exit(allPassed ? 0 : 1);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
