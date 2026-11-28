{
  pkgs,
  lib,
  config,
  inputs,
  ...
}:

let
  nshVersion = "0.7.2";
  nshSources = {
    x86_64-linux = {
      platform = "linux-x86_64";
      sha256 = "cb087e1e6afeb4ce4c2e70d8f803ccffe376b0a73d48605e492ec50fbbd45bec";
    };
    aarch64-linux = {
      platform = "linux-arm64";
      sha256 = "8ac73c12fb0936707eb2216f66b63c2b359bcb9d4b553c2cca13e6add5af84b0";
    };
    aarch64-darwin = {
      platform = "macos-arm64";
      sha256 = "cac434767b137f0ba98e4bf609bcffa3daaa87f858c0036235a4be4a36986a42";
    };
    x86_64-darwin = {
      platform = "macos-x86_64";
      sha256 = "b90c0d60e28cf48576b0bd39f0273755288ab3b30dde7373bfa373247534796b";
    };
  };
  nshSource =
    nshSources.${pkgs.stdenv.hostPlatform.system}
      or (throw "NSH is not packaged for ${pkgs.stdenv.hostPlatform.system}");
  nsh = pkgs.stdenv.mkDerivation {
    pname = "nsh";
    version = nshVersion;

    src = pkgs.fetchurl {
      url = "https://github.com/longbridge/nsh/releases/download/v${nshVersion}/nsh-${nshSource.platform}.tar.gz";
      inherit (nshSource) sha256;
    };
    sourceRoot = "nsh";

    nativeBuildInputs = lib.optionals pkgs.stdenv.isLinux [ pkgs.autoPatchelfHook ];
    buildInputs = lib.optionals pkgs.stdenv.isLinux [
      pkgs.gtk4
      pkgs.webkitgtk_6_0
    ];

    dontConfigure = true;
    dontBuild = true;

    installPhase = ''
      runHook preInstall
      mkdir -p $out/bin $out/lib
      cp -R . $out/lib/nsh
      ln -s $out/lib/nsh/bin/nsh $out/bin/nsh
      runHook postInstall
    '';
  };
in
{
  env.GSK_RENDERER = "cairo";
  # pipewire-sys runs bindgen, which loads libclang at build time.
  env.LIBCLANG_PATH = "${pkgs.llvmPackages.libclang.lib}/lib";

  packages = [
    pkgs.git
    nsh
  ] ++ lib.optionals pkgs.stdenv.isLinux [
    pkgs.pkg-config
    pkgs.gtk4
    pkgs.webkitgtk_6_0
    # cpal -> alsa-sys discovers libasound through pkg-config.
    pkgs.alsa-lib
    # cpal's `pipewire` feature (the default host on Linux) discovers
    # libpipewire-0.3 through pkg-config.
    pkgs.pipewire
  ];

  languages.rust = {
    enable = true;
  };

  languages.javascript = {
    enable = true;
    package = pkgs.nodejs_24;

    bun = {
      enable = true;
      install.enable = true;
    };
  };
}
