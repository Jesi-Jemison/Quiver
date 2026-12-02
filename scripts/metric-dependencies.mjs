// Pure dependency evaluation. Persistence and reviewed workers are separate adapters.
export const systems = Object.freeze(['native', 'swfa_rating', 'shirewood_ranking', 'milestones', 'data_coverage']);
const routes = new Set(['historical_infill', 'rescrape', 'reconciliation', 'development', 'calculation_retry']);
export function validateRegistry(definitions) {
  const registry = new Map();
  for (const rule of definitions) {
    if (!rule.key || !rule.version || !systems.includes(rule.system) || registry.has(rule.key)) throw Error('Invalid or duplicate metric definition');
    if (!Array.isArray(rule.dependencies)) throw Error('Dependencies must be explicit');
    for (const check of rule.dependencies) if (!check.key || !check.version || !routes.has(check.route)) throw Error('Invalid dependency contract');
    registry.set(rule.key, structuredClone(rule));
  }
  const visiting = new Set(), done = new Set();
  function visit(key) {
    if (visiting.has(key)) throw Error('Dependency cycle');
    if (done.has(key)) return;
    const rule = registry.get(key); if (!rule) throw Error('Unknown upstream metric');
    visiting.add(key); for (const upstream of rule.upstream || []) visit(upstream);
    visiting.delete(key); done.add(key);
  }
  for (const key of registry.keys()) visit(key);
  return registry;
}
export function evaluateDependencies(rule, scope, evidence, snapshot) {
  if (!scope || !snapshot.sourceVersion || !snapshot.policyVersion || !snapshot.implementationVersion) throw Error('Versioned scope required');
  const checks = rule.dependencies.map(check => {
    const fact = evidence[check.key];
    let state = 'calculated';
    if (check.route === 'development' && !fact?.implemented) state = 'rule_pending';
    else if (!fact || fact.value === null || fact.value === undefined) state = 'missing_evidence';
    else if (fact.conflicting) state = 'conflicting_evidence';
    else if (fact.sourceVersion !== snapshot.sourceVersion) state = 'stale';
    else if (check.minimumSample !== undefined && (!Number.isFinite(fact.sample) || fact.sample < check.minimumSample)) state = 'insufficient_evidence';
    else if (check.requireComplete && fact.complete !== true) state = 'missing_evidence';
    return { key: check.key, version: check.version, state, blocking: check.blocking !== false, evidenceIds: [...(fact?.evidenceIds || [])], route: check.route };
  });
  const failures = checks.filter(c => c.state !== 'calculated');
  const blocked = failures.find(c => c.blocking);
  return {
    metric: rule.key, system: rule.system, ruleVersion: rule.version, scope, snapshot: structuredClone(snapshot),
    state: blocked?.state || (failures.length ? 'provisional' : 'calculated'), canCalculate: !blocked,
    checks,
    repairs: failures.map(c => ({
      // Stable tuple encoding avoids collisions and deduplicates across consumers.
      key: JSON.stringify([c.key, c.version, scope]), route: c.route, scope,
      dependency: c.key, state: c.state, affectedMetric: rule.key, affectedSystem: rule.system
    }))
  };
}
export function affectedMetrics(registry, changedKeys) {
  const affected = new Set(changedKeys); let changed = true;
  while (changed) {
    changed = false;
    for (const rule of registry.values()) if (!affected.has(rule.key) && (rule.upstream || []).some(k => affected.has(k))) { affected.add(rule.key); changed = true; }
  }
  return [...affected].filter(k => registry.has(k));
}
