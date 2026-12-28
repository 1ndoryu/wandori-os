pub mod article;
#[path = "auth/auth.rs"]
pub mod auth;
#[path = "notify/commerce.rs"]
pub mod commerce;
#[path = "notify/commerce_outbox.rs"]
pub mod commerce_outbox;
#[path = "notify/email.rs"]
pub mod email;
pub mod almacen;
pub mod licensing;
pub mod media_svc;
mod note;
#[path = "notify/notification_svc.rs"]
pub mod notification_svc;
#[path = "notify/preferences_svc.rs"]
pub mod preferences_svc;
pub mod product_svc;
pub mod project_svc;
#[path = "auth/session.rs"]
pub mod session;
pub mod settings_svc;
#[path = "auth/totp.rs"]
pub mod totp; // [297A-13] MFA TOTP RFC 6238 (base32 + HMAC-SHA1)
pub mod visibility_svc;
pub mod workspace_overlay_svc;
pub mod workspace_svc;

pub use article::ArticleService;
pub use auth::AuthService;
pub use note::NoteService;
pub use session::SessionService;
