//! P1 uses an explicit, reviewed local YAML. No server page or embedded remote defaults.
use std::{env, fs, path::PathBuf};
fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    let out = PathBuf::from(env::var_os("OUT_DIR").expect("OUT_DIR"));
    fs::write(out.join("embedded.rs"), "pub const CONFIGS: &[(&str, &str)] = &[];\n")
        .expect("write local-only config table");
}
