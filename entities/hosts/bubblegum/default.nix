{
  inputs,
  config,
  ...
}:
let
  cfg = config.lab.entities.hosts.bubblegum;
in
{
  lab.entities.hosts.bubblegum = {
    system = "x86_64-linux";
    config = config.lab.traits.attributes.bubblegum.nixos;
    traits = with config.lab.traits; [
      attributes.nixos
      attributes.container-host
      attributes.mesh-node
      attributes.cluster-worker
      attributes.ssh-server
      attributes.user-tyler

      programs.backups
      programs.metrics
      programs.styling

      services.auth
      services.code-forge
      services.contacts
      services.dash
      services.dns
      services.home-automation
      services.pds
      services.search
      services.wiki
    ];
    mounts = {
      config = "/home/tyler/apps";
      data = "/home/tyler/shared/safe/data";
    };
    networking = {
      ips = {
        self = "192.168.1.68";
        dns = "192.168.1.200";
        macvlan-shim = "192.168.1.210";
      };
      ports = {
        auth-edge = 8080;
        pds-edge = 8081;
        code-forge-edge = 8082;
        code-forge-ssh = 2222;
      };
      macs = {
        dns = "02:00:00:00:00:68";
        macvlan-shim = "02:00:00:00:01:68";
      };
      interfaces.primary = "enp1s0";
    };
    deploy = {
      enable = true;
      username = "tyler";
      hostname = cfg.networking.ips.self;
    };
  };
}
