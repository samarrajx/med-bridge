import assert from 'node:assert/strict';

const baseUrl = process.env.SMOKE_BASE_URL || 'http://localhost:3000';

async function main() {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200, 'Expected /api/health to return 200');
  const health = await healthRes.json();
  assert.equal(health.status, 'ok');

  const intakeRes = await fetch(`${baseUrl}/api/intake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messyText: 'Mom took Eliquis 5mg twice daily and Advil 400mg 3 times a day, feels dizzy.',
    }),
  });
  assert.equal(intakeRes.status, 200, 'Expected /api/intake to return 200');
  const intake = await intakeRes.json();
  assert.ok(Array.isArray(intake.medications) && intake.medications.length >= 2);

  const verifyRes = await fetch(`${baseUrl}/api/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      medications: intake.medications,
      context: intake.context,
      rawInputCharacters: 82,
      inputChannelCount: 1,
    }),
  });
  assert.equal(verifyRes.status, 200, 'Expected /api/verify to return 200');
  const verified = await verifyRes.json();
  assert.equal(verified.urgency, 'URGENT_CLINIC');
  assert.ok(verified.alerts.length > 0);
  process.stdout.write(
    `Live smoke passed against ${baseUrl}: urgency=${verified.urgency}, alerts=${verified.alerts.length}\n`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
