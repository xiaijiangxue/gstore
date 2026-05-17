use tauri_plugin_sql::{Migration, MigrationKind};

mod download;
mod platform;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![Migration {
        version: 1,
        description: "create favorites and download history tables",
        sql: "CREATE TABLE IF NOT EXISTS favorites (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                repo_id INTEGER UNIQUE NOT NULL,
                full_name TEXT NOT NULL,
                owner TEXT NOT NULL,
                avatar_url TEXT,
                description TEXT,
                language TEXT,
                stars INTEGER DEFAULT 0,
                html_url TEXT,
                added_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS download_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                repo_id INTEGER,
                repo_full_name TEXT NOT NULL,
                version TEXT NOT NULL,
                asset_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                downloaded_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE(repo_id, version, asset_name)
            );",
        kind: MigrationKind::Up,
    },
    Migration {
        version: 2,
        description: "create view history table",
        sql: "CREATE TABLE IF NOT EXISTS view_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                repo_id INTEGER NOT NULL,
                full_name TEXT NOT NULL,
                owner TEXT NOT NULL,
                avatar_url TEXT,
                description TEXT,
                language TEXT,
                stars INTEGER DEFAULT 0,
                html_url TEXT,
                viewed_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE(repo_id)
            );",
        kind: MigrationKind::Up,
    },
    Migration {
        version: 3,
        description: "extend download history with state metadata",
        sql: "ALTER TABLE download_history ADD COLUMN asset_url TEXT;
              ALTER TABLE download_history ADD COLUMN status TEXT NOT NULL DEFAULT 'completed';
              ALTER TABLE download_history ADD COLUMN error_message TEXT;",
        kind: MigrationKind::Up,
    },
    Migration {
        version: 4,
        description: "create release inbox and read tracking tables",
        sql: "CREATE TABLE IF NOT EXISTS release_inbox (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                repo_id INTEGER NOT NULL,
                repo_full_name TEXT NOT NULL,
                tag_name TEXT NOT NULL,
                release_name TEXT,
                body TEXT,
                html_url TEXT,
                published_at TEXT NOT NULL,
                fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE(repo_id, tag_name)
              );

              CREATE TABLE IF NOT EXISTS release_reads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                repo_id INTEGER NOT NULL,
                tag_name TEXT NOT NULL,
                read_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE(repo_id, tag_name)
              );",
        kind: MigrationKind::Up,
    },
    Migration {
        version: 5,
        description: "add source column to favorites, view_history, release_inbox, release_reads",
        sql: "CREATE TABLE IF NOT EXISTS favorites_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                repo_id INTEGER NOT NULL,
                full_name TEXT NOT NULL,
                owner TEXT NOT NULL,
                avatar_url TEXT,
                description TEXT,
                language TEXT,
                stars INTEGER DEFAULT 0,
                html_url TEXT,
                added_at TEXT NOT NULL DEFAULT (datetime('now')),
                source TEXT NOT NULL DEFAULT 'github',
                UNIQUE(repo_id, source)
            );
            INSERT INTO favorites_new SELECT *, 'github' FROM favorites;
            DROP TABLE favorites;
            ALTER TABLE favorites_new RENAME TO favorites;

            CREATE TABLE IF NOT EXISTS view_history_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                repo_id INTEGER NOT NULL,
                full_name TEXT NOT NULL,
                owner TEXT NOT NULL,
                avatar_url TEXT,
                description TEXT,
                language TEXT,
                stars INTEGER DEFAULT 0,
                html_url TEXT,
                viewed_at TEXT NOT NULL DEFAULT (datetime('now')),
                source TEXT NOT NULL DEFAULT 'github',
                UNIQUE(repo_id, source)
            );
            INSERT INTO view_history_new SELECT *, 'github' FROM view_history;
            DROP TABLE view_history;
            ALTER TABLE view_history_new RENAME TO view_history;

            CREATE TABLE IF NOT EXISTS release_inbox_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                repo_id INTEGER NOT NULL,
                repo_full_name TEXT NOT NULL,
                tag_name TEXT NOT NULL,
                release_name TEXT,
                body TEXT,
                html_url TEXT,
                published_at TEXT NOT NULL,
                fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
                source TEXT NOT NULL DEFAULT 'github',
                UNIQUE(repo_id, tag_name, source)
            );
            INSERT INTO release_inbox_new SELECT *, 'github' FROM release_inbox;
            DROP TABLE release_inbox;
            ALTER TABLE release_inbox_new RENAME TO release_inbox;

            CREATE TABLE IF NOT EXISTS release_reads_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                repo_id INTEGER NOT NULL,
                tag_name TEXT NOT NULL,
                read_at TEXT NOT NULL DEFAULT (datetime('now')),
                source TEXT NOT NULL DEFAULT 'github',
                UNIQUE(repo_id, tag_name, source)
            );
            INSERT INTO release_reads_new SELECT *, 'github' FROM release_reads;
            DROP TABLE release_reads;
            ALTER TABLE release_reads_new RENAME TO release_reads;",
        kind: MigrationKind::Up,
    },
    Migration {
        version: 6,
        description: "create tags and favorite_tags tables",
        sql: "CREATE TABLE IF NOT EXISTS tags (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                color TEXT NOT NULL DEFAULT '#3B82F6',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS favorite_tags (
                favorite_id INTEGER NOT NULL,
                tag_id INTEGER NOT NULL,
                PRIMARY KEY (favorite_id, tag_id)
            );",
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:ghunter.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_store::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            download::download_asset,
            download::cancel_download,
            download::reveal_download,
            platform::get_platform
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
