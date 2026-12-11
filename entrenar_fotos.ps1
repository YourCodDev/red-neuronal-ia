param([int]$Minutos = 120)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$origen = 'http://localhost:8766'
$log = 'C:\IA\entrenamiento_log.json'
$agente = 'ProyectoIAPersonal/1.0 (uso educativo, un solo usuario; sin fines comerciales)'

$bloqueadas = '\b(porn|xxx|nudes?|naked|sex|erotic|hentai|fetish|escort|nsfw|genitals?|penis|vagina|breasts?|boobs?|strippers?|striptease|orgasms?|masturbat\w*)\b'

$categorias = @(
    @{ n = 'es una casa'; terminos = @('house exterior', 'family home', 'residential house', 'suburban house', 'house clipart', 'house icon', 'house cartoon') },
    @{ n = 'es un carro'; terminos = @('car', 'sedan car', 'car on road', 'car parked street', 'car clipart', 'car icon', 'cartoon car') },
    @{ n = 'un circulo'; terminos = @('circle shape', 'round sign', 'circular object', 'circle pattern', 'circle clipart', 'circle icon') },
    @{ n = 'un cuadrado'; terminos = @('square shape', 'square tile', 'checkerboard square', 'square pattern', 'square clipart', 'square icon') },
    @{ n = 'un arbol'; terminos = @('tree', 'oak tree', 'forest tree', 'tree landscape', 'tree clipart', 'tree icon', 'cartoon tree') },
    @{ n = 'es un perro'; terminos = @('dog', 'puppy', 'dog breed', 'dog outdoors', 'dog clipart', 'dog icon', 'cartoon dog') },
    @{ n = 'es un gato'; terminos = @('cat', 'kitten', 'domestic cat', 'cat sitting', 'cat clipart', 'cat icon', 'cartoon cat') },
    @{ n = 'es una bicicleta'; terminos = @('bicycle', 'mountain bike', 'road bicycle', 'bicycle parked', 'bicycle clipart', 'bicycle icon') },
    @{ n = 'es una flor'; terminos = @('flower', 'rose flower', 'sunflower', 'flower garden', 'flower clipart', 'flower icon', 'cartoon flower') },
    @{ n = 'es un avion'; terminos = @('airplane', 'jet aircraft', 'passenger plane', 'airplane sky', 'airplane clipart', 'airplane icon', 'cartoon airplane') },
    @{ n = 'es una silla'; terminos = @('chair', 'wooden chair', 'office chair', 'chair furniture', 'chair clipart', 'chair icon') },
    @{ n = 'es una montaña'; terminos = @('mountain landscape', 'mountain peak', 'mountain range', 'mountain clipart', 'mountain icon') },
    @{ n = 'es una playa'; terminos = @('beach', 'ocean beach', 'sandy beach', 'beach shore', 'beach clipart', 'beach icon') },
    @{ n = 'es un barco'; terminos = @('boat', 'sailboat', 'ship', 'fishing boat', 'boat clipart', 'boat icon', 'cartoon boat') },
    @{ n = 'es una guitarra'; terminos = @('guitar', 'acoustic guitar', 'electric guitar', 'guitar instrument', 'guitar clipart', 'guitar icon', 'cartoon guitar') }
)

function Escribir-Log($datos) {
    try { $datos | ConvertTo-Json -Depth 5 | Set-Content -Path $log -Encoding UTF8 } catch {}
}

