{ ... }:
{
  lab.traits.programs.multiplexer.home =
    {
      config,
      lib,
      nixpkgs-unstable,
      herdr,
      pkgs,
      hostPlatform,
      ...
    }:
    let
      colors = config.lib.stylix.colors.withHashtag;
      theme = {
        background = colors.base00;
        foreground = colors.base05;
        selection = colors.base02;
        cursor = colors.base05;
        ansi = [
          colors.base00
          colors.base08
          colors.base0B
          colors.base0A
          colors.base0D
          colors.base0E
          colors.base0C
          colors.base05
          colors.base03
          colors.base08
          colors.base0B
          colors.base0A
          colors.base0D
          colors.base0E
          colors.base0C
          colors.base07
        ];
        colors = {
          accent = colors.base0C;
          accent_foreground = colors.base00;
          ring = colors.base0C;
          solid = colors.base0F;
          solid_foreground = colors.base06;
          done = colors.base0B;
          working = colors.base0A;
          blocked = colors.base08;
        };
      };
      system = pkgs.stdenv.hostPlatform.system;
      darwin = pkgs.stdenv.hostPlatform.isDarwin && pkgs.stdenv.hostPlatform.isAarch64;
      darwinHerdr = if darwin then pkgs.callPackage ../../../pkgs/herdr-darwin.nix { } else null;
      herdrPackage =
        if builtins.hasAttr "herdr-app" herdr then
          herdr.herdr-app
        else if darwin then
          darwinHerdr.herdr-app
        else
          nixpkgs-unstable.herdr-desktop;
      supported =
        builtins.hasAttr "herdr-app" herdr
        || darwin
        || builtins.elem system nixpkgs-unstable.herdr-desktop.meta.platforms;
    in
    lib.optionalAttrs hostPlatform.isLinux {
      programs.rex = {
        enable = true;
        sshGuard = false;
      };
    }
    // {
      programs.herdr-client = {
        enable = true;
        package = lib.mkIf supported herdrPackage;
        settings = {
          zoom = 1.15;
        };
        layouts.Custom = ./layouts/Custom.json;
        themes.stylix = theme;
        mods = {
          agents-custom = ./mods/agents-custom;
          changes-custom = ./mods/changes-custom;
          files-custom = ./mods/files-custom;
          spend = ./mods/spend;
          tabs-spend = ./mods/tabs-spend;
          new-menu-local = ./mods/new-menu-local;
        };
      };
    };
}
