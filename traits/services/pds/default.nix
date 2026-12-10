{ ... }:
{

  lab.traits.services.pds.nixos = {
    hostname = "pds";
    module =
      {
        config,
        mounts,
        networking,
        ...
      }:
      let
        dataDir = "${mounts.config}/pds";
      in
      {
        sops.envs.pds = {
          sopsFile = ./secrets/.env;
        };
        virtualisation.docker-compose.pds = {
          file = ./docker-compose.yaml;
          envPath = config.sops.envs.pds.path;
          env = {
            PDS_VERSION = "0.4";
            DATA_DIR = dataDir;
            ENV_FILE_PATH = config.sops.envs.pds.path;
            EDGE_CONFIG = "${./Caddyfile}";
            EDGE_PORT = toString networking.ports.pds-edge;
          };
        };
        services.restic.serviceBackups.pds = {
          serviceName = config.virtualisation.docker-compose.pds.serviceName;
          paths = [ dataDir ];
        };
      };
  };
}
