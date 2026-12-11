param([int]$Puerto = 8766, [switch]$SinNavegador)
$ErrorActionPreference = 'Stop'
$carpeta = $PSScriptRoot
$origen = "http://localhost:$Puerto"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$publicos = @{
    'index.html' = 'text/html'; 'estilo.css' = 'text/css'; 'datos.js' = 'text/javascript'
    'red.js' = 'text/javascript'; 'razon.js' = 'text/javascript'; 'aprende.js' = 'text/javascript'
    'vista.js' = 'text/javascript'; 'buscar.js' = 'text/javascript'; 'palabras.js' = 'text/javascript'; 'pdftexto.js' = 'text/javascript'; 'imagenes.js' = 'text/javascript'; 'deducir.js' = 'text/javascript'; 'vectores.js' = 'text/javascript'; 'intencion.js' = 'text/javascript'; 'visual.js' = 'text/javascript'; 'autoaprender.js' = 'text/javascript'
}
$memoria = Join-Path $carpeta 'memoria.json'
$libros = Join-Path $carpeta 'libros'
New-Item -ItemType Directory -Force $libros | Out-Null

Add-Type -AssemblyName System.Web.Extensions
Add-Type -AssemblyName System.Net.Http
$json = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$json.MaxJsonLength = [int]::MaxValue

$servidor = New-Object System.Net.HttpListener
$servidor.Prefixes.Add("$origen/")
try { $servidor.Start() }
catch {
    Write-Host "No pude abrir el puerto $Puerto (quiza ya esta abierta en otra ventana)."
    if (-not $SinNavegador) { Start-Process "$origen/" }
    exit 1
}
Write-Host "Tu IA esta en $origen  -  Deja esta ventana abierta mientras la usas."
if (-not $SinNavegador) { Start-Process "$origen/" }

function Send-Texto($res, [int]$codigo, [string]$tipo, [string]$texto) {
    $bytes = $utf8.GetBytes($texto)
    $res.StatusCode = $codigo
    $res.ContentType = "$tipo; charset=utf-8"
    $res.Headers.Add('Cache-Control', 'no-store')
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
}

function Send-Bytes($res, [int]$codigo, [string]$tipo, [byte[]]$bytes) {
    $res.StatusCode = $codigo
    $res.ContentType = $tipo
    $res.Headers.Add('Cache-Control', 'no-store')
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
}

