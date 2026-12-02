{ pkgs ? import <nixpkgs> {} }:

let
  Sonos = pkgs.callPackage ./sonos.nix {
    perlPackages = pkgs.perlPackages;
  };
  # Optional: fsonosSim for integration tests
  # fsonosSim = pkgs.callPackage ./fsonos-sim.nix {};
in
pkgs.mkShell {
  buildInputs = [
    (pkgs.perl.withPackages (ps: with ps; [
      Sonos
      Carton
      NetAsyncHTTP
    ]))
    pkgs.nodejs
    pkgs.act
    pkgs.gh
  ];

  shellHook = ''
    export PERL5LIB="$PWD/perl/lib''${PERL5LIB:+:}$PERL5LIB"
    export PATH="$PWD/perl/local/bin:$PATH"
    # Optional: Set fsonos-sim binary if you have it installed elsewhere
    # export FSONOS_SIM_BIN="/path/to/fsonos"
    echo "Perl dev shell with Sonos dependencies"
  '';
}