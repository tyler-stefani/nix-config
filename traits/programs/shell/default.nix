{ ... }:
{
  lab.traits.programs.shell.home =
    { pkgs, ... }:
    {
      home.packages = with pkgs; [
        eza
        bat
        zoxide
      ];

      programs.fish = {
        enable = true;
        shellAbbrs = {
          ls = "eza -g --icons";
          ll = "eza -l --icons";
          la = "eza -ga --icons";
          tree = "eza -T --icons";
          cd = "z";
          cat = "bat";
        };
        functions = {
          fish_greeting = {
            body = "";
          };
        };
        plugins = [
          {
            name = "autopair";
            src = pkgs.fishPlugins.autopair.src;
          }
          {
            name = "fzf";
            src = pkgs.fishPlugins.fzf-fish.src;
          }
          {
            name = "zoxide";
            src = pkgs.fetchFromGitHub {
              owner = "kidonng";
              repo = "zoxide.fish";
              rev = "bfd5947bcc7cd01beb23c6a40ca9807c174bba0e";
              hash = "sha256-Hq9UXB99kmbWKUVFDeJL790P8ek+xZR5LDvS+Qih+N4=";
            };
          }
          {
            name = "starship";
            src = pkgs.fetchFromGitHub {
              owner = "tyler-stefani";
              repo = "starship";
              rev = "83d5bfc93e7c954cbbbe37665ff7f50a77c60f5e";
              hash = "sha256-7KKUKJLK2StEWxTnYJx5/XjIwrF+9kRkaheWrerkdRg=";
            };
          }
        ];
      };

      stylix.targets = {
        bat.enable = true;
        fish.enable = true;
      };
    };
}
