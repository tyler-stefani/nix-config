{ ... }:
{
  flake.homeModules.herdr-client =
    {
      config,
      lib,
      pkgs,
      ...
    }:
    with lib;
    let
      cfg = config.programs.herdr-client;

      jsonFormat = pkgs.formats.json { };

      settingsFile = "${config.home.homeDirectory}/.config/herdr-app/settings.json";

      settingsScript = pkgs.writeShellScript "herdr-settings" (builtins.readFile ./herdr-settings.sh);

      sourceFiles =
        source:
        listToAttrs (
          map (file: {
            name = removePrefix "${toString source}/" (toString file);
            value = file;
          }) (filesystem.listFilesRecursive source)
        );

      linkMod =
        name: dir:
        mapAttrs' (rel: source: nameValuePair ".config/herdr-app/mods/${name}/${rel}" { inherit source; }) (
          sourceFiles dir
        );

      linkJson =
        kind: entries:
        mapAttrs' (
          name: value:
          nameValuePair ".config/herdr-app/${kind}/${name}.json" {
            source = if isAttrs value then jsonFormat.generate "herdr-${kind}-${name}.json" value else value;
          }
        ) entries;
    in
    {
      options.programs.herdr-client = {
        enable = mkEnableOption "the Herdr desktop app";

        package = mkOption {
          type = types.nullOr types.package;
          default = null;
          description = "Package providing herdr-app and hc. Null installs nothing.";
        };

        settings = mkOption {
          type = types.attrs;
          default = { };
          example = {
            terminal_scroll_speed = 1.2;
            copy_on_select = false;
          };
          description = ''
            Settings merged into settings.json at activation, these values
            winning over the app's. Nested objects merge; arrays and scalars
            replace.
          '';
        };

        layouts = mkOption {
          type = types.attrsOf (
            types.oneOf [
              types.path
              types.attrs
            ]
          );
          default = { };
          example = {
            main = ./layouts/main.json;
            compact = {
              id = "root";
              type = "row";
              children = [ ];
            };
          };
          description = ''
            Layouts linked into ~/.config/herdr-app/layouts/<name>.json.
            Each value is a JSON file path or an attribute set written as JSON.
          '';
        };

        themes = mkOption {
          type = types.attrsOf (
            types.oneOf [
              types.path
              types.attrs
            ]
          );
          default = { };
          example = {
            nord = {
              background = "#2e3440";
              foreground = "#d8dee9";
            };
          };
          description = ''
            Themes linked into ~/.config/herdr-app/themes/<name>.json.
            Each value is a JSON file path or an attribute set written as JSON.
          '';
        };

        mods = mkOption {
          type = types.attrsOf types.path;
          default = { };
          example.spend = ./mods/spend;
          description = ''
            Folders linked into ~/.config/herdr-app/mods/<name>/.
            Files are linked individually so Herdr can still write jsconfig.json
            and gpui-kit.d.ts into each folder. Keep those generated files out of
            the folder you point at, or Herdr cannot overwrite the read-only links.
          '';
        };
      };

      config = mkIf cfg.enable {
        home.packages = optional (cfg.package != null) cfg.package;

        home.file =
          concatMapAttrs linkMod cfg.mods // linkJson "layouts" cfg.layouts // linkJson "themes" cfg.themes;

        home.activation.herdrSettings = mkIf (cfg.settings != { }) (
          lib.hm.dag.entryAfter [ "writeBoundary" ] ''
            ${settingsScript} \
              ${escapeShellArg settingsFile} \
              ${jsonFormat.generate "herdr-settings-merge.json" cfg.settings} \
              ${pkgs.jq}/bin/jq
          ''
        );
      };
    };
}
