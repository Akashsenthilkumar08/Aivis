# Simple test for Lecture-to-Notes endpoints

Write-Host "=== Aivis Lecture-to-Notes Test ===" -ForegroundColor Cyan
Write-Host ""

# 1. Create test audio file
Write-Host "1. Creating test audio file..." -ForegroundColor Yellow
$testAudioPath = "test-recording.wav"

# Create a minimal WAV file (5 seconds of silence)
$wavData = @()
# WAV header (44 bytes)
$wavData += @(0x52, 0x49, 0x46, 0x46,  # RIFF
              0x40, 0x27, 0x00, 0x00,  # File size
              0x57, 0x41, 0x56, 0x45,  # WAVE
              0x66, 0x6D, 0x74, 0x20,  # fmt
              0x10, 0x00, 0x00, 0x00,  # Subchunk1Size
              0x01, 0x00,              # AudioFormat (PCM)
              0x01, 0x00,              # NumChannels (mono)
              0x80, 0x3E, 0x00, 0x00,  # SampleRate (16000)
              0x00, 0x7D, 0x00, 0x00,  # ByteRate
              0x02, 0x00,              # BlockAlign
              0x10, 0x00,              # BitsPerSample
              0x64, 0x61, 0x74, 0x61,  # data
              0x00, 0x27, 0x00, 0x00)  # Subchunk2Size

# Add silence
$wavData += @([byte]0) * 10000

[System.IO.File]::WriteAllBytes($testAudioPath, $wavData)
Write-Host "Created test file: $testAudioPath"

# 2. Upload
Write-Host ""
Write-Host "2. Uploading to /api/lectures/upload..." -ForegroundColor Yellow

$boundary = [System.Guid]::NewGuid().ToString()
$fileBytes = [System.IO.File]::ReadAllBytes($testAudioPath)
$body = @()

$body += [System.Text.Encoding]::ASCII.GetBytes("--$boundary`r`n")
$body += [System.Text.Encoding]::ASCII.GetBytes("Content-Disposition: form-data; name=`"file`"; filename=`"$testAudioPath`"`r`n")
$body += [System.Text.Encoding]::ASCII.GetBytes("Content-Type: audio/wav`r`n`r`n")
$body += $fileBytes
$body += [System.Text.Encoding]::ASCII.GetBytes("`r`n--$boundary--`r`n")

$response = Invoke-WebRequest -Uri "http://localhost:9000/api/lectures/upload" `
    -Method POST `
    -ContentType "multipart/form-data; boundary=$boundary" `
    -Body $body

$json = $response.Content | ConvertFrom-Json
$lectureId = $json.lectureId

Write-Host "Lecture ID: $lectureId"

# 3. Poll for completion
Write-Host ""
Write-Host "3. Waiting for processing (60 sec timeout)..." -ForegroundColor Yellow

$startTime = Get-Date
$maxWait = 60

while ($true) {
    $elapsed = ((Get-Date) - $startTime).TotalSeconds
    
    $statusResponse = Invoke-WebRequest -Uri "http://localhost:9000/api/lectures/$lectureId" -Method GET
    $statusJson = $statusResponse.Content | ConvertFrom-Json
    
    Write-Host "  Status: $($statusJson.status) | Progress: $($statusJson.progress)% | Stage: $($statusJson.stage)"
    
    if ($statusJson.status -eq "completed") {
        Write-Host "SUCCESS: Processing completed!" -ForegroundColor Green
        break
    } elseif ($statusJson.status -eq "failed") {
        Write-Host "FAILED: $($statusJson.error)" -ForegroundColor Red
        exit 1
    }
    
    if ($elapsed -gt $maxWait) {
        Write-Host "TIMEOUT" -ForegroundColor Red
        exit 1
    }
    
    Start-Sleep -Seconds 3
}

# 4. Get details
Write-Host ""
Write-Host "4. Verifying results..." -ForegroundColor Yellow

$detailResponse = Invoke-WebRequest -Uri "http://localhost:9000/api/lectures/$lectureId" -Method GET
$detailJson = $detailResponse.Content | ConvertFrom-Json

Write-Host "Transcript length: $($detailJson.transcript.Length) chars"
Write-Host "Notes length: $($detailJson.notes.Length) chars"
Write-Host "Key terms: $($detailJson.keyTerms.Count)"

# 5. Download
Write-Host ""
Write-Host "5. Testing download..." -ForegroundColor Yellow

Invoke-WebRequest -Uri "http://localhost:9000/api/lectures/$lectureId/download" `
    -Method GET `
    -OutFile "lecture-output.md"

$dlSize = (Get-Item "lecture-output.md").Length
Write-Host "Downloaded: $dlSize bytes"
Write-Host ""
Write-Host "SUCCESS: All tests passed!" -ForegroundColor Green
