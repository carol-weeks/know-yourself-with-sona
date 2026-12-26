#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Builds the Linux download for a release: dist/KnowYourselfSona-Linux.tar.gz
# and dist/KnowYourselfSona-Linux-Installer.sh.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG, with the Linux installer
# scripts from the current branch. The starter "know-yourself-with-sona" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=KnowYourselfSona/ "$TAG" | tar x -C "$W"
mkdir -p "$W/KnowYourselfSona/scripts"
cp scripts/build-linux.sh scripts/linux-installer.sh scripts/make-linux-download.sh "$W/KnowYourselfSona/scripts/"
cp know-yourself-with-sona "$W/KnowYourselfSona/know-yourself-with-sona"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/KnowYourselfSona" -type f ! -name '*.sh' -exec chmod a-x {} +
chmod +x "$W/KnowYourselfSona/know-yourself-with-sona" "$W/KnowYourselfSona"/scripts/*.sh
tar czf "$OUT/KnowYourselfSona-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" KnowYourselfSona
cp scripts/linux-installer.sh "$OUT/KnowYourselfSona-Linux-Installer.sh"
echo "Made $OUT/KnowYourselfSona-Linux.tar.gz and $OUT/KnowYourselfSona-Linux-Installer.sh from $TAG."
