{
  lib,
  stdenv,
  fetchurl,
  makeWrapper,
}:
let
  coreVersion = "0.1.23";
  appVersion = "0.1.20";

  herdr-core = stdenv.mkDerivation {
    pname = "herdr-core";
    version = coreVersion;

    src = fetchurl {
      url = "https://releases.herdr.dev/core/${coreVersion}/herdr-core-macos-aarch64.tar.gz";
      hash = "sha256-QmJ8uTKNGBuAqqgvZOT0BP198S+fjHIyadcgjV6nbQk=";
    };

    sourceRoot = ".";

    installPhase = ''
      runHook preInstall

      install -Dm755 herdr-core $out/bin/herdr-core
      ln -s herdr-core $out/bin/hc
      install -Dm644 LICENSE $out/share/licenses/herdr-core/LICENSE
      install -Dm644 THIRD-PARTY-NOTICES $out/share/licenses/herdr-core/THIRD-PARTY-NOTICES

      runHook postInstall
    '';

    meta = {
      description = "herdr-core (hc): terminals for coding agents that keep running";
      homepage = "https://herdr.dev";
      license = lib.licenses.asl20;
      mainProgram = "herdr-core";
      platforms = [ "aarch64-darwin" ];
      sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
    };
  };

  herdr-app = stdenv.mkDerivation {
    pname = "herdr-app";
    version = appVersion;

    src = fetchurl {
      url = "https://releases.herdr.dev/app/${appVersion}/herdr-app-macos-aarch64.tar.gz";
      hash = "sha256-G2dN7LG9S3VfntuUYwbqHqLly4WU/+zB/p8bhAc+fPs=";
    };

    nativeBuildInputs = [ makeWrapper ];

    installPhase = ''
      runHook preInstall

      install -d $out/Applications
      cp -R Herdr.app $out/Applications/
      install -Dm644 Herdr.app/Contents/Resources/LICENSE $out/share/licenses/herdr-app/LICENSE
      install -Dm644 Herdr.app/Contents/Resources/THIRD-PARTY-NOTICES $out/share/licenses/herdr-app/THIRD-PARTY-NOTICES
      makeWrapper $out/Applications/Herdr.app/Contents/MacOS/Herdr $out/bin/herdr-app \
        --prefix PATH : ${lib.makeBinPath [ herdr-core ]}

      runHook postInstall
    '';

    meta = {
      description = "Terminals and coding agents that keep running";
      homepage = "https://herdr.dev";
      license = lib.licenses.asl20;
      mainProgram = "herdr-app";
      platforms = [ "aarch64-darwin" ];
      sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
    };
  };
in
{
  inherit herdr-app herdr-core;
}
