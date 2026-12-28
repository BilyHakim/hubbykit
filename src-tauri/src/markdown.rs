use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{async_runtime::channel, State, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, FilePath};

/// The only file the webview may rewrite: the one the user picked in a dialog.
#[derive(Default)]
pub struct OpenFile(Mutex<Option<PathBuf>>);

#[derive(serde::Serialize)]
pub struct Document {
    name: String,
    content: String,
}

#[tauri::command]
pub async fn open_markdown(
    window: WebviewWindow,
    open: State<'_, OpenFile>,
) -> Result<Option<Document>, String> {
    let (sender, mut receiver) = channel(1);
    window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Open Markdown")
        .add_filter("Markdown", &["md", "markdown", "mdown", "txt"])
        .pick_file(move |selection| {
            let _ = sender.try_send(selection);
        });
    let Some(path) = selected(receiver.recv().await)? else {
        return Ok(None);
    };
    let document = read(&path)?;
    *open.0.lock().map_err(|error| error.to_string())? = Some(path);
    Ok(Some(document))
}

#[tauri::command]
pub fn reload_markdown(open: State<'_, OpenFile>) -> Result<Document, String> {
    let path = open.0.lock().map_err(|error| error.to_string())?;
    read(path.as_deref().ok_or("No file is open.")?)
}

#[tauri::command]
pub fn save_markdown(
    open: State<'_, OpenFile>,
    content: String,
    expected: String,
) -> Result<(), String> {
    let path = open.0.lock().map_err(|error| error.to_string())?;
    let path = path.as_deref().ok_or("No file is open.")?;
    // Refuse to overwrite edits made by another program since the file was read.
    if read(path)?.content != expected {
        return Err("The file changed on disk. Reload it before saving.".into());
    }
    write(path, &content)
}

#[tauri::command]
pub async fn save_markdown_as(
    window: WebviewWindow,
    open: State<'_, OpenFile>,
    content: String,
) -> Result<Option<String>, String> {
    let (sender, mut receiver) = channel(1);
    window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Save Markdown")
        .set_file_name("notes.md")
        .add_filter("Markdown", &["md"])
        .save_file(move |selection| {
            let _ = sender.try_send(selection);
        });
    let Some(path) = selected(receiver.recv().await)? else {
        return Ok(None);
    };
    write(&path, &content)?;
    let name = file_name(&path);
    *open.0.lock().map_err(|error| error.to_string())? = Some(path);
    Ok(Some(name))
}

fn selected(received: Option<Option<FilePath>>) -> Result<Option<PathBuf>, String> {
    received
        .ok_or("File dialog was interrupted.")?
        .map(|selection| selection.into_path().map_err(|error| error.to_string()))
        .transpose()
}

fn file_name(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}

fn read(path: &Path) -> Result<Document, String> {
    let content = fs::read_to_string(path)
        .map_err(|error| format!("Could not read the file as UTF-8 text. {error}"))?;
    Ok(Document {
        name: file_name(path),
        content,
    })
}

fn write(path: &Path, content: &str) -> Result<(), String> {
    let directory = path.parent().ok_or("Invalid save location.")?;
    // Write beside the destination before replacing it, so a failed write preserves the original.
    let mut file = tempfile::NamedTempFile::new_in(directory).map_err(|error| error.to_string())?;
    file.write_all(content.as_bytes())
        .map_err(|error| error.to_string())?;
    file.persist(path).map_err(|error| error.to_string())?;
    Ok(())
}
