{ lib, ... }:
{
  lab.traits.services.multiplexer.home =
    {
      pkgs,
      nixpkgs-unstable,
      herdr,
      hostPlatform,
      ...
    }:
    let
      darwin = pkgs.stdenv.hostPlatform.isDarwin && pkgs.stdenv.hostPlatform.isAarch64;
      herdr-core =
        if builtins.hasAttr "herdr-core" herdr then
          herdr.herdr-core
        else if darwin then
          (pkgs.callPackage ../../../pkgs/herdr-darwin.nix { }).herdr-core
        else
          nixpkgs-unstable.herdr-core;
    in
    lib.optionalAttrs hostPlatform.isLinux {
      services.rex.enable = true;
    }
    // {
      home.packages = [ herdr-core ];

      systemd.user.services.herdr-core = lib.mkIf pkgs.stdenv.isLinux {
        Unit = {
          Description = "Herdr core server";
          Documentation = [ "https://herdr.dev" ];
        };
        Service = {
          Type = "exec";
          ExecStart = "${herdr-core}/bin/herdr-core serve";
          Restart = "on-failure";
          RestartSec = 1;
          KillMode = "process";
          WorkingDirectory = "/tmp";
        };
        Install.WantedBy = [ "default.target" ];
      };
    };
}
