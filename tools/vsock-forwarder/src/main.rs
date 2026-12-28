// Forwarder HTTP plano del guest: 127.0.0.1:18080 -> vsock CID 2:18081.
//
// glory-harness habla HTTP plano con este proceso (GLORY_URL_* apuntan aqui)
// y el host (ventana de la Terminal) traduce cada peticion al relay
// /api/llm-relay, que es quien sale al proveedor por HTTPS. Un request por
// conexion: se lee la peticion completa (cabecera + content-length), se
// reenvia tal cual por vsock, se cierra el envio propio (EOF para el host)
// y se devuelve la respuesta hasta EOF del host.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::os::unix::io::AsRawFd;

const ESCUCHA: &str = "127.0.0.1:18080";
const PUERTO_VSOCK: u32 = 18081;
const CID_HOST: u32 = 2;
const TOPE_CABECERA: usize = 64 * 1024;
const TOPE_CUERPO: usize = 1024 * 1024;

fn conectar_vsock() -> Option<std::fs::File> {
    // SAFETY: socket/connect/close de libc sobre un sockaddr_vm propio (zeroed + campos); el fd se comprueba antes de usarlo y solo se envuelve en File si connect tuvo exito.
    unsafe {
        let fd = libc::socket(libc::AF_VSOCK, libc::SOCK_STREAM, 0);
        if fd < 0 {
            return None;
        }
        let mut dir: libc::sockaddr_vm = std::mem::zeroed();
        dir.svm_family = libc::AF_VSOCK as libc::sa_family_t;
        dir.svm_port = PUERTO_VSOCK;
        dir.svm_cid = CID_HOST;
        let r = libc::connect(
            fd,
            &dir as *const libc::sockaddr_vm as *const libc::sockaddr,
            std::mem::size_of::<libc::sockaddr_vm>() as libc::socklen_t,
        );
        if r != 0 {
            libc::close(fd);
            return None;
        }
        use std::os::unix::io::FromRawFd;
        Some(std::fs::File::from_raw_fd(fd))
    }
}

fn leer_hasta(fs: &mut TcpStream, buf: &mut Vec<u8>, marca: &[u8]) -> bool {
    let mut tmp = [0u8; 8192];
    while !contiene(buf, marca) {
        if buf.len() > TOPE_CABECERA {
            return false;
        }
        match fs.read(&mut tmp) {
            Ok(0) => return false,
            Ok(n) => buf.extend_from_slice(&tmp[..n]),
            Err(_) => return false,
        }
    }
    true
}

fn contiene(buf: &[u8], marca: &[u8]) -> bool {
    buf.windows(marca.len()).any(|w| w == marca)
}

fn content_length(cabecera: &[u8]) -> usize {
    let texto = String::from_utf8_lossy(cabecera).to_lowercase();
    for linea in texto.lines() {
        if let Some(v) = linea.strip_prefix("content-length:") {
            return v.trim().parse().unwrap_or(0);
        }
    }
    0
}

fn atender(mut cliente: TcpStream) {
    let mut datos: Vec<u8> = Vec::new();
    if !leer_hasta(&mut cliente, &mut datos, b"\r\n\r\n") {
        return;
    }
    let Some(pos) = datos.windows(4).position(|w| w == b"\r\n\r\n") else {
        return;
    };
    let pos = pos + 4;
    let cabecera: Vec<u8> = datos[..pos].to_vec();
    let mut cuerpo: Vec<u8> = datos[pos..].to_vec();
    let falta = content_length(&cabecera);
    if falta > TOPE_CUERPO {
        return;
    }
    let mut tmp = [0u8; 8192];
    while cuerpo.len() < falta {
        match cliente.read(&mut tmp) {
            Ok(0) => break,
            Ok(n) => cuerpo.extend_from_slice(&tmp[..n]),
            Err(_) => return,
        }
    }
    cuerpo.truncate(falta);

    let Some(mut canal) = conectar_vsock() else {
        // sin vsock no hay respuesta real: se intenta el 502 y se cierra igual (si el cliente ya cerro, da igual).
        if cliente.write_all(b"HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n").is_err() {
            return;
        }
        return;
    };
    if canal.write_all(&cabecera).is_err() || canal.write_all(&cuerpo).is_err() {
        return;
    }
    let _ = canal.flush();
    let fd = canal.as_raw_fd();
    // SAFETY: fd es el socket abierto por conectar_vsock y sigue vivo: `canal` no se ha movido ni cerrado.
    unsafe { libc::shutdown(fd, libc::SHUT_WR) };
    let mut resto = [0u8; 8192];
    loop {
        match canal.read(&mut resto) {
            Ok(0) => break,
            Ok(n) => {
                if cliente.write_all(&resto[..n]).is_err() {
                    break;
                }
            }
            Err(_) => break,
        }
    }
}

fn main() {
    let Ok(oyente) = TcpListener::bind(ESCUCHA) else {
        eprintln!("vsock-forwarder: no se pudo escuchar en {ESCUCHA}");
        std::process::exit(1);
    };
    for flujo in oyente.incoming() {
        match flujo {
            Ok(cliente) => {
                std::thread::spawn(move || atender(cliente));
            }
            Err(_) => continue,
        }
    }
}
