import { Router } from 'express';
import { ImportBatch } from '../models/index.js';
import { getEntity } from '../services/registry.js';
import { loadRefs, prepare, findDependents } from '../services/integrity.js';
import { parseFile, autoMapping } from '../services/fileImport.js';
import { record } from '../services/audit.js';
import { ah, actorOf, csvEscape, HttpError } from '../utils.js';

/**
 * Bulk load (data migration).
 *
 * POST /api/environments/:envId/imports
 * {
 *   "entity": "patients" | "appointments" | "providers" | ... ,
 *   "rows": [ { ...source row... } ],                // OR
 *   "file": { "name": "x.csv", "text"|"base64"|"url": …, "sheet": "Patients" },
 *   "mapping": { "Patient_ID": "patientId", ... },   // optional: source column -> EMR field (auto-mapped by header name if omitted)
 *   "rowNumbers": [2, 3, ...],                       // optional: original line numbers for reporting
 *   "sourceName": "Synthetic_Demographics.csv",       // optional
 *   "dryRun": false                                   // true = check only, write nothing
 * }
 *
 * Only the integrity guardrails run here. Rows that pass are loaded, rows that
 * fail are rejected with reasons. Business validation and deciding WHICH rows
 * to send is left to the caller (e.g. Beacon).
 */
const router = Router({ mergeParams: true });

function applyMapping(row, mapping) {
  if (!mapping) return row;
  const out = {};
  for (const [src, target] of Object.entries(mapping)) {
    if (target) out[target] = row[src];
  }
  return out;
}

router.post('/', ah(async (req, res) => {
  const { env } = req;
  const actor = actorOf(req);
  const started = Date.now();
  const body = req.body || {};
  const { entity, dryRun = false } = body;
  let { rows, mapping, rowNumbers, sourceName } = body;
  const def = getEntity(entity);
  if (!def) throw new HttpError(400, `Unknown entity "${entity}"`);
  if (body.file) {
    const parsed = await parseFile(body.file);
    rows = parsed.rows;
    rowNumbers = parsed.lines;
    sourceName = sourceName || (parsed.sheet ? `${parsed.name} [${parsed.sheet}]` : parsed.name);
    if (!mapping) mapping = autoMapping(parsed.headers, def.fields);
  } else if (Array.isArray(rows) && rows.length && !mapping) {
    // Rows whose keys are not EMR field names (e.g. "Patient_ID") are auto-mapped by header name.
    const headers = Object.keys(rows[0]);
    if (!headers.some((h) => def.fields.some((fl) => fl.name === h))) mapping = autoMapping(headers, def.fields);
  }
  if (!Array.isArray(rows) || rows.length === 0) throw new HttpError(400, 'Send a non-empty "rows" array or a "file"');
  if (rows.length > 50000) throw new HttpError(413, 'Maximum 50,000 rows per import');

  const batch = new ImportBatch({ environmentId: env._id, entity, sourceName: sourceName || 'api', dryRun: !!dryRun, actor });
  const refs = await loadRefs(env._id, entity);
  const results = [];
  const docs = [];
  const docResultIdx = [];

  rows.forEach((row, i) => {
    const rowNumber = Array.isArray(rowNumbers) && rowNumbers[i] ? rowNumbers[i] : i + 2;
    const { data, errors } = prepare(entity, applyMapping(row, mapping), refs, { mode: 'create' });
    const key = data[def.key] ?? '';
    if (errors.length) {
      results.push({ rowNumber, key, status: 'rejected', errors });
      return;
    }
    refs.keys[entity].add(key); // catches duplicates inside the same file
    results.push({ rowNumber, key, status: dryRun ? 'ok' : 'loaded', errors: [] });
    if (!dryRun) {
      docs.push({ ...data, environmentId: env._id, importBatchId: batch._id });
      docResultIdx.push(results.length - 1);
    }
  });

  if (docs.length) {
    try {
      await def.model.insertMany(docs, { ordered: false });
    } catch (e) {
      const writeErrors = e.writeErrors || e.result?.writeErrors;
      if (!writeErrors) throw e;
      for (const we of writeErrors) {
        const idx = we.index ?? we.err?.index;
        const r = results[docResultIdx[idx]];
        if (r) Object.assign(r, { status: 'rejected', errors: [{ field: def.key, code: 'DB_ERROR', message: we.errmsg || we.err?.errmsg || 'Write failed' }] });
      }
    }
  }

  const loaded = results.filter((r) => r.status !== 'rejected').length;
  const errorsByCode = {};
  results.forEach((r) => r.errors.forEach((e) => { errorsByCode[e.code] = (errorsByCode[e.code] || 0) + 1; }));
  const durationMs = Date.now() - started;
  batch.results = results;
  batch.summary = { total: rows.length, loaded: dryRun ? 0 : loaded, rejected: rows.length - loaded };
  batch.stats = { durationMs, rowsPerSecond: Math.round((rows.length / Math.max(durationMs, 1)) * 1000), errorsByCode };
  batch.status = dryRun ? 'Dry run' : 'Completed';
  await batch.save();
  await record({
    environmentId: env._id, actor, action: dryRun ? 'import.dry_run' : 'import.completed',
    entityType: 'importBatch', entityKey: String(batch._id),
    after: { entity, sourceName: batch.sourceName, summary: batch.summary, stats: batch.stats },
  });
  // Large batches: send the full per-row results only when asked, to keep responses small.
  const out = batch.toObject();
  if (body.includeResults === false || (body.includeResults !== true && results.length > 500)) {
    out.results = results.filter((r) => r.status === 'rejected');
    out.resultsTruncated = true;
  }
  res.status(201).json(out);
}));

