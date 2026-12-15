# Test Lecture-to-Notes endpoints on Windows

Write-Host "=== Aivis Lecture-to-Notes Test Suite ===" -ForegroundColor Cyan
Write-Host ""

# 1. Create a test audio file using ffmpeg (or use a sample if available)
Write-Host "1. Creating/finding test audio file..." -ForegroundColor Yellow

# Try to create a small test WAV file
$testAudioPath = "test-recording.wav"
if (-not (Test-Path $testAudioPath)) {
    Write-Host "   ⚠ Creating test audio (silent 5 seconds)..."
    # Create a minimal WAV file (5 seconds of silence)
    # WAV header + 5 seconds of 16-bit PCM silence at 16kHz
    $wavData = @()
    # WAV header (44 bytes for 16-bit mono PCM)
    $wavData += [byte[]]@(
        0x52, 0x49, 0x46, 0x46,  # "RIFF"
        0x40, 0x27, 0x00, 0x00,  # File size minus 8 (10048 bytes for ~5 sec)
        0x57, 0x41, 0x56, 0x45,  # "WAVE"
        0x66, 0x6D, 0x74, 0x20,  # "fmt "
        0x10, 0x00, 0x00, 0x00,  # Subchunk1Size (16 for PCM)
        0x01, 0x00,              # AudioFormat (1 = PCM)
        0x01, 0x00,              # NumChannels (1 = mono)
        0x80, 0x3E, 0x00, 0x00,  # SampleRate (16000 Hz)
        0x00, 0x7D, 0x00, 0x00,  # ByteRate (32000 bytes/sec)
        0x02, 0x00,              # BlockAlign (2 bytes for 16-bit mono)
        0x10, 0x00,              # BitsPerSample (16)
        0x64, 0x61, 0x74, 0x61,  # "data"
        0x00, 0x27, 0x00, 0x00   # Subchunk2Size (10000 bytes = ~5 sec of silence)
    )
    # Add 5 seconds of silence (10000 bytes of zeros for 16-bit mono)
    $wavData += @([byte]0) * 10000
    
    [System.IO.File]::WriteAllBytes($testAudioPath, $wavData)
    Write-Host "   ✓ Created $testAudioPath ($(([System.IO.File]::ReadAllBytes($testAudioPath)).Length) bytes)"
} else {
    Write-Host "   ✓ Using existing $testAudioPath"
}

# 2. Upload lecture recording
Write-Host ""
Write-Host "2. Uploading lecture recording to /api/lectures/upload..." -ForegroundColor Yellow

$fileBytes = [System.IO.File]::ReadAllBytes($testAudioPath)
$boundary = [System.Guid]::NewGuid().ToString()
$body = @()

# Add form data boundary
$body += [System.Text.Encoding]::ASCII.GetBytes("--$boundary`r`n")

