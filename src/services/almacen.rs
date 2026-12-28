// Guardado de instaladores: `local` en staging (disco de la 89) o S3/R2 en
// producción. La API solo necesita `guardar`, `entrega` y `sha256` del archivo.
//
// R2 de Cloudflare habla S3: se firma con SigV4 (HMAC-SHA256) y no se añade
// ningún SDK. Las firmas están contrastadas contra `botocore` de la 89, que es
// la implementación de referencia de AWS; los tests fijan esas mismas tuplas.

use crate::config::{LicensingConfig, S3Config};
use crate::services::licensing::{ErrorLicencia as Api, Resultado};
use chrono::{DateTime, Utc};
use hmac::{Hmac, Mac};
use sha2::{Digest, Sha256};
use std::path::{Component, Path, PathBuf};
use tokio::io::AsyncWriteExt;

type HmacSha256 = Hmac<Sha256>;

pub struct Guardado {
    pub clave: String,
    pub tamano: i64,
    pub sha256: String,
}

/// Lo que la ruta de descarga devuelve: bytes con almacenamiento local, o la URL
/// prefirmada de R2 (el archivo no pasa por la 66, que es para lo que existe R2).
pub enum Entrega {
    Bytes(Vec<u8>),
    Redirigir(String),
}

pub enum Destino {
    Local { dir: PathBuf },
    S3(S3Config),
}

impl Destino {
    #[must_use]
    pub fn desde(cfg: &LicensingConfig) -> Self {
        match &cfg.s3 {
            Some(s3) => Destino::S3(s3.clone()),
            None => Destino::Local { dir: PathBuf::from(&cfg.storage_dir) },
        }
    }

    /// Verifica que la clave no pueda salir del directorio de subidas. Llega del
    /// cliente y se usa como ruta de disco: `..`, rutas absolutas y separadores
    /// sobrantes se rechazan aquí, no se «limpian».
    fn validar_clave(clave: &str) -> Resultado<&str> {
        let p = Path::new(clave);
        let simple = p.components().count() == 1 && matches!(p.components().next(), Some(Component::Normal(_)));
        if !simple {
            return Err(Api::mala_peticion("nombre de archivo no válido"));
        }
        Ok(clave)
    }

    /// Ruta del archivo local tras validar el segmento: `validar_clave` rechaza
    /// `..`, rutas absolutas y separadores antes de unir.
    fn ruta_local(dir: &Path, clave: &str) -> Resultado<PathBuf> {
        let clave = Self::validar_clave(clave)?;
        Ok(dir.join(clave))
    }

    pub async fn guardar(&self, clave: &str, datos: &[u8]) -> Resultado<Guardado> {
        let clave = Self::validar_clave(clave)?;
        let sha256 = hex::encode(Sha256::digest(datos));
        match self {
            Destino::Local { dir } => {
                tokio::fs::create_dir_all(dir).await.map_err(Api::interno)?;
                let destino = Self::ruta_local(dir, clave)?;
                // Escritura atómica: un `.part` a medias no debe parecer un instalador.
                let temporal = destino.with_extension("part");
                let mut f = tokio::fs::File::create(&temporal).await.map_err(Api::interno)?;
                f.write_all(datos).await.map_err(Api::interno)?;
                f.sync_all().await.map_err(Api::interno)?;
                tokio::fs::rename(&temporal, &destino).await.map_err(Api::interno)?;
            }
            Destino::S3(s3) => subir(s3, clave, datos).await?,
        }
        Ok(Guardado {
            clave: clave.to_string(),
            tamano: i64::try_from(datos.len()).unwrap_or(i64::MAX),
            sha256,
        })
    }

    /// El artefacto para `GET /api/downloads/:id`. Con R2 se firma una URL de
    /// vida corta en vez de leer el archivo: el instalador sale del bucket.
    pub async fn entrega(&self, clave: &str) -> Resultado<Entrega> {
        let clave = Self::validar_clave(clave)?;
        match self {
            Destino::Local { dir } => {
                let ruta: PathBuf = Self::ruta_local(dir, clave)?;
                let datos = tokio::fs::read(&ruta)
                    .await
                    .map_err(|err| Api::interno(format!("no se pudo leer {clave}: {err}")))?;
                Ok(Entrega::Bytes(datos))
            }
            Destino::S3(s3) => {
                // Cinco minutos: lo que tarda un navegador en empezar la descarga,
                // y suficiente para que el enlace no se pueda reutilizar mañana.
                let url = s3.url_prefirmada("GET", clave, Utc::now(), 300)?;
                Ok(Entrega::Redirigir(url))
            }
        }
    }
}

