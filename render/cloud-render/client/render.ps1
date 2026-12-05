<#
.SYNOPSIS
  Render a .blend file on lenovo-server's GPU and download the frames.

.DESCRIPTION
  1. Uploads the file over SSH (scp).
  2. Starts a render job on the server (`render submit`). The job keeps running if this window closes.
  3. Shows progress until it finishes.
  4. Downloads the frames into .\renders\<job name>\ and opens the folder.

  Needs: SSH key login to the server (already set up) and, once:
         Set-ExecutionPolicy -Scope CurrentUser RemoteSigned

.EXAMPLE
  .\render.ps1 scene.blend
  Renders frame 1 on the GPU (OptiX).

.EXAMPLE
  .\render.ps1 scene.blend -Frames 1-250
  Renders an animation, frames 1 to 250.

.EXAMPLE
  .\render.ps1 scene.blend -Device CPU -Server server-ts
  Renders on the CPU, connecting through Tailscale (with the SSH config alias "server-ts").
#>
param(
  [Parameter(Mandatory = $true, Position = 0)][string]$Blend,
  [string]$Frames = "1",
  [ValidateSet("OPTIX", "CUDA", "CPU")][string]$Device = "OPTIX",
  [string]$Server = "ben@192.168.0.124",
  [string]$OutDir = ".\renders",
  [switch]$NoWait
)
$ErrorActionPreference = "Stop"
$Remote = "/srv/personal-server/render/cloud-render"
$RenderCmd = "/srv/personal-server/render/cloud-render/render"

if (-not (Test-Path -LiteralPath $Blend)) { throw "File not found: $Blend" }
$Name = [IO.Path]::GetFileName($Blend)
if ($Name -match "[`"'`$\\]") { throw "Please rename the file: quotes, `$ and backslashes aren't supported in the name." }

if ($Frames -match '^\d+-\d+$')   { $FrameArgs = "--frames $Frames" }
elseif ($Frames -match '^\d+$')   { $FrameArgs = "--frame $Frames" }
else { throw "-Frames must be a number (12) or a range (1-250)." }

# Upload to input/manual/<stamp>/ : a subfolder, so the watch folder doesn't also pick it up.
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$Dir = "$Remote/input/manual/$Stamp"

Write-Host "Uploading $Name to $Server ..." -ForegroundColor Cyan
ssh $Server "mkdir -p '$Dir'"
if ($LASTEXITCODE -ne 0) { throw "Can't reach $Server over SSH." }
scp -q "$Blend" "${Server}:$Dir/$Name"
if ($LASTEXITCODE -ne 0) { throw "Upload failed." }

Write-Host "Starting the render ($Device, frames $Frames) ..." -ForegroundColor Cyan
$Out = ssh $Server "$RenderCmd submit --device $Device $FrameArgs '$Dir/$Name'"
$Job = ($Out | Select-String -Pattern '^submitted:\s+(\S+)').Matches.Groups[1].Value
if (-not $Job) { $Out; throw "The server didn't accept the job." }
Write-Host "Job: $Job"

if ($NoWait) {
  Write-Host "Not waiting. Check on it with:  ssh $Server render list"
  Write-Host "Download later with:          scp -r `"${Server}:$Remote/output/$Job`" ."
  return
}

# Poll until the job's systemd unit is gone or no longer active.
$Log = "$Remote/output/$Job/render.log"
do {
  Start-Sleep -Seconds 5
  $State = (ssh $Server "systemctl --user is-active $Job.service 2>/dev/null; true" | Select-Object -First 1)
  $Last = (ssh $Server "tail -n 1 '$Log' 2>/dev/null" | Select-Object -First 1)
  if ($Last) { Write-Host ("  " + $Last.Trim()) }
} while ($State -eq "active" -or $State -eq "activating")

$Tail = ssh $Server "tail -n 5 '$Log'"
if (-not ($Tail -match "Blender quit")) {
  Write-Host ($Tail -join "`n") -ForegroundColor Yellow
  throw "The render didn't finish cleanly. See the log above, or: ssh $Server render log $Job"
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
Write-Host "Downloading frames ..." -ForegroundColor Cyan
scp -q -r "${Server}:$Remote/output/$Job" "$OutDir"
if ($LASTEXITCODE -ne 0) { throw "Download failed." }

$Local = Join-Path $OutDir $Job
Write-Host "Done: $Local" -ForegroundColor Green
Invoke-Item $Local
