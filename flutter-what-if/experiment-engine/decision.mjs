import { evidenceClasses, outcomeLabels } from './outcome.mjs';

const adrStatus = {
  'alternatives-viable': 'Accepted',
  'original-preferable': 'Rejected',
  inconclusive: 'Deferred',
  'insufficient-environment': 'Proposed',
};

const evidenceForRun = run => {
  if (run.status === 'executed') return evidenceClasses.observed;
  if (run.status === 'not-executed') return 'Not established';
  return evidenceClasses.inconclusive;
};

function bullets(items) {
  return items.filter(Boolean).map(item => `- ${item}`).join('\n') || '- None recorded.';
}

/**
 * Build an architecture decision report from an evidence record.
 * Every number and label is copied from the record; nothing is inferred.
 */
export function decisionDocument(record) {
  const experiment = record.experiment ?? {};
  const analysis = record.analysis ?? {};
  const run = record.run ?? {};
  const conclusion = analysis.conclusion ?? {};
  const env = run.environment ?? {};
  const captured = run.capturedAt ?? 'unknown';
  const status = adrStatus[conclusion.class] ?? 'Proposed';
  const packages = env.packages
    ? Object.entries(env.packages).map(([name, version]) => `${name} ${version}`).join(', ')
    : null;
  const flutter = env.flutter ? `Flutter ${env.flutter.version} (${env.flutter.channel}), Dart ${env.flutter.dart}` : null;
  const outcomes = (experiment.variants ?? []).map(variant => {
    const outcome = analysis.outcomes?.[variant.id];
    if (!outcome) return null;
    const reasons = (outcome.reasons ?? []).slice(0, 3).join(' ');
    return `- **${variant.label}** (\`${variant.id}\`): ${outcomeLabels[outcome.class] ?? outcome.class}. ${reasons}`.trim();
  }).filter(Boolean);
  const limitations = [
    ...(experiment.limitations ?? []),
    ...(experiment.variants ?? []).flatMap(variant => (variant.limitations ?? []).map(text => `${variant.label}: ${text}`)),
  ];
  const reproduce = run.reproduce ?? [];
  const title = experiment.question || experiment.title || 'Untitled experiment';
  return {
    schema: 'what-if/decision@1',
    experiment: experiment.id ?? null,
    evidence: record.id ?? null,
    status,
    conclusion: conclusion.class ?? null,
    capturedAt: captured,
    title,
    markdown: decisionMarkdown({
      title, status, captured, experiment, analysis, run, conclusion,
      flutter, packages, outcomes, limitations, reproduce, record,
    }),
  };
}

export function decisionMarkdown(parts) {
  const {
    title, status, captured, experiment, analysis, run, conclusion,
    flutter, packages, outcomes, limitations, reproduce, record,
  } = parts;
  const viable = (conclusion.viable ?? [])
    .map(id => (experiment.variants ?? []).find(variant => variant.id === id)?.label ?? id);
  const measure = experiment.measures?.find(item => item.primary);
  const benchmark = record.artifacts?.benchmark;
  const devtools = record.artifacts?.devtools;
  const frameEvidence = !devtools ? 'Not measured in this record'
    : devtools.evidence === 'benchmark-measured'
      ? `${evidenceClasses.measured} (imported DevTools profile frames; ${devtools.capture?.frames ?? 0} frames)`
      : `Imported DevTools frames labelled ${devtools.evidence}; not a profile build`;
  return `# Architecture decision: ${title}

- **Status:** ${status}
- **Experiment:** ${experiment.id ?? 'unknown'}
- **Evidence record:** ${record.id ?? 'unknown'}
- **Captured:** ${captured}
- **Run:** ${run.status ?? 'unknown'}

## Context

${experiment.hypothesis?.statement ?? experiment.summary ?? 'No hypothesis was recorded.'}

Independent variables: ${(experiment.hypothesis?.independent ?? ['not stated']).join('; ')}.
Dependent variables: ${(experiment.hypothesis?.dependent ?? ['not stated']).join('; ')}.
What would falsify this: ${(experiment.hypothesis?.falsification ?? ['not stated']).join('; ')}.

## Decision

${outcomeLabels[conclusion.class] ?? conclusion.class ?? 'No conclusion.'}

${conclusion.text ?? 'The engine produced no conclusion text.'}

${viable.length ? `Viable alternatives under the tested scope: ${viable.join(', ')}.` : 'No alternative is recommended from this record.'}

Do not apply a change to a project from this report. A patch is a separate, authorised step.

## Consequences

${outcomes.join('\n') || '- No variant outcomes were recorded.'}

## Evidence

${bullets([
  `Behavioural contracts: ${evidenceForRun(run)}.`,
  `Build counts: ${run.status === 'executed' ? `${evidenceClasses.observed} (debug-mode widget tests, not frame times)` : 'Not measured'}.`,
  measure ? `Primary measure: ${measure.label} (${measure.direction} is better${measure.unit ? `, ${measure.unit}` : ''}).` : null,
  benchmark ? `AOT timings: ${evidenceClasses.measured}. See the break-even artefact in the evidence record.` : 'AOT timings: not in this record.',
  `Frame, layout and paint cost: ${frameEvidence}.`,
  flutter ? `Environment: ${flutter}.` : 'Flutter version: not recorded.',
  packages ? `Packages: ${packages}.` : null,
  run.host ? `Host: ${run.host.os}; Node ${run.host.node}.` : null,
  run.isolation ? `Isolation: ${run.isolation.strategy}; original modified: ${run.isolation.originalModified ? 'yes' : 'no'}.` : null,
])}

Every claim above is taken from the evidence record. Simulated, inferred or missing results are not promoted to measurements.

## Limitations

${bullets(limitations)}

A finite workload cannot prove equivalence for all inputs. Do not generalise beyond the workloads, versions and environment in this record.

## Reproduction

${reproduce.length ? reproduce.map(command => `\`\`\`\n${command}\n\`\`\``).join('\n\n') : 'No reproduction command was recorded.'}

To regenerate this document from the same record:

\`\`\`
node scripts/decision-report.mjs --evidence <this-record.json>
\`\`\`
`;
}

export const decisionReport = record => decisionDocument(record).markdown;