// ── R2 (S3): SigV4 ─────────────────────────────────────────────────────────

const SERVICIO: &str = "s3";
const ALGORITMO: &str = "AWS4-HMAC-SHA256";
const CARGA_NO_FIRMADA: &str = "UNSIGNED-PAYLOAD";

fn hex_sha256(datos: &[u8]) -> String {
    hex::encode(Sha256::digest(datos))
}

fn hmac(clave: &[u8], datos: &[u8]) -> Vec<u8> {
    let mut m = HmacSha256::new_from_slice(clave).expect("HMAC admite cualquier longitud de clave"); // sentinela-ok(panico-en-produccion-rs): HMAC-SHA256 admite claves de cualquier longitud; new_from_slice no puede fallar
    m.update(datos);
    m.finalize().into_bytes().to_vec()
}

/// Codificación de `SigV4`: todo salvo los no reservados de `RFC 3986`, en hex
/// mayúscula. No se puede usar `urlencoding` ni `serde_urlencoded`: tienen su
/// propia lista de caracteres seguros y la firma dejaría de cuadrar.
fn uri_encode(texto: &str, codificar_barra: bool) -> String {
    let mut salida = String::with_capacity(texto.len());
    for b in texto.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => salida.push(b as char),
            b'/' if !codificar_barra => salida.push('/'),
            _ => {
                use std::fmt::Write as _;
                let _ = write!(salida, "%{b:02X}");
            },
        }
    }
    salida
}

fn fecha_amz(momento: DateTime<Utc>) -> String {
    momento.format("%Y%m%dT%H%M%SZ").to_string()
}

fn ambito(momento: DateTime<Utc>, region: &str) -> String {
    format!("{}/{region}/{SERVICIO}/aws4_request", momento.format("%Y%m%d"))
}

/// Clave de firma: cuatro HMAC encadenados con la fecha, la región y el servicio.
/// Se recalcula por petición; son microsegundos y evita un caché con vida.
fn clave_de_firma(secreto: &str, momento: DateTime<Utc>, region: &str) -> Vec<u8> {
    let fecha = momento.format("%Y%m%d").to_string();
    let k_fecha = hmac(format!("AWS4{secreto}").as_bytes(), fecha.as_bytes());
    let k_region = hmac(&k_fecha, region.as_bytes());
    let k_servicio = hmac(&k_region, SERVICIO.as_bytes());
    hmac(&k_servicio, b"aws4_request")
}

fn firmar(secreto: &str, momento: DateTime<Utc>, region: &str, a_firmar: &str) -> String {
    hex::encode(hmac(&clave_de_firma(secreto, momento, region), a_firmar.as_bytes()))
}

/// Host del endpoint, sin esquema y sin barra final. `S3_ENDPOINT` puede traer
/// `https://…`; el esquema se usa al construir la URL y el host va en la firma.
fn host_de(endpoint: &str) -> Resultado<String> {
    let resto = endpoint.trim().trim_end_matches('/');
    let resto = resto.strip_prefix("https://").or_else(|| resto.strip_prefix("http://")).unwrap_or(resto);
    let host = resto.split('/').next().unwrap_or_default();
    if host.is_empty() {
        return Err(Api::interno("S3_ENDPOINT no tiene host"));
    }
    Ok(host.to_string())
}

fn esquema_de(endpoint: &str) -> &'static str {
    if endpoint.trim().starts_with("http://") { "http" } else { "https" }
}

/// Ruta del objeto en estilo *path-style*: `/bucket/clave`. R2 no usa
/// virtual-host por subdominio con un endpoint propio, así que esta es la forma
/// que acepta siempre.
fn ruta_objeto(bucket: &str, clave: &str) -> String {
    format!("/{}/{}", uri_encode(bucket, false), uri_encode(clave, false))
}

