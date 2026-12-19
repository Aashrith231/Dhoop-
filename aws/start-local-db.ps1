# Local development only. Requires a JDK (17+) and no AWS account.
# Re-run with -Stop to stop this project's background process.
param([switch]$Stop)
$ErrorActionPreference = 'Stop'
$root = Join-Path (Split-Path -Parent $PSScriptRoot) 'tmp/dynamodb'
$pidFile = Join-Path $root 'local.pid'
$port = 8111
$url = 'https://d1ni2b6xgvw0s0.cloudfront.net/v3.x/dynamodb_local_latest.zip'

if (Test-Path -LiteralPath $pidFile) {
    $dbPid = [int](Get-Content -LiteralPath $pidFile -Raw)
    $localProcess = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$dbPid"
    if ($localProcess.Name -eq 'java.exe' -and $localProcess.CommandLine -like '*DhoopLoopback.java*') {
        if ($Stop) {
            Stop-Process -Id $dbPid
            Remove-Item -LiteralPath $pidFile
            Write-Output 'Stopped DynamoDB Local.'
        } else {
            Write-Output "DynamoDB Local is already running at http://127.0.0.1:$port (PID $dbPid)."
        }
        return
    }
}
if ($Stop) { return }
if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $port) {
    throw "Port $port is in use. Stop its owner first."
}
$java = (Get-Command java.exe -CommandType Application | Select-Object -First 1).Source
New-Item -ItemType Directory -Force -Path $root, (Join-Path $root 'data') | Out-Null
$zip = Join-Path $root 'ddb.zip'
$checksum = Join-Path $root 'ddb.zip.sha256'
if (!(Test-Path -LiteralPath $checksum) -or !(Test-Path -LiteralPath $zip)) {
    Invoke-WebRequest -UseBasicParsing -Uri "$url.sha256" -OutFile $checksum
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
}
$expected = ((Get-Content -LiteralPath $checksum -Raw).Trim() -split '\s+')[0]
if ($expected -notmatch '^[0-9a-f]{64}$' -or (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected) {
    throw "DynamoDB Local download failed SHA-256 verification. Remove ddb.zip and ddb.zip.sha256 in $root and retry."
}
$lib = Join-Path $root 'lib'
$verified = Join-Path $lib '.verified'
if (!(Test-Path -LiteralPath $verified) -or (Get-Content -LiteralPath $verified) -ne $expected) {
    Expand-Archive -LiteralPath $zip -DestinationPath $lib -Force
    Set-Content -LiteralPath $verified -Value $expected
}

# DynamoDB Local 3.x has no host CLI option. Restrict Jetty before it binds,
# and fail closed if a future AWS release changes the connector or server.
@'
import org.eclipse.jetty.server.Server;
import org.eclipse.jetty.server.ServerConnector;
import software.amazon.dynamodb.services.local.main.ServerRunner;

class DhoopLoopback {
    public static void main(String[] args) throws Exception {
        var db = ServerRunner.createServerFromCommandLineArgs(args);
        var field = db.getClass().getDeclaredField("server");
        field.setAccessible(true);
        var jetty = (Server) field.get(db);
        var connectors = jetty.getConnectors();
        if (connectors.length != 1) throw new IllegalStateException("Unexpected Jetty connector count");
        ((ServerConnector) connectors[0]).setHost("127.0.0.1");
        db.start();
        db.join();
    }
}
'@ | Set-Content -LiteralPath (Join-Path $root 'DhoopLoopback.java') -Encoding ascii

$arguments = @(
    '-Djava.library.path=lib/DynamoDBLocal_lib', '-Djava.io.tmpdir=.',
    '-cp', 'lib/DynamoDBLocal.jar;lib/DynamoDBLocal_lib/*', 'DhoopLoopback.java',
    '-port', $port, '-sharedDb', '-dbPath', 'data', '-disableTelemetry', '-cors', 'http://127.0.0.1:8111'
)
$log = Join-Path $root 'db.log'
$errors = Join-Path $root 'db.err'
$db = Start-Process -FilePath $java -ArgumentList $arguments -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput $log -RedirectStandardError $errors
for ($attempt = 0; $attempt -lt 120; $attempt++) {
    if ($db.HasExited) { throw "DynamoDB Local exited. Check $errors and $log." }
    $listeners = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
    if ($listeners | Where-Object { $_.Port -eq $port -and $_.Address.ToString() -eq '127.0.0.1' }) {
        # Windows can launch the JDK through a java.exe shim. Track the JVM itself.
        $dbPid = (Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $port -State Listen).OwningProcess
        $localProcess = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$dbPid"
        if ($dbPid -ne $db.Id -and $localProcess.ParentProcessId -ne $db.Id) {
            throw "A different service owns port $port."
        }
        Set-Content -LiteralPath $pidFile -Value $dbPid
        Write-Output "Started DynamoDB Local at http://127.0.0.1:$port (PID $dbPid)."
        return
    }
    Start-Sleep -Milliseconds 250
}
$db.Kill()
throw "DynamoDB Local did not start within 30 seconds. Check $errors and $log."