function Imagen-A-Puntos([byte[]]$bytes) {
    $ms = New-Object System.IO.MemoryStream(, $bytes)
    try {
        $img = [System.Drawing.Image]::FromStream($ms)
    }
    catch { $ms.Dispose(); return $null }
    try {
        $lado = [Math]::Min($img.Width, $img.Height)
        $x = [int](($img.Width - $lado) / 2)
        $y = [int](($img.Height - $lado) / 2)
        $bmp = New-Object System.Drawing.Bitmap(20, 20)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.DrawImage($img, (New-Object System.Drawing.Rectangle(0, 0, 20, 20)), (New-Object System.Drawing.Rectangle($x, $y, $lado, $lado)), [System.Drawing.GraphicsUnit]::Pixel)
        $g.Dispose()
        $salida = New-Object System.Collections.Generic.List[byte]
        for ($yy = 0; $yy -lt 20; $yy++) {
            for ($xx = 0; $xx -lt 20; $xx++) {
                $px = $bmp.GetPixel($xx, $yy)
                $salida.Add($px.R); $salida.Add($px.G); $salida.Add($px.B)
            }
        }
        $bmp.Dispose()
        return [Convert]::ToBase64String($salida.ToArray())
    }
    finally { $img.Dispose(); $ms.Dispose() }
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

function Escapar-Json([string]$s) {
    return $s -replace '\\', '\\\\' -replace '"', '\"'
}

function Guardar-FotosNuevas($entradas) {
    if ($entradas.Count -eq 0) { return }
    $texto = (Invoke-WebRequest -Uri "$origen/memoria" -UseBasicParsing -TimeoutSec 30).Content
    $m = [regex]::Match($texto, '"fotos"\s*:\s*\[')
    if (-not $m.Success) { throw "no encontre el arreglo de fotos en memoria.json" }
    $aperturaIdx = $m.Index + $m.Length - 1
    $cierreIdx = Buscar-CierreArreglo $texto $aperturaIdx
    if ($cierreIdx -lt 0) { throw "no encontre el cierre del arreglo de fotos" }
    $nuevasPartes = $entradas | ForEach-Object { '{"n":"' + (Escapar-Json $_.n) + '","p":"' + $_.p + '"}' }
    $nuevoTexto = [string]::Join(',', $nuevasPartes)
    $vacio = ($cierreIdx - $aperturaIdx) -eq 1
    $insercion = if ($vacio) { $nuevoTexto } else { ',' + $nuevoTexto }
    $resultado = $texto.Substring(0, $cierreIdx) + $insercion + $texto.Substring($cierreIdx)
    Invoke-WebRequest -Uri "$origen/memoria" -Method Post -Body $resultado -ContentType 'application/json' -Headers @{ 'Origin' = $origen } -UseBasicParsing -TimeoutSec 30 | Out-Null
}

$inicio = Get-Date
$fin = $inicio.AddMinutes($Minutos)
$total = 0
$errores = 0
$bloqueadasN = 0
$pausas429 = 0
$porCategoria = @{}
$vistos = New-Object System.Collections.Generic.HashSet[string]
$buffer = New-Object System.Collections.Generic.List[object]

Escribir-Log @{ inicio = $inicio.ToString('o'); fin = $fin.ToString('o'); total = 0; errores = 0; bloqueadas = 0; pausas429 = 0; porCategoria = @{}; activo = $true }

while ((Get-Date) -lt $fin) {
    $cat = $categorias | Get-Random
    $termino = $cat.terminos | Get-Random
    try {
        $busqueda = "filetype:bitmap $termino"
        $uri = "https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=$([uri]::EscapeDataString($busqueda))&gsrnamespace=6&gsrlimit=15&prop=imageinfo&iiprop=url%7Csize%7Cmime&iiurlwidth=200"
        $resp = Invoke-RestMethod -Uri $uri -Headers @{ 'User-Agent' = $agente } -TimeoutSec 20
        $paginas = @()
        if ($resp.query.pages) { $paginas = $resp.query.pages.PSObject.Properties.Value }
        foreach ($p in $paginas) {
            if ((Get-Date) -ge $fin) { break }
            $info = $p.imageinfo[0]
            if (-not $info) { continue }
            if ($info.mime -notmatch '^image/(jpeg|png)$') { continue }
            if ($info.width -lt 150 -or $info.height -lt 150) { continue }
            $url = $info.thumburl
            if (-not $url -or $vistos.Contains($url)) { continue }
            [void]$vistos.Add($url)
            if ($p.title -match $bloqueadas) { $bloqueadasN++; continue }
            try {
                $r = Invoke-WebRequest -Uri $url -Headers @{ 'User-Agent' = $agente } -UseBasicParsing -TimeoutSec 15
                if ($r.StatusCode -eq 429) {
                    $errores++; $pausas429++
                    Start-Sleep -Seconds 30
                    continue
                }
                $bytes = $r.Content
                $puntos = Imagen-A-Puntos $bytes
                if ($puntos) {
                    $buffer.Add(@{ n = $cat.n; p = $puntos })
                    $total++
                    if (-not $porCategoria.ContainsKey($cat.n)) { $porCategoria[$cat.n] = 0 }
                    $porCategoria[$cat.n]++
                }
            }
            catch {
                $errores++
                if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 429) {
                    $pausas429++
                    Start-Sleep -Seconds 30
                }
            }
            Start-Sleep -Milliseconds 500
        }
    }
    catch {
        $errores++
        Start-Sleep -Seconds 2
    }

    if ($buffer.Count -ge 15) {
        try { Guardar-FotosNuevas $buffer; $buffer.Clear() } catch { $errores++ }
    }
    Escribir-Log @{ inicio = $inicio.ToString('o'); fin = $fin.ToString('o'); total = $total; errores = $errores; bloqueadas = $bloqueadasN; pausas429 = $pausas429; porCategoria = $porCategoria; activo = $true }
}

if ($buffer.Count -gt 0) {
    try { Guardar-FotosNuevas $buffer; $buffer.Clear() } catch { $errores++ }
}
Escribir-Log @{ inicio = $inicio.ToString('o'); fin = $fin.ToString('o'); total = $total; errores = $errores; bloqueadas = $bloqueadasN; pausas429 = $pausas429; porCategoria = $porCategoria; activo = $false }
Write-Host "Listo. Fotos nuevas: $total"
