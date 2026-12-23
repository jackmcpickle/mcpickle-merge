#!/bin/sh
# Builds engine/ to public/engine.wasm. Needs Blood 0.0.19, Homebrew llvm and lld.
set -eu
cd "$(dirname "$0")/../engine"
export BLOOD_CC="${BLOOD_CC:-/opt/homebrew/opt/llvm/bin/clang}"
"${BLOOD:-$HOME/.blood/bin/blood}" build . --target wasm32-unknown-unknown --emit cdylib -o ../public/engine.wasm
