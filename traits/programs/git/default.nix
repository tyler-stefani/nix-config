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
        signing.format = null;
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
        };
      };

      stylix.targets = {
        lazygit.enable = true;
      };
    };
}
