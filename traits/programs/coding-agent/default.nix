{ ... }:
{
  lab.traits.programs.coding-agent.home =
    { ... }:
    {
      programs.pi.enable = true;
      programs.pi.extensions = [ ./pi-extensions/editor.ts ];
      programs.pi.instructions = [ ./AGENTS.md ];
    };
}
