# SPDX-License-Identifier: AGPL-3.0-or-later
# Know Yourself With Sona. Copyright (C) 2026 Carol and Josh (jhdrummer3).
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core
, gsettings-desktop-schemas, python3, espeak-ng, procps, nodejs }:

stdenv.mkDerivation {
  pname = "know-yourself-with-sona";
  version = "1.0.0";
  src = lib.cleanSource ./.;
  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection nodejs ];
  buildInputs = [ gjs gtk3 at-spi2-core gsettings-desktop-schemas gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good ];
  dontBuild = true;
  doCheck = true;
  checkPhase = ''
    runHook preCheck
    node tests/test_mind.js
    runHook postCheck
  '';
  installPhase = ''
    runHook preInstall
    d=$out/share/know-yourself-with-sona
    mkdir -p $d/www $d/linux $out/bin
    cp www/sounds.js www/mind.js www/iq.js $d/www/
    cp linux/main.js linux/makesounds.js linux/speak_helper.py linux/app_voices.py $d/linux/
    cat > $out/bin/know-yourself-with-sona <<SH
    #!${stdenv.shell}
    exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
    SH
    chmod +x $out/bin/know-yourself-with-sona
    install -Dm644 data/org.sona.KnowYourself.desktop $out/share/applications/org.sona.KnowYourself.desktop
    install -Dm644 data/org.sona.KnowYourself.svg $out/share/icons/hicolor/scalable/apps/org.sona.KnowYourself.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps gjs ]})
  '';
  meta = {
    description = "Know Yourself With Sona: personality tests and an honest IQ estimate for blind and sighted people";
    license = lib.licenses.agpl3Plus;
    mainProgram = "know-yourself-with-sona";
    platforms = lib.platforms.linux;
  };
}
