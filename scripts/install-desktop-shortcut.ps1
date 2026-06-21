# Creates a "Guzmmelier Store" shortcut on the Windows Desktop that launches the
# local dashboard with a double-click. Safe to re-run (overwrites the shortcut).
#
# Run:  powershell -ExecutionPolicy Bypass -File scripts\install-desktop-shortcut.ps1

$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$target = Join-Path $repo 'launch-dashboard.cmd'
if (-not (Test-Path $target)) {
  throw "launch-dashboard.cmd not found at $target"
}

$desktop = [Environment]::GetFolderPath('Desktop')
$linkPath = Join-Path $desktop 'Guzmmelier Store.lnk'

$shell = New-Object -ComObject WScript.Shell
$sc = $shell.CreateShortcut($linkPath)
$sc.TargetPath = $target
$sc.WorkingDirectory = $repo
$sc.WindowStyle = 1
$sc.Description = 'Open the Guzmmelier Store Console'
# Prefer the branded icon; fall back to a built-in Windows globe icon.
$ico = Join-Path $repo 'assets\guzmmelier.ico'
if (Test-Path $ico) {
  $sc.IconLocation = "$ico,0"
} else {
  $sc.IconLocation = "$env:SystemRoot\System32\SHELL32.dll,13"
}
$sc.Save()

Write-Host "Created desktop shortcut:"
Write-Host "  $linkPath"
Write-Host "Double-click 'Guzmmelier Store' on your Desktop to open the dashboard."