function Buscar-CierreArreglo([string]$texto, [int]$desdeApertura) {
    $profundidad = 0
    $dentroCadena = $false
    for ($i = $desdeApertura; $i -lt $texto.Length; $i++) {
        $c = $texto[$i]
        if ($dentroCadena) {
            if ($c -eq '\') { $i++; continue }
            if ($c -eq '"') { $dentroCadena = $false }
            continue
        }
        if ($c -eq '"') { $dentroCadena = $true; continue }
        if ($c -eq '[') { $profundidad++ }
        elseif ($c -eq ']') {
            $profundidad--
            if ($profundidad -eq 0) { return $i }
        }
    }
    return -1
}

function Contenido-Fotos([string]$texto) {
    $m = [regex]::Match($texto, '"fotos"\s*:\s*\[')
    if (-not $m.Success) { return $null }
    $apertura = $m.Index + $m.Length - 1
    $cierre = Buscar-CierreArreglo $texto $apertura
    if ($cierre -lt 0) { return $null }
    return $texto.Substring($apertura + 1, $cierre - $apertura - 1)
}

function Fusionar-Fotos([string]$cuerpoNuevo) {
    if (-not (Test-Path $memoria)) { return $cuerpoNuevo }
    $fotosNuevas = Contenido-Fotos $cuerpoNuevo
    if ($null -eq $fotosNuevas) { return $cuerpoNuevo }
    $textoViejo = [IO.File]::ReadAllText($memoria, $utf8)
    $fotosViejas = Contenido-Fotos $textoViejo
    if ($null -eq $fotosViejas -or $fotosViejas.Trim() -eq '') { return $cuerpoNuevo }
    $vistas = New-Object System.Collections.Generic.HashSet[string]
    $union = New-Object System.Collections.Generic.List[string]
    foreach ($bloque in [regex]::Split($fotosNuevas, '(?<=\}),(?=\{"n":")')) {
        $b = $bloque.Trim()
        if ($b -eq '') { continue }
        if ($vistas.Add($b)) { $union.Add($b) }
    }
    foreach ($bloque in [regex]::Split($fotosViejas, '(?<=\}),(?=\{"n":")')) {
        $b = $bloque.Trim()
        if ($b -eq '') { continue }
        if ($vistas.Add($b)) { $union.Add($b) }
    }
    if ($union.Count -eq 0) { return $cuerpoNuevo }
    $fotosUnidas = [string]::Join(',', $union)
    $m = [regex]::Match($cuerpoNuevo, '"fotos"\s*:\s*\[')
    $apertura = $m.Index + $m.Length - 1
    $cierre = Buscar-CierreArreglo $cuerpoNuevo $apertura
    return $cuerpoNuevo.Substring(0, $apertura + 1) + $fotosUnidas + $cuerpoNuevo.Substring($cierre)
}

$clienteWeb = New-Object System.Net.Http.HttpClient
$clienteWeb.Timeout = [TimeSpan]::FromSeconds(15)
$clienteWeb.DefaultRequestHeaders.UserAgent.ParseAdd('Mozilla/5.0 (IA personal; busqueda para un solo usuario)')
function Invoke-Proxy($res, [string]$url) {
    $referer = $req.Headers['Referer']
    if (-not $referer -or -not $referer.StartsWith($origen)) {
        Send-Texto $res 403 'text/plain' 'solo esta pagina puede usar el proxy'
        return
    }
    $destino = $null
    if (-not [Uri]::TryCreate($url, [UriKind]::Absolute, [ref]$destino) -or $destino.Scheme -notin @('http', 'https')) {
        Send-Texto $res 400 'text/plain' 'url no valida'
        return
    }
    try {
        $r = $clienteWeb.GetAsync($destino).GetAwaiter().GetResult()
        $bytes = $r.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
        $tipo = $r.Content.Headers.ContentType
        Send-Bytes $res ([int]$r.StatusCode) $(if ($tipo) { $tipo.ToString() } else { 'application/octet-stream' }) $bytes
    }
    catch {
        Send-Texto $res 502 'text/plain' "no pude traer esa pagina: $_"
    }
}

while ($servidor.IsListening) {
    $ctx = $servidor.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response
    try {
        $ruta = $req.Url.AbsolutePath.TrimStart('/')
        if ($ruta -eq '') { $ruta = 'index.html' }

        if ($req.HttpMethod -eq 'GET' -and $publicos.ContainsKey($ruta)) {
            Send-Texto $res 200 $publicos[$ruta] ([IO.File]::ReadAllText((Join-Path $carpeta $ruta), $utf8))
        }
        elseif ($req.HttpMethod -eq 'GET' -and $ruta -eq 'memoria') {
            $texto = '{}'
            if (Test-Path $memoria) { $texto = [IO.File]::ReadAllText($memoria, $utf8) }
            Send-Texto $res 200 'application/json' $texto
        }
        elseif ($req.HttpMethod -eq 'GET' -and $ruta -eq 'proxy') {
            Invoke-Proxy $res $req.QueryString['url']
        }
        elseif ($req.HttpMethod -eq 'GET' -and $ruta -eq 'libros') {
            $textos = @(Get-ChildItem $libros -Filter *.txt -File | ForEach-Object {
                    @{ nombre = $_.Name; texto = [IO.File]::ReadAllText($_.FullName) }
                })
            $lista = [object[]]$textos
            Send-Texto $res 200 'application/json' ($json.Serialize($lista))
        }
        elseif ($req.HttpMethod -eq 'POST' -and $req.Headers['Origin'] -eq $origen) {
            $cuerpo = (New-Object IO.StreamReader($req.InputStream, $utf8)).ReadToEnd()
            if ($ruta -eq 'memoria' -and $cuerpo.StartsWith('{') -and $cuerpo.EndsWith('}')) {
                $cuerpo = Fusionar-Fotos $cuerpo
                [IO.File]::WriteAllText("$memoria.tmp", $cuerpo, $utf8)
                if (Test-Path $memoria) { Copy-Item $memoria (Join-Path $carpeta 'memoria.respaldo.json') -Force }
                Move-Item "$memoria.tmp" $memoria -Force
                Send-Texto $res 200 'text/plain' 'ok'
            }
            elseif ($ruta -eq 'libro' -and $cuerpo.IndexOf("`n") -ge 0) {
                $corte = $cuerpo.IndexOf("`n")
                $nombre = ($cuerpo.Substring(0, $corte) -replace '[^\p{L}\p{N} _-]', '').Trim()
                if (-not $nombre) { $nombre = 'documento' }
                if ($nombre.Length -gt 60) { $nombre = $nombre.Substring(0, 60) }
                $destino = Join-Path $libros "$nombre.txt"
                [IO.File]::AppendAllText($destino, $cuerpo.Substring($corte + 1) + "`r`n`r`n", $utf8)
                Send-Texto $res 200 'text/plain' 'ok'
            }
            elseif ($ruta -eq 'diario') {
                $linea = (Get-Date -Format 'yyyy-MM-dd HH:mm') + '  ' + $cuerpo + "`r`n"
                [IO.File]::AppendAllText((Join-Path $carpeta 'diario.txt'), $linea, $utf8)
                Send-Texto $res 200 'text/plain' 'ok'
            }
            else { Send-Texto $res 400 'text/plain' 'peticion no valida' }
        }
        else { Send-Texto $res 404 'text/plain' 'no existe' }
    }
    catch {
        Write-Host "Error: $_"
        try { Send-Texto $res 500 'text/plain' 'error' } catch {}
    }
    finally { try { $res.Close() } catch {} }
}
