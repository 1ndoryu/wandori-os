use sqlx::PgPool;
use uuid::Uuid;

use crate::errors::AppError;
use crate::models::preferences::{UpdateUserPreferencesRequest, UserPreferences};
use crate::repositories::preferences_repo::PreferencesRepository;
use crate::repositories::settings_repo::SettingsRepository;

pub struct PreferencesService;

/// Valores efectivos de apariencia para el cliente: el campo del usuario si
/// existe, si no el default global (del admin) guardado en `site_settings`.
/// [297A-29] Los defaults del admin son la configuración por defecto del OS;
/// cada usuario puede sobreescribirlos campo a campo (NULL en su fila).
#[must_use]
pub fn resolve_appearance(
    user_prefs: &UserPreferences,
    defaults: &std::collections::HashMap<String, String, impl std::hash::BuildHasher>,
) -> (Option<String>, Option<String>, Option<f64>) {
    let default_scale = defaults
        .get("appearance_scale")
        .and_then(|v| v.parse::<f64>().ok())
        .unwrap_or(1.0);

    let wallpaper = user_prefs.wallpaper.clone().or_else(|| {
        defaults
            .get("appearance_wallpaper")
            .filter(|v| !v.is_empty())
            .cloned()
    });
    let font = user_prefs.font.clone().or_else(|| {
        defaults
            .get("appearance_font")
            .filter(|v| !v.is_empty())
            .cloned()
    });
    let scale = user_prefs.scale.or_else(|| {
        defaults
            .get("appearance_scale")
            .and_then(|v| v.parse::<f64>().ok())
            .filter(|v| *v != 0.0)
    });

    let scale = if scale.unwrap_or(0.0) == 0.0 {
        Some(default_scale)
    } else {
        scale
    };
    (wallpaper, font, scale)
}


/// Tope del JSON de ediciones de iconos por cuenta (matrices 16/24 de un catálogo).
const MAX_ICON_EDITS_BYTES: usize = 1_000_000;

fn validar_matriz_icono(matriz: &serde_json::Value, lado: usize) -> Result<(), AppError> {
    let filas = matriz.as_array().ok_or_else(|| {
        AppError::Validation("Matriz de icono no válida".into())
    })?;
    if filas.len() != lado {
        return Err(AppError::Validation(format!("La matriz debe tener {lado} filas")));
    }
    for fila in filas {
        let texto = fila.as_str().ok_or_else(|| {
            AppError::Validation("Fila de icono no válida".into())
        })?;
        let valida = texto.chars().count() == lado
            && texto.chars().all(|c| matches!(c, '.' | '#' | 'W'));
        if !valida {
            return Err(AppError::Validation("Fila de icono no válida".into()));
        }
    }
    Ok(())
}

/// Valida una edición: identificador y matrices v16/v24 de su lado.
fn validar_edicion_icono(id: &str, edicion: &serde_json::Value) -> Result<(), AppError> {
    if id.is_empty() || id.len() > 64 {
        return Err(AppError::Validation(format!(
            "Identificador de icono no válido: {id}"
        )));
    }
    let campos = edicion.as_object().ok_or_else(|| {
        AppError::Validation(format!("Edición no válida para {id}"))
    })?;
    for (variante, matriz) in campos {
        let lado = match variante.as_str() {
            "v16" => 16,
            "v24" => 24,
            _ => {
                return Err(AppError::Validation(format!(
                    "Variante no válida para {id}: {variante}"
                )));
            }
        };
        validar_matriz_icono(matriz, lado)?;
    }
    Ok(())
}

/// Valida el JSON de ediciones: objeto por icono con matrices v16/v24 de su lado.
pub fn validar_icon_edits(edits: &serde_json::Value) -> Result<(), AppError> {
    let objeto = edits.as_object().ok_or_else(|| {
        AppError::Validation("Las ediciones de iconos deben ser un objeto".into())
    })?;
    let bytes = serde_json::to_string(edits).map_or(usize::MAX, |s| s.len());
    if bytes > MAX_ICON_EDITS_BYTES {
        return Err(AppError::Validation(
            "Las ediciones de iconos superan el tamaño máximo".into(),
        ));
    }
    for (id, edicion) in objeto {
        validar_edicion_icono(id, edicion)?;
    }
    Ok(())
}
impl PreferencesService {
    pub async fn get(pool: &PgPool, user_id: Uuid) -> Result<UserPreferences, AppError> {
        let mut prefs = PreferencesRepository::get(pool, user_id)
            .await?
            .unwrap_or_else(|| UserPreferences {
                user_id,
                theme: "system".to_string(),
                wallpaper: None,
                font: None,
                scale: None,
                revision: 0,
                updated_at: chrono::Utc::now(),
            });

        // Los campos NULL se resuelven contra el default global del admin.
        let defaults = SettingsRepository::get_all(pool).await?;
        let (wallpaper, font, scale) = resolve_appearance(&prefs, &defaults);
        prefs.wallpaper = wallpaper;
        prefs.font = font;
        prefs.scale = scale;
        Ok(prefs)
    }

