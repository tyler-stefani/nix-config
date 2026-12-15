{ ... }:
{
  lab.traits.programs.git-work.home =
    { pkgs, ... }:
    {
      programs.lazygit = {
        enable = true;
        settings.gui.commitGraphStyle = "classic";
      };

      programs.git = {
        enable = true;
        signing.format = null;
        settings = {
          user = {
            name = "tyler";
            email = "tyler.stefani@topbloc.com";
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
            email = "tyler.stefani@topbloc.com";
          };
        };
      };

      stylix.targets = {
        lazygit.enable = true;
      };
    };
}
