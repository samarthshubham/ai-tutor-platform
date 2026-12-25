import os
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent


def git(repo, *args):
    subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True)


class ScriptRepo:
    def __init__(self, files):
        self.dir = tempfile.TemporaryDirectory()
        self.path = self.dir.name
        git(self.path, "init", "-q", "-b", "main")
        git(self.path, "config", "user.email", "ci@example.com")
        git(self.path, "config", "user.name", "CI")
        for name in files:
            self.write(name)
        git(self.path, "add", ".")
        git(self.path, "commit", "-q", "-m", "base")

    def write(self, name, text="x\n"):
        target = Path(self.path, name)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text)

    def commit(self, *names):
        for name in names:
            self.write(name, "changed\n")
        git(self.path, "add", ".")
        git(self.path, "commit", "-q", "-m", "change")

    def run(self, script, env=None):
        result = subprocess.run(
            ["bash", str(SCRIPTS / script)],
            cwd=self.path,
            capture_output=True,
            text=True,
            env={"PATH": os.environ["PATH"], **(env or {})},
        )
        outputs = dict(line.split("=", 1) for line in result.stdout.splitlines() if "=" in line)
        return result.returncode, outputs, result.stderr

    def close(self):
        self.dir.cleanup()


APPS = ["tutor-api/pom.xml", "tutor-web/package.json", "tutor-react/package.json"]


class ChangedAreasTest(unittest.TestCase):
    def areas(self, *changed, event="pull_request"):
        repo = ScriptRepo(APPS)
        self.addCleanup(repo.close)
        if changed:
            repo.commit(*changed)
        env = {"DIFF_RANGE": "HEAD~1...HEAD"} if changed else {"GITHUB_EVENT_NAME": event}
        return repo.run("changed-areas.sh", env)[1]

    def test_react_source_change_runs_only_react(self):
        self.assertEqual(
            self.areas("tutor-react/src/App.tsx"),
            {"backend": "false", "frontend": "false", "react": "true"},
        )

    def test_react_markdown_change_skips_react(self):
        self.assertEqual(self.areas("tutor-react/README.md")["react"], "false")

    def test_angular_change_skips_react(self):
        areas = self.areas("tutor-web/apps/tutor-app/src/main.ts")
        self.assertEqual((areas["frontend"], areas["react"]), ("true", "false"))

    def test_ci_workflow_change_runs_everything(self):
        self.assertEqual(
            self.areas(".github/workflows/ci.yml"),
            {"backend": "true", "frontend": "true", "react": "true"},
        )

    def test_push_to_main_runs_every_app_that_exists(self):
        self.assertEqual(
            self.areas(event="push"),
            {"backend": "true", "frontend": "true", "react": "true"},
        )


class RoadmapGuardReactTest(unittest.TestCase):
    def guard(self, *changed):
        repo = ScriptRepo(APPS + ["docs/roadmap/ai-tutor.md"])
        self.addCleanup(repo.close)
        repo.write("docs/roadmap/ai-tutor.md", "#### E11-S1 · React app skeleton\n")
        repo.commit(*changed)
        return repo.run(
            "roadmap-guard.sh",
            {"DIFF_RANGE": "HEAD~1...HEAD", "PR_BODY": "Roadmap story: E11-S1"},
        )

    def test_react_source_without_test_fails(self):
        code, _, stderr = self.guard("tutor-react/src/app/App.tsx")
        self.assertEqual(code, 1)
        self.assertIn("tutor-react source changed without any test change", stderr)

    def test_react_source_with_test_passes(self):
        code, outputs, _ = self.guard("tutor-react/src/app/App.tsx", "tutor-react/src/app/App.test.tsx")
        self.assertEqual(code, 0)
        self.assertEqual(outputs["review"], "true")

    def test_react_config_change_is_a_code_change(self):
        code, outputs, _ = self.guard("tutor-react/vite.config.ts")
        self.assertEqual(code, 0)
        self.assertEqual(outputs["story"], "E11-S1")


if __name__ == "__main__":
    unittest.main()
