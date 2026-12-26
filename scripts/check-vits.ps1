# Validate files exported by check-deep.cjs against upstream Valentina schemas.
param([string] $FixtureDir = '.studio3/deep')
$ErrorActionPreference='Stop'
foreach($item in @(@('v0.3.3.xsd','size3.vit'),@('v0.6.2.xsd','size6.vit'))){
 $config = [System.Xml.XmlReaderSettings]::new()
 $config.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
 $config.XmlResolver = $null
 $config.ValidationType = [System.Xml.ValidationType]::Schema
 $config.Schemas.XmlResolver = $null
 $null=$config.Schemas.Add($null,(Resolve-Path -LiteralPath (Join-Path $FixtureDir $item[0])).Path)
 $reader = [System.Xml.XmlReader]::Create((Resolve-Path -LiteralPath (Join-Path $FixtureDir $item[1])).Path,$config)
 try {
  $found=$false
  while($reader.Read()){
   if($reader.Name -eq 'm' -and $reader.GetAttribute('name') -eq 'bust_circ' -and $reader.GetAttribute('value') -eq '1020'){$found=$true}
  }
  if(!$found){throw 'Incorrect measurement'}
  Write-Output ($item[0]+' passed')
 } finally {$reader.Close()}
}
