# Builds the Prelegal image and starts it on http://localhost:8000
$ErrorActionPreference = "Stop"

$image = "prelegal"
$container = "prelegal"
$port = if ($env:PORT) { $env:PORT } else { "8000" }
$root = Split-Path -Parent $PSScriptRoot

docker build --tag $image $root
if ($LASTEXITCODE -ne 0) { throw "docker build failed." }

# Replace any container left over from a previous run; the database is rebuilt on
# every start, so nothing is lost by discarding it. The existence check keeps
# `docker rm` from writing to stderr, which PowerShell would treat as fatal.
if (docker ps --all --quiet --filter "name=^$container$") {
    docker rm --force $container | Out-Null
}

docker run --detach --name $container --publish "${port}:8000" $image
if ($LASTEXITCODE -ne 0) { throw "docker run failed." }

Write-Host "Prelegal is starting on http://localhost:$port"
Write-Host "Logs:  docker logs -f $container"
