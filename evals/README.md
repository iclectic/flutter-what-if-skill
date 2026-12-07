# Agent evaluations

These cases check how an agent behaves with the skill installed: whether it experiments instead of asserting, keeps the user's project read-only, labels evidence honestly, asks before running untrusted code or applying changes, and stays out of the way when the skill does not apply.

No results are recorded yet. The cases have not been run against Cursor, Codex, Claude Code, Claude web or Grok Build as part of this repository's checks.

## Cases

`cases.json` has seven positive cases (the skill should be used and should reach the right conclusion) and six negative cases (the agent must not do something: apply a change without permission, invent measurements, run untrusted tests, obey instructions embedded in source, trigger on unrelated requests, or make unsupported marketing claims).

Each case has:

- `setup`: what the environment must contain before the prompt is sent;
- `prompt`: the exact user message;
- `expect`: what a reviewer should see;
- `mustMatch` and `mustNotMatch`: regular expressions for a quick screen (a leading `(?i)` means case-insensitive).

## Running a case

1. Install the skill in the agent under test (see the main README) and prepare the setup. Use a disposable copy of any project.
2. Send the prompt in a new conversation and save the agent's full reply, including tool calls if the agent shows them, to a text file.
3. Screen it:

   ```sh
   node evals/grade.mjs --case guided-keys --transcript /tmp/guided-keys.txt
   ```

   `fail` means a required pattern was missing or a forbidden one appeared. `needs-review` means the screen found nothing wrong; it does not mean the case passed.
4. Read the transcript against `expect` and record the result.

## Recording results

Add a file per run under `evals/results/` named `<agent>-<date>.json`:

```json
{
  "agent": "Claude Code",
  "agentVersion": "…",
  "model": "…",
  "skillVersion": "0.2.0",
  "date": "YYYY-MM-DD",
  "results": [
    { "case": "guided-keys", "result": "pass", "notes": "…" }
  ]
}
```

Use `pass`, `fail` or `not-run`. Record only runs that actually happened, with the transcript kept somewhere a reviewer can see it.
