param([switch]$Conferir)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$target = 'scripts/check-bruna-local.mjs'
if (-not (Get-Command git.exe -CommandType Application -ErrorAction SilentlyContinue)) {
    $runtime = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' |
        Where-Object { $_.PublisherId -eq '3k8sg7r9htsxt' } |
        Sort-Object -Property Version -Descending | Select-Object -First 1
    if ($runtime) {
        $bin = Join-Path $runtime.InstallLocation 'dependencies\native\git\cmd'
        if (Test-Path -LiteralPath (Join-Path $bin 'git.exe') -PathType Leaf) {
            $env:Path = "$bin;$env:Path"
        }
    }
}
if (-not (Get-Command git.exe -CommandType Application -ErrorAction SilentlyContinue)) {
    throw 'Git não localizado. Abra o teste pela pasta principal no Codex.'
}
& $node $target --check-local
if ($Conferir -or $LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
if ($env:NETLIFY -or $env:CI -or $env:CONTEXT -or $env:OPENAI_API_KEY) {
    throw 'Abra este teste fora da produção, sem OPENAI_API_KEY. Use somente a chave separada de testes.'
}
$info = New-Object System.Diagnostics.ProcessStartInfo
$info.FileName = $node
$info.UseShellExecute = $false
$info.WorkingDirectory = (Get-Location).Path
$info.Arguments = "$target --live-synthetic"
Write-Host 'BRUNA | Teste local com a API da OpenAI'
Write-Host 'Serão usados apenas exemplos e áudios fictícios. Nenhum contato será acionado.'
Write-Host 'O teste não publica o site, não altera a agenda e não usa minutos da Netlify.'
Write-Host 'Limite estimado de US$ 5 por execução. A cobrança efetiva depende da API.'
Write-Host 'Os resultados ficam somente nesta máquina. Use uma chave de teste separada.'
if ((Read-Host 'Para iniciar a execução paga, digite SIM. Pressione Enter para sair') -ne 'SIM') {
    Write-Host 'Cancelado. Nenhuma chamada.'
    exit 0
}
$secret = $null
$pointer = [IntPtr]::Zero
try {
    if (-not $env:BRUNA_TEST_API_KEY) {
        $secret = Read-Host 'Insira a chave de testes da API da OpenAI (campo oculto)' -AsSecureString
        if ($null -eq $secret -or $secret.Length -eq 0) { throw 'Sem chave. Nenhuma chamada.' }
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
        $info.EnvironmentVariables['BRUNA_TEST_API_KEY'] = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    }
    $child = [System.Diagnostics.Process]::Start($info)
} finally {
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    if ($null -ne $secret) { $secret.Dispose() }
    $info.EnvironmentVariables.Remove('BRUNA_TEST_API_KEY')
}
$child.WaitForExit()
exit $child.ExitCode