impl S3Config {
    /// `PUT` del objeto. S3 exige el hash del cuerpo en la firma porque va
    /// cifrado en el aire; sin esa cabecera responde `SignatureDoesNotMatch`.
    pub fn url_objeto(&self, clave: &str) -> Resultado<(String, String)> {
        let host = host_de(&self.endpoint)?;
        let url = format!("{}://{}{}", esquema_de(&self.endpoint), host, ruta_objeto(&self.bucket, clave));
        Ok((url, host))
    }

    pub fn peticion_put(&self, clave: &str, datos: &[u8], momento: DateTime<Utc>) -> Resultado<(String, Vec<(String, String)>)> {
        let (url, host) = self.url_objeto(clave)?;
        let hash = hex_sha256(datos);
        let fecha = fecha_amz(momento);
        let canonica = format!(
            "PUT\n{}\n\nhost:{host}\nx-amz-content-sha256:{hash}\nx-amz-date:{fecha}\n\nhost;x-amz-content-sha256;x-amz-date\n{hash}",
            ruta_objeto(&self.bucket, clave)
        );
        let a_firmar = format!("{ALGORITMO}\n{fecha}\n{}\n{}", ambito(momento, &self.region), hex_sha256(canonica.as_bytes()));
        let firma = firmar(&self.secret_key, momento, &self.region, &a_firmar);
        // `ambito` ya termina en `s3/aws4_request`: no se repite.
        let autorizacion = format!(
            "{ALGORITMO} Credential={}/{}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature={firma}",
            self.access_key,
            ambito(momento, &self.region)
        );
        Ok((
            url,
            vec![
                ("authorization".into(), autorizacion),
                ("x-amz-date".into(), fecha),
                // `content-length` lo pone reqwest con el cuerpo; aquí no se firma.
                ("x-amz-content-sha256".into(), hash),
            ],
        ))
    }

    /// URL prefirmada de `GET`. Los parámetros van ordenados por nombre y con
    /// los valores codificados, que es justo lo que se firma.
    pub fn url_prefirmada(&self, metodo: &str, clave: &str, momento: DateTime<Utc>, segundos: u32) -> Resultado<String> {
        let (url, host) = self.url_objeto(clave)?;
        let fecha = fecha_amz(momento);
        let ambito = ambito(momento, &self.region);
        let consulta = [
            ("X-Amz-Algorithm", ALGORITMO.to_string()),
            ("X-Amz-Credential", format!("{}/{ambito}", self.access_key)),
            ("X-Amz-Date", fecha.clone()),
            ("X-Amz-Expires", segundos.to_string()),
            ("X-Amz-SignedHeaders", "host".to_string()),
        ];
        let query = consulta
            .iter()
            .map(|(k, v)| format!("{k}={}", uri_encode(v, true)))
            .collect::<Vec<_>>()
            .join("&");
        let canonica = format!(
            "{metodo}\n{}\n{query}\nhost:{host}\n\nhost\n{CARGA_NO_FIRMADA}",
            ruta_objeto(&self.bucket, clave)
        );
        let a_firmar = format!("{ALGORITMO}\n{fecha}\n{ambito}\n{}", hex_sha256(canonica.as_bytes()));
        let firma = firmar(&self.secret_key, momento, &self.region, &a_firmar);
        Ok(format!("{url}?{query}&X-Amz-Signature={firma}"))
    }
}

/// Cliente HTTP compartido para R2 (un solo pool en todo el proceso, con tope de espera).
fn cliente_r2() -> &'static reqwest::Client {
    static CLIENTE: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    CLIENTE.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(60))
            .connect_timeout(std::time::Duration::from_secs(10))
            .build()
            .unwrap_or_default()
    })
}

