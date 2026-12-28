"""Mirror the repository rules into the managed section of the local Shiju skill."""
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SKILL = Path.home() / ".codex/skills/shiju-prompt-toolbox/SKILL.md"
START = "<!-- shiju-rules:start -->"
END = "<!-- shiju-rules:end -->"


def sync(path, rules, check):
    original = path.read_text(encoding="utf-8")
    if original.count(START) != 1 or original.count(END) != 1:
        raise SystemExit("Missing or duplicate Shiju rule markers. Check SKILL.md before syncing.")
    before, body = original.split(START)
    if END not in body or not rules.strip() or START in rules or END in rules:
        raise SystemExit("Invalid rule boundaries or empty AGENTS.md.")
    after = body.split(END)[1]
    expected = before + START + "\n" + rules.rstrip() + "\n" + END + after
    if original != expected:
        if check:
            raise SystemExit("Shiju rules differ. Run python sync_skill.py")
        path.write_text(expected, encoding="utf-8", newline="\n")
    print("Shiju skill rules match AGENTS.md.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Report differences without writing")
    args = parser.parse_args()
    sync(SKILL, (ROOT / "AGENTS.md").read_text(encoding="utf-8"), args.check)
