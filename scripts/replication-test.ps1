#Requires -Version 7.3
$ErrorActionPreference = 'Stop'
$PSNativeCommandArgumentPassing = 'Standard'
$workers = 'datanode1', 'datanode2', 'datanode3'
$testDir = '/checks/phase8'
$bytes = 1048576

function Invoke-DockerCommand {
    $output = & docker @args
    if ($LASTEXITCODE -ne 0) { throw "Docker komanda nije uspela: docker $args" }
    return $output
}

function Invoke-HdfsShell([string]$Command) {
    Invoke-DockerCommand compose exec -T namenode timeout 90 bash -euo pipefail -c $Command
}

function Get-WorkerState([string]$Service) {
    $id = Invoke-DockerCommand compose ps -aq $Service
    if (!$id -or @($id).Count -ne 1) { throw "Očekivan je jedan kontejner za $Service." }
    $info = (Invoke-DockerCommand inspect $id | ConvertFrom-Json)[0]
    if ($info.Config.Hostname -ne $Service) { throw "Neočekivan hostname za $Service." }
    return $info.State
}

function Wait-Cluster {
    $deadline = [DateTime]::UtcNow.AddSeconds(120)
    do {
        $jmx = Invoke-RestMethod 'http://127.0.0.1:9870/jmx?qry=Hadoop:service=NameNode,name=NameNodeInfo' -TimeoutSec 5
        $live = $jmx.beans[0].LiveNodes | ConvertFrom-Json -AsHashtable
        $ready = $true
        foreach ($worker in $workers) {
            $node = $live["${worker}:9866"]
            if (!$node -or $node.adminState -ne 'In Service' -or $node.lastContact -gt 6 -or
                (Get-WorkerState $worker).Health.Status -ne 'healthy') {
                $ready = $false
                break
            }
        }
        if ($ready) { return $live }
        Start-Sleep -Seconds 2
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'Nisu potvrđena tri zdrava DataNode čvora u roku od 120 s.'
}

function Get-Replicas([int]$Factor, $Live) {
    $file = "$testDir/rf$Factor.bin"
    $report = Invoke-HdfsShell "hdfs fsck $file -files -blocks -locations"
    $block = @($report | Where-Object { $_ -match 'Live_repl=' })
    if ($block.Count -ne 1 -or $block[0] -notmatch "blk_(\d+)_\d+ len=$bytes Live_repl=$Factor\b") {
        throw "Nije potvrđen jedan blok sa $Factor živih replika za $file."
    }
    $blockId = "blk_$($Matches[1])"
    $owners = foreach ($worker in $workers) {
        $addr = $Live["${worker}:9866"].xferaddr
        if ($addr -and $block[0].Contains("[$addr,")) {
            Write-Host "  $blockId -> $worker ($addr)"
            $worker
        }
    }
    if (@($owners).Count -ne $Factor) { throw "Nije potvrđena lokacija svih replika za $file." }
    return $owners
}

function Read-Hash([int]$Factor) {
    $line = Invoke-HdfsShell "hdfs dfs -cat $testDir/rf$Factor.bin | sha256sum"
    if ($line -notmatch '^([0-9a-f]{64})\s') { throw 'Neispravan SHA-256.' }
    return $Matches[1]
}

function Assert-Stopped([string]$Service) {
    $state = Get-WorkerState $Service
    if ($state.Status -ne 'exited' -or $state.Running) { throw "$Service nije zaustavljen." }
    Write-Host "$Service : $($state.Status)"
}

Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    Write-Host '1. Provera klastera i priprema dve kopije istog sadržaja'
    $live = Wait-Cluster
    Invoke-HdfsShell 'hdfs dfsadmin -safemode wait'
    $source = Invoke-HdfsShell 'head -c 1048576 /dev/zero | sha256sum'
    $expected = $source.Split(' ')[0]
    Invoke-HdfsShell "hdfs dfs -mkdir -p $testDir"
    foreach ($factor in 1, 3) {
        $file = "$testDir/rf$factor.bin"
        Invoke-HdfsShell "head -c $bytes /dev/zero | hdfs dfs -Ddfs.replication=$factor -put -f - $file"
        Invoke-HdfsShell "hdfs dfs -setrep -w $factor $file"
        $du = Invoke-HdfsShell "hdfs dfs -du $file"
        $sizes = $du.Trim() -split '\s+'
        if ([long]$sizes[0] -ne $bytes -or [long]$sizes[1] -ne $bytes * $factor) {
            throw "Neočekivana veličina: $du"
        }
        Write-Host "RF=$factor | logički $($sizes[0]) B | sa replikama $($sizes[1]) B"
    }

    Write-Host '2. Lokacije iz fsck i NameNode JMX'
    $single = Get-Replicas 1 $live
    $replicas = Get-Replicas 3 $live
    $target = $replicas | Where-Object { $_ -ne $single } | Select-Object -First 1
    if ($target -notin $workers) { throw 'Nema odgovarajućeg čvora.' }
    $before = Read-Hash 3
    if ($before -ne $expected -or (Read-Hash 1) -ne $expected) { throw 'Sadržaj nije identičan izvoru.' }
    Write-Host "SHA-256 pre otkaza:  $before"

    try {
        Write-Host "3. Zaustavljam $target. Jedina RF=1 kopija ostaje na $single."
        Invoke-DockerCommand compose stop -t 15 $target
        Assert-Stopped $target
        $during = Read-Hash 3
        Assert-Stopped $target
        Write-Host "SHA-256 tokom otkaza: $during"
        if ($during -ne $before) { throw 'Kontrolne sume se razlikuju.' }
        Write-Host 'Čitanje je uspelo. SHA-256 se poklapa.'
    } finally {
        Write-Host "4. Vraćam $target u rad."
        Invoke-DockerCommand compose start $target
        $live = Wait-Cluster
        Invoke-HdfsShell "hdfs dfs -setrep -w 3 $testDir/rf3.bin"
        $null = Get-Replicas 3 $live
    }
    Write-Host 'OK: sva tri čvora su aktivna i RF=3 je potvrđen.'
} finally {
    Pop-Location
}
