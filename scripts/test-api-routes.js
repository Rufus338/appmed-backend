const axios = require('axios');

const baseURL = 'http://localhost:3000/api';

const users = {
  user: {
    email: 'dr.mutombo@hopital.com',
    password: 'MotDePasse123!'
  },
  staff: {
    email: 'j.martin@hopital-central.com',
    password: 'MedecinPass2023!'
  }
};

const patientId = 28;

async function testRoutes() {
  try {
    // Test login route for user
    const userLoginResponse = await axios.post(`${baseURL}/auth/login`, users.user);
    console.log('User login response:', userLoginResponse.data);

    // Test login route for staff
    const staffLoginResponse = await axios.post(`${baseURL}/auth/login`, users.staff);
    console.log('Staff login response:', staffLoginResponse.data);

    // Test a protected route with user token
    const consultationsResponse = await axios.get(`${baseURL}/consultations`, {
      headers: { Authorization: `Bearer ${userLoginResponse.data.accessToken}` }
    });
    console.log('Consultations response:', consultationsResponse.data);

    // Test a protected route with staff token
    const staffConsultationsResponse = await axios.get(`${baseURL}/consultations`, {
      headers: { Authorization: `Bearer ${staffLoginResponse.data.accessToken}` }
    });
    console.log('Staff Consultations response:', staffConsultationsResponse.data);

  } catch (error) {
    console.error('Error testing routes:', error.response ? error.response.data : error.message);
  }
}

testRoutes(); 