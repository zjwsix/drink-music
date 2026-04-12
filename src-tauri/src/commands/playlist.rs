use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha1::{Digest, Sha1};
use tauri::AppHandle;

use crate::commands::settings::load_settings;
use crate::models::error::{AppError, ErrorPayload};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Playlist {
    pub id: String,
    pub name: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PlaylistTrack {
    pub id: String,
    pub playlist_id: String,
    pub track_uid: String,
    pub track_json: Value,
    pub position: i64,
    pub created_at: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DeletedPayload {
    pub id: String,
    pub deleted: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct RemovedPayload {
    pub removed: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MovedPayload {
    pub moved: bool,
}

fn now_ts() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn app_db_path(app: &AppHandle) -> Result<PathBuf, AppError> {
    let settings = load_settings(app)?;
    let dir = PathBuf::from(settings.cache_dir);
    fs::create_dir_all(&dir).map_err(|e| AppError::Internal(e.to_string()))?;
    let mut target_db = dir.clone();
    target_db.push("app.db");

    if !target_db.exists() {
        let mut legacy = app
            .path_resolver()
            .app_data_dir()
            .ok_or_else(|| AppError::Internal("app_data_dir unavailable".into()))?;
        legacy.push("drink-music");
        legacy.push("data");
        legacy.push("app.db");
        if legacy.exists() {
            fs::copy(&legacy, &target_db).map_err(|e| AppError::Internal(e.to_string()))?;
        }
    }

    Ok(target_db)
}

fn init_schema(conn: &Connection) -> Result<(), AppError> {
    conn.execute_batch(
        r#"
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS app_meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS playlists (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          is_deleted INTEGER NOT NULL DEFAULT 0,
          CHECK(length(trim(name)) > 0)
        );

        CREATE INDEX IF NOT EXISTS idx_playlists_updated_at
        ON playlists(updated_at DESC);

        CREATE TABLE IF NOT EXISTS playlist_tracks (
          id TEXT PRIMARY KEY,
          playlist_id TEXT NOT NULL,
          track_uid TEXT NOT NULL,
          track_json TEXT NOT NULL,
          position INTEGER NOT NULL,
          created_at INTEGER NOT NULL,
          FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
          UNIQUE(playlist_id, track_uid)
        );

        CREATE INDEX IF NOT EXISTS idx_playlist_tracks_playlist_pos
        ON playlist_tracks(playlist_id, position ASC);
        "#,
    )
    .map_err(|e| AppError::Internal(e.to_string()))?;

    conn.execute(
        "INSERT OR IGNORE INTO app_meta(key, value) VALUES('schema_version', '1')",
        [],
    )
    .map_err(|e| AppError::Internal(e.to_string()))?;
    Ok(())
}

fn open_conn(app: &AppHandle) -> Result<Connection, AppError> {
    let db_path = app_db_path(app)?;
    let conn = Connection::open(db_path).map_err(|e| AppError::Internal(e.to_string()))?;
    init_schema(&conn)?;
    Ok(conn)
}

fn normalize_playlist_name(name: &str) -> Result<String, AppError> {
    let n = name.trim();
    if n.is_empty() || n.chars().count() > 64 {
        return Err(AppError::Business {
            code: "PLAYLIST_INVALID_PARAM".into(),
            message: "playlist name length must be 1..64".into(),
        });
    }
    let cleaned: String = n.chars().filter(|c| !c.is_control()).collect();
    if cleaned.trim().is_empty() {
        return Err(AppError::Business {
            code: "PLAYLIST_INVALID_PARAM".into(),
            message: "playlist name is invalid".into(),
        });
    }
    Ok(cleaned)
}

fn ensure_playlist_exists(conn: &Connection, playlist_id: &str) -> Result<(), AppError> {
    let exists: Option<i64> = conn
        .query_row(
            "SELECT 1 FROM playlists WHERE id=?1 AND is_deleted=0",
            [playlist_id],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| AppError::Internal(e.to_string()))?;
    if exists.is_none() {
        return Err(AppError::Business {
            code: "PLAYLIST_NOT_FOUND".into(),
            message: "playlist not found".into(),
        });
    }
    Ok(())
}

fn ensure_playlist_name_unique(
    conn: &Connection,
    name: &str,
    exclude_id: Option<&str>,
) -> Result<(), AppError> {
    let sql = if exclude_id.is_some() {
        "SELECT 1 FROM playlists WHERE is_deleted=0 AND name = ?1 COLLATE NOCASE AND id <> ?2"
    } else {
        "SELECT 1 FROM playlists WHERE is_deleted=0 AND name = ?1 COLLATE NOCASE"
    };
    let exists: Option<i64> = if let Some(exclude) = exclude_id {
        conn.query_row(sql, params![name, exclude], |row| row.get(0))
            .optional()
            .map_err(|e| AppError::Internal(e.to_string()))?
    } else {
        conn.query_row(sql, [name], |row| row.get(0))
            .optional()
            .map_err(|e| AppError::Internal(e.to_string()))?
    };
    if exists.is_some() {
        return Err(AppError::Business {
            code: "PLAYLIST_NAME_CONFLICT".into(),
            message: "playlist name already exists".into(),
        });
    }
    Ok(())
}

fn value_text(v: &Value, key: &str) -> String {
    v.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or("")
        .to_string()
}

fn calc_track_uid(item: &Value) -> String {
    let source = value_text(item, "source");
    let song_name = value_text(item, "song_name");
    let singers = value_text(item, "singers");
    let album = value_text(item, "album");
    let download_url = value_text(item, "download_url");
    let key = format!(
        "{}|{}|{}|{}|{}",
        source, song_name, singers, album, download_url
    );
    let mut hasher = Sha1::new();
    hasher.update(key.as_bytes());
    let bytes = hasher.finalize();
    format!("{:x}", bytes)
}

#[tauri::command]
pub fn playlist_list(app: AppHandle) -> Result<Vec<Playlist>, ErrorPayload> {
    let conn = open_conn(&app).map_err(|e| e.payload())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, name, created_at, updated_at
             FROM playlists
             WHERE is_deleted=0
             ORDER BY updated_at DESC, created_at DESC",
        )
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(Playlist {
                id: row.get(0)?,
                name: row.get(1)?,
                created_at: row.get(2)?,
                updated_at: row.get(3)?,
            })
        })
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row.map_err(|e| AppError::Internal(e.to_string()).payload())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn playlist_create(app: AppHandle, name: String) -> Result<Playlist, ErrorPayload> {
    let name = normalize_playlist_name(&name).map_err(|e| e.payload())?;
    let conn = open_conn(&app).map_err(|e| e.payload())?;
    ensure_playlist_name_unique(&conn, &name, None).map_err(|e| e.payload())?;
    let ts = now_ts();
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO playlists(id, name, created_at, updated_at, is_deleted) VALUES(?1, ?2, ?3, ?4, 0)",
        params![id, name, ts, ts],
    )
    .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    Ok(Playlist {
        id,
        name,
        created_at: ts,
        updated_at: ts,
    })
}

#[tauri::command]
pub fn playlist_rename(app: AppHandle, id: String, name: String) -> Result<Playlist, ErrorPayload> {
    let name = normalize_playlist_name(&name).map_err(|e| e.payload())?;
    let conn = open_conn(&app).map_err(|e| e.payload())?;
    ensure_playlist_exists(&conn, &id).map_err(|e| e.payload())?;
    ensure_playlist_name_unique(&conn, &name, Some(id.as_str())).map_err(|e| e.payload())?;
    let ts = now_ts();
    conn.execute(
        "UPDATE playlists SET name=?1, updated_at=?2 WHERE id=?3 AND is_deleted=0",
        params![name, ts, id],
    )
    .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    let (name, created_at, updated_at): (String, i64, i64) = conn
        .query_row(
            "SELECT name, created_at, updated_at FROM playlists WHERE id=?1 AND is_deleted=0",
            [id.as_str()],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    Ok(Playlist {
        id,
        name,
        created_at,
        updated_at,
    })
}

#[tauri::command]
pub fn playlist_delete(app: AppHandle, id: String) -> Result<DeletedPayload, ErrorPayload> {
    let conn = open_conn(&app).map_err(|e| e.payload())?;
    ensure_playlist_exists(&conn, &id).map_err(|e| e.payload())?;
    conn.execute("DELETE FROM playlists WHERE id=?1", [id.as_str()])
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    Ok(DeletedPayload { id, deleted: true })
}

#[tauri::command]
pub fn playlist_tracks(
    app: AppHandle,
    playlist_id: String,
) -> Result<Vec<PlaylistTrack>, ErrorPayload> {
    let conn = open_conn(&app).map_err(|e| e.payload())?;
    ensure_playlist_exists(&conn, &playlist_id).map_err(|e| e.payload())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, playlist_id, track_uid, track_json, position, created_at
             FROM playlist_tracks
             WHERE playlist_id=?1
             ORDER BY position ASC, created_at ASC",
        )
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    let rows = stmt
        .query_map([playlist_id.as_str()], |row| {
            let raw: String = row.get(3)?;
            let parsed: Value = serde_json::from_str(&raw).unwrap_or(Value::Null);
            Ok(PlaylistTrack {
                id: row.get(0)?,
                playlist_id: row.get(1)?,
                track_uid: row.get(2)?,
                track_json: parsed,
                position: row.get(4)?,
                created_at: row.get(5)?,
            })
        })
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row.map_err(|e| AppError::Internal(e.to_string()).payload())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn playlist_add_track(
    app: AppHandle,
    playlist_id: String,
    track_item: Value,
) -> Result<PlaylistTrack, ErrorPayload> {
    let mut conn = open_conn(&app).map_err(|e| e.payload())?;
    ensure_playlist_exists(&conn, &playlist_id).map_err(|e| e.payload())?;

    let tx = conn
        .transaction()
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    let track_uid = calc_track_uid(&track_item);

    let exists: Option<String> = tx
        .query_row(
            "SELECT id FROM playlist_tracks WHERE playlist_id=?1 AND track_uid=?2",
            params![playlist_id, track_uid],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    if exists.is_some() {
        return Err(AppError::Business {
            code: "PLAYLIST_TRACK_DUPLICATED".into(),
            message: "track already in playlist".into(),
        }
        .payload());
    }

    let position: i64 = tx
        .query_row(
            "SELECT COALESCE(MAX(position), 0) + 1 FROM playlist_tracks WHERE playlist_id=?1",
            [playlist_id.as_str()],
            |row| row.get(0),
        )
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    let id = uuid::Uuid::new_v4().to_string();
    let ts = now_ts();
    let raw = serde_json::to_string(&track_item)
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;

    tx.execute(
        "INSERT INTO playlist_tracks(id, playlist_id, track_uid, track_json, position, created_at)
         VALUES(?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, playlist_id, track_uid, raw, position, ts],
    )
    .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    tx.execute(
        "UPDATE playlists SET updated_at=?1 WHERE id=?2",
        params![ts, playlist_id],
    )
    .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    tx.commit()
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;

    Ok(PlaylistTrack {
        id,
        playlist_id,
        track_uid,
        track_json: track_item,
        position,
        created_at: ts,
    })
}

#[tauri::command]
pub fn playlist_remove_track(
    app: AppHandle,
    playlist_id: String,
    track_uid: String,
) -> Result<RemovedPayload, ErrorPayload> {
    let mut conn = open_conn(&app).map_err(|e| e.payload())?;
    ensure_playlist_exists(&conn, &playlist_id).map_err(|e| e.payload())?;

    let tx = conn
        .transaction()
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    let affected = tx
        .execute(
            "DELETE FROM playlist_tracks WHERE playlist_id=?1 AND track_uid=?2",
            params![playlist_id, track_uid],
        )
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    tx.execute(
        "UPDATE playlists SET updated_at=?1 WHERE id=?2",
        params![now_ts(), playlist_id],
    )
    .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    tx.commit()
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;

    Ok(RemovedPayload {
        removed: affected > 0,
    })
}

#[tauri::command]
pub fn playlist_move_track(
    app: AppHandle,
    playlist_id: String,
    track_uid: String,
    to_index: i64,
) -> Result<MovedPayload, ErrorPayload> {
    let mut conn = open_conn(&app).map_err(|e| e.payload())?;
    ensure_playlist_exists(&conn, &playlist_id).map_err(|e| e.payload())?;

    let tx = conn
        .transaction()
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;

    let mut stmt = tx
        .prepare(
            "SELECT track_uid
             FROM playlist_tracks
             WHERE playlist_id=?1
             ORDER BY position ASC, created_at ASC",
        )
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    let rows = stmt
        .query_map([playlist_id.as_str()], |row| row.get::<_, String>(0))
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    let mut uids = Vec::new();
    for row in rows {
        uids.push(row.map_err(|e| AppError::Internal(e.to_string()).payload())?);
    }
    drop(stmt);

    let from_idx = uids.iter().position(|x| x == &track_uid);
    let Some(from_idx) = from_idx else {
        return Ok(MovedPayload { moved: false });
    };
    if uids.len() <= 1 {
        return Ok(MovedPayload { moved: false });
    }

    let max_idx = (uids.len() - 1) as i64;
    let to_idx = to_index.clamp(0, max_idx) as usize;
    if from_idx == to_idx {
        return Ok(MovedPayload { moved: false });
    }

    let target = uids.remove(from_idx);
    uids.insert(to_idx, target);

    for (i, uid) in uids.iter().enumerate() {
        tx.execute(
            "UPDATE playlist_tracks SET position=?1 WHERE playlist_id=?2 AND track_uid=?3",
            params![i as i64 + 1, playlist_id, uid],
        )
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    }
    tx.execute(
        "UPDATE playlists SET updated_at=?1 WHERE id=?2",
        params![now_ts(), playlist_id],
    )
    .map_err(|e| AppError::Internal(e.to_string()).payload())?;
    tx.commit()
        .map_err(|e| AppError::Internal(e.to_string()).payload())?;

    Ok(MovedPayload { moved: true })
}
