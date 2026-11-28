import fs from 'node:fs';

async function testHttpUpload() {
  console.log('=== Testing HTTP Upload Endpoint (/api/meetings/upload) with 50.80 MB Video ===');

  // 1. Sign in
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'asthaa1031@gmail.com', password: 'Astha@1027', mode: 'signin' }),
  });

  const cookie = loginRes.headers.get('set-cookie');
  console.log(`Login status: ${loginRes.status}, Cookie: ${cookie ? 'received' : 'none'}`);
  if (!loginRes.ok) throw new Error('Login failed: ' + (await loginRes.text()));

  // 2. Prepare upload payload
  const filePath = 'C:/Users/ASTHA/Downloads/meetrix_demo-1.mp4';
  const fileBytes = fs.readFileSync(filePath);
  console.log(`Uploading ${filePath} (${(fileBytes.length / (1024 * 1024)).toFixed(2)} MB)...`);

  const blob = new Blob([fileBytes], { type: 'video/mp4' });
  const form = new FormData();
  form.append('file', blob, 'meetrix_demo-1.mp4');
  form.append('title', 'Meetrix Demo Product & Team Sync');
  form.append('description', '50.80 MB executive meeting demo');

  const uploadStart = Date.now();
  const uploadRes = await fetch('http://localhost:3000/api/meetings/upload', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form,
  });

  const elapsed = ((Date.now() - uploadStart) / 1000).toFixed(1);
  const data = await uploadRes.json();
  console.log(`\nHTTP Upload Response Status: ${uploadRes.status} in ${elapsed}s`);

  if (!uploadRes.ok) {
    console.error('Upload failed:', JSON.stringify(data, null, 2));
    throw new Error('Upload returned ' + uploadRes.status);
  }

  console.log('✓ Meeting ID:', data.meeting?.id);
  console.log('✓ Meeting Status:', data.meeting?.status);
  console.log('✓ Duration Seconds:', data.meeting?.durationSeconds);
  console.log('✓ Transcript Utterances:', data.meeting?.transcriptUtterances?.length);
  console.log('✓ Speakers Count:', data.meeting?.speakers?.length);
  console.log('✓ Decisions Extracted:', data.extraction?.decisions?.length);
  console.log('✓ Action Items Extracted:', data.extraction?.actionItems?.length);
  console.log('\nSample Decisions:');
  for (const d of data.extraction?.decisions || []) {
    console.log(`  • ${d.title} (Impact: ${d.impactScore}/5)`);
  }
  console.log('\nSample Action Items:');
  for (const a of data.extraction?.actionItems || []) {
    console.log(`  • [${a.priority}] ${a.title} -> ${a.inferredOwnerName}`);
  }

  console.log('\n=== COMPLETE UPLOAD-TO-SUMMARY PIPELINE VERIFIED! ===');
}

testHttpUpload().catch((err) => {
  console.error('\n❌ HTTP Upload Test Failed:', err);
  process.exit(1);
});
