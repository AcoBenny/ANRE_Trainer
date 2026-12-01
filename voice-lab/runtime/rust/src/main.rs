//! ANRE P1 CPU-only entry point; upstream model/streaming code retained.
mod audio;
mod config;
mod defaults;
mod download;
mod logging;
mod model;
mod rng;
mod text;
mod tokenizer;
mod weights;

use anyhow::{ensure, Result};
use clap::{Args, Parser, Subcommand};
use config::Config;
use model::{LoadOptions, TtsModel};
use std::process::ExitCode;
use std::sync::atomic::AtomicBool;

#[derive(Parser)]
#[command(name = "pocket-tts", version, about = "P1 local CPU fixed-voice demo")]
struct Cli { #[command(subcommand)] command: Command }
#[derive(Subcommand)]
enum Command { Generate(GenerateArgs) }
#[derive(Args)]
struct GenerateArgs {
    #[arg(long)] config: String,
    #[arg(long)] voice: String,
    #[arg(long)] device: String,
    #[arg(long)] no_quantize: bool,
    #[arg(long)] text: String,
    #[arg(long)] output_path: String,
}
const SMOKE: &str = "The motor is running. This is a local speech test.";

fn generate(args: GenerateArgs) -> Result<()> {
    ensure!(args.config == "pocket-local.yaml", "P1 requires pinned local config");
    ensure!(args.voice == "alba.safetensors", "P1 requires pinned local voice state");
    ensure!(args.device == "cpu" && args.no_quantize, "P1 requires CPU FP32");
    ensure!(args.text == SMOKE, "P1 fixed smoke text only");
    // Broker passes absolute output/smoke.wav, input is read-only and output freshly created.
    let output = download::checked_output(&args.output_path)?;
    for name in ["pocket-local.yaml", "model.safetensors", "tokenizer.model", "alba.safetensors"] {
        download::download_if_necessary(name)?;
    }
    let (cfg, origin) = Config::load(None, Some(&args.config))?;
    ensure!(cfg.weights_path.as_deref() == Some("model.safetensors") &&
            cfg.weights_path_without_voice_cloning.is_none() &&
            cfg.flow_lm.weights_path.is_none() && cfg.mimi.weights_path.is_none() &&
            cfg.flow_lm.lookup_table.tokenizer_path == "tokenizer.model" &&
            cfg.flow_lm.lookup_table.tokenizer == "sentencepiece" &&
            cfg.flow_lm.lookup_table.n_bins == 4000 && cfg.mimi.sample_rate == 24000,
            "P1 config contract mismatch");
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get()).min(4);
    // Broker supplies an allowlisted environment; honor its upstream thread selection.
    if std::env::var_os("RAYON_NUM_THREADS").is_none() { xn::set_num_threads(threads); }
    let model: TtsModel<xn::Unquantized<f32, xn::CpuDevice>> =
        TtsModel::load(cfg, origin, &LoadOptions::default())?;
    ensure!(model.sample_rate() == 24000, "Unexpected sample rate");
    let voice = model.get_state_for_audio_prompt(&args.voice, false)?;
    // Create-new, not truncate: no preexisting output or arbitrary path.
    let sink = std::fs::OpenOptions::new().write(true).create_new(true).open(output)?;
    let mut writer = audio::StreamingWavWriter::new(sink, model.sample_rate() as u32, true);
    writer.write_header_initial()?;
    let mut samples = 0usize;
    {
        let mut on_chunk = |pcm: &[f32]| -> Result<()> {
            if pcm.iter().any(|v| !v.is_finite()) { anyhow::bail!("Nonfinite PCM"); }
            samples = samples.checked_add(pcm.len()).ok_or_else(|| anyhow::anyhow!("PCM size overflow"))?;
            // Upstream writer adds 200 ms silence; keep total within 30 seconds.
            ensure!(samples <= 715200, "P1 output duration limit");
            writer.write_pcm(pcm)?;
            Ok(())
        };
        model.generate_audio_stream(&voice, &args.text, defaults::MAX_TOKEN_PER_CHUNK, None,
            &AtomicBool::new(false), &mut on_chunk)?;
    }
    ensure!(samples > 0, "Empty generated PCM");
    let _ = writer.finalize()?;
    Ok(())
}

fn main() -> ExitCode {
    logging::init(false);
    let result = match Cli::parse().command { Command::Generate(args) => generate(args) };
    match result { Ok(()) => ExitCode::SUCCESS, Err(e) => { log::error!("{e:#}"); ExitCode::FAILURE } }
}