    pub async fn update(
        pool: &PgPool,
        user_id: Uuid,
        request: UpdateUserPreferencesRequest,
    ) -> Result<UserPreferences, AppError> {
        request
            .validate()
            .map_err(|message| AppError::Validation(message.into()))?;

        let updated = PreferencesRepository::update_if_revision(pool, user_id, &request)
            .await?
            .ok_or_else(|| {
                AppError::Conflict("Las preferencias cambiaron; vuelve a leerlas".into())
            })?;

        // Devolver siempre valores efectivos (con defaults del admin aplicados).
        let defaults = SettingsRepository::get_all(pool).await?;
        let mut effective = updated;
        let (wallpaper, font, scale) = resolve_appearance(&effective, &defaults);
        effective.wallpaper = wallpaper;
        effective.font = font;
        effective.scale = scale;
        Ok(effective)
    }
    /// Ediciones de iconos privadas de la cuenta autenticada.
    pub async fn get_icon_edits(pool: &PgPool, user_id: Uuid) -> Result<serde_json::Value, AppError> {
        Ok(PreferencesRepository::get_icon_edits(pool, user_id).await?)
    }

    /// Guarda las ediciones de iconos de la cuenta tras validar las matrices.
    pub async fn set_icon_edits(pool: &PgPool, user_id: Uuid, edits: serde_json::Value) -> Result<serde_json::Value, AppError> {
        validar_icon_edits(&edits)?;
        PreferencesRepository::set_icon_edits(pool, user_id, &edits).await?;
        Ok(edits)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;

    use super::*;
    use crate::models::preferences::UserPreferences;

    fn prefs(
        wallpaper: Option<String>,
        font: Option<String>,
        scale: Option<f64>,
    ) -> UserPreferences {
        UserPreferences {
            user_id: uuid::Uuid::nil(),
            theme: "system".into(),
            wallpaper,
            font,
            scale,
            revision: 0,
            updated_at: chrono::Utc::now(),
        }
    }

    #[test]
    fn user_values_win_over_admin_defaults() {
        let mut defaults = HashMap::new();
        defaults.insert("appearance_wallpaper".into(), "admin.png".to_string());
        defaults.insert("appearance_font".into(), "mono".to_string());
        defaults.insert("appearance_scale".into(), "1.20".to_string());

        let (w, f, s) = resolve_appearance(
            &prefs(Some("yo.png".into()), Some("sans".into()), Some(1.05)),
            &defaults,
        );
        assert_eq!(w.as_deref(), Some("yo.png"));
        assert_eq!(f.as_deref(), Some("sans"));
        assert_eq!(s, Some(1.05));
    }

    #[test]
    fn null_user_fields_heredan_el_default_del_admin() {
        let mut defaults = HashMap::new();
        defaults.insert("appearance_wallpaper".into(), "admin.png".to_string());
        defaults.insert("appearance_font".into(), "mono".to_string());
        defaults.insert("appearance_scale".into(), "0.90".to_string());

        let (w, f, s) = resolve_appearance(&prefs(None, None, None), &defaults);
        assert_eq!(w.as_deref(), Some("admin.png"));
        assert_eq!(f.as_deref(), Some("mono"));
        assert_eq!(s, Some(0.90));
    }

    #[test]
    fn empty_admin_defaults_fall_back_to_system() {
        let defaults = HashMap::new();
        let (w, f, s) = resolve_appearance(&prefs(None, None, None), &defaults);
        assert_eq!(w, None);
        assert_eq!(f, None);
        assert_eq!(s, Some(1.0));
    }
    #[test]
    fn icon_edits_vacios_y_validos_pasan() {
        assert!(validar_icon_edits(&serde_json::json!({})).is_ok());
        let matriz16 = vec!["................"; 16];
        let edits = serde_json::json!({ "Folder": { "v16": matriz16 } });
        assert!(validar_icon_edits(&edits).is_ok());
    }

    #[test]
    fn icon_edits_invalidos_fallan() {
        let corta = serde_json::json!({ "Folder": { "v16": ["...."] } });
        assert!(validar_icon_edits(&corta).is_err());
        let fila24 = ".".repeat(24);
        let completa = serde_json::json!({ "Folder": { "v24": vec![fila24; 24] } });
        assert!(validar_icon_edits(&completa).is_ok());
        let mala_var = serde_json::json!({ "Folder": { "v32": [] } });
        assert!(validar_icon_edits(&mala_var).is_err());
        assert!(validar_icon_edits(&serde_json::json!([1, 2])).is_err());
    }
}
