{
  pkgs,
  lib,
  config,
  inputs,
  ...
}:

let
  nsh = import ./nix/nsh.nix { inherit pkgs lib; };
in
{
  env = lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
    GSK_RENDERER = "cairo";
    # pipewire-sys runs bindgen, which loads libclang at build time.
    LIBCLANG_PATH = "${pkgs.llvmPackages.libclang.lib}/lib";
  };

  packages = [
    pkgs.git
    # Rewrites the packaged runner from the build host's loader to the
    # portable glibc interpreter.
    pkgs.patchelf
    # Keeps Nix sources formatted in the same check CI runs.
    pkgs.nixfmt
    nsh
  ]
  ++ lib.optionals pkgs.stdenv.hostPlatform.isLinux [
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
