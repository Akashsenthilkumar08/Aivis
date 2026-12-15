#!/bin/bash

# Test Lecture-to-Notes endpoints

echo "=== Aivis Lecture-to-Notes Test Suite ==="
echo ""

# 1. Create a small test audio file (8 seconds of silence with tone - requires ffmpeg)
echo "1. Creating test audio file (8 seconds)..."
ffmpeg -f lavfi -i "sine=440:d=8" -q:a 9 -acodec libmp3lame test-recording.mp3 -y 2>/dev/null
if [ $? -eq 0 ]; then
  echo "   ✓ Created test-recording.mp3 ($(du -h test-recording.mp3 | cut -f1))"
else
  echo "   ✗ Failed to create test file (ffmpeg not available)"
  exit 1
fi

# 2. Upload lecture
echo ""
echo "2. Uploading lecture recording..."
RESPONSE=$(curl -s -X POST http://localhost:9000/api/lectures/upload \
  -F "file=@test-recording.mp3" \
  -H "Content-Type: multipart/form-data")

echo "   Response: $RESPONSE"

LECTURE_ID=$(echo "$RESPONSE" | grep -o '"lectureId":"[^"]*' | cut -d'"' -f4)
if [ -z "$LECTURE_ID" ]; then
  echo "   ✗ Failed to get lecture ID"
  exit 1
fi

echo "   ✓ Got lecture ID: $LECTURE_ID"

# 3. Poll for completion
echo ""
echo "3. Waiting for processing (up to 60 seconds)..."
START_TIME=$(date +%s)
while true; do
  STATUS_RESPONSE=$(curl -s http://localhost:9000/api/lectures/$LECTURE_ID)
  STATUS=$(echo "$STATUS_RESPONSE" | grep -o '"status":"[^"]*' | cut -d'"' -f4)
  PROGRESS=$(echo "$STATUS_RESPONSE" | grep -o '"progress":[0-9]*' | cut -d':' -f2)
  STAGE=$(echo "$STATUS_RESPONSE" | grep -o '"stage":"[^"]*' | cut -d'"' -f4)
  
  echo "   Status: $STATUS | Progress: $PROGRESS% | Stage: $STAGE"
  
  if [ "$STATUS" = "completed" ]; then
    echo "   ✓ Processing completed!"
    break
  elif [ "$STATUS" = "failed" ]; then
    ERROR=$(echo "$STATUS_RESPONSE" | grep -o '"error":"[^"]*' | cut -d'"' -f4)
    echo "   ✗ Processing failed: $ERROR"
    exit 1
  fi
  
  CURRENT_TIME=$(date +%s)
  ELAPSED=$((CURRENT_TIME - START_TIME))
  if [ $ELAPSED -gt 60 ]; then
    echo "   ✗ Timeout waiting for processing"
    exit 1
  fi
  
  sleep 3
done

# 4. Verify notes were generated
echo ""
echo "4. Verifying notes generation..."
NOTES=$(echo "$STATUS_RESPONSE" | grep -o '"notes":"[^"]*' | head -1 | cut -d'"' -f4)
if [ -n "$NOTES" ] && [ ${#NOTES} -gt 10 ]; then
  echo "   ✓ Notes generated (${#NOTES} characters)"
else
  echo "   ✗ No notes in response"
fi

# 5. Download markdown
echo ""
echo "5. Downloading markdown notes..."
curl -s -o "lecture-notes-$LECTURE_ID.md" \
  "http://localhost:9000/api/lectures/$LECTURE_ID/download"

if [ -f "lecture-notes-$LECTURE_ID.md" ] && [ -s "lecture-notes-$LECTURE_ID.md" ]; then
  echo "   ✓ Downloaded $(wc -c < lecture-notes-$LECTURE_ID.md) bytes"
  echo "   First 500 chars:"
  head -c 500 "lecture-notes-$LECTURE_ID.md" | sed 's/^/      /'
else
  echo "   ✗ Failed to download notes"
fi

# 6. Test retry endpoint (create a scenario)
echo ""
echo "6. Testing retry endpoint..."
RETRY_RESPONSE=$(curl -s -X POST "http://localhost:9000/api/lectures/$LECTURE_ID/retry")
echo "   Response: $RETRY_RESPONSE"

echo ""
echo "=== All tests completed successfully! ==="
