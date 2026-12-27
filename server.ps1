param(
    [int]$Port = 8090,
    [string]$Root = $PSScriptRoot,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'

$rootFull = [System.IO.Path]::GetFullPath($Root).TrimEnd('\', '/')
$rootPrefix = $rootFull + [System.IO.Path]::DirectorySeparatorChar

$mimeTypes = @{
    '.html'        = 'text/html; charset=utf-8'
    '.htm'         = 'text/html; charset=utf-8'
    '.js'          = 'application/javascript; charset=utf-8'
    '.mjs'         = 'application/javascript; charset=utf-8'
    '.css'         = 'text/css; charset=utf-8'
    '.json'        = 'application/json; charset=utf-8'
    '.webmanifest' = 'application/manifest+json; charset=utf-8'
    '.csv'         = 'text/csv; charset=utf-8'
    '.txt'         = 'text/plain; charset=utf-8'
    '.xlsx'        = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    '.xls'         = 'application/vnd.ms-excel'
    '.jpg'         = 'image/jpeg'
    '.jpeg'        = 'image/jpeg'
    '.png'         = 'image/png'
    '.gif'         = 'image/gif'
    '.svg'         = 'image/svg+xml'
    '.ico'         = 'image/x-icon'
    '.webp'        = 'image/webp'
    '.woff2'       = 'font/woff2'
}

function Send-HttpResponse {
    param(
        [System.Net.Sockets.NetworkStream]$Stream,
        [int]$StatusCode,
        [string]$ReasonPhrase,
        [string]$ContentType,
        [byte[]]$Body,
        [bool]$HeadOnly = $false
    )
    if ($null -eq $Body) { $Body = [byte[]]@() }
    $header = "HTTP/1.1 $StatusCode $ReasonPhrase`r`n" +
              "Content-Type: $ContentType`r`n" +
              "Content-Length: $($Body.Length)`r`n" +
              "Cache-Control: no-store`r`n" +
              "Connection: close`r`n`r`n"
    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
    $Stream.Write($headerBytes, 0, $headerBytes.Length)
    if (-not $HeadOnly -and $Body.Length -gt 0) {
        $Stream.Write($Body, 0, $Body.Length)
    }
    $Stream.Flush()
}

$listener = $null
$boundPort = $Port
foreach ($candidate in $Port..($Port + 9)) {
    try {
        $tryListener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $candidate)
        $tryListener.Start(64)
        $listener = $tryListener
        $boundPort = $candidate
        break
    } catch {
        if ($tryListener) { try { $tryListener.Stop() } catch {} }
    }
}

if ($null -eq $listener) {
    Write-Host "ERROR: Could not bind any local port from $Port to $($Port + 9)." -ForegroundColor Red
    exit 1
}

$url = "http://127.0.0.1:$boundPort/"
Write-Host "Starting local dashboard server at $url"
Write-Host "Serving folder: $rootFull"
Write-Host "Keep this window open while using the dashboard."
Write-Host "Press Ctrl+C to stop the server."
Write-Host ""

if (-not $NoBrowser) {
    Start-Process $url
}

try {
    while ($true) {
        $client = $null
        try {
            $client = $listener.AcceptTcpClient()
            $stream = $client.GetStream()
            $stream.ReadTimeout = 200
            $stream.WriteTimeout = 5000

            $reader = [System.IO.StreamReader]::new($stream, [System.Text.Encoding]::ASCII, $false, 4096, $true)
            $requestLine = $reader.ReadLine()
            if ([string]::IsNullOrWhiteSpace($requestLine)) {
                continue
            }

            # Drain remaining request headers (best-effort)
            try {
                while ($true) {
                    $line = $reader.ReadLine()
                    if ([string]::IsNullOrEmpty($line)) { break }
                }
            } catch [System.IO.IOException] {
                # Timeout draining optional headers; proceed with request
            }

            $parts = $requestLine.Split(' ')
            if ($parts.Length -lt 2) {
                $msg = [System.Text.Encoding]::UTF8.GetBytes("Bad Request")
                Send-HttpResponse -Stream $stream -StatusCode 400 -ReasonPhrase "Bad Request" -ContentType "text/plain; charset=utf-8" -Body $msg
                continue
            }

            $method = $parts[0].ToUpperInvariant()
            if ($method -ne 'GET' -and $method -ne 'HEAD') {
                $msg = [System.Text.Encoding]::UTF8.GetBytes("Method Not Allowed")
                Send-HttpResponse -Stream $stream -StatusCode 405 -ReasonPhrase "Method Not Allowed" -ContentType "text/plain; charset=utf-8" -Body $msg
                continue
            }

            $rawTarget = $parts[1]
            $qIdx = $rawTarget.IndexOf('?')
            if ($qIdx -ge 0) { $rawTarget = $rawTarget.Substring(0, $qIdx) }
            $fIdx = $rawTarget.IndexOf('#')
            if ($fIdx -ge 0) { $rawTarget = $rawTarget.Substring(0, $fIdx) }

            $decodedPath = [System.Uri]::UnescapeDataString($rawTarget)

            # Live listing of data/ folder for flexible filename ("LIKE") matching
            if ($decodedPath -eq '/api/data-files') {
                $dataDir = [System.IO.Path]::Combine($rootFull, 'data')
                $allowedExts = @('.csv', '.xlsx', '.xls')
                $items = @()
                if (Test-Path -LiteralPath $dataDir -PathType Container) {
                    $items = @(
                        Get-ChildItem -LiteralPath $dataDir -File |
                        Where-Object {
                            ($allowedExts -contains $_.Extension.ToLowerInvariant()) -and
                            (-not $_.Name.StartsWith('~$')) -and
                            (-not $_.Name.StartsWith('.'))
                        } |
                        Sort-Object Name |
                        ForEach-Object {
                            @{
                                name  = $_.Name
                                mtime = $_.LastWriteTimeUtc.ToString('o')
                                size  = $_.Length
                            }
                        }
                    )
                }
                $json = (@{ files = $items } | ConvertTo-Json -Depth 4 -Compress)
                $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($json)
                Send-HttpResponse -Stream $stream -StatusCode 200 -ReasonPhrase "OK" -ContentType "application/json; charset=utf-8" -Body $jsonBytes -HeadOnly ($method -eq 'HEAD')
                continue
            }

            if ($decodedPath -eq '/' -or $decodedPath -eq '') {
                $decodedPath = '/index.html'
            }

            $relPath = $decodedPath.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)
            $targetPath = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($rootFull, $relPath))

            if (-not $targetPath.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
                $msg = [System.Text.Encoding]::UTF8.GetBytes("Forbidden")
                Send-HttpResponse -Stream $stream -StatusCode 403 -ReasonPhrase "Forbidden" -ContentType "text/plain; charset=utf-8" -Body $msg -HeadOnly ($method -eq 'HEAD')
                continue
            }

            if (Test-Path -LiteralPath $targetPath -PathType Container) {
                $targetPath = [System.IO.Path]::Combine($targetPath, 'index.html')
            }

            if (-not (Test-Path -LiteralPath $targetPath -PathType Leaf)) {
                $msg = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
                Send-HttpResponse -Stream $stream -StatusCode 404 -ReasonPhrase "Not Found" -ContentType "text/plain; charset=utf-8" -Body $msg -HeadOnly ($method -eq 'HEAD')
                continue
            }

            $ext = [System.IO.Path]::GetExtension($targetPath).ToLowerInvariant()
            $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }
            $bytes = [System.IO.File]::ReadAllBytes($targetPath)
            Send-HttpResponse -Stream $stream -StatusCode 200 -ReasonPhrase "OK" -ContentType $contentType -Body $bytes -HeadOnly ($method -eq 'HEAD')
        } catch [System.IO.IOException] {
            # Ignore client disconnects or idle preconnect timeouts
        } catch {
            # Keep server alive on transient request errors
            Write-Host "Request error: $($_.Exception.Message)" -ForegroundColor DarkYellow
        } finally {
            if ($client) {
                try { $client.Close() } catch {}
            }
        }
    }
} finally {
    if ($listener) {
        try { $listener.Stop() } catch {}
    }
}
