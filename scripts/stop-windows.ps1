# Stops and removes the Prelegal container.
$ErrorActionPreference = "Stop"

$container = "prelegal"

if (docker ps --all --quiet --filter "name=^$container$") {
    docker rm --force $container | Out-Null
    Write-Host "Prelegal stopped."
} else {
    Write-Host "Prelegal is not running."
}