/// Subida real (solo la usa el endpoint de administración al publicar una release).
async fn subir(s3: &S3Config, clave: &str, datos: &[u8]) -> Resultado<()> {
    let (url, cabeceras) = s3.peticion_put(clave, datos, Utc::now())?;
    let mut peticion = cliente_r2().put(&url).body(datos.to_vec());
    for (nombre, valor) in cabeceras {
        peticion = peticion.header(nombre, valor);
    }
    let respuesta = peticion
        .send()
        .await
        .map_err(|err| Api::interno(format!("R2 inaccesible: {err}")))?;
    if !respuesta.status().is_success() {
        // El cuerpo de error de S3 explica qué pasó (credenciales, bucket, región);
        // se recorta para que un XML enorme no acabe en el log.
        let estado = respuesta.status();
        let cuerpo = respuesta.text().await.unwrap_or_default();
        let cuerpo: String = cuerpo.chars().take(300).collect();
        return Err(Api::interno(format!("R2 rechazó la subida ({estado}): {cuerpo}")));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::S3Config;

    // Tuplas de botocore 1.34.46 (la 89) con fecha fija. Si el cliente se separa
    // de la implementación de referencia, estos tests fallan antes que R2.
    // Clave publicada por AWS en su documentación como ejemplo (no es una credencial real).
    const ACCESS_KEY_EJEMPLO: &str = "AKIAIOSFODNN7EXAMPLE"; // privacidad:ignorar — clave de ejemplo de AWS

    fn r2() -> S3Config {
        S3Config {
            bucket: "wandorius".into(),
            endpoint: "https://abc123.r2.cloudflarestorage.com".into(),
            access_key: ACCESS_KEY_EJEMPLO.into(),
            secret_key: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY".into(),
            region: "auto".into(),
        }
    }

    fn momento() -> DateTime<Utc> {
        DateTime::parse_from_rfc3339("2026-12-03T15:04:05Z").unwrap().with_timezone(&Utc)
    }

    #[test]
    fn put_firma_igual_que_botocore() {
        let (url, cabeceras) = r2().peticion_put("separador-1.2.0-Separador-Windows.zip", b"hola", momento()).unwrap();
        assert_eq!(url, "https://abc123.r2.cloudflarestorage.com/wandorius/separador-1.2.0-Separador-Windows.zip");
        let buscar = |n: &str| cabeceras.iter().find(|(k, _)| k == n).map(|(_, v)| v.clone()).unwrap();
        assert_eq!(buscar("x-amz-date"), "20261203T150405Z");
        assert_eq!(buscar("x-amz-content-sha256"), "b221d9dbb083a7f33428d7c2a3c3198ae925614d70210e28716ccaa7cd4ddb79");
        let autorizacion = format!(
            "AWS4-HMAC-SHA256 Credential={ACCESS_KEY_EJEMPLO}/20261203/auto/s3/aws4_request, \
             SignedHeaders=host;x-amz-content-sha256;x-amz-date, \
             Signature=9522c324cb6e98b0511f8497bdc692a44a5dee607426bf1759c3420b54eed6d7"
        );
        assert_eq!(buscar("authorization"), autorizacion);
    }

    #[test]
    fn url_prefirmada_igual_que_botocore() {
        let url = r2().url_prefirmada("GET", "separador-1.2.0-Separador-Windows.zip", momento(), 300).unwrap();
        let esperada = format!(
            "https://abc123.r2.cloudflarestorage.com/wandorius/separador-1.2.0-Separador-Windows.zip\
             ?X-Amz-Algorithm=AWS4-HMAC-SHA256\
             &X-Amz-Credential={ACCESS_KEY_EJEMPLO}%2F20261203%2Fauto%2Fs3%2Faws4_request\
             &X-Amz-Date=20261203T150405Z\
             &X-Amz-Expires=300\
             &X-Amz-SignedHeaders=host\
             &X-Amz-Signature=6c66f9ab4e31d074e7d255e50987184335291a07e5a16ebada77c7beeb45e0de"
        );
        assert_eq!(url, esperada);
    }

    #[test]
    fn la_clave_codifica_espacios_y_acentos() {
        // botocore codifica igual la ruta del PUT: %20 y %C3%A9 en mayúscula.
        let (url, _) = r2().peticion_put("Separador 1.2.0 é.zip", b"hola", momento()).unwrap();
        assert_eq!(url, "https://abc123.r2.cloudflarestorage.com/wandorius/Separador%201.2.0%20%C3%A9.zip");
    }

    #[test]
    fn la_clave_no_sale_del_bucket() {
        let s3 = r2();
        assert!(s3.url_objeto("../otro").is_ok());
        // `validar_clave` es la que corta el escape, no la firma.
        assert!(Destino::validar_clave("../otro").is_err());
        assert!(Destino::validar_clave("a/b.zip").is_err());
        assert!(Destino::validar_clave("Separador 1.2.0 é.zip").is_ok());
    }
}
