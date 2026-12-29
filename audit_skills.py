"""Fetch upstream public documentation as inert data for the monthly editorial review."""
import base64
import concurrent.futures
import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit


def inspect(item):
    url = urlsplit(item.get("repository") or item["source"])
    if url.hostname != "github.com" or not re.fullmatch(r"/[\w.-]+/[\w.-]+/?", url.path):
        return {"status": "manual"}
    repo = url.path.strip("/").removesuffix(".git")
    doc = urlsplit(item.get("documentation", ""))
    path = ""
    if doc.hostname == "github.com" and doc.path.startswith("/" + repo + "/blob/"):
        path = unquote(doc.path.split("/", 5)[-1])
    endpoint = "contents/" + quote(path) if path.lower().endswith(".md") and ".." not in path.split("/") else "readme"
    try:
        result = subprocess.run(["gh", "api", f"repos/{repo}/{endpoint}"], capture_output=True, timeout=45)
        if result.returncode:
            return {"status": "unavailable", "error": result.stderr.decode(errors="replace")[:140]}
        data = json.loads(result.stdout)
        text = base64.b64decode(data["content"]).decode("utf-8", errors="replace")
        if not text.strip():
            return {"status": "empty"}
        return {"status": "ok", "file": data["html_url"], "sha": data["sha"], "text": text}
    except (ValueError, KeyError, TypeError, subprocess.TimeoutExpired) as error:
        return {"status": "error", "error": str(error)[:140]}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python audit_skills.py <output JSON outside the repository>")
    out = Path(sys.argv[1]).resolve()
    if Path(__file__).resolve().parent in out.parents:
        sys.exit("Keep external documentation outside the published repository")
    skills = [i for i in json.loads(Path("prompts.json").read_text("utf8")) if i["kind"] == "skill"]
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        records = {i["id"]: result for i, result in zip(skills, pool.map(inspect, skills))}
    out.write_text(json.dumps(records, ensure_ascii=False), "utf8")
    print(sum(r["status"] == "ok" for r in records.values()), "documents fetched out of", len(records))
