/**
 * 🧪 Test Script: Verify department_id INTEGER fix
 *
 * This script tests that staff invitation creation works with departmentId as an integer
 *
 * Usage:
 *   pnpm ts-node scripts/test-department-id-fix.ts
 *
 * Requirements:
 *   - Backend server running on http://localhost:3000
 *   - Database fix already applied (department_id as INTEGER)
 *   - Valid admin token or authentication configured
 */

import fetch from 'node-fetch';

async function testDepartmentIdFix() {
  const API_URL = process.env.API_URL || 'http://localhost:3000';
  const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@test.com';
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Test123!@#';

  console.log('\n🧪 Testing department_id INTEGER fix...\n');
  console.log('📍 API URL:', API_URL);
  console.log('👤 Admin Email:', ADMIN_EMAIL);

  try {
    // Step 1: Login to get token
    console.log('\n1️⃣  Logging in...');
    const loginResponse = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
      }),
    });

    if (!loginResponse.ok) {
      console.error('❌ Login failed:', loginResponse.statusText);
      const errorData = await loginResponse.json();
      console.error('Error details:', errorData);
      return;
    }

    const loginData = (await loginResponse.json()) as { access_token: string };
    const token = loginData.access_token;
    console.log('✅ Login successful, token obtained');

    // Step 2: Create staff invitation with INTEGER department_id
    console.log(
      '\n2️⃣  Creating staff invitation with departmentId=12 (INTEGER)...',
    );

    const invitationPayload = {
      email: `teststaff-${Date.now()}@test.com`,
      structureId: 'test-structure-id', // Replace with actual structure ID
      departmentId: 12, // THIS IS AN INTEGER - the fix should handle this
      roles: ['MEDECIN_SIMPLE'],
      invitedBy: ADMIN_EMAIL,
      personalInfo: {
        nom: 'Test',
        prenom: 'Staff',
      },
    };

    console.log('Payload:', JSON.stringify(invitationPayload, null, 2));

    const inviteResponse = await fetch(`${API_URL}/api/staff/invite`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(invitationPayload),
    });

    if (!inviteResponse.ok) {
      console.error('❌ Staff invitation failed:', inviteResponse.statusText);
      const errorData = await inviteResponse.text();
      console.error('Error details:', errorData);
      return;
    }

    const inviteData = (await inviteResponse.json()) as {
      invitationId: string;
      message: string;
    };
    console.log('✅ Staff invitation created successfully!');
    console.log('   Invitation ID:', inviteData.invitationId);
    console.log('   Message:', inviteData.message);

    console.log(
      '\n✅ TEST PASSED: department_id INTEGER fix is working correctly!\n',
    );
  } catch (error) {
    console.error('\n❌ TEST FAILED');
    console.error(
      'Error:',
      error instanceof Error ? error.message : String(error),
    );
  }
}

testDepartmentIdFix();