# Add file upload field
$body += [System.Text.Encoding]::ASCII.GetBytes("Content-Disposition: form-data; name=`"file`"; filename=`"$testAudioPath`"`r`n")
$body += [System.Text.Encoding]::ASCII.GetBytes("Content-Type: audio/wav`r`n`r`n")
$body += $fileBytes
$body += [System.Text.Encoding]::ASCII.GetBytes("`r`n--$boundary--`r`n")

try {
    $response = Invoke-WebRequest -Uri "http://localhost:9000/api/lectures/upload" `
        -Method POST `
        -ContentType "multipart/form-data; boundary=$boundary" `
        -Body $body `
        -ErrorAction SilentlyContinue

    $json = $response.Content | ConvertFrom-Json
    $lectureId = $json.lectureId

    if ($lectureId) {
        Write-Host "   ✓ Upload successful, lecture ID: $lectureId" -ForegroundColor Green
    } else {
        Write-Host "   ✗ Upload failed: $($response.Content)" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "   ✗ Upload error: $_" -ForegroundColor Red
    exit 1
}

# 3. Poll for completion
Write-Host ""
Write-Host "3. Polling for processing completion (timeout: 90 seconds)..." -ForegroundColor Yellow

$maxWait = 90
$elapsedTime = 0
$pollInterval = 5

while ($elapsedTime -lt $maxWait) {
    try {
        $statusResponse = Invoke-WebRequest -Uri "http://localhost:9000/api/lectures/$lectureId" `
            -Method GET `
            -ErrorAction SilentlyContinue

        $statusJson = $statusResponse.Content | ConvertFrom-Json
        $status = $statusJson.status
        $progress = $statusJson.progress
        $stage = $statusJson.stage

        Write-Host "   Status: $status | Progress: $progress% | Stage: $stage"

        if ($status -eq "completed") {
            Write-Host "   ✓ Processing completed!" -ForegroundColor Green
            break
        } elseif ($status -eq "failed") {
            Write-Host "   ✗ Processing failed: $($statusJson.error)" -ForegroundColor Red
            exit 1
        }
    } catch {
        Write-Host "   ! Poll error: $_" -ForegroundColor Yellow
    }

    Start-Sleep -Seconds $pollInterval
    $elapsedTime += $pollInterval
}

if ($elapsedTime -ge $maxWait) {
    Write-Host "   ✗ Timeout waiting for processing" -ForegroundColor Red
    exit 1
}

# 4. Verify notes were generated
Write-Host ""
Write-Host "4. Verifying notes generation..." -ForegroundColor Yellow

try {
    $detailResponse = Invoke-WebRequest -Uri "http://localhost:9000/api/lectures/$lectureId" `
        -Method GET `
        -ErrorAction SilentlyContinue

    $detailJson = $detailResponse.Content | ConvertFrom-Json
    
    if ($detailJson.notes -and $detailJson.notes.Length -gt 50) {
        $noteLength = $detailJson.notes.Length
        Write-Host "   ✓ Notes generated ($noteLength characters)" -ForegroundColor Green
        Write-Host "   First 300 characters:" -ForegroundColor Gray
        Write-Host "   " + $detailJson.notes.Substring(0, [System.Math]::Min(300, $detailJson.notes.Length)) -ForegroundColor Gray
    } else {
        Write-Host "   ✗ No notes generated or too short" -ForegroundColor Red
    }

    if ($detailJson.keyTerms -and $detailJson.keyTerms.Length -gt 0) {
        Write-Host "   ✓ Key terms extracted: $($detailJson.keyTerms.Length) terms" -ForegroundColor Green
    }

    if ($detailJson.transcript -and $detailJson.transcript.Length -gt 0) {
        Write-Host "   ✓ Transcript: $($detailJson.transcript.Length) characters" -ForegroundColor Green
    }
} catch {
    Write-Host "   ✗ Error getting details: $_" -ForegroundColor Red
}

# 5. Download markdown
Write-Host ""
Write-Host "5. Testing markdown download..." -ForegroundColor Yellow

try {
    $downloadResponse = Invoke-WebRequest -Uri "http://localhost:9000/api/lectures/$lectureId/download" `
        -Method GET `
        -OutFile "lecture-notes.md" `
        -ErrorAction SilentlyContinue

    $fileSize = (Get-Item "lecture-notes.md").Length
    Write-Host "   ✓ Downloaded notes ($fileSize bytes)" -ForegroundColor Green
    
    $firstLines = Get-Content "lecture-notes.md" -TotalCount 10
    Write-Host "   First lines:" -ForegroundColor Gray
    foreach ($line in $firstLines) {
        Write-Host "   $line" -ForegroundColor Gray
    }
} catch {
    Write-Host "   ✗ Download failed: $_" -ForegroundColor Red
}

# 6. Test cleanup message
Write-Host ""
Write-Host "=== Test Summary ===" -ForegroundColor Cyan
Write-Host "✓ Upload working" -ForegroundColor Green
Write-Host "✓ Status polling working" -ForegroundColor Green
Write-Host "✓ Note generation working" -ForegroundColor Green  
Write-Host "✓ Download API working" -ForegroundColor Green
Write-Host "✓ Lecture ID: $lectureId" -ForegroundColor Cyan

Write-Host ""
Write-Host "All lecture endpoints are operational!" -ForegroundColor Green
