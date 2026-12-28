#[path = "persistence/analytics_repo.rs"]
pub mod analytics_repo;
#[path = "persistence/article.rs"]
pub mod article;
pub mod auth_audit_repo;
pub mod auth_token_repo;
pub mod commerce_repo;
pub mod licensing_repo;
#[path = "persistence/media_repo.rs"]
pub mod media_repo;
#[path = "persistence/note.rs"]
mod note;
pub mod notification_repo;
pub mod preferences_repo;
#[path = "persistence/product_repo.rs"]
pub mod product_repo;
#[path = "persistence/project_repo.rs"]
pub mod project_repo;
pub mod resource_repo;
pub mod settings_repo;
mod user;
pub mod workspace_overlay_repo;
pub mod workspace_repo;

pub use article::ArticleRepository;
pub use note::NoteRepository;
pub use resource_repo::ResourceRepository;
pub use user::UserRepository;

/// Comprobación de vida de la base para `/api/health/ready` (el tope de espera lo pone el handler).
pub async fn ping(bd: &sqlx::PgPool) -> Result<(), sqlx::Error> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    sqlx::query("SELECT 1").execute(bd).await.map(|_| ())
}
