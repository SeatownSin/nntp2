# Settings through config

Move the settings that are read straight from the environment into the
`config` module, as "Settings and secrets" in the
[structure skill](../../.claude/skills/structure/SKILL.md) says: `PORT` in
`app/server.ts`, `NNTP2_SIM_DIR` and `NNTP2_EXPERIMENTS_DIR` in
`scripts/experiment.ts`, and `CHROME` in `scripts/walkthrough.ts`. Each
gets a default in `config/default.json` and a row in the README's table.

## Open questions

1. `scripts/sim.sh` sets `PORT` for each simulated user and is a shell
   script. Does it keep setting the environment variable, with the server
   reading it through `config`?
2. Whether `PORT` keeps its name or becomes `NNTP2_PORT` like the others.
