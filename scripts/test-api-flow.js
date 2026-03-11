const axios = require('axios');

const BASE_URL = process.env.APP_BASE_URL || 'http://localhost:3000/api';
const staffEmail = process.env.STAFF_EMAIL || 'admin.staff@test.appmed.local';
const staffPassword = process.env.STAFF_PASSWORD || 'P@ssw0rd!';
const patientEmail = process.env.PATIENT_EMAIL || 'patient.test@test.appmed.local';

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 30_000,
});

const PATHS = {
  register: '/auth/register',
  login: '/auth/login',
  createStaff: '/staff',
  createPatient: '/users/patients',
  createConsultation: '/consultations',
};

const log = (message) => console.log(`[flow] ${message}`);

const normalizeResponse = (value) => (value && value.data ? value.data : value);

async function main() {
  try {
    log(`baseUrl=${BASE_URL}`);

    log('1. Registering staff account');
    await client.post(PATHS.register, {
      email: staffEmail,
      password: staffPassword,
      fullName: 'Admin Staff',
      phone: '+33600000001',
      role: 'ADMIN_HOPITAL',
    });

    log('2. Logging in to receive JWTs');
    const login = normalizeResponse(
      await client.post(PATHS.login, {
        email: staffEmail,
        password: staffPassword,
      }),
    );
    const accessToken = login.accessToken || login.token || login.data?.accessToken;
    if (!accessToken) {
      throw new Error('Access token missing in login response');
    }
    log(`Access token received (${accessToken.slice(0, 6)}...)`);

    const authorized = axios.create({
      baseURL: BASE_URL,
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      timeout: 30_000,
    });

    log('3. Creating staff membership (structure/user association)');
    const staffPayload = {
      structureId: '770e8400-e29b-41d4-a716-446655440002',
      identityId: login.identityId || login.userId,
      roles: [{ role: 'ADMIN_HOPITAL', scope: 'GLOBAL' }],
    };
    const staffResult = normalizeResponse(await authorized.post(PATHS.createStaff, staffPayload));
    log(`Staff membership created: ${JSON.stringify(staffResult, null, 2)}`);

    log('4. Creating a patient record');
    const patientResult = normalizeResponse(
      await authorized.post(PATHS.createPatient, {
        fullName: 'Test Patient',
        email: patientEmail,
        phone: '+33123456789',
        birthDate: '1990-01-01',
      }),
    );
    log(`Patient created: ${JSON.stringify(patientResult, null, 2)}`);

    log('5. Recording a consultation linked to the patient');
    const consultation = normalizeResponse(
      await authorized.post(PATHS.createConsultation, {
        patientId: patientResult.id || patientResult.patientId,
        structureId: staffPayload.structureId,
        summary: 'Consultation de test via script',
        type: 'CONSULTATION',
      }),
    );
    log(`Consultation created: ${JSON.stringify(consultation, null, 2)}`);

    log('✅ Flow completed successfully');
  } catch (error) {
    console.error('[flow] erreur', error.response ? error.response.data : error.message);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}
