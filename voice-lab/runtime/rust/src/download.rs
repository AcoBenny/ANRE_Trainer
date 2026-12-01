//! Local-only replacement for upstream resolver. No downloader or fallback.
use anyhow::{ensure, Context, Result};
use std::path::{Path, PathBuf};
#[cfg(windows)]
use std::os::windows::fs::MetadataExt;

fn plain(path: &Path) -> Result<std::fs::Metadata> {
    let m = std::fs::symlink_metadata(path).with_context(|| format!("Missing local path {}", path.display()))?;
    ensure!(!m.file_type().is_symlink(), "Symlink denied");
    #[cfg(windows)]
    ensure!(m.file_attributes() & 0x400 == 0, "Reparse point denied");
    Ok(m)
}
fn local_root() -> Result<PathBuf> {
    let root = std::env::current_dir()?;
    ensure!(root.is_absolute() && root.file_name().and_then(|n| n.to_str()) == Some("input"), "P1 staging root required");
    #[cfg(windows)]
    ensure!(matches!(root.components().next(), Some(std::path::Component::Prefix(p)) if matches!(p.kind(), std::path::Prefix::Disk(_))), "UNC/device root denied");
    for p in root.ancestors() { ensure!(plain(p)?.is_dir(), "Non-directory ancestor"); }
    Ok(root)
}
pub fn download_if_necessary(file_path: &str) -> Result<PathBuf> {
    ensure!(matches!(file_path, "pocket-local.yaml" | "model.safetensors" | "tokenizer.model" | "alba.safetensors"), "P1 local filename allowlist");
    let path = local_root()?.join(file_path);
    ensure!(plain(&path)?.is_file(), "Regular local input required");
    Ok(path)
}
pub fn checked_output(value: &str) -> Result<PathBuf> {
    let input = local_root()?;
    let out = input.parent().context("No stage parent")?.join("output");
    ensure!(plain(&out)?.is_dir(), "Output directory required");
    let expected = out.join("smoke.wav");
    ensure!(Path::new(value) == expected.as_path(), "Only broker output path allowed");
    match std::fs::symlink_metadata(&expected) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(expected),
        _ => anyhow::bail!("Existing or inaccessible output denied"),
    }
}
