#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "Usage: bash scripts/build-windows-ffmpeg-compat.sh <output-directory>" >&2
  exit 2
fi

mkdir -p "$1"
output_directory="$(cd "$1" && pwd -P)"
image='ghcr.io/ffmpeg-builds/ffmpeg-builds/win64-gpl-9.0@sha256:46c5239c0539636740811e4f7844b03ce9edee4739f2cde83ab8bb97d013c8f5'
ffmpeg_revision='9d4ca21220bfd3f06fc8bfc90ddf0f6d0a484611'
openapv_fix='a7502e5ff39ef53d475b9ee7dd6d4aeb48f047e6'
nvenc_revision='833faee5f7b8d3f56444347c587f4aed11ee213f'

# Reuse the upstream cross-toolchain and its complete dependency set. Only the
# NVENC headers are replaced inside this temporary build container.
docker run --rm --platform linux/amd64 --user 0:0 --interactive \
  --mount "type=bind,source=$output_directory,target=/out" \
  "$image" bash -se -- "$ffmpeg_revision" "$nvenc_revision" "$image" "$openapv_fix" <<'BUILD'
set -euo pipefail

build_dir="$(mktemp -d)"
cd "$build_dir"
git init -q headers
git -C headers fetch -q --depth=1 https://github.com/FFmpeg/nv-codec-headers.git "$2"
git -C headers checkout -q --detach FETCH_HEAD
mv "$FFBUILD_PREFIX/include/ffnvcodec" "$build_dir/original-nvenc-headers"
make -C headers PREFIX="$FFBUILD_PREFIX" install
test "$(pkg-config --modversion ffnvcodec)" = 11.1.5.5.0

git init -q ffmpeg
git -C ffmpeg fetch -q --depth=1 https://github.com/FFmpeg/FFmpeg.git "$1"
git -C ffmpeg checkout -q --detach FETCH_HEAD
cd ffmpeg

# FFmpeg's 9.0 maintenance fix preserves APV with the toolchain's OpenAPV 1.1.
git fetch -q --depth=2 https://github.com/FFmpeg/FFmpeg.git "$4"
git diff "$4^" "$4" > /out/openapv-1.1.patch
git apply /out/openapv-1.1.patch

# BtbN's build flags are whitespace-delimited lists supplied by its own image.
./configure --prefix="$build_dir/install" --pkg-config-flags=--static \
  $FFBUILD_TARGET_FLAGS $FF_CONFIGURE \
  --extra-cflags="$FF_CFLAGS" --extra-cxxflags="$FF_CXXFLAGS" --extra-libs="$FF_LIBS" \
  --extra-ldflags="$FF_LDFLAGS" --extra-ldexeflags="$FF_LDEXEFLAGS" \
  --cc="$CC" --cxx="$CXX" --ar="$AR" --ranlib="$RANLIB" --nm="$NM" \
  --disable-doc --extra-version=nvenc11.1
grep -qx '#define CONFIG_H264_NVENC_ENCODER 1' config_components.h
grep -qx '#define CONFIG_H264_AMF_ENCODER 1' config_components.h
grep -qx '#define CONFIG_H264_QSV_ENCODER 1' config_components.h
grep -qx '#define CONFIG_LIBX264_ENCODER 1' config_components.h
grep -qx '#define CONFIG_DRAWTEXT_FILTER 1' config_components.h
grep -qx '#define CONFIG_NONFREE 0' config.h
make -j"$(nproc)" install

install -m 644 "$build_dir/install/bin/ffmpeg.exe" "$build_dir/install/bin/ffprobe.exe" /out/
install -m 644 COPYING.GPLv3 /out/FFmpeg-GPL-3.0.txt
git -C "$build_dir/headers" archive --format=tar.gz --output=/out/nv-codec-headers-source.tar.gz HEAD
cd /out
printf 'FFmpeg: %s\nNVENC headers: %s\nToolchain: %s\nFFmpeg OpenAPV fix: %s\n' "$1" "$2" "$3" "$4" > BUILD-SOURCES.txt
sha256sum ffmpeg.exe ffprobe.exe > SHA256SUMS.txt
BUILD