router.get('/', ah(async (req, res) => {
  const items = await ImportBatch.find({ environmentId: req.env._id }).select('-results').sort({ createdAt: -1 }).lean();
  res.json(items);
}));

router.get('/:batchId', ah(async (req, res) => {
  const batch = await ImportBatch.findOne({ _id: req.params.batchId, environmentId: req.env._id }).lean();
  if (!batch) throw new HttpError(404, 'Import batch not found');
  res.json(batch);
}));

/** Rejected rows as CSV, for the data owner to fix and re-upload. */
router.get('/:batchId/errors.csv', ah(async (req, res) => {
  const batch = await ImportBatch.findOne({ _id: req.params.batchId, environmentId: req.env._id }).lean();
  if (!batch) throw new HttpError(404, 'Import batch not found');
  const lines = ['Row,Record_ID,Field,Error_Code,Message'];
  for (const r of batch.results.filter((x) => x.status === 'rejected')) {
    for (const e of r.errors) lines.push([r.rowNumber, r.key, e.field, e.code, e.message].map(csvEscape).join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="import-errors-${batch._id}.csv"`);
  res.send(`${lines.join('\n')}\n`);
}));

router.post('/:batchId/rollback', ah(async (req, res) => {
  const { env } = req;
  const batch = await ImportBatch.findOne({ _id: req.params.batchId, environmentId: env._id });
  if (!batch) throw new HttpError(404, 'Import batch not found');
  if (batch.status !== 'Completed') throw new HttpError(400, `Only completed imports can be rolled back (this one is "${batch.status}")`);
  const def = getEntity(batch.entity);
  const keys = (await def.model.find({ importBatchId: batch._id }).select(def.key).lean()).map((d) => d[def.key]);
  const deps = await findDependents(env._id, batch.entity, keys, { excludeBatchId: batch._id });
  if (deps.length) {
    throw new HttpError(409, 'Cannot roll back: records from other imports or manual entry reference this batch. Roll those back first.', deps);
  }
  const { deletedCount } = await def.model.deleteMany({ environmentId: env._id, importBatchId: batch._id });
  batch.status = 'Rolled back';
  batch.rolledBackAt = new Date();
  batch.rolledBackBy = actorOf(req);
  await batch.save();
  await record({
    environmentId: env._id, actor: actorOf(req), action: 'import.rolled_back',
    entityType: 'importBatch', entityKey: String(batch._id), after: { entity: batch.entity, deletedCount },
  });
  res.json({ ok: true, deletedCount });
}));

export default router;
