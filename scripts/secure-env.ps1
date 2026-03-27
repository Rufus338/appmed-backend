$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$path = Join-Path $repoRoot.Path '.env'
if (Test-Path -Path $path) {
    $item = Get-Item -LiteralPath $path
    $acl = Get-Acl $item.FullName
    $rule = New-Object System.Security.AccessControl.FileSystemAccessRule($env:USERNAME, 'Read', 'Allow')
    $acl.SetAccessRuleProtection($true, $false)
    $acl.ResetAccessRule($rule)
    Set-Acl $item.FullName $acl
    Write-Output "Backend .env ACL updated for $env:USERNAME"
    Get-Acl $item.FullName | Format-List -Property *
} else {
    Write-Output "Backend .env not found at $path"
}