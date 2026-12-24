$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$raw = Join-Path $root 'data/raw'
$out = Join-Path $root 'data/processed'
New-Item -ItemType Directory -Force -Path $raw,$out | Out-Null
$base = 'https://media.githubusercontent.com/media/buds-lab/building-data-genome-project-2/9b97ccbe90096aff42ed4fd6493bf7ae692d7118/data'

function Get-BdgFile([string]$Path, [string]$Hash) {
    $file = Join-Path $raw (Split-Path $Path -Leaf)
    if (!(Test-Path -LiteralPath $file)) {
        $temp = "$file.part"
        curl.exe --fail --location --retry 3 --connect-timeout 20 --max-time 600 "$base/$Path" --output $temp
        if ($LASTEXITCODE -ne 0) { throw "Download failed: $Path" }
        if ((Get-FileHash $temp -Algorithm SHA256).Hash -ne $Hash) { throw "Invalid SHA-256: $Path" }
        Move-Item -LiteralPath $temp -Destination $file
    } elseif ((Get-FileHash $file -Algorithm SHA256).Hash -ne $Hash) {
        throw "Unexpected SHA-256. Check existing file: $file"
    }
}

Get-BdgFile 'metadata/metadata.csv' '992d0b29f24f96ad4332bc4dbb534b7bdd7dd2689aad093f94e93068ecddca02'
Get-BdgFile 'meters/raw/electricity.csv' '039d909d8981e2d69eaeb366144e6ab7e84fa5e7e216aee42bddd95384a66418'

$buildings = Import-Csv (Join-Path $raw 'metadata.csv') | Where-Object {
    $_.site_id -eq 'Bear' -and $_.timezone -eq 'US/Pacific' -and $_.electricity -eq 'Yes'
}
$buildings.building_id | node (Join-Path $PSScriptRoot 'select-buildings.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Dataset preparation failed.' }
