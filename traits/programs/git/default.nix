{ ... }:
{
  lab.traits.programs.git.home =
    { pkgs, ... }:
    {
      programs.lazygit = {
        enable = true;
        settings.gui.commitGraphStyle = "classic";
      };

      programs.git = {
        enable = true;
        signing = {
          format = "ssh";
          key = "~/.ssh/id_mldsa44_ed25519.pub";
          signByDefault = true;
        };
        settings = {
          user = {
            name = "tyler";
            email = "tylerjstefani@gmail.com";
          };
          init = {
            defaultBranch = "main";
          };
          push = {
            autoSetupRemote = "true";
          };
        };
      };

      programs.jujutsu = {
        enable = true;
        settings = {
          user = {
            name = "tyler";
            email = "tyler@notsobad.dev";
          };
          signing = {
            behavior = "own";
            backend = "ssh";
            key = "~/.ssh/id_mldsa44_ed25519.pub";
          };
        };
      };

      stylix.targets = {
        lazygit.enable = true;
      };
    };
}
