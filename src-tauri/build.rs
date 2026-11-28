/// Builds the Tauri context. On Windows the app manifest (Common Controls v6) is linked into
/// every binary, test binaries included, instead of only the app: without it `cargo test`
/// can't load Tauri's code and exits with STATUS_ENTRYPOINT_NOT_FOUND.
fn main() {
    let windows = tauri_build::WindowsAttributes::new_without_app_manifest();
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
        .expect("failed to run tauri build script");

    let is_msvc = std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") && is_msvc {
        let manifest = std::path::Path::new("windows-app-manifest.xml")
            .canonicalize()
            .expect("windows-app-manifest.xml next to build.rs");
        println!("cargo:rerun-if-changed=windows-app-manifest.xml");
        println!("cargo:rustc-link-arg=/MANIFEST:EMBED");
        println!("cargo:rustc-link-arg=/MANIFESTINPUT:{}", manifest.display());
    }
}
