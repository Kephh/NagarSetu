import crypto from 'crypto';
import ContradictionModel from '../models/ContradictionModel.js';
import ContradictionTrainingSignal from '../models/ContradictionTrainingSignal.js';

const DEFAULT_BATCH_SIZE = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

function nextLocalMidnightDelay(now = new Date()) {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(1000, next.getTime() - now.getTime());
}

export async function runContradictionTrainingBatch({ batchSize = DEFAULT_BATCH_SIZE } = {}) {
  const runId = crypto.randomUUID();
  let totalProcessed = 0;
  let totalFailed = 0;
  const staleProcessingCutoff = new Date(Date.now() - 2 * 60 * 60 * 1000);

  await ContradictionTrainingSignal.updateMany(
    { status: 'processing', updatedAt: { $lt: staleProcessingCutoff } },
    { $set: { status: 'pending', runId: null, error: 'Recovered stale processing signal' } }
  );

  while (true) {
    const pending = await ContradictionTrainingSignal.find({ status: 'pending' })
      .sort({ createdAt: 1 })
      .limit(batchSize)
      .select('_id')
      .lean();

    if (pending.length === 0) break;

    const ids = pending.map((signal) => signal._id);
    await ContradictionTrainingSignal.updateMany(
      { _id: { $in: ids }, status: 'pending' },
      { $set: { status: 'processing', runId } }
    );

    const signals = await ContradictionTrainingSignal.find({ status: 'processing', runId })
      .sort({ createdAt: 1 });

    const model = await ContradictionModel.getActive();
    const processedIds = [];
    const failed = [];

    for (const signal of signals) {
      try {
        model.train(signal.features, signal.label, {
          source: signal.source,
          incidentId: signal.incident,
          candidateId: signal.candidate,
          selectedSide: signal.selectedSide,
          sampleWeight: signal.sampleWeight,
        });
        processedIds.push(signal._id);
      } catch (error) {
        failed.push({ id: signal._id, error: error.message });
      }
    }

    if (processedIds.length > 0) {
      await model.save();
      await ContradictionTrainingSignal.updateMany(
        { _id: { $in: processedIds }, runId },
        { $set: { status: 'processed', processedAt: new Date() } }
      );
    }

    for (const item of failed) {
      await ContradictionTrainingSignal.updateOne(
        { _id: item.id, runId },
        { $set: { status: 'failed', error: item.error, processedAt: new Date() } }
      );
    }

    totalProcessed += processedIds.length;
    totalFailed += failed.length;
  }

  if (totalProcessed === 0 && totalFailed === 0) {
    console.log('[ContradictionTraining] No pending signals');
  } else {
    console.log(`[ContradictionTraining] Processed ${totalProcessed}, failed ${totalFailed}`);
  }

  return { processed: totalProcessed, failed: totalFailed };
}

export function scheduleContradictionTraining() {
  const scheduleNext = (delay) => {
    const timer = setTimeout(async () => {
      try {
        await runContradictionTrainingBatch();
      } catch (error) {
        console.error('[ContradictionTraining] Batch failed:', error);
      } finally {
        scheduleNext(DAY_MS);
      }
    }, delay);

    timer.unref?.();
  };

  const delay = nextLocalMidnightDelay();
  console.log(`[ContradictionTraining] Next batch scheduled in ${Math.round(delay / 60000)} minutes`);
  scheduleNext(delay);
}
