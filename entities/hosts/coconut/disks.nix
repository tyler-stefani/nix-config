{ ... }:
{
  flake.diskoConfigurations.coconut.disko.devices = {
    disk = {
      nvme0n1 = {
        type = "disk";
        device = "/dev/nvme0n1";
        content = {
          type = "gpt";
          partitions = {
            boot = {
              size = "1G";
              type = "EF00";
              content = {
                type = "filesystem";
                format = "vfat";
                mountpoint = "/boot";
              };
            };
            root = {
              size = "100%";
              content = {
                type = "btrfs";
                extraArgs = [ "-f" ];
                subvolumes = {
                  "@".mountpoint = "/";
                  "@nix" = {
                    mountpoint = "/nix";
                    mountOptions = [ "noatime" ];
                  };
                  "@docker" = {
                    mountpoint = "/var/docker";
                    mountOptions = [ "noatime" ];
                  };
                  "@fast".mountpoint = "/home/tyler/fast";
                  "@home".mountpoint = "/mnt/merge/01";
                  "@data" = {
                    mountpoint = "/mnt/data/01";
                    mountOptions = [ "noatime" ];
                  };
                  "@state" = {
                    mountpoint = "/mnt/state/01";
                    mountOptions = [ "noatime" ];
                  };
                  "@media" = {
                    mountpoint = "/mnt/media/01";
                    mountOptions = [ "noatime" ];
                  };
                };
              };
            };
          };
        };
      };
      ssd01 = {
        type = "disk";
        device = "/dev/sdc";
        content = {
          type = "gpt";
          partitions = {
            swap = {
              size = "16G";
              content = {
                type = "swap";
                randomEncryption = false;
              };
            };
            data = {
              size = "100%";
              content = {
                type = "btrfs";
                extraArgs = [ "-f" ];
                subvolumes = {
                  "@home" = {
                    mountpoint = "/mnt/merge/02";
                    mountOptions = [ "noatime" ];
                  };
                  "@data" = {
                    mountpoint = "/mnt/data/02";
                    mountOptions = [ "noatime" ];
                  };
                  "@state" = {
                    mountpoint = "/mnt/state/02";
                    mountOptions = [ "noatime" ];
                  };
                  "@media" = {
                    mountpoint = "/mnt/media/02";
                    mountOptions = [ "noatime" ];
                  };
                };
              };
            };
          };
        };
      };
      hdd01 = {
        type = "disk";
        device = "/dev/sdb";
        content = {
          type = "gpt";
          partitions = {
            data = {
              size = "100%";
              content = {
                type = "btrfs";
                extraArgs = [ "-f" ];
                subvolumes = {
                  "@home" = {
                    mountpoint = "/mnt/merge/03";
                    mountOptions = [ "noatime" ];
                  };
                  "@data" = {
                    mountpoint = "/mnt/data/03";
                    mountOptions = [ "noatime" ];
                  };
                  "@state" = {
                    mountpoint = "/mnt/state/03";
                    mountOptions = [ "noatime" ];
                  };
                  "@media" = {
                    mountpoint = "/mnt/media/03";
                    mountOptions = [ "noatime" ];
                  };
                };
              };
            };
          };
        };
      };
      hdd02 = {
        type = "disk";
        device = "/dev/sda";
        content = {
          type = "gpt";
          partitions.data = {
            size = "100%";
            content = {
              type = "btrfs";
              extraArgs = [ "-f" ];
              mountpoint = "/mnt/parity";
              mountOptions = [
                "nodatacow"
                "noatime"
              ];
            };
          };
        };
      };
    };
  };
}
