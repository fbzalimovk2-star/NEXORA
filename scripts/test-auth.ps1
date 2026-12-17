# Run as the Windows user who provisioned the fictional accounts.
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    $accounts = foreach ($alias in 'alex.morgan','sam.patel','mia.chen','nina.reed','theo.park') {
        $entry = Import-Clixml -LiteralPath "$env:LOCALAPPDATA/NEXORA/Accounts/$alias.xml"
        if ($entry.UserName -ne "$alias@nexora.example.com") { throw 'Unexpected test identity' }
        @{email=$entry.UserName; password=$entry.GetNetworkCredential().Password}
    }
    ConvertTo-Json -InputObject @($accounts) -Compress | node --env-file=.env.local tests/auth.mjs
    if ($LASTEXITCODE) { throw 'NEXORA integration checks failed' }
} finally {
    $accounts = $null
    $entry = $null
    Pop-Location
}
