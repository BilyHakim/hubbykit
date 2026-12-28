#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
mod markdown;
#[cfg(windows)]
mod pdf;

fn main() {
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder =
        builder
            .plugin(tauri_plugin_dialog::init())
            .manage(markdown::OpenFile::default())
            .invoke_handler(tauri::generate_handler![
                markdown::open_markdown,
                markdown::reload_markdown,
                markdown::save_markdown,
                markdown::save_markdown_as,
                pdf::print_pdf,
                pdf::copy_pdf,
                pdf::save_pdf
            ]);
    builder
        .run(tauri::generate_context!())
        .expect("failed to start HubbyKit");
}
