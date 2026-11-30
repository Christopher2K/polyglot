{
  description = "Polyglot - real-time translated captions for streamers";

  inputs = {
    # Match the nixpkgs channel pinned by devenv.lock.
    nixpkgs.url = "github:cachix/devenv-nixpkgs/rolling";
  };

  outputs =
    { self, nixpkgs, ... }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forEachSystem = nixpkgs.lib.genAttrs systems;
    in
    {
      packages = forEachSystem (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          release = if (builtins.readDir ./nix) ? "release.nix" then import ./nix/release.nix else null;
        in
        if system == "x86_64-linux" && release != null then
          let
            polyglot = pkgs.callPackage ./nix/package.nix { inherit release; };
          in
          {
            inherit polyglot;
            default = polyglot;
          }
        else
          { }
      );

      devShells = forEachSystem (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          lib = pkgs.lib;
          nsh = import ./nix/nsh.nix { inherit pkgs lib; };
        in
        {
          default = pkgs.mkShell {
            packages = [
              pkgs.git
              pkgs.cargo
              pkgs.rustc
              pkgs.rustfmt
              pkgs.clippy
              pkgs.rust-analyzer
              pkgs.nodejs_24
              pkgs.bun
              pkgs.patchelf
              pkgs.nixfmt
              nsh
            ]
            ++ lib.optionals pkgs.stdenv.hostPlatform.isLinux [
              pkgs.pkg-config
              # NSH's GTK/WebKit host and the native module's windowing.
              pkgs.gtk4
              pkgs.webkitgtk_6_0
              # cpal -> alsa-sys discovers libasound through pkg-config.
              pkgs.alsa-lib
              # cpal's `pipewire` feature (the default host on Linux)
              # discovers libpipewire-0.3 through pkg-config.
              pkgs.pipewire
            ];

            env = lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
              # Keep WebKit's rendering consistent on Linux hosts.
              GSK_RENDERER = "cairo";
              # pipewire-sys runs bindgen, which loads libclang at build time.
              LIBCLANG_PATH = "${pkgs.llvmPackages.libclang.lib}/lib";
            };

            shellHook = ''
              if [ ! -d node_modules ]; then
                echo "Polyglot: run 'bun install' to install JavaScript dependencies."
              fi
            '';
          };
        }
      );

      formatter = forEachSystem (system: nixpkgs.legacyPackages.${system}.nixfmt);
    };
}
