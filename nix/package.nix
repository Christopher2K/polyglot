{
  lib,
  stdenv,
  fetchurl,
  autoPatchelfHook,
  wrapGAppsHook4,
  file,
  gtk4,
  webkitgtk_6_0,
  glib,
  gdk-pixbuf,
  alsa-lib,
  pipewire,
  libayatana-appindicator,
  release,
}:

let
  # `nix build --impure .#polyglot` with POLYGLOT_ARTIFACT set tests the
  # wrapper against an archive that has not been published yet.
  localArtifact = builtins.getEnv "POLYGLOT_ARTIFACT";
  src =
    if localArtifact != "" then
      builtins.path {
        path = localArtifact;
        name = release.artifact;
      }
    else
      fetchurl {
        inherit (release) url hash;
      };
in
stdenv.mkDerivation {
  pname = "polyglot";
  inherit (release) version;

  inherit src;

  nativeBuildInputs = [
    autoPatchelfHook
    wrapGAppsHook4
    file
  ];

  buildInputs = [
    gtk4
    webkitgtk_6_0
    glib
    gdk-pixbuf
    alsa-lib
    pipewire
    libayatana-appindicator
  ];

  # NSH loads WebKitGTK and the tray library at runtime.
  runtimeDependencies = [
    gtk4
    webkitgtk_6_0
    gdk-pixbuf
    alsa-lib
    pipewire
    libayatana-appindicator
  ];

  dontConfigure = true;
  dontBuild = true;

  installPhase = ''
    runHook preInstall

    shopt -s dotglob nullglob

    mkdir -p $out/lib/polyglot $out/bin
    cp -r . $out/lib/polyglot

    runner=$(find $out/lib/polyglot -maxdepth 1 -type f -perm -0100 | head -n1)
    if [ -z "$runner" ]; then
      echo "no executable found in the release archive" >&2
      exit 1
    fi
    runnerName=$(basename "$runner")
    ln -s "../lib/polyglot/$runnerName" "$out/bin/$runnerName"
    if [ "$runnerName" != "polyglot" ]; then
      ln -s "$runnerName" $out/bin/polyglot
    fi

    mkdir -p $out/share/applications $out/share/metainfo
    cp $out/lib/polyglot/*.desktop $out/share/applications/
    cp $out/lib/polyglot/*.metainfo.xml $out/share/metainfo/

    icon=$(echo $out/lib/polyglot/*.png | head -n1)
    if [ -n "$icon" ]; then
      dimensions=$(file -b "$icon" | sed -n 's/.*PNG image data, \([0-9][0-9]* x [0-9][0-9]*\).*/\1/p')
      size=''${dimensions// /}
      install -Dm644 "$icon" "$out/share/icons/hicolor/''${size:-128x128}/apps/$(basename "$icon")"
    fi

    runHook postInstall
  '';

  # The Linux acceptance runs use the cairo renderer. Force it for every
  # launch through the wrapper, including the tray and `nix run`.
  postInstall = ''
    gappsWrapperArgs+=(--set GSK_RENDERER cairo)
  '';

  meta = {
    description = "Real-time translated captions for streamers";
    homepage = "https://github.com/Christopher2K/polyglot";
    license = lib.licenses.gpl3Only;
    platforms = [ "x86_64-linux" ];
    mainProgram = "polyglot";
  };
}
