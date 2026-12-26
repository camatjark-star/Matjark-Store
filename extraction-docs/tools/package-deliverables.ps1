$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$projects = @(
  @{ Name = "control.matjark.store"; Archive = "control.matjark.store.zip" },
  @{ Name = "driver.matjark.store"; Archive = "driver.matjark.store.zip" }
)

function Get-RelativeFilePath([string]$BasePath, [string]$FullPath) {
  $baseUri = New-Object System.Uri(($BasePath.TrimEnd("\") + "\"))
  $fileUri = New-Object System.Uri($FullPath)
  return [System.Uri]::UnescapeDataString($baseUri.MakeRelativeUri($fileUri).ToString()).Replace("/", "\")
}

function Get-ProjectFiles([string]$Directory) {
  foreach ($item in Get-ChildItem -LiteralPath $Directory -Force) {
    if ($item.PSIsContainer) {
      if ($item.Name -in @("node_modules", ".git", ".vercel", "test-results", "playwright-report", "out") -or $item.Name -eq ".next" -or $item.Name.StartsWith(".next-")) { continue }
      Get-ProjectFiles $item.FullName
    } else {
      $item
    }
  }
}

function New-ProjectArchive([string]$ProjectName, [string]$ArchiveName) {
  $projectPath = Join-Path $root $ProjectName
  $archivePath = Join-Path $root $ArchiveName
  if (-not (Test-Path -LiteralPath $projectPath -PathType Container)) { throw "Project folder is missing: $ProjectName" }
  if (Test-Path -LiteralPath $archivePath -PathType Leaf) { Remove-Item -LiteralPath $archivePath -Force }
  $archive = [System.IO.Compression.ZipFile]::Open($archivePath, [System.IO.Compression.ZipArchiveMode]::Create)
  $count = 0
  try {
    foreach ($file in Get-ProjectFiles $projectPath) {
      $relative = Get-RelativeFilePath $projectPath $file.FullName
      $segments = $relative -split "[\\/]"
      if ($segments | Where-Object { $_ -eq "node_modules" -or $_ -eq ".git" -or $_ -eq ".vercel" -or $_ -eq "test-results" -or $_ -eq "playwright-report" -or $_ -eq "out" }) { continue }
      if ($segments | Where-Object { $_ -eq ".next" -or $_.StartsWith(".next-") }) { continue }
      if ($file.Name -eq ".env" -or ($file.Name.StartsWith(".env.") -and $file.Name -ne ".env.example") -or $file.Name.EndsWith(".tsbuildinfo") -or $file.Extension -eq ".log") { continue }
      $entryName = $relative.Replace("\", "/")
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, $entryName, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
      $count++
    }
  } finally {
    $archive.Dispose()
  }
  return @{ Path = $archivePath; Files = $count; Bytes = (Get-Item -LiteralPath $archivePath).Length }
}

function Add-DocumentationFiles([System.IO.Compression.ZipArchive]$Archive, [string]$Directory, [string]$Prefix) {
  $count = 0
  foreach ($file in Get-ChildItem -LiteralPath $Directory -File -Recurse -Force) {
    if ($file.Extension -notin @(".md", ".mjs", ".ps1", ".json")) { continue }
    $relative = (Get-RelativeFilePath $Directory $file.FullName).Replace("\", "/")
    $entryName = if ($Prefix) { "$Prefix/$relative" } else { $relative }
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($Archive, $file.FullName, $entryName, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    $count++
  }
  return $count
}

$results = @()
foreach ($project in $projects) { $results += New-ProjectArchive $project.Name $project.Archive }

$docsPath = Join-Path $root "matjark-three-apps-documentation.zip"
if (Test-Path -LiteralPath $docsPath -PathType Leaf) { Remove-Item -LiteralPath $docsPath -Force }
$docsArchive = [System.IO.Compression.ZipFile]::Open($docsPath, [System.IO.Compression.ZipArchiveMode]::Create)
$docsCount = 0
try {
  $docsCount += Add-DocumentationFiles $docsArchive (Join-Path $root "extraction-docs") "extraction-docs"
  $docsCount += Add-DocumentationFiles $docsArchive (Join-Path $root "control.matjark.store\docs") "control.matjark.store/docs"
  $docsCount += Add-DocumentationFiles $docsArchive (Join-Path $root "driver.matjark.store\docs") "driver.matjark.store/docs"
  foreach ($projectName in @("control.matjark.store", "driver.matjark.store")) {
    $readme = Join-Path $root "$projectName\README.md"
    if (Test-Path -LiteralPath $readme -PathType Leaf) {
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($docsArchive, $readme, "$projectName/README.md", [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
      $docsCount++
    }
  }
} finally {
  $docsArchive.Dispose()
}
$results += @{ Path = $docsPath; Files = $docsCount; Bytes = (Get-Item -LiteralPath $docsPath).Length }

foreach ($result in $results) {
  $check = [System.IO.Compression.ZipFile]::OpenRead($result.Path)
  try {
    foreach ($entry in $check.Entries) {
      $parts = $entry.FullName -split "/"
      if ($parts | Where-Object { $_ -eq "node_modules" -or $_ -eq ".next" -or $_.StartsWith(".next-") -or $_ -eq ".git" }) { throw "Forbidden build or VCS artifact in archive: $($entry.FullName)" }
      $leaf = $parts[-1]
      if ($leaf -eq ".env" -or ($leaf.StartsWith(".env.") -and $leaf -ne ".env.example")) { throw "Environment secret file in archive: $($entry.FullName)" }
    }
  } finally {
    $check.Dispose()
  }
  Write-Output ("{0} | {1} files | {2} bytes" -f (Split-Path -Leaf $result.Path), $result.Files, $result.Bytes)
}
