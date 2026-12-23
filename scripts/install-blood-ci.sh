#!/bin/sh
# Installs the pinned Blood compiler and LLVM 19 on an Ubuntu x86_64 runner.
set -eu
version=0.0.19
sha256=1ed9c1a22f26a5de04901a0cd2ac4e5dc86fc74dc1151231d30cc01f88a1b9c8
file="blood-$version-linux-x86_64.tar.gz"
work=$(mktemp -d)
curl -fsSL --proto '=https' --retry 3 -o "$work/$file" "https://github.com/anomalyco/blood/releases/download/v$version/$file"
echo "$sha256  $work/$file" | sha256sum -c -
mkdir -p "$work/blood"
tar -xzf "$work/$file" -C "$work/blood"
sudo apt-get update -qq
sudo apt-get install -y -qq clang-19 lld-19
blood=$(find "$work/blood" -name blood -type f -perm -u+x | head -n 1)
test -n "$blood"
{
  echo "BLOOD=$blood"
  echo "BLOOD_CC=/usr/bin/clang-19"
  echo "BLOOD_WASM_LD=/usr/bin/wasm-ld-19"
} >> "$GITHUB_ENV"
