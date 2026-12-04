const fs=require('fs'),p=__dirname+'/windows-envelope.cjs';let s=fs.readFileSync(p,'utf8');
// The directory is already owned by this Windows user. Setting Owner again requests
// an unnecessary ownership privilege; enforce the DACL without an ownership change.
s=s.replaceAll("$acl.SetOwner($sid);$acl.SetAccessRuleProtection", "$acl.SetAccessRuleProtection");
s=s.replace("$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User;$acl=New-Object Security.AccessControl.DirectorySecurity;", "$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User;$acl=New-Object Security.AccessControl.DirectorySecurity;");
s=s.replace("Set-Acl -LiteralPath $folder -AclObject $acl;Add-Type", "if((Get-Acl -LiteralPath $folder).GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value){throw 'UnexpectedReaderOwner'};Set-Acl -LiteralPath $folder -AclObject $acl;Add-Type");
fs.writeFileSync(p,s);
