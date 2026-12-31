# Reliable AI food capture

The interesting engineering problem is accepting an unreliable external estimate without losing a meal or silently counting unreviewed nutrition.

## Contract and prompt design

[`foodPrompt.ts`](../supabase/functions/_shared/foodPrompt.ts) contains a named, versioned prompt (`food-review-v2`). It specifies quantities, nutrient units, unknown values, portion assumptions and a JSON response shape. Image text, descriptions and search references are explicitly treated as untrusted data. This instruction reduces ambiguity; it does **not** establish prompt-injection resistance by itself.

[`foodAnalysis.ts`](../supabase/functions/_shared/foodAnalysis.ts) is shared by queued jobs and the synchronous endpoint used by older installed builds. Runtime validation rejects empty meals, invalid item names, missing required nutrients, negative values, strings and nonfinite or excessive numbers. Optional unknown nutrients remain unknown when deriving a missing total. Each newly analysed result includes its prompt version. Confidence is the model's uncalibrated estimate.

Analysis and web lookup use separate configured models in [`gemini.ts`](../supabase/functions/_shared/gemini.ts). A lookup failure produces an explicitly labelled estimate. Grounded links are retained as references, not treated as proof that the portion estimate is correct. Model availability, account eligibility and quotas remain external dependencies; no paid fallback is configured.

## Reliability and human review

1. Save the request as a durable analysis job before asking the model.
2. A worker claims a lease, preventing simultaneous processing of the same job.
3. Temporary failures use bounded backoff. Quota failures wait longer; billing/authentication failures pause for intervention.
4. An analysed job stays separate from confirmed food entries.
5. The person reviews/edits the result before approval counts it toward totals. Database approval is transactional and idempotent.

See [queue architecture](food-analysis-queue.md) and [Siri/photo capture](siri-and-sharing.md). Device capture credentials can enqueue meals; they do not grant general access to the account.

## What the evaluation demonstrates

Run `node --test scripts/food-analysis.test.cjs scripts/gemini-provider.test.cjs`.

The offline suite checks output validation, missing/unknown nutrients, request construction, separate search routing, failed lookup labelling, bounded retries, quota pauses, legacy response compatibility and prompt-version provenance. Tests use synthetic responses and do not transmit personal meals or consume model credits. Database integration scripts check queue ownership and approval behavior in rolled-back transactions.

These are contract and failure-recovery tests. They do **not** measure real-world nutrition accuracy, visual recognition quality, calibrated confidence or prompt-injection success rate. A future opt-in evaluation should use consented, labelled meals with known portions, publish per-nutrient error and review correction rates, and compare prompt versions on the same examples. No accuracy figures are claimed here.

## Portfolio demonstration

Show a meal saved during a simulated 503, its pending status, eventual analysis, a human correction and a single approved entry. Pair that demonstration with the contract tests and database ownership checks. This provides more evidence of engineering judgement than a prompt screenshot alone.
