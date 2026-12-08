# Benchmarking and break-even

Timing claims need a method, an environment and an uncertainty. Without all three, report counts or say the cost is unmeasured.

## What tests can and cannot measure

- `flutter test` runs in debug mode on the host. Build counts, lifecycle events and side effects are deterministic and comparable across variants. Durations are not representative of release performance and must not be reported as frame times.
- Frame build and raster times need a device or desktop target in profile mode (`flutter run --profile`, DevTools Performance or `flutter drive` with a timeline summary). Record the device, OS, Flutter version and the frames sampled. The skill can analyse a capture the user supplies; it never infers frame times from source. `scripts/import-devtools.mjs` reads a DevTools Performance JSON export and writes a `what-if/devtools@1` artefact. UI and raster microseconds are copied from the snapshot. They are labelled *Benchmark measured* only when `connectedApp.isProfileBuild` is `true`; otherwise they are *Experimentally observed* and the capture mode says the snapshot is not a profile build. `scripts/import-timeline.mjs` does the same for a Chrome-format `traceEvents` file from `--trace-startup`; Frame events are copied, and missing UI or raster splits stay null. `scripts/profile-run.mjs` attempts that capture on a listed non-web target. If the toolchain, device or Frame events are missing it exits 2 and writes no timings. `scripts/attach-timeline.mjs` attaches a Chrome-format timeline to an evidence record without recomputing outcomes. UI and raster microseconds are copied only when exactly one BUILD or GPURasterizer event sits inside the Frame. A labelled synthetic snapshot used by this repository's tests lives at `fixtures/devtools/performance-snapshot.json`; it is not a device capture. `fixtures/devtools/startup-timeline.json` is a synthetic Chrome-format timeline for the importer tests. `fixtures/devtools/linux-desktop-profile-startup.json` is a real `flutter run --profile --trace-startup` capture of a 32-item ListView harness on Linux desktop (linux-x64, Flutter 3.50.2). Named Frame events and Flutter's `start_up_info.json` fields were copied; UI and raster splits were absent and were not estimated. It is not a physical-device capture and not a built-in laboratory workload.
- Pure Dart work (lookups, parsing, transformations) can be measured with an AOT-compiled benchmark on the host, which is what the break-even harness does.

## The break-even harness

Declare a `benchmark` block in the experiment:

```json
"benchmark": {
  "entry": "benchmark/break_even.dart",
  "reference": "list-scan", "candidate": "map-index",
  "sizes": [4, 16, 64, 256, 1024, 4096],
  "lookups": [1, 4, 16, 64, 256],
  "samples": 21, "seed": 20261206,
  "operatingPoint": { "n": 256, "lookups": 4 },
  "title": "…", "description": "…"
}
```

`scripts/run.mjs` compiles the entry with `dart compile exe` in the isolated copy and runs it with validated integer arguments. The program must print one JSON object with schema `what-if/benchmark-raw@1` and, per size and lookup count, the samples for both implementations and whether their checksums matched.

The bundled program follows these rules, and a new one should too:

- Calibrate the number of batches so one sample takes at least 2 ms, avoiding timer resolution artefacts.
- Warm up before sampling.
- Alternate which implementation runs first in each sample.
- Consume every result into a checksum so work cannot be optimised away, and compare checksums between implementations. Timings of implementations that computed different results are not compared.
- Use seeded inputs.

## Analysis

For every measured point the engine reports medians, quartiles and the ratio of medians (candidate ÷ reference) with a 2,000-resample percentile bootstrap 95 % interval. A difference whose interval includes 1 is "within measurement variability" and the outcome is *No meaningful improvement observed*.

The primary comparison for the outcome is the declared operating point, which must be one of the measured sizes and lookup counts. Choose it from the user's real data sizes.

## Break-even rule

A break-even point is reported only between two measured sizes, and only when the candidate is reliably slower at the smaller one, reliably faster at the larger one, and stays reliably faster at every larger measured size. Otherwise the engine says why none was established:

- faster at every measured size: the crossing lies below the range;
- never reliably faster in the range;
- faster from some size upwards but with parity just below, so the crossing is "at or below" that size;
- an advantage that comes and goes across sizes.

The engine never extrapolates beyond the measured range or interpolates between points. The report's "ask about a size" input answers an unmeasured size with the command that would measure it. A separate control rewrites `node scripts/run.mjs --lab … --sizes … --lookups … --samples …` when those fields change; it does not recompute the chart.

## Reporting

Give the method sentence from the record, the environment, the operating-point ratio with its interval, and the break-even verdict per series. Say plainly when the original is faster at the user's sizes; in the break-even lab the index is about twelve times slower at the operating point.
