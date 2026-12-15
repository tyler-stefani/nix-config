{ ... }:
{

  lab.traits.services.code-forge.nixos = {
    hostname = "code-forge";
    module =
      {
        config,
        mounts,
        networking,
        ...
      }:
      let
        stateDir = "${mounts.config}/tangled/knot";
      in
      {
        sops.envs.code-forge = {
          sopsFile = ./secrets/.env;
        };
        virtualisation.docker-compose.code-forge = {
          file = ./docker-compose.yaml;
          envPath = config.sops.envs.code-forge.path;
          env = {
            KNOT_VERSION = "v1.20.2";
            STATE_DIR = stateDir;
            ENV_FILE_PATH = config.sops.envs.code-forge.path;
            EDGE_CONFIG = "${./Caddyfile}";
            EDGE_PORT = toString networking.ports.code-forge-edge;
            SSH_PORT = toString networking.ports.code-forge-ssh;
          };
        };
        services.restic.serviceBackups.code-forge = {
          serviceName = config.virtualisation.docker-compose.code-forge.serviceName;
          paths = [ stateDir ];
          timerConfig = {
            OnCalendar = "Mon *-*-* 03:00";
            Persistent = true;
          };
        };
      };
  };
}
